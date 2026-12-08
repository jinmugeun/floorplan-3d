// 자동문이 열릴 자리가 비었는가(2026-12-03). 기구끼리의 충돌(collide.js)과 같은 빨간 표시·배너·속성 패널 한 줄을 쓴다.
//  - items: 틀·기계함·문짝이 지나가는 자리(doorBox)에 든 기구(벽걸이 포함)와 다른 자동문
//  - wall: 옆 벽이 짧거나 꺾여 문짝이 다 들어가지 않는다
//  - path: 문길을 다른 벽이 막는다(등을 맞대고 겹친 벽은 구멍이 함께 나므로 세지 않는다 — geom/openings.floorHoles)
//  - same: 문 자리에 이미 다른 문·창이 있다(통로 위에 다는 것은 괜찮다)
//  - hole: 열린 문짝이 옆의 문·통로를 막는다(벽 속으로 들어가는 문은 창도 — 벽 속에 주머니를 낼 수 없다)
//  철문(2026-12-08 · geom/steelDoor.js)은 두 짝이 도는 자리(뒤)와 방충망이 접혀 나오는 자리(앞)를 본다 — 벽 · 기구 · 다른 문이 그 안에 들면 걸린다.
//  양개(way 'fix' · 2026-12-07)는 틀·문짝이 모두 자기 벽 구멍 안이다: 벽에 걸리는 것은 구멍이 벽 끝을 넘을 때뿐이고(등을 맞댄 벽은 함께 뚫린다) hole은 없다(same이 센다).
// 자동문이 없는 도면에서는 memoCollisions의 결과를 그대로 돌려준다(값도 비용도 예전과 같다).
import { memoCollisions, collidingFor, obbOverlap } from './collide.js';
import { isEmbed, wallAxis, normDeg } from './items.js';
import { isFloorInset } from './grating.js';
import { wallBand } from './openings.js';
import { isAutoDoor, isModelDoor, doorBox, doorFaces, doorLayout, slideSign } from './autoDoor.js';
import { isSteelDoor, steelZones } from './steelDoor.js';
import { sub, dot, dist } from './vec.js';

const TOL = 5;        // mm: 이만큼 이하로 겹치면 맞닿은 것이다
const BEHIND = 500;   // 문 뒤(앞) 이만큼 안에 벽이 서 있으면 지나갈 수 없다
const NONE = Object.freeze({ items: [], wall: false, path: false, same: false, hole: false });
const wallBox = w => { const { len, rot } = wallAxis(w); return { pos: [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], size: [len, w.thickness], rot }; };

// 문이 앉은 벽과 한 줄로 이어진 벽들(T자 칸막이 때문에 나뉜 조각)의 축 구간 [lo, hi]와 벽 id.
function wallRun(wall, walls) {
  const { dir, rot } = wallAxis(wall), ids = new Set([wall.id]);
  const along = p => dot(sub(p, wall.a), dir);
  let lo = 0, hi = dist(wall.a, wall.b), grew = true;
  while (grew) {
    grew = false;
    for (const w of walls) {
      if (ids.has(w.id) || w.virtual || Math.abs(w.thickness - wall.thickness) > TOL) continue;
      const turn = normDeg(wallAxis(w).rot - rot) % 180;
      if (Math.min(turn, 180 - turn) > 2) continue;
      const ends = [along(w.a), along(w.b)].sort((a, b) => a - b), tip = [w.a, w.b].some(q => [lo, hi].some(u => dist(q, [wall.a[0] + dir[0] * u, wall.a[1] + dir[1] * u]) <= TOL));
      if (!tip) continue;
      ids.add(w.id); lo = Math.min(lo, ends[0]); hi = Math.max(hi, ends[1]); grew = true;
    }
  }
  return { lo, hi, ids, along };
}

