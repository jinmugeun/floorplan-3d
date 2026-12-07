// 문을 단 벽에 다른 방을 걸쳐 그리면 벽이 조각나고 id가 순서대로 조각에 붙는다(2026-12-07 사용자 사진 — 떨어진 자동문의 두 줄이 겹침).
// (wallId, t)만 믿으면 문이 다른 조각의 같은 비율 자리로 튀거나(x 1500 → 4500) 벽을 잃었다. 벽 위의 실제 자리를 지켜야 한다.
import { describe, it, expect } from 'vitest';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor } from '../src/state/schema.js';
import { addWalls, addItem, updateWall, setWalls, splitWallAt } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { placeGhost } from '../src/state/placement.js';
import { productById } from '../src/products/catalog.js';

// 6 × 4 m 방의 윗벽(y 4000)에 제품 하나를 x 자리에 단다.
function roomWith(productId, x) {
  const st = createStore(createEmptyProject('t'));
  addWalls(st, rectWalls([0, 0], [6000, 4000], 200, 2700));
  const g = placeGhost(activeFloor(st.get()), productById(productId), [x, 3950]);
  addItem(st, { ...g.item, pos: g.item.pos.map(Math.round) });
  return st;
}
const first = st => activeFloor(st.get()).items[0];
const wallOf = (st, it) => activeFloor(st.get()).walls.find(w => w.id === it.wallId);

describe('벽이 조각나도 벽 제품은 제자리에 남는다', () => {
  const cases = [
    ['오른쪽 반에 걸친 방 · 문은 겹치지 않는 쪽', 2500, [[3000, 4000], [9000, 8000]]],
    ['오른쪽 반에 걸친 방 · 문은 겹친 쪽', 4500, [[3000, 4000], [9000, 8000]]],
    ['왼쪽 반에 걸친 방', 1500, [[-3000, 4000], [3000, 8000]]],
    ['가운데 작은 방 · 문은 왼쪽', 1500, [[2000, 4000], [4000, 6000]]],
    ['가운데 작은 방 · 문은 그 방 앞', 3000, [[2000, 4000], [4000, 6000]]],
  ];
  for (const productId of ['door-slide-auto', 'door-swing-900', 'window-slide-1200', 'k-23288396']) {
    for (const [name, x, rect] of cases) {
      it(`${productId} — ${name}`, () => {
        const st = roomWith(productId, x), before = first(st);
        addWalls(st, rectWalls(...rect, 200, 2700));
        const after = first(st), w = wallOf(st, after);
        expect(after.wallId).toBeTruthy();
        expect(w).toBeTruthy();
        expect(after.pos).toEqual(before.pos);
        expect(after.rot).toBe(before.rot);
        // 앉은 조각이 실제로 그 자리를 품는다
        const lo = Math.min(w.a[0], w.b[0]), hi = Math.max(w.a[0], w.b[0]);
        expect(x).toBeGreaterThanOrEqual(lo); expect(x).toBeLessThanOrEqual(hi);
      });
    }
  }

  it('방향이 반대인 조각에 앉으면 side를 뒤집어 같은 면 · 같은 각도를 지킨다', () => {
    const st = createStore(createEmptyProject('t'));
    setWalls(st, [{ id: 'w1', a: [0, 0], b: [6000, 0], thickness: 200, height: 2700 }]);
    addWalls(st, [{ id: 'w2', a: [9000, 0], b: [3000, 0], thickness: 200, height: 2700 }]);   // w1과 3000~6000에서 겹치고 방향이 반대
    const f0 = activeFloor(st.get());
    // w2(방향 −x)에 단 문: 3000~6000은 w1 방향(+x)의 조각이 된다
    const host = f0.walls.find(w => w.a[0] === 9000 || w.b[0] === 9000);
    const g = placeGhost({ ...f0, walls: [host] }, productById('door-swing-900'), [7500, 200]);
    addItem(st, { ...g.item, pos: g.item.pos.map(Math.round) });
    const before = first(st);
    addWalls(st, [{ id: 'w3', a: [7000, -3000], b: [7000, 3000], thickness: 200, height: 2700 }]);   // 7000에서 가로질러 다시 쪼갠다
    const after = first(st);
    expect(after.wallId).toBeTruthy();
    expect(after.pos).toEqual(before.pos);
    expect(after.rot).toBe(before.rot);
  });

  for (const x of [1500, 4500]) {
    it(`벽 나누기 도구로 쪼개도 제자리 — 문 x ${x}`, () => {
      const st = roomWith('door-slide-auto', x), before = first(st);
      splitWallAt(st, before.wallId, [3000, 4000]);
      const after = first(st);
      expect(after.wallId).toBeTruthy();
      expect(after.pos).toEqual(before.pos);
      expect(after.rot).toBe(before.rot);
      st.undo(); expect(first(st)).toEqual(before);   // 되돌리기 한 단계
    });
  }

  it('벽을 옮기면 예전처럼 벽을 따라간다', () => {
    const st = roomWith('door-slide-auto', 2500), before = first(st), w = wallOf(st, before);
    updateWall(st, w.id, { a: [w.a[0], w.a[1] + 300], b: [w.b[0], w.b[1] + 300] });
    const after = first(st);
    expect(after.wallId).toBeTruthy();
    expect(after.pos).toEqual([before.pos[0], before.pos[1] + 300]);
  });

  it('조각나지 않은 벽의 제품은 그대로다(아무 일도 하지 않는다)', () => {
    const st = roomWith('door-slide-auto', 2500), before = first(st);
    addWalls(st, rectWalls([0, 4000], [6000, 8000], 200, 2700));   // 윗벽을 통째로 함께 쓰는 방
    expect(first(st)).toEqual(before);
  });
});
