// @vitest-environment jsdom
// 3D 손잡이의 셈(2026-12-02 다섯째 판): 고리 축 · 화면 위 축 자리 · 크기(맞은편 면 고정) · 이동(눈금 · 벽 끝). 잡기와 끌기는 handles.test.js.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { updateItem } from '../src/state/floorOps.js';
import { wallAxis } from '../src/geom/items.js';
import { wallPose } from '../src/geom/wallSwing.js';
import { screenRadius, polyDist, createScreen } from '../src/view3d/handles/screen.js';
import { itemFrame, localPoint, extentAlong } from '../src/view3d/handles/frame.js';
import { RING_KEYS, FIELD_SIGN, ringFrame, itemRadius, fieldValue, tickPoints, buildRings, placeRings, setDial } from '../src/view3d/handles/rings.js';
import { moveDirs, movePatch } from '../src/view3d/handles/move.js';
import { sizeFaces } from '../src/view3d/handles/size.js';
import { sizeWith, scaleAll, anchorFor, resizeSeat, sizeCap } from '../src/view3d/handles/resize.js';
import { wallFrontView, flyCamera, FRONT_ELEV } from '../src/view3d/frontView.js';
import { setupItem as setup, quatOf } from './helpers/handleItem.js';

const near = (a, b, tol = 1e-6) => expect(a.distanceTo(b)).toBeLessThan(tol);

describe('고리 축과 셈', () => {
  test('필드를 δ만큼 바꾸면 기구는 그 고리 축 둘레로 정확히 ±δ 돈다(숙이고 눕힌 뒤에도)', () => {
    for (const base of [{}, { swing: 30 }, { swing: -40, tilt: 25, roll: -70 }, { swing: 90, tilt: -60, roll: 35 }]) {
      const it = setup('hood-wall', base).item(), fr = ringFrame(it), q0 = quatOf(it);
      for (const k of RING_KEYS) {
        // 좌우는 rot에 들어 있다(rot = 벽 + swing) — 나머지는 필드 그대로
        const next = k === 'swing' ? { ...it, rot: it.rot + 10 } : { ...it, [k]: (it[k] ?? 0) + 10 };
        const want = new THREE.Quaternion().setFromAxisAngle(fr.axes[k], (FIELD_SIGN[k] * 10 * Math.PI) / 180).multiply(q0);
        expect(Math.abs(quatOf(next).dot(want))).toBeCloseTo(1, 9);
        expect(new THREE.Vector3(0, 0, 1).applyQuaternion(fr.q[k]).distanceTo(fr.axes[k])).toBeLessThan(1e-9);   // 고리 틀의 로컬 +Z가 그 축이다
      }
    }
  });
  test('눈금(5° · 15° · 1°)에 맞추고 끝값에서 자른다 · 좌우는 부호가 반대다 · 바닥 기구의 rot은 한 바퀴를 돈다', () => {
    expect(fieldValue('swing', 0, -32)).toBe(30);
    expect(fieldValue('tilt', 0, 32)).toBe(30);
    expect(fieldValue('roll', -90, 33, 15)).toBe(-60);
    expect(fieldValue('tilt', 0, 31.6, 0)).toBe(32);
    expect(fieldValue('tilt', 80, 50)).toBe(85);
    expect(fieldValue('swing', 80, -50)).toBe(90);
    expect(fieldValue('rot', 350, -32)).toBe(20);
    expect(fieldValue('rot', 10, 32)).toBe(340);
  });
  test('고리는 기구를 감싸고, 화면 px를 월드 길이로 바꾼다(원근 · 직교)', () => {
    expect(itemRadius({ size: [300, 400, 1200] })).toBeCloseTo(650 * 1.1, 6);
    expect(screenRadius(new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100), new THREE.Vector3(), 400, 90)).toBeCloseTo(900, 6);
    const pc = new THREE.PerspectiveCamera(50, 1, 0.1, 100); pc.position.set(0, 0, 10);
    expect(screenRadius(pc, new THREE.Vector3(), 1000, 90)).toBeCloseTo(90 * 2 * 10 * Math.tan((25 * Math.PI) / 180), 6);
  });
  test('눈금은 5°마다 · 15°마다 길게', () => {
    expect(tickPoints(0, 355)).toHaveLength(72 * 6);
    const p = tickPoints(0, 5), len = i => Math.hypot(p[i * 6 + 3], p[i * 6 + 4]);
    expect(len(0)).toBeCloseTo(1.14, 6); expect(len(1)).toBeCloseTo(1.08, 6);
    expect(tickPoints(20, -20)).toHaveLength(9 * 6);      // 거꾸로 돈 범위도
  });
  test('메시 지오메트리는 한 번만 짓는다(각도기는 변환과 보이는 범위만)', () => {
    const it = setup().item(), g = buildRings(), meshes = [];
    g.traverse(o => { if (o.isMesh) meshes.push([o, o.geometry, o.geometry.attributes.position.version]); });
    placeRings(g, ringFrame(it), 1);
    setDial(g, 'tilt', 40, -25);
    const wedge = g.getObjectByName('ringWedge');
    expect(wedge.geometry.drawRange.count).toBe(25 * 3);
    expect(wedge.scale.y).toBe(-1);
    setDial(g, 'swing', 0, 60);
    expect(wedge.geometry.drawRange.count).toBe(60 * 3);
    for (const [o, geo, ver] of meshes) { expect(o.geometry).toBe(geo); expect(geo.attributes.position.version).toBe(ver); }
  });
});

