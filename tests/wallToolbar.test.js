// @vitest-environment jsdom
// 벽걸이 도구 막대(2026-12-02): 첫 판(단추 아홉 개 · 15°씩 — 사용자 "이대로 바꿔라") → 둘째 판 아이콘 줄(사용자 "지금 너가 만든 … 도구 막대가 편하다고 생각해?"
// → "더 서칭을 해보고 좋은 방법을 찾아서 적용"). stepWallItem(한 칸)은 그대로이고, 줄은 기구 아래 한 줄 · 45°(Shift 15°) · 각도 칸 · 벽 앞에서 보기 · 더보기다.
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem, setItemFlag } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, normDeg, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallBaseRot } from '../src/geom/wallSwing.js';
import { stepWallItem, resetWallAngles } from '../src/state/wallSwingOps.js';
import { createWallToolbar } from '../src/view3d/wallToolbar.js';

function setup(productId = 'hood-wall') {
  const store = createStore(createEmptyProject()), ui = createUiState();
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId);
  const s = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST, { embed: p.kind === 'door' });
  const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot }));
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  return { store, ui, id, item, wall };
}

describe('stepWallItem — 누를 때마다 한 칸', () => {
  test('좌우·숙이기·눕히기·높이를 한 칸씩 · 2D 자리는 좌우만 따라 바뀐다 · 한 번 = 되돌리기 한 단계', () => {
    const a = setup(), before = a.item();
    stepWallItem(a.store, a.id, { swing: 15 });
    expect(a.item().swing).toBe(15);
    expect(a.item().rot).toBeCloseTo(normDeg(wallBaseRot(a.wall(), before.side) + 15), 9);
    stepWallItem(a.store, a.id, { tilt: 15 });
    stepWallItem(a.store, a.id, { roll: -5 });
    stepWallItem(a.store, a.id, { z: 50 });
    expect(a.item()).toMatchObject({ swing: 15, tilt: 15, roll: -5, z: before.z + 50 });
    a.store.undo();
    expect(a.item().z).toBe(before.z);
    a.store.undo(); a.store.undo(); a.store.undo();
    expect(a.item()).toEqual(before);
  });
  test('끝값에서 멈추고 더 누르면 아무것도 하지 않는다(빈 단계 없음) · 높이는 0 아래로 안 간다', () => {
    const a = setup();
    for (let k = 0; k < 10; k++) stepWallItem(a.store, a.id, { tilt: 15 });
    expect(a.item().tilt).toBe(85);
    const s = a.store.get();
    stepWallItem(a.store, a.id, { tilt: 15 });
    expect(a.store.get()).toBe(s);
    stepWallItem(a.store, a.id, { z: -99999 });
    expect(a.item().z).toBe(0);
  });
  test('각도 0으로 · 잠금 · 문은 그대로', () => {
    const a = setup(), base = a.item();
    stepWallItem(a.store, a.id, { swing: 30 }); stepWallItem(a.store, a.id, { tilt: 15 }); stepWallItem(a.store, a.id, { roll: 15 });
    resetWallAngles(a.store, a.id);
    expect(a.item()).toMatchObject({ pos: base.pos, rot: base.rot });
    expect([a.item().swing, a.item().tilt, a.item().roll]).toEqual([undefined, undefined, undefined]);
    setItemFlag(a.store, [a.id], 'locked');
    const s = a.store.get();
    stepWallItem(a.store, a.id, { swing: 15 });
    expect(a.store.get()).toBe(s);
    const d = setup('door-swing-900'), s2 = d.store.get();
    stepWallItem(d.store, d.id, { swing: 15 });
    expect(d.store.get()).toBe(s2);
  });
});

