// 자동문 조작(2026-12-03): 속성 패널(ui/doorRows)과 3D 문 아래 줄(view3d/doorBar)이 같은 함수를 지난다. 한 번 = 되돌리기 한 단계.
// 철문(2026-12-08)도 같은 길이다: setDoor(열림 · 방충망) · flipDoorFace(여는 쪽 바꾸기 — 철문은 뒤로 열리고 방충망은 앞에 있다).
import { activeFloor } from './schema.js';
import { updateItem, updateItems, rotateItems } from './floorOps.js';
import { isModelDoor, opensRight, turnsByWay } from '../geom/autoDoor.js';

const doorOf = (store, id) => { const it = activeFloor(store.get()).items.find(x => x.id === id); return isModelDoor(it) ? it : null; };
// 열림 · 문짝 방식 · 유리 · 글자. 같은 값이면 쓰지 않는다(빈 되돌리기 단계를 만들지 않게).
export function setDoor(store, id, patch) {
  const it = doorOf(store, id);
  if (!it || Object.keys(patch).every(k => it.door[k] === patch[k])) return store.get();
  return updateItem(store, id, { door: { ...it.door, ...patch } });
}
// 문 앞에서 볼 때 열리는 방향.
export function setDoorWay(store, id, right) {
  const it = doorOf(store, id);
  return it && opensRight(it) !== !!right ? updateItem(store, id, { flipH: !it.flipH }) : store.get();
}
// 틀·단추를 벽 반대편으로. 문짝이 들어가는 자리(벽의 같은 쪽)는 그대로다.
export function flipDoorFace(store, id) {
  const it = doorOf(store, id);
  return it ? updateItem(store, id, { flipV: !it.flipV }) : store.get();
}

// 2D의 Q(제품 90° 회전 · 2026-12-09): 바닥 제품은 deg만큼 돌고 · 외짝 자동문은 열리는 방향이 좌우로 바뀐다(turnsByWay — 각도는 벽에 고정) — 되돌리기 한 단계.
export function turnItems(store, ids, deg) {
  const doors = activeFloor(store.get()).items.filter(i => ids.includes(i.id) && !i.locked && turnsByWay(i));
  if (!doors.length) return rotateItems(store, ids, deg);
  store.beginTransaction();
  rotateItems(store, ids, deg, { record: false });
  updateItems(store, doors.map(d => ({ id: d.id, patch: { flipH: !d.flipH } })), { record: false });
  store.endTransaction();
  return store.get();
}
