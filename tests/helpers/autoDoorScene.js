// 자동문 테스트가 함께 쓰는 도면: 9 × 6 m 방 하나(벽 중심선) · 아래 변 벽(y = 0)에 자동문 하나.
import { createStore } from '../../src/state/store.js';
import { createEmptyProject, activeFloor, createItem } from '../../src/state/schema.js';
import { addWalls, addItem } from '../../src/state/floorOps.js';
import { rectWalls } from '../../src/geom/walls.js';
import { placeOnWall, wallAxis } from '../../src/geom/items.js';
import { productById } from '../../src/products/catalog.js';

export function doorScene({ x = 4000, id = 'door-slide-auto', patch = {} } = {}) {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [9000, 6000], 200, 2700));
  const floor = () => activeFloor(store.get()), w = floor().walls.find(q => q.a[1] === 0 && q.b[1] === 0);
  // 방 안쪽(y > 0)이 앞면이 되는 side
  const along = px => (wallAxis(w).dir[0] > 0 ? px : 9000 - px), inner = wallAxis(w).n[1] > 0 ? 1 : -1;
  const put = (productId, px, extra = {}) => {
    const p = productById(productId), size = extra.size ?? [...p.size], t = along(px) / 9000, side = extra.side ?? inner, r = placeOnWall(w, t, side, size, { embed: !!p.opening });
    return addItem(store, createItem(p, { pos: r.pos.map(Math.round), wallId: w.id, t, side, rot: r.rot, ...extra, size }));
  };
  const door = put(id, x, patch);
  return { store, floor, wall: w, inner, put, door, item: (k = door) => floor().items.find(i => i.id === k) };
}
// 바닥 제품 하나(가운데 pos)
export const putFloor = (store, productId, pos, size = null) => addItem(store, createItem(productById(productId), { pos, ...(size ? { size } : {}) }));
