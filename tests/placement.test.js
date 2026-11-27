// 제품 배치 규칙 한 벌(state/placement.js · 2026-11-27): 2D 배치 도구가 쓰던 고스트 계산(placeTool.ghostAt)을
// 그대로 옮겼고, 3D 배치(view3d/place3d.js)도 같은 함수를 지난다. 아래 legacyGhostAt은 옮기기 **전** placeTool.js의
// 본문을 글자 그대로 둔 것이다 — 격자 위 여러 점·제품·Ctrl에서 새 함수와 2D 도구의 고스트가 그것과 같아야 한다.
import { describe, test, expect } from 'vitest';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { snapItemPos, nearestWallPlacement, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { productById } from '../src/products/catalog.js';
import { placeGhost, canPlace, commitPlace } from '../src/state/placement.js';
import { createPlaceTool } from '../src/view2d/tools/placeTool.js';

// 옮기기 전 placeTool.js:26-41 그대로(f = activeFloor(store.get())).
function legacyGhostAt(f, product, p, noSnap) {
  const embed = !!product.opening;
  const item = createItem(product, { pos: [p[0], p[1]] });
  if (product.attach === 'ceiling') {
    item.z = Math.max(0, Math.round(f.height - item.size[2]));
    return { item, guides: [] };
  }
  if (product.attach === 'wall') {
    const hit = nearestWallPlacement(f.walls, p, item.size, WALL_ATTACH_DIST, { embed });
    if (!hit) return { item, guides: [] };
    return { item: { ...item, pos: [hit.pos[0], hit.pos[1]], rot: hit.rot, wallId: hit.wallId, t: hit.t, side: hit.side }, guides: [] };
  }
  if (noSnap) return { item, guides: [] };
  const s = snapItemPos(item, { walls: f.walls, items: f.items.filter(i => !i.hidden) });
  return { item: { ...item, pos: s.pos }, guides: s.guides };
}
const noId = g => ({ ...g, item: { ...g.item, id: '-' } });   // id는 uid라 매번 다르다

function setup() {
  const store = createStore(createEmptyProject()), ui = createUiState();
  addWalls(store, rectWalls([0.5, 0.25], [6000.5, 4000.25], 200));
  addItem(store, createItem(productById('storage-box'), { pos: [3000.5, 2000.25] }));
  addItem(store, createItem(productById('sofa-3'), { pos: [1500.5, 3000.25], hidden: true }));   // 숨긴 아이템에는 스냅하지 않는다
  return { store, ui, floor: () => activeFloor(store.get()) };
}

const PRODUCTS = ['sofa-3', 'storage-box', 'door-swing-900', 'door-double-1800', 'window-fix-600', 'hood-wall', 'light-pendant'];
const POINTS = [];
for (let x = -400.5; x <= 6600; x += 733.25) for (let y = -300.25; y <= 4400; y += 611.5) POINTS.push([x, y]);
POINTS.push([3000.5, 120.25], [2900.5, 2000.25], [3180.5, 2160.25], [120.5, 1500.25], [5880.5, 3880.25], [1200.5, 3120.25]);

describe('placeGhost는 옮기기 전 2D 고스트와 같다', () => {
  test.each(PRODUCTS)('%s · 격자 위 모든 점 · Ctrl 켬/끔', id => {
    const { floor } = setup();
    const product = productById(id);
    for (const p of POINTS) for (const noSnap of [false, true]) {
      expect(noId(placeGhost(floor(), product, p, { noSnap })), `${p} ${noSnap}`).toEqual(noId(legacyGhostAt(floor(), product, p, noSnap)));
    }
  });

  test('2D 배치 도구의 고스트도 placeGhost와 같다(onPointerMove · Ctrl)', () => {
    const { store, ui, floor } = setup();
    for (const id of PRODUCTS) {
      const product = productById(id);
      const t = createPlaceTool({ store, ui, view: { camera: { scale: 0.1 } }, product });
      for (const p of POINTS) for (const ctrlKey of [false, true]) {
        t.onPointerMove(p, { ctrlKey });
        expect(noId(t.getGhost()), `${id} ${p} ${ctrlKey}`).toEqual(noId(placeGhost(floor(), product, p, { noSnap: ctrlKey })));
      }
    }
  });

  test('noSnap 기본값은 꺼짐이다(스냅한다)', () => {
    const { floor } = setup();
    const p = [2000.5, 300.25];
    expect(noId(placeGhost(floor(), productById('sofa-3'), p))).toEqual(noId(legacyGhostAt(floor(), productById('sofa-3'), p, false)));
  });
});

describe('canPlace · commitPlace', () => {
  test('벽 부착 제품은 벽에 붙었을 때만 놓을 수 있다', () => {
    const { floor } = setup();
    expect(canPlace(productById('hood-wall'), placeGhost(floor(), productById('hood-wall'), [3000.5, 2000.25]))).toBe(false);
    expect(canPlace(productById('hood-wall'), placeGhost(floor(), productById('hood-wall'), [3000.5, 120.25]))).toBe(true);
    expect(canPlace(productById('sofa-3'), placeGhost(floor(), productById('sofa-3'), [3000.5, 2000.25]))).toBe(true);
    expect(canPlace(productById('light-pendant'), placeGhost(floor(), productById('light-pendant'), [-9000.5, 2000.25]))).toBe(true);
  });

  test('commitPlace는 pos를 정수로 반올림해 넣고 그 아이템을 고른다 — 되돌리기 한 단계', () => {
    const { store, ui, floor } = setup();
    const n0 = floor().items.length;
    const g = placeGhost(floor(), productById('sofa-3'), [2000.5, 1500.25], { noSnap: true });
    const id = commitPlace(store, ui, productById('sofa-3'), g);
    expect(id).toBe(g.item.id);
    const it = floor().items.find(x => x.id === id);
    expect(it.pos).toEqual([2001, 1500]);
    expect(it.productId).toBe('sofa-3');
    expect(ui.get().selection).toEqual({ type: 'item', id });
    store.undo();
    expect(floor().items).toHaveLength(n0);
  });

  test('놓을 수 없으면 null이고 아무것도 바꾸지 않는다', () => {
    const { store, ui, floor } = setup();
    const before = store.get();
    expect(commitPlace(store, ui, productById('hood-wall'), placeGhost(floor(), productById('hood-wall'), [3000.5, 2000.25]))).toBeNull();
    expect(store.get()).toBe(before);
    expect(ui.get().selection).toBeNull();
  });
});
