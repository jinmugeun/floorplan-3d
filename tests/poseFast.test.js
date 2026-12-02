// @vitest-environment jsdom
// 벽걸이 자세만 바뀐 변경은 장면을 다시 짓지 않고 그 기구 하나만 옮긴다(2026-12-02 · 사용자 "버벅거리는 경우도 너무 많음" —
// 신상중 도면에서 도구 막대 한 번에 장면 전체 리빌드 0.17~0.63 s).
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem, updateItem, updateWallProps } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallPose } from '../src/geom/wallSwing.js';
import { stepWallItem } from '../src/state/wallSwingOps.js';
import { poseOnlyChange, createPoseFastPath } from '../src/view3d/poseFast.js';
import { createRebuildGate } from '../src/view3d/rebuildGate.js';

function setup() {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById('hood-wall');
  const s = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST);
  const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot }));
  const sofa = addItem(store, createItem(productById('sofa-3'), { pos: [3000, 2000] }));
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  return { store, id, sofa, item };
}

describe('poseOnlyChange', () => {
  test('벽걸이 하나의 자세(좌우·숙이기·눕히기·높이)만 바뀌면 그 아이템', () => {
    const a = setup();
    for (const d of [{ swing: 15 }, { tilt: 15 }, { roll: -15 }, { z: 50 }]) {
      const prev = a.store.get();
      stepWallItem(a.store, a.id, d);
      expect(poseOnlyChange(prev, a.store.get())?.id).toBe(a.id);
    }
  });
  test('바닥 제품의 자리·각도·높이도(2026-12-02 다섯째 판) — 충돌 표시가 달라지면 다시 짓는다 · 트렌치·설비·벽에서 뗀 것은 다시 짓는다', () => {
    const a = setup(), step = (id, patch) => { const prev = a.store.get(); updateItem(a.store, id, patch); return poseOnlyChange(prev, a.store.get())?.id ?? null; };
    expect(step(a.sofa, { pos: [3100, 2000] })).toBe(a.sofa);
    expect(step(a.sofa, { rot: 90 })).toBe(a.sofa);
    expect(step(a.sofa, { z: 100 })).toBe(a.sofa);
    expect(step(a.sofa, { z: 0 })).toBe(a.sofa);
    const b = addItem(a.store, createItem(productById('sofa-3'), { pos: [3100, 500] }));
    expect(step(b, { pos: [3100, 1900] })).toBeNull();       // 새로 겹친다
    expect(step(b, { pos: [3110, 1900] })).toBe(b);          // 겹친 채 움직인다 — 빨간 기구가 그대로다
    expect(step(b, { pos: [3100, 500] })).toBeNull();        // 풀린다
    a.store.dispatch(d => { d.view.v3.collision = false; });
    expect(step(b, { pos: [3100, 1900] })).toBe(b);          // 충돌 표시를 껐으면 상관없다
    const t = addItem(a.store, createItem(productById('trench-cover-150') ?? productById('grating-300-300'), { pos: [1000, 3000] }));
    expect(step(t, { pos: [1100, 3000] })).toBeNull();
    const h = addItem(a.store, createItem(productById('hood-box'), { pos: [1000, 1000] }));
    expect(step(h, { pos: [1100, 1000] })).toBeNull();
    expect(step(a.id, { wallId: null, t: 0 })).toBeNull();
  });
  test('그 밖에는 null(다시 짓는다): 크기 · 벽 · 두 개 · 3D 치수 켬', () => {
    const a = setup();
    let prev = a.store.get(); updateItem(a.store, a.id, { size: [1000, 500, 600] });
    expect(poseOnlyChange(prev, a.store.get())).toBeNull();
    prev = a.store.get(); updateWallProps(a.store, activeFloor(a.store.get()).walls[0].id, { height: 3000 });
    expect(poseOnlyChange(prev, a.store.get())).toBeNull();
    prev = a.store.get(); a.store.dispatch(d => { const f = activeFloor(d); f.items[0].tilt = 15; f.items[1].rot = 30; });
    expect(poseOnlyChange(prev, a.store.get())).toBeNull();
    a.store.dispatch(d => { d.view.v3.dims = true; });
    prev = a.store.get(); stepWallItem(a.store, a.id, { swing: 15 });
    expect(poseOnlyChange(prev, a.store.get())).toBeNull();
    expect(poseOnlyChange(a.store.get(), a.store.get())).toBeNull();
  });
});

describe('createPoseFastPath', () => {
  test('보일 때 아이템 오브젝트와 이름표를 새 자세로 옮기고, 숨겨졌으면 하지 않는다', () => {
    const a = setup();
    const group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items);
    const obj = new THREE.Group(); obj.name = 'item'; obj.userData.itemId = a.id; items.add(obj);
    const label = new THREE.Sprite(); label.userData.itemId = a.id; group.add(label);
    let visible = true;
    const fast = createPoseFastPath({ store: a.store, getGroup: () => group, isVisible: () => visible });
    stepWallItem(a.store, a.id, { tilt: 30 });
    expect(fast.tryApply()).toBe(true);
    const ps = wallPose(a.item());
    expect(obj.rotation.x).toBeCloseTo((30 * Math.PI) / 180, 9);
    expect(obj.position.y).toBeCloseTo(ps.h / 1000, 9);
    expect(label.position.y).toBeCloseTo((ps.top + 150) / 1000, 9);
    visible = false;
    stepWallItem(a.store, a.id, { tilt: 15 });
    expect(fast.tryApply()).toBe(false);
  });
  test('rebuildGate.accept: 빠른 길이 맞춘 장면을 지은 것으로 받아들여 다음 같은 서명에서 다시 짓지 않는다', () => {
    let sig = 'a', built = 0;
    const gate = createRebuildGate({ isVisible: () => true, signature: () => sig, rebuild: () => { built += 1; }, idle: () => {} });
    gate.onStoreChange(); expect(built).toBe(1);
    sig = 'b'; gate.accept();
    gate.onStoreChange(); expect(built).toBe(1);
    sig = 'c'; gate.onStoreChange(); expect(built).toBe(2);
  });
});
