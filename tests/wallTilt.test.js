// @vitest-environment jsdom
// 벽걸이 위아래 숙이기(tilt) · 옆으로 눕히기(roll) — 2026-12-02 사용자 "워터릴이 x축으로 각도는 바뀌는데 y축으로는 안 바뀌는 것 같은데"
// → 그림(워터릴-각도-방향.png)으로 물어 "③ 아래로 숙이기와 ④ 옆으로 눕히기 둘 다". 축은 모두 벽 설치 자리, 모서리는 벽에 묻히지 않게 띄운다.
// 기울기는 3D 표현이다: 2D 자리(pos·rot)는 (벽 · t · side · 크기 · swing)의 결과 그대로라 도면·치수·DXF는 흔들리지 않는다.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem, normalizeItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, placeOnWall, wallAxis, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { TILT_MAX, ROLL_MAX, wallPose, mountOf, wallMount } from '../src/geom/wallSwing.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { previewItemMesh } from '../src/view3d/pick3d.js';
import { createPropsPanel, applyNumber } from '../src/ui/propsPanel.js';
import { readoutText } from '../src/view3d/dragReadout.js';

const W = { id: 'w1', a: [0, 0], b: [4000, 0], thickness: 200 };
const SIZE = [460, 220, 480];
const seat = (swing = 0, extra = {}) => { const r = placeOnWall(W, 0.5, 1, SIZE, { swing }); return { attach: 'wall', wallId: 'w1', kind: 'product', t: 0.5, side: 1, size: SIZE, z: 1000, swing, pos: r.pos, rot: r.rot, ...extra }; };
const RAD = d => (d * Math.PI) / 180;
// three YXZ 회전(items3d와 같은 규약)으로 로컬 점(three 축: X 너비 · Y 위 · Z 정면)을 돌려 앱 좌표(x, y, 높이)로
const corners3 = (it, ps) => {
  const e = new THREE.Euler(RAD(ps.tilt), -RAD(it.rot), RAD(ps.roll), 'YXZ'), out = [];
  for (const x of [-SIZE[0] / 2, SIZE[0] / 2]) for (const y of [-SIZE[2] / 2, SIZE[2] / 2]) for (const z of [-SIZE[1] / 2, SIZE[1] / 2]) {
    const v = new THREE.Vector3(x, y, z).applyEuler(e); out.push([ps.pos[0] + v.x, ps.pos[1] + v.z, ps.h + v.y]);
  }
  return out;
};
const faceDist = p => p[1] - 100;   // 북쪽 벽 안쪽 면 y = 100

describe('wallPose — 숙이기·눕히기 3D 자세', () => {
  test('숙이기·눕히기가 0이면 2D 자리 그대로(부동소수까지)', () => {
    const it = seat(30);
    expect(wallPose(it)).toEqual({ pos: it.pos, h: 1240, top: 1480, tilt: 0, roll: 0 });
  });
  // 검토 2026-12-02: 주황 점·이름표가 기울이기 전 윗면에 남아 많이 눕힌 기구에서는 몸 안에 들어갔다 — 돌린 모양의 맨 윗점(top)을 준다.
  test('top: 돌린 모양의 맨 윗점(옆으로 90° 눕히면 가운데 + 너비/2)', () => {
    const ps = wallPose(seat(0, { roll: 90 }));
    expect(ps.top).toBeCloseTo(1240 + 230, 6);
    expect(wallPose(seat(0, { tilt: 30 })).top).toBeGreaterThan(wallPose(seat(0, { tilt: 30 })).h);
  });
  test('mountOf: 어떤 swing에서도 설치 자리를 되짚는다(swing 0 포함)', () => {
    for (const sw of [0, 30, -60]) { const m = mountOf(seat(sw)); expect(m[0]).toBeCloseTo(2000, 6); expect(m[1]).toBeCloseTo(100, 6); }
  });
  test('어떤 자세에서도 꼭짓점이 벽 속에 없고 하나는 벽면에 닿는다', () => {
    for (const sw of [0, 30, -45]) for (const [tilt, roll] of [[30, 0], [-40, 0], [0, 30], [0, -60], [25, 35], [85, 90]]) {
      const it = seat(sw, { tilt, roll }), ps = wallPose(it);
      expect(ps).toMatchObject({ tilt, roll });
      const d = corners3(it, ps).map(faceDist);
      expect(Math.min(...d)).toBeCloseTo(0, 6);
      for (const v of d) expect(v).toBeGreaterThan(-1e-6);
    }
  });
  test('옆으로 눕히기만 하면 벽면과 나란히 돌아 가운데가 그대로다', () => {
    const it = seat(0, { roll: 30 }), ps = wallPose(it);
    expect(ps.pos[0]).toBeCloseTo(it.pos[0], 6); expect(ps.pos[1]).toBeCloseTo(it.pos[1], 6); expect(ps.h).toBeCloseTo(1240, 6);
  });
  test('아래로 숙이면 앞이 내려가고(정면이 바닥 쪽) 가운데 높이가 내려간다', () => {
    const ps = wallPose(seat(0, { tilt: 30 }));
    expect(ps.h).toBeLessThan(1240);
  });
});

