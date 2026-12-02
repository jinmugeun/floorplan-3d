// 사용자가 정한 제품 기본값(2026-12-02 · 사용자 "워터릴은 너비 380, 깊이 160, 높이 280, 벽에서 돌린 각도 90, 아래로 숙인 각도 0,
// 옆으로 눕힌 각도 -90을 기본세팅으로 해줘"). 크기는 규격 칸에 크기가 없어 추정해 두었던 값(SIZE_FILL 460×220×480 — S2B 사진 비율)을 사용자 값으로 바꿨다.
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor, createItem, migrate } from '../src/state/schema.js';
import { addWalls, addItem, replaceProduct } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { placeOnWall, nearestWallPlacement, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { placeGhost } from '../src/state/placement.js';
import { applyPairs } from '../src/purchase/apply.js';

const REEL = 'k-202303206019265';
const near = (a, b) => { expect(a[0]).toBeCloseTo(b[0], 6); expect(a[1]).toBeCloseTo(b[1], 6); };

describe('74 자동워터릴 기본값', () => {
  test('제품 크기 380×160×280 · 벽에서 돌린 각도 90 · 옆으로 눕힌 각도 −90(숙이기 0)', () => {
    const p = productById(REEL);
    expect(p.size).toEqual([380, 160, 280]);
    expect(p.wallAngles).toEqual({ swing: 90, roll: -90 });
  });

  test('라이브러리에서 벽에 놓으면 기본 각도로 앉는다(2D 자리 = 돌린 자리)', () => {
    const store = createStore(createEmptyProject());
    addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
    const f = activeFloor(store.get()), p = productById(REEL);
    const { item } = placeGhost(f, p, [2000, 200]);
    expect(item).toMatchObject({ size: [380, 160, 280], swing: 90, roll: -90 });
    expect('tilt' in item).toBe(false);
    const w = f.walls.find(x => x.id === item.wallId), r = placeOnWall(w, item.t, item.side, item.size, { swing: 90 });
    near(item.pos, r.pos);
    expect(item.rot).toBeCloseTo(r.rot, 9);
    const id = addItem(store, item);
    expect(activeFloor(store.get()).items.find(x => x.id === id)).toMatchObject({ swing: 90, roll: -90 });
  });

  test('구입목록 짝 적용: 74번 행 크기(380×160×280) · 처음 짝지을 때 기본 각도', () => {
    const walls = rectWalls([0, 0], [6000, 4000], 200);
    const gen = productById('hood-wall');
    const s = nearestWallPlacement(walls, [2000, 200], gen.size, WALL_ATTACH_DIST);
    const it = createItem(gen, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot, z: 1000 });
    const items = [it];
    applyPairs(items, walls, [[{ productId: REEL, no: 74 }, it]], { byId: productById, rows: [{ no: 74, size: [380, 160, 280] }], extra: false });
    expect(it).toMatchObject({ productId: REEL, size: [380, 160, 280], swing: 90, roll: -90 });
    const w = walls.find(x => x.id === it.wallId), r = placeOnWall(w, it.t, it.side, it.size, { swing: 90 });
    expect(it.pos).toEqual([Math.round(r.pos[0]), Math.round(r.pos[1])]);
  });

  test('다른 벽걸이를 워터릴로 바꾸면 기본 각도', () => {
    const store = createStore(createEmptyProject());
    addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
    const f = activeFloor(store.get()), gen = productById('hood-wall');
    const s = nearestWallPlacement(f.walls, [2000, 200], gen.size, WALL_ATTACH_DIST);
    const id = addItem(store, createItem(gen, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot }));
    replaceProduct(store, [id], productById(REEL));
    expect(activeFloor(store.get()).items.find(x => x.id === id)).toMatchObject({ productId: REEL, size: [380, 160, 280], swing: 90, roll: -90 });
  });

  test('신상중 템플릿의 워터릴 7대도 같은 기본값(2D 자리 = 돌린 자리)', () => {
    const p = migrate(JSON.parse(readFileSync(new URL('../src/samples/sinsang.json', import.meta.url), 'utf8'))), f = p.floors[0];
    const reels = f.items.filter(i => i.productId === REEL);
    expect(reels).toHaveLength(7);
    for (const it of reels) {
      expect(it).toMatchObject({ size: [380, 160, 280], swing: 90, roll: -90 });
      const w = f.walls.find(x => x.id === it.wallId), r = placeOnWall(w, it.t, it.side, it.size, { swing: 90 });
      expect(it.pos).toEqual([Math.round(r.pos[0]), Math.round(r.pos[1])]);
      expect(it.rot).toBeCloseTo(r.rot, 9);
    }
  });
});