describe('아이콘 줄(DOM · 2026-12-02 둘째 판)', () => {
  const made = [];
  afterEach(() => { for (const m of made) m.destroy(); made.length = 0; });
  function bar(a, opts = {}) {
    const domElement = document.createElement('canvas'); document.body.appendChild(domElement);
    domElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100);
    camera.position.set(2, 3, 5); camera.lookAt(2, 1, 0); camera.updateMatrixWorld();
    const tb = createWallToolbar({ renderer: { domElement }, getCamera: () => camera, store: a.store, ...opts });
    made.push(tb);
    return tb;
  }
  const btns = tb => [...tb.el().querySelectorAll('button')].filter(b => !b.hidden && !b.closest('[hidden]'));
  const click = (tb, label, ev = {}) => [...tb.el().querySelectorAll('button')].find(b => b.textContent.trim() === label).dispatchEvent(new MouseEvent('click', { bubbles: true, ...ev }));

  test('처음에는 한 줄: ↺ 45° · 각도 칸 · ↻ 45° · 벽 앞에서 보기 · 각도 0 · 더보기 — 누르면 45°(Shift 15°) · ↻ = 위에서 보아 시계(swing +)', () => {
    const a = setup(), tb = bar(a);
    tb.show(a.item());
    expect(tb.el().hidden).toBe(false);
    expect(btns(tb).map(b => b.textContent.trim())).toEqual(['↺ 45°', '↻ 45°', '벽 앞에서 보기', '각도 0', '더보기 ▾']);
    const input = tb.el().querySelector('input[data-in="swing"]');
    expect(input.value).toBe('0');
    click(tb, '↻ 45°');
    expect(a.item().swing).toBe(45);
    click(tb, '↺ 45°', { shiftKey: true });
    expect(a.item().swing).toBe(30);
    expect(input.value).toBe('30');
    click(tb, '↻ 45°'); click(tb, '↻ 45°');
    expect(a.item().swing).toBe(90);                     // 끝값에서 멈춘다
    click(tb, '각도 0');
    expect(a.item().swing).toBeUndefined();
  });
  test('각도 칸: 숫자를 넣고 Enter(change)면 그 각도 · 빈칸은 그대로 · 범위 밖은 끝값', () => {
    const a = setup(), tb = bar(a);
    tb.show(a.item());
    const input = tb.el().querySelector('input[data-in="swing"]');
    input.value = '-37'; input.dispatchEvent(new Event('change'));
    expect(a.item().swing).toBe(-37);
    input.value = ''; input.dispatchEvent(new Event('change'));
    expect(a.item().swing).toBe(-37);
    expect(input.value).toBe('-37');                     // 되돌려 보여 준다
    input.value = '200'; input.dispatchEvent(new Event('change'));
    expect(a.item().swing).toBe(90);
  });
  test('더보기를 펼치면 숙이기·눕히기·높이(15° · Shift 5° · 50 mm · Shift 10 mm)와 지금 값 · 접기', () => {
    const a = setup(), tb = bar(a), z0 = a.item().z;
    tb.show(a.item());
    click(tb, '더보기 ▾');
    expect(btns(tb).map(b => b.textContent.trim())).toEqual(['↺ 45°', '↻ 45°', '벽 앞에서 보기', '각도 0', '접기 ▴', '▲ 위로', '▼ 아래로', '↺ 왼쪽', '↻ 오른쪽', '▲ 50', '▼ 50']);
    click(tb, '▼ 아래로');
    expect(a.item().tilt).toBe(15);
    click(tb, '↻ 오른쪽', { shiftKey: true });
    expect(a.item().roll).toBe(-5);
    click(tb, '▲ 50'); click(tb, '▼ 50', { shiftKey: true });
    expect(a.item().z).toBe(z0 + 40);
    tb.sync();
    expect(tb.el().textContent).toContain(`숙임 15° · 눕힘 -5° · 바닥에서 ${z0 + 40} mm`);
    click(tb, '접기 ▴');
    expect(btns(tb)).toHaveLength(5);
  });
  test('벽 앞에서 보기는 그 기구로 부르고, 평면(위에서 보기)에서는 숨는다', () => {
    const a = setup(), seen = [], flags = { front: true };
    const tb = bar(a, { onFront: it => seen.push(it.id), canFront: () => flags.front });
    tb.show(a.item());
    click(tb, '벽 앞에서 보기');
    expect(seen).toEqual([a.id]);
    flags.front = false; tb.sync();
    expect(btns(tb).map(b => b.textContent.trim())).not.toContain('벽 앞에서 보기');
  });
  test('화면에서 기구 아래(캔버스 안)에 뜨고, 숨기면 사라진다 · 기구가 지워지면 저절로 숨는다 · 고리를 끄는 동안은 보이지 않는다', () => {
    const a = setup(), tb = bar(a);
    tb.show(a.item()); tb.sync();
    const el = tb.el(), x = parseFloat(el.style.left), y = parseFloat(el.style.top);
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
    tb.setBusy(true); tb.sync();
    expect(el.style.visibility).toBe('hidden');
    tb.setBusy(false); tb.sync();
    expect(el.style.visibility).toBe('visible');
    tb.hide();
    expect(el.hidden).toBe(true);
    tb.show(a.item());
    a.store.dispatch(d => { activeFloor(d).items = []; });
    tb.sync();
    expect(el.hidden).toBe(true);
  });
});
