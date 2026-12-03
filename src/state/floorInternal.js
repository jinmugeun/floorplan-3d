// floorOps.js와 floorMgmt.js가 함께 쓰는 내부 조각. 두 모듈이 서로를 import하지 않도록 여기에 둔다
// (floorOps.js → floorMgmt.js 한 방향만 남는다).
import { uid, normalizeItem } from './schema.js';
import { normalizeWalls } from '../geom/normalize.js';
import { detectRooms, centroid } from '../geom/rooms.js';
import { dist } from '../geom/vec.js';
import { placeOnWall, isEmbed, nearestWallPlacement, WALL_ATTACH_DIST } from '../geom/items.js';
import { wallLength } from '../geom/walls.js';
import { steadySide } from '../geom/autoDoor.js';
import { seatOpts, seatPoint } from '../geom/wallSwing.js';   // 벽걸이 돌린 각도도 함께 다시 앉힌다(2026-12-02)

export const reroom = f => { f.walls = normalizeWalls(f.walls); f.rooms = detectRooms(f.walls, f.rooms); };

// 벽이 움직이거나 사라졌을 때 그 벽에 붙은 아이템을 다시 앉힌다. reroom이 도는 곳마다 함께 돈다.
// 벽이 사라지면 wallId만 비우고 아이템은 남긴다 — setWalls·transformFloor·splitWall처럼 벽 묶음이
// 바뀌는 경로에서는 사용자가 만든 물건을 소리 없이 없애지 않는다. **삭제 액션**(deleteWall/
// deleteWalls)은 §15.6대로 그 아이템까지 함께 지우고 몇 개를 지웠는지 알린다.
// 아이템을 새로 만드는 경로(사본·층 복사)도 끝에서 이것을 부른다: "pos는 (wallId, t)의 결과"가 불변식이다.
export function reattach(f) {
  for (let i = 0; i < f.items.length; i++) {
    const it = f.items[i];
    if (it.attach !== 'wall' || !it.wallId) continue;
    const w = f.walls.find(x => x.id === it.wallId);
    if (!w) { f.items[i] = { ...it, wallId: null }; continue; }
    const r = placeOnWall(w, it.t, it.side, it.size, seatOpts(it));
    f.items[i] = { ...it, pos: [Math.round(r.pos[0]), Math.round(r.pos[1])], rot: r.rot };
  }
}

// 아이템 사본을 만드는 모든 경로(복제·붙여넣기·배열 복사·층 전체 복사)가 지나는 한 곳.
// 사본에서도 "pos는 (wallId, t)의 결과"를 지킨다:
//   - idMap을 주면(층 복사) 같은 기하의 새 벽 id로 옮기고 t를 그대로 쓴다(pos는 reattach가 다시 만든다).
//   - walls를 주면(같은 층에서 delta로 옮긴 사본) 새 pos 근처 벽에 다시 앉힌다.
//   - 둘 다 실패하면 wallId/t를 비운다(2D에 보이는 자리와 3D 개구부가 어긋나지 않게).
// 호출자는 돌려받은 사본을 dispatch로 밀어 넣고 같은 dispatch에서 reattach(f)를 부른다.

// 같은 벽에 이미 앉은 아이템(taken: [{ t, w }])과 겹치지 않는 t를 찾는다. 원래 자리가 비어 있으면 그대로,
// 아니면 제품 너비만큼 앞뒤로 옮겨 보고(벽 안에서), 자리가 없으면 null(호출자가 부착을 놓는다).
// 벽에 수직인 delta나 회전 복사는 nearestWallPlacement가 원본과 같은 t를 돌려주므로 이것이 없으면 사본이 원본 위에 겹친다.
export function freeT(wall, t, w, taken = []) {
  const len = wallLength(wall) || 1;
  const ok = tt => tt * len >= w / 2 - 0.5 && tt * len <= len - w / 2 + 0.5 && !taken.some(o => Math.abs(o.t - tt) * len < (o.w + w) / 2 - 0.5);
  if (ok(t)) return t;
  for (let k = 1; k <= 50; k++) {
    const a = t + (k * w) / len; if (ok(a)) return a;
    const b = t - (k * w) / len; if (ok(b)) return b;
  }
  return null;
}
export function seatCopy(draft, { walls = null, idMap = null, items = [] } = {}) {
  const it = normalizeItem({ ...draft, id: uid('i') });
  if (it.attach !== 'wall' || !it.wallId) return it;
  if (idMap) { const id = idMap.get(it.wallId) ?? null; return normalizeItem({ ...it, wallId: id, t: id ? it.t : 0 }); }
  const hit = walls?.length ? steadySide({ ...it, wallId: null }, nearestWallPlacement(walls, seatPoint(it), it.size, WALL_ATTACH_DIST, seatOpts(it)), walls, seatPoint(it)) : null;   // 자동문은 앞면을 지킨다
  if (!hit) return normalizeItem({ ...it, wallId: null, t: 0 });
  const wall = walls.find(w => w.id === hit.wallId);
  const taken = items.filter(o => o.attach === 'wall' && o.wallId === hit.wallId && o.id !== it.id).map(o => ({ t: o.t, w: o.size[0] }));
  const t = freeT(wall, hit.t, it.size[0], taken);
  if (t === null) return normalizeItem({ ...it, wallId: null, t: 0 });
  const r = placeOnWall(wall, t, hit.side, it.size, seatOpts(it));
  return normalizeItem({ ...it, wallId: hit.wallId, t, side: hit.side, pos: [Math.round(r.pos[0]), Math.round(r.pos[1])], rot: r.rot });
}
// 사용자가 만든 사본의 초안(2026-10-13 · 계획 14 Task D · 근거: 계획 13 최종 재리뷰 M-1 이월 "복사본은 0원이 남는 edge"):
// 붙여넣기·복제·배열 복사의 사본은 사용자가 놓은 것이라 dxfProduct(가져올 때 맞춘 제품 — estimate.isDrawnItem이 0원으로 센다)를 뗀다.
// dxfBlock(원 블록 이름)은 도면 대조용으로 남긴다. 층 복사(floorMgmt.addFloor)는 도면을 통째로 옮기는 것이라 이것을 쓰지 않는다 —
// 어휘의 대용 제품 예시 단가가 새 층 견적을 부풀리지 않게(계획 13 F-1: 사동 14.25 M → 145.87 M원).
export function userCopy(item) {
  const c = structuredClone(item);
  delete c.dxfProduct;
  return c;
}
// 사본끼리도 겹치지 않게, 앞서 앉힌 사본을 다음 사본의 "이미 앉은 아이템"에 더해 간다.
export function seatCopies(drafts, ctx = {}) {
  const acc = [...(ctx.items ?? [])];
  return drafts.map(d => { const c = seatCopy(d, { ...ctx, items: acc }); acc.push(c); return c; });
}