export function doorClash(floor, door) {
  const walls = floor?.walls ?? [], wall = isModelDoor(door) && !door.hidden ? walls.find(w => w.id === door.wallId) : null;
  if (!wall) return NONE;
  const T = wall.thickness, faces = doorFaces(door, walls), box = doorBox(door, faces), steel = isSteelDoor(door), pocket = door.door?.way === 'pocket', fix = door.door?.way === 'fix';
  const L = steel ? { x0: -door.size[0] / 2, x1: door.size[0] / 2 } : doorLayout(door.size[0], door.door?.way), zones = steel ? steelZones(door, faces) : [box];
  const inZone = b => zones.some(z => obbOverlap(z, b, TOL));
  const zHit = (z, h) => !(z >= box.z + box.size[2] - TOL || box.z >= z + h - TOL);
  const run = wallRun(wall, walls), s = slideSign(door), uc = run.along(door.pos);
  const span = (a, b) => [uc + s * a, uc + s * b].sort((x, y) => x - y);
  const [u0, u1] = pocket ? span(L.l0, L.l1 + L.travel) : span(L.x0, L.x1), park = span(L.l0 + L.travel, L.l1 + L.travel);
  const short = u0 < run.lo - T / 2 - TOL || u1 > run.hi + T / 2 + TOL;
  const bent = !pocket && !fix && walls.some(w => !w.virtual && !run.ids.has(w.id) && inZone(wallBox(w)));
  const half = door.size[0] / 2, band = wallBand(wall, walls, uc - half, uc + half), deep = Math.max(band.hi, -band.lo) + BEHIND;
  const path = walls.some(w => !w.virtual && !band.ids.has(w.id) && obbOverlap({ pos: door.pos, size: [door.size[0] - 100, deep * 2], rot: door.rot }, wallBox(w), TOL));
  const items = [];
  let hole = false, same = false;
  for (const it of floor.items ?? []) {
    if (it.id === door.id || it.hidden) continue;
    if (isEmbed(it)) {
      if (isModelDoor(it) && it.wallId && zHit(it.z, it.size[2]) && inZone(doorBox(it, doorFaces(it, walls)))) { items.push(it.id); continue; }
      if (!run.ids.has(it.wallId) && !band.ids.has(it.wallId)) continue;
      const u = run.along(it.pos), w2 = it.size[0] / 2, lap = (a, b) => Math.min(u + w2, b) - Math.max(u - w2, a) > TOL && it.z < door.z + door.size[2] - TOL && it.z + it.size[2] > door.z + TOL;
      if (it.kind !== 'opening' && lap(uc - half, uc + half)) same = true;
      else if (!fix && !steel && (it.kind !== 'window' || pocket) && lap(...park)) hole = true;
    } else if (!isFloorInset(it) && zHit(it.z, it.size[2]) && inZone(it)) items.push(it.id);
  }
  return { items, wall: short || bent, path, same, hole };
}
export const isClash = c => c.wall || c.path || c.same || c.hole || c.items.length > 0;

// 자동문 때문에 빨갛게 보일 아이템 id(자동문과 걸린 기구).
export function doorClashIds(floor) {
  const out = new Set();
  for (const d of floor?.items ?? []) {
    if (!isModelDoor(d)) continue;
    const c = doorClash(floor, d);
    if (isClash(c)) { out.add(d.id); for (const id of c.items) out.add(id); }
  }
  return out;
}

// 층의 충돌 전부(기구끼리 + 자동문). 스토어가 불변 스냅숏이라 아이템·벽 배열이 같으면 같은 답이다. 돌려주는 Set은 읽기 전용이다(memoCollisions와 같다).
const memo = new WeakMap();
export function floorClashes(floor) {
  const items = floor?.items ?? [], base = memoCollisions(items);
  if (!items.some(isModelDoor)) return base;
  const hit = memo.get(items);
  if (hit && hit.walls === floor.walls) return hit.out;
  const out = new Set([...base, ...doorClashIds(floor)]);
  memo.set(items, { walls: floor.walls, out });
  return out;
}
// 끄는 중(프리뷰 자리를 얹은 층): 끌고 있는 것만 견주는 collidingFor에 자동문 몫을 더한다.
export function dragClashes(floor, ids) {
  const out = collidingFor(floor?.items ?? [], ids);
  if ((floor?.items ?? []).some(isModelDoor)) for (const id of doorClashIds(floor)) out.add(id);
  return out;
}

// 새로 놓을 때: 오른쪽으로 열 자리가 없고 왼쪽은 되면 왼쪽으로 열리게 놓는다.
export function roomySide(floor, item) {
  if (!isAutoDoor(item) || !item.wallId || !isClash(doorClash(floor, item))) return item;
  const other = { ...item, flipH: !item.flipH };
  return isClash(doorClash(floor, other)) ? item : other;
}