describe('화면 셈', () => {
  const SIZE = 800, dom = { getBoundingClientRect: () => ({ left: 0, top: 0, width: SIZE, height: SIZE }) };
  test('축 위의 자리: 손잡이가 커서를 그대로 따라온다(원근에서도) · 옆으로 벗어나도 같다 · 시선과 나란하면 null', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(3, 2, 5); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
    const s = createScreen({ renderer: { domElement: dom }, getCamera: () => cam }), o = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(1, 0, 0);
    const a = s.toScreen(o), b = s.toScreen(o.clone().addScaledVector(ax, 1.3));
    expect(s.alongAxis(o, ax, ...b)).toBeCloseTo(1.3, 6);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    expect(s.alongAxis(o, ax, b[0] + n[0] * 60, b[1] + n[1] * 60)).toBeCloseTo(1.3, 6);
    expect(s.alongAxis(o, cam.position.clone().sub(o).normalize(), 400, 400)).toBeNull();
  });
  test('꺾은선까지의 거리 · 자리(토막 + 비율) · 닫힌 선 · 점 하나', () => {
    expect(polyDist([5, 3], [[0, 0], [10, 0], [10, 10]])).toEqual({ d: 3, at: 0.5 });
    expect(polyDist([0, 5], [[0, 0], [10, 0], [10, 10]]).d).toBe(5);
    expect(polyDist([5, 6], [[0, 0], [10, 0], [10, 10]], true).d).toBeCloseTo(Math.SQRT1_2, 9);
    expect(polyDist([3, 4], [[0, 0]])).toEqual({ d: 5, at: 0 });
  });
});

