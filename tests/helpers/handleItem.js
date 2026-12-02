// 손잡이 테스트(handles · handlesMath · itemToolbar)가 함께 쓰는 준비물: 6 × 4 m 방에 기구 하나(벽 제품이면 벽에 앉힌다).
import * as THREE from 'three';
import { createStore } from '../../src/state/store.js';
import { createEmptyProject, activeFloor, createItem } from '../../src/state/schema.js';
import { addWalls, addItem, updateItem } from '../../src/state/floorOps.js';
import { rectWalls } from '../../src/geom/walls.js';
import { productById } from '../../src/products/catalog.js';
import { nearestWallPlacement, WALL_ATTACH_DIST } from '../../src/geom/items.js';
import { swingItem } from '../../src/state/wallSwingOps.js';
import { previewItemMesh } from '../../src/view3d/pick3d.js';

export function setupItem(productId = 'hood-wall', angles = {}) {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId), onWall = p.attach === 'wall';
  const s = onWall ? nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST, { embed: p.kind === 'door' }) : null;
  const id = addItem(store, createItem(p, onWall ? { pos: [Math.round(s.pos[0]), Math.round(s.pos[1])], wallId: s.wallId, t: s.t, side: s.side, rot: s.rot, z: p.kind === 'door' ? 0 : 1200 } : { pos: [2500, 2000], rot: angles.rot ?? 0, z: angles.z ?? 0 }));
  if (angles.swing) swingItem(store, id, angles.swing);
  if (angles.tilt || angles.roll) updateItem(store, id, { tilt: angles.tilt ?? 0, roll: angles.roll ?? 0 });
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item()?.wallId) ?? null;
  return { store, id, item, wall };
}
export const quatOf = it => previewItemMesh(new THREE.Object3D(), it).quaternion.clone();