describe('저장 규칙', () => {
  test('숙이기 ±85 · 눕히기 ±90 · 정수 · 0이면 없음 · 벽 없음·문은 버린다', () => {
    expect([TILT_MAX, ROLL_MAX]).toEqual([85, 90]);
    const base = { kind: 'product', attach: 'wall', wallId: 'w1' };
    expect(normalizeItem({ ...base, tilt: 100, roll: -120.4 })).toMatchObject({ tilt: 85, roll: -90 });
    expect(normalizeItem({ ...base, tilt: 12.6 }).tilt).toBe(13);
    const z = normalizeItem({ ...base, tilt: 0, roll: 0 });
    expect(['tilt' in z, 'roll' in z]).toEqual([false, false]);
    const door = normalizeItem({ ...base, kind: 'door', tilt: 30, roll: 30 });
    expect(['tilt' in door, 'roll' in door]).toEqual([false, false]);
    const off = normalizeItem({ ...base, wallId: null, tilt: 30 });
    expect('tilt' in off).toBe(false);
  });
});

describe('3D 메시', () => {
  test('itemMesh · previewItemMesh: 숙이기·눕히기를 YXZ 회전으로 세우고 자리는 wallPose', () => {
    const it = createItem(productById('hood-wall'), seat(0, { tilt: 20, roll: -10 }));
    const m = itemMesh(it), ps = wallPose(it);
    expect(m.rotation.order).toBe('YXZ');
    expect([m.rotation.x, m.rotation.y, m.rotation.z].map(v => +v.toFixed(9))).toEqual([RAD(20), -RAD(it.rot), RAD(-10)].map(v => +v.toFixed(9)));
    expect([m.position.x, m.position.y, m.position.z].map(v => +v.toFixed(9))).toEqual([ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000].map(v => +v.toFixed(9)));
    previewItemMesh(m, it, { tilt: 0, roll: 0 });
    expect([m.rotation.x, m.rotation.z]).toEqual([0, 0]);
    expect(m.position.y).toBeCloseTo((it.z + it.size[2] / 2) / 1000, 9);
  });
  test('기울이지 않은 기구는 지금과 같다(rotation.y만)', () => {
    const m = itemMesh(createItem(productById('sofa-3'), { pos: [1000, 1000], rot: 30 }));
    expect([m.rotation.x, m.rotation.z]).toEqual([0, 0]);
    expect(m.rotation.y).toBeCloseTo(-RAD(30), 12);
  });
});

describe('속성 칸 · 끄는 동안 숫자', () => {
  test('벽걸이는 각도 칸 셋(벽에서 돌린 · 아래로 숙인 · 옆으로 눕힌) · 문은 없음', () => {
    const store = createStore(createEmptyProject()), ui = createUiState();
    addWalls(store, rectWalls([0, 0], [4000, 3000], 200));
    const el = document.createElement('div'); document.body.appendChild(el); createPropsPanel(el, store, ui);
    const f = activeFloor(store.get()), p = productById('hood-wall');
    const s = nearestWallPlacement(f.walls, [1500, 200], p.size, WALL_ATTACH_DIST);
    const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot }));
    ui.set({ selection: { type: 'item', id } });
    const t = el.querySelector('[name="tilt"]'), r = el.querySelector('[name="roll"]');
    expect([t.min, t.max, t.value, r.min, r.max, r.value]).toEqual(['-85', '85', '0', '-90', '90', '0']);
    expect(el.textContent).toContain('아래로 숙인 각도');
    expect(el.textContent).toContain('옆으로 눕힌 각도');
    const sel = { type: 'item', id }, item = () => activeFloor(store.get()).items.find(x => x.id === id);
    const before = item();
    expect(applyNumber(store, sel, 'tilt', 100)).toBe(true);
    expect(applyNumber(store, sel, 'roll', -30)).toBe(true);
    expect(item()).toMatchObject({ tilt: 85, roll: -30, pos: before.pos, rot: before.rot });   // 2D 자리는 그대로
    expect(applyNumber(store, sel, 'tilt', 85)).toBe(false);
    const door = addItem(store, createItem(productById('door-swing-900'), { wallId: s.wallId, t: 0.7, side: 1 }));
    ui.set({ selection: { type: 'item', id: door } });
    expect(el.querySelector('[name="tilt"]')).toBeNull();
    expect(applyNumber(store, { type: 'item', id: door }, 'tilt', 30)).toBe(false);
    el.remove();
  });
  test('돌리는 동안 숫자: 숙이기·눕히기가 있으면 함께', () => {
    expect(readoutText({ swing: 30, tilt: 0, roll: 0 })).toBe('벽에서 30°');
    expect(readoutText({ swing: 0, tilt: 20, roll: -10 })).toBe('벽에서 0° · 숙임 20° · 눕힘 -10°');
  });
});