describe('크기 셈', () => {
  test('한 축만 · 10 mm 눈금 · 범위 · 비율 유지는 셋 모두(어느 축도 범위를 벗어나지 않는 배율)', () => {
    const it = { size: [600, 400, 900], productId: 'x' };
    expect(sizeWith(it, 'w', 734)).toEqual([730, 400, 900]);
    expect(sizeWith(it, 'h', 734.4, { snap: 0 })).toEqual([600, 400, 734]);
    expect(sizeWith(it, 'd', -50)).toEqual([600, 10, 900]);
    expect(sizeWith(it, 'w', 99999)).toEqual([5000, 400, 900]);
    expect(sizeWith(it, 'w', 1200, { keep: true })).toEqual([1200, 800, 1800]);
    expect(scaleAll(it, 100)).toEqual([3333, 2222, 5000]);       // 가장 긴 변이 5 m에서 멈춘다
    expect(scaleAll(it, 0)).toEqual([15, 10, 23]);               // 가장 짧은 변이 10 mm에서 멈춘다
  });
  test('바닥 기구: 끈 면의 맞은편 면이 제자리에 남는다(돌린 기구도) · 밑면은 늘 그대로', () => {
    const it = setup('sofa-3', { rot: 30 }).item();
    for (const [key, sign, i] of [['w', 1, 0], ['w', -1, 0], ['d', 1, 1], ['d', -1, 1], ['h', 1, 2]]) {
      const size = [...it.size]; size[i] += 200;
      const an = anchorFor(it, null, key, sign), next = { ...it, ...resizeSeat(it, null, size, an) };
      near(localPoint(itemFrame(next), an), localPoint(itemFrame(it), an), 0.0011);   // 정수 mm 자리
      expect(next.z).toBe(it.z);
      expect(next.size).toEqual(size);
    }
    const all = { ...it, ...resizeSeat(it, null, scaleAll(it, 1.5), anchorFor(it, null, 'all', 1)) };
    expect([all.pos, all.z]).toEqual([it.pos, it.z]);
  });
  test('벽걸이: 벽에 붙은 채 맞은편 면이 남는다 — 좌우는 t, 위아래는 z로 · 깊이는 앞으로만', () => {
    const a = setup(), it = a.item(), w = a.wall(), { len } = wallAxis(w), s = it.side;
    const run = (key, sign, d) => { const i = { w: 0, d: 1, h: 2 }[key], size = [...it.size]; size[i] += d; return resizeSeat(it, w, size, anchorFor(it, w, key, sign)); };
    expect(run('w', 1, 200).t * len).toBeCloseTo(it.t * len + 100 * s, 3);
    expect(run('w', -1, 200).t * len).toBeCloseTo(it.t * len - 100 * s, 3);
    for (const [got, z] of [[run('h', 1, 200), it.z], [run('h', -1, 200), it.z - 200], [run('d', 1, 100), it.z]]) { expect(got.z).toBe(z); expect(got.t).toBeCloseTo(it.t, 9); }   // 위로: 밑면 · 아래로: 윗면 · 깊이: 뒷면이 그대로
    expect(Math.abs(run('d', 1, 100).pos[1] - it.pos[1])).toBe(50);
    expect(resizeSeat(it, w, scaleAll(it, 2), anchorFor(it, w, 'all', 1)).z).toBe(it.z - it.size[2] / 2);   // 전체: 설치 자리(뒷면 가운데)가 그대로
  });
  test('돌리고 눕힌 벽걸이도 맞은편 면의 벽 방향·높이가 그대로다', () => {
    const a = setup('hood-wall', { swing: 90, roll: -90 }), it = a.item(), w = a.wall(), { dir } = wallAxis(w);
    for (const [key, sign, i] of [['w', 1, 0], ['w', -1, 0], ['h', 1, 2], ['h', -1, 2]]) {
      const size = [...it.size]; size[i] += 120;
      const an = anchorFor(it, w, key, sign), p = localPoint(itemFrame(it, w), an), q = localPoint(itemFrame({ ...it, ...resizeSeat(it, w, size, an) }, w), an);
      expect((q.x - p.x) * dir[0] + (q.z - p.z) * dir[1]).toBeCloseTo(0, 2);
      expect(q.y).toBeCloseTo(p.y, 2);
    }
  });
  test('벽 끝 너머·바닥 아래로 나가지 않는다 · 손잡이는 벽·바닥에 붙은 면에 없다', () => {
    const a = setup(), it = { ...a.item(), z: 50 }, w = a.wall(), r = resizeSeat(it, w, [5000, it.size[1], it.size[2] + 400], anchorFor(it, w, 'h', -1));
    expect(r.z).toBe(0);
    expect(r.t * wallAxis(w).len).toBeGreaterThanOrEqual(2499.9);
    expect(sizeFaces({})).toEqual(['w+', 'w-', 'h+', 'h-', 'd+']);
    expect(sizeFaces(null)).toEqual(['w+', 'w-', 'd+', 'd-', 'h+']);
  });
  // 2026-12-09 사용자 "퇴식구 상부 유리창 크기 조절이 좌 · 우 · 위는 되는데 아래는 왜 안 되나": 바닥 기구에는 밑면 손잡이가 없었다(바닥에 선다는 규칙) —
  // 2100 높이에 뜬 유리창도 바닥 기구라 빠졌다. 이동 손잡이(떠 있으면 아래 화살표)와 같은 규칙으로: 떠 있는 바닥 기구는 밑면 손잡이도 · 윗면은 제자리 · 바닥 아래로는 안 간다.
  test('떠 있는 바닥 기구(z > 0)는 밑면 손잡이도 있다 · 끌면 윗면은 제자리 · 바닥에서 멈춘다', () => {
    expect(sizeFaces(null, { z: 2100 })).toEqual(['w+', 'w-', 'd+', 'd-', 'h+', 'h-']);
    expect(sizeFaces(null, { z: 0 })).toEqual(['w+', 'w-', 'd+', 'd-', 'h+']);
    expect(sizeFaces({}, { z: 2100 })).toEqual(['w+', 'w-', 'h+', 'h-', 'd+']);   // 벽걸이는 그대로
    const it = { ...setup('sofa-3').item(), pos: [1000, 2000], z: 2100, size: [2400, 200, 600] };
    const r = resizeSeat(it, null, [2400, 200, 900], anchorFor(it, null, 'h', -1));
    expect(r).toMatchObject({ z: 1800, pos: [1000, 2000] });   // 윗면 2700 그대로 · 밑면만 1800으로
    expect(sizeCap(it, null, 'h', -1)).toBe(2700);                // 밑면을 바닥까지 내리면 높이 2700(z 0)
    expect([sizeCap(it, null, 'h', 1), sizeCap(it, {}, 'h', -1), sizeCap(it, null, 'w', -1)]).toEqual([Infinity, Infinity, Infinity]);
    expect(resizeSeat(it, null, [2400, 200, 2700], anchorFor(it, null, 'h', -1)).z).toBe(0);
  });
});

