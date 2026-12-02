// 벽걸이 돌린 각도(swing)는 저장되고, 벽을 따라 밀기·크기·복사·벽 다시 앉히기 뒤에도 남는다(2026-12-02).
import { describe, test, expect } from 'vitest';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor, createItem, normalizeItem } from '../src/state/schema.js';
import { addWalls, addItem, nudgeItems, resizeItem, duplicateItems, setItemFlag, replaceProduct } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, placeOnWall, normDeg, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallBaseRot } from '../src/geom/wallSwing.js';
import { swingItem, swingSeat } from '../src/state/wallSwingOps.js';
import { slidePlacement } from '../src/view3d/bodyDrag.js';
import { createUiState } from '../src/state/uistate.js';
import { createSelectTool } from '../src/view2d/tools/selectTool.js';

function setup(productId = 'hood-wall') {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId);
  const seat = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST, { embed: p.kind === 'door' });
  const id = addItem(store, createItem(p, { pos: seat.pos, wallId: seat.wallId, t: seat.t, side: seat.side, rot: seat.rot }));
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  const seatOf = it => { const r = placeOnWall(wall(), it.t, it.side, it.size, { swing: it.swing ?? 0 }); return { pos: [Math.round(r.pos[0]), Math.round(r.pos[1])], rot: r.rot }; };
  return { store, id, item, wall, seatOf };
}

describe('normalizeItem의 swing', () => {
  const wallIt = { kind: 'product', attach: 'wall', wallId: 'w1' };
  test('정수 · ±90 · 0이면 필드 없음', () => {
    expect(normalizeItem({ ...wallIt, swing: 30.4 }).swing).toBe(30);
    expect(normalizeItem({ ...wallIt, swing: 200 }).swing).toBe(90);
    expect('swing' in normalizeItem({ ...wallIt, swing: 0 })).toBe(false);
    expect('swing' in normalizeItem({ ...wallIt })).toBe(false);
  });
  test('벽에 안 붙었거나 문·창·개구부면 버린다', () => {
    expect('swing' in normalizeItem({ ...wallIt, wallId: null, swing: 30 })).toBe(false);
    expect('swing' in normalizeItem({ ...wallIt, attach: 'floor', swing: 30 })).toBe(false);
    expect('swing' in normalizeItem({ ...wallIt, kind: 'door', swing: 30 })).toBe(false);
  });
});

describe('swingItem', () => {
  test('돌리면 swing · rot = 벽 각도 + swing · pos = 벽 자리 · 되돌리기 한 단계', () => {
    const a = setup();
    const before = a.item();
    swingItem(a.store, a.id, 30);
    const it = a.item();
    expect(it.swing).toBe(30);
    expect(it.rot).toBeCloseTo(normDeg(wallBaseRot(a.wall(), it.side) + 30), 9);
    expect({ pos: it.pos, rot: it.rot }).toEqual(a.seatOf(it));
    expect(swingSeat(a.wall(), before, 30)).toEqual({ swing: 30, ...a.seatOf({ ...before, swing: 30 }) });
    a.store.undo();
    expect(a.item()).toEqual(before);
  });
  test('같은 값 · 잠금 · 문은 아무것도 하지 않는다 · 범위 밖은 자른다', () => {
    const a = setup();
    swingItem(a.store, a.id, 120);
    expect(a.item().swing).toBe(90);
    const s = a.store.get();
    swingItem(a.store, a.id, 90);
    expect(a.store.get()).toBe(s);
    setItemFlag(a.store, [a.id], 'locked');
    const s2 = a.store.get();
    swingItem(a.store, a.id, 0);
    expect(a.store.get()).toBe(s2);
    const d = setup('door-swing-900'), s3 = d.store.get();
    swingItem(d.store, d.id, 30);
    expect(d.store.get()).toBe(s3);
  });
});

describe('벽 다시 앉히기 경로가 swing을 지킨다', () => {
  test('방향키로 벽을 따라 밀어도', () => {
    const a = setup();
    swingItem(a.store, a.id, 30);
    nudgeItems(a.store, [a.id], [100, 0]);
    expect(a.item().swing).toBe(30);
    expect({ pos: a.item().pos, rot: a.item().rot }).toEqual(a.seatOf(a.item()));
  });
  test('크기를 바꿔도', () => {
    const a = setup();
    swingItem(a.store, a.id, -45);
    resizeItem(a.store, a.id, [1200, 500, 600]);
    expect(a.item().swing).toBe(-45);
    expect({ pos: a.item().pos, rot: a.item().rot }).toEqual(a.seatOf(a.item()));
  });
  test('복사해도(사본도 같은 각도)', () => {
    const a = setup();
    swingItem(a.store, a.id, 30);
    const [copy] = duplicateItems(a.store, [a.id], { delta: [1500, 0] });
    const c = activeFloor(a.store.get()).items.find(x => x.id === copy);
    expect(c.swing).toBe(30);
    const w = activeFloor(a.store.get()).walls.find(x => x.id === c.wallId);
    const r = placeOnWall(w, c.t, c.side, c.size, { swing: 30 });
    expect(c.rot).toBeCloseTo(r.rot, 9);
  });
  test('3D 주황 점으로 벽을 따라 밀어도(가운데가 벽에서 300 mm 넘게 떨어진 돌린 기구도 벽에 남는다)', () => {
    const a = setup();
    swingItem(a.store, a.id, 60);
    const it = a.item(), f = activeFloor(a.store.get());
    const next = slidePlacement(f, it, [it.pos[0] + 500, it.pos[1]]);
    expect(next).not.toBeNull();
    expect(next.rot).toBeCloseTo(it.rot, 9);
  });
  test('2D로 끌어도 벽을 따라 미끄러지고 각도가 남는다', () => {
    const a = setup(), ui = createUiState();
    swingItem(a.store, a.id, 60);
    const it = a.item(), t0 = it.t;
    const tool = createSelectTool({ store: a.store, ui, view: { camera: { scale: 0.1 }, fit: () => {} } });
    ui.set({ selection: { type: 'item', id: a.id } });
    tool.onPointerDown([...it.pos], {});
    tool.onPointerMove([it.pos[0] + 400, it.pos[1]], {});
    tool.onPointerUp([it.pos[0] + 400, it.pos[1]], {});
    expect(a.item().wallId).toBe(it.wallId);
    expect(a.item().t).not.toBe(t0);
    expect(a.item().swing).toBe(60);
    expect({ pos: a.item().pos, rot: a.item().rot }).toEqual(a.seatOf(a.item()));
  });
  test('제품을 바꿔도(벽걸이 → 벽걸이)', () => {
    const a = setup();
    swingItem(a.store, a.id, 30);
    replaceProduct(a.store, [a.id], productById('hood-wall'));
    expect(a.item().swing).toBe(30);
    expect({ pos: a.item().pos, rot: a.item().rot }).toEqual(a.seatOf(a.item()));
  });
});