// 아이템 id를 들고 있는 참조는 두 가지다: 덕트의 connections[].itemId와 조리기구의 props.hoodId.
// 둘을 같은 골격으로 정리한다(어느 한쪽만 고치면 유령 참조가 남는다).
function pruneRefs(f, keepConnection, keepHood) {
  f.ducts = (f.ducts ?? []).map(d => {
    const keep = (d.connections ?? []).filter(c => keepConnection(c.itemId));
    return keep.length === (d.connections ?? []).length ? d : { ...d, connections: keep };
  });
  for (let i = 0; i < (f.items ?? []).length; i++) {
    const it = f.items[i];
    if (it?.props?.hoodId && !keepHood(it.props.hoodId)) f.items[i] = { ...it, props: { ...it.props, hoodId: null } };
  }
}

// 설비가 사라지면 그 설비를 가리키던 덕트 연결도 사라진다(아키텍처 §11.2). 조리기구가 가리키던
// 후드(props.hoodId)도 같이 비운다. reattach가 도는 자리가 아니라 "아이템이 줄어드는" 모든 자리에서
// 부른다(floorOps.deleteItems, templates/roomTemplates.applyRoomTemplate).
export function pruneDuctConnections(f) {
  const live = new Set((f.items ?? []).map(i => i.id));
  pruneRefs(f, id => live.has(id), id => live.has(id));
}

// 아이템은 그대로 있지만 "종류"가 바뀐 자리(itemOps.replaceProduct)에서 부른다(§12.5):
// 더는 설비가 아니면 덕트 연결을, 더는 후드가 아니면 그것을 가리키는 상단 후드 참조를 비운다.
export function pruneEquipRefs(f) {
  const items = f.items ?? [];
  const equip = new Set(items.filter(i => i.kind === 'equipment').map(i => i.id));
  const hoods = new Set(items.filter(i => i.kind === 'equipment' && i.props?.type === 'hood').map(i => i.id));
  pruneRefs(f, id => equip.has(id), id => hoods.has(id));
}

// 잠긴 아이템은 이동·정렬·상대이동·반전으로 움직이지 않는다(계획 I16). 패치를 만드는 자리마다
// 흩어지지 않게 한 곳에서 걸러 낸다. updateItems 자체에는 넣지 않는다(setItemFlag의 잠금 해제가 막힌다).
export const movable = items => (items ?? []).filter(i => !i.locked);

export const ROOM_PROPS = ['name', 'type', 'height', 'floorOffset', 'hideCeiling', 'seats', 'floorColor', 'ceilingColor', 'matchWallHeight', 'floorMat', 'ceilingMat', 'design'];
// 값 하나를 옮길 때 객체(floorMat/ceilingMat 등)는 깊이 복사한다 — 참조를 그대로 옮기면
// 사본을 나중에 제자리 수정(applyMaterial의 offset/angle 조정 등)할 때 원본도 함께 바뀐다.
export const cloneProp = v => (v && typeof v === 'object' ? structuredClone(v) : v);
// 복사한 층은 벽 id가 달라 방 자카드 매칭이 되지 않으므로, 중심점이 같은 방에서 속성을 옮긴다.
export function copyRoomProps(fromRooms, toRooms) {
  for (const r of toRooms) {
    const src = fromRooms.find(x => Array.isArray(x.points) && x.points.length && dist(centroid(x.points), centroid(r.points)) < 1);
    if (src) for (const k of ROOM_PROPS) if (src[k] !== undefined) r[k] = cloneProp(src[k]);
  }
}