describe('이동 셈', () => {
  test('방향: 벽걸이는 벽을 따라 + 위아래 · 바닥 기구는 가로·세로 + 위(떠 있으면 아래도)', () => {
    const a = setup(), b = setup('sofa-3'), keys = (it, w) => moveDirs(itemFrame(it, w), it).map(d => d.key);
    expect(keys(a.item(), a.wall())).toEqual(['x+', 'x-', 'y+', 'y-']);
    expect(keys(b.item(), null)).toEqual(['x+', 'x-', 'z+', 'z-', 'y+']);
    expect(keys({ ...b.item(), z: 100 }, null)).toContain('y-');
    const d = moveDirs(itemFrame(a.item(), a.wall()), a.item())[0].dir, { dir } = wallAxis(a.wall());
    expect([d.x, d.z]).toEqual(dir);
    expect(extentAlong(itemFrame(b.item()), new THREE.Vector3(1, 0, 0))).toBeCloseTo(b.item().size[0] / 2000, 9);
    updateItem(b.store, b.id, { rot: 90 });
    expect(extentAlong(itemFrame(b.item()), new THREE.Vector3(1, 0, 0))).toBeCloseTo(b.item().size[1] / 2000, 9);
  });
  test('놓일 자리를 10 mm 눈금에 · 움직이지 않은 축은 소수까지 그대로 · 바닥 아래로 가지 않는다 · 벽 끝에서 멈춘다', () => {
    const it = { ...setup('sofa-3').item(), pos: [1000.5, 2000.25], z: 0 };
    expect(movePatch(it, null, 'x', 123)).toEqual({ pos: [1120, 2000.25] });
    expect(movePatch(it, null, 'z', -123, 100)).toEqual({ pos: [1000.5, 1900] });
    expect(movePatch(it, null, 'y', -500)).toEqual({ z: 0 });
    expect(movePatch(it, null, 'y', 99999)).toEqual({ z: 8000 });
    const a = setup(), w = a.wall(), len = wallAxis(w).len, p = movePatch(a.item(), w, 'x', 99999);
    expect(p.t * len).toBeCloseTo(len - a.item().size[0] / 2, 6);
    expect([p.wallId, p.z, p.side]).toEqual([w.id, 1200, a.item().side]);
  });
});

describe('벽 앞에서 보기', () => {
  test('카메라는 벽 법선 쪽(기구가 붙은 쪽)에서 기구 가운데를 살짝 위에서 본다 — 돌린 기구도 벽 기준', () => {
    const a = setup('hood-wall', { swing: 90 }), it = a.item(), w = a.wall(), v = wallFrontView(w, it, { fov: 50 }), ps = wallPose(it);
    expect(v.target).toEqual([ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000]);
    const { n } = wallAxis(w), d = v.position.map((x, i) => x - v.target[i]), len = Math.hypot(...d);
    expect((d[0] * n[0] + d[2] * n[1]) * it.side).toBeCloseTo(len * Math.cos((FRONT_ELEV * Math.PI) / 180), 6);
    expect(d[1]).toBeCloseTo(len * Math.sin((FRONT_ELEV * Math.PI) / 180), 6);
    expect(len).toBeGreaterThan(3);                       // 3 m 폭이 화면 세로에 들도록
  });
  test('flyCamera(ms 0)는 바로 그 자리 · 끝나면 궤도 리스너를 거둔다', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(5, 5, 5);
    const ls = {}, controls = { target: new THREE.Vector3(), update() {}, addEventListener: (k, f) => { ls[k] = f; }, removeEventListener: k => { delete ls[k]; } };
    flyCamera({ controls, getCamera: () => cam, ms: 0 }, { target: [1, 2, 3], position: [4, 5, 6] });
    expect(controls.target.toArray()).toEqual([1, 2, 3]);
    expect(cam.position.toArray()).toEqual([4, 5, 6]);
    expect(ls.start).toBeUndefined();
  });
});
