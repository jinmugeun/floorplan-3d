// 자동문이 열릴 자리가 비었는가(2026-12-03). 기구끼리의 충돌(collide.js)과 같은 빨간 표시·배너·속성 패널 한 줄을 쓴다.
//  - items: 틀·기계함·문짝이 지나가는 자리(doorBox)에 든 기구(벽걸이 포함)와 다른 자동문
//  - wall: 옆 벽이 짧거나 꺾여 문짝이 다 들어가지 않는다
//  - hole: 열린 문짝이 옆의 문·통로를 막는다(벽 속으로 들어가는 문은 창도 — 벽 속에 주머니를 낼 수 없다)
// 자동문이 없는 도면에서는 memoCollisions의 결과를 그대로 돌려준다(값도 비용도 예전과 같다).
import { memoCollisions, collidingFor, obbOverlap } from './collide.js';
import { isEmbed, wallAxis, normDeg } from './items.js';
import { isFloorInset } from './grating.js';
import { isAutoDoor, doorBox, doorLayout, slideSign } from './autoDoor.js';
import { sub, dot, dist } from './vec.js';

const TOL = 5;        // mm: 이만큼 이하로 겹치면 맞닿은 것이다
const NONE = Object.freeze({ items: [], wall: false, hole: false });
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
  const walls = floor?.walls ?? [], wall = isAutoDoor(door) && !door.hidden ? walls.find(w => w.id === door.wallId) : null;
  if (!wall) return NONE;
  const T = wall.thickness, box = doorBox(door, T), pocket = door.door?.way === 'pocket', L = doorLayout(door.size[0], door.door?.way);
  const zHit = (z, h) => !(z >= box.z + box.size[2] - TOL || box.z >= z + h - TOL);
  const run = wallRun(wall, walls), s = slideSign(door), uc = run.along(door.pos);
  const span = (a, b) => [uc + s * a, uc + s * b].sort((x, y) => x - y);
  const [u0, u1] = pocket ? span(L.l0, L.l1 + L.travel) : span(L.x0, L.x1), park = span(L.l0 + L.travel, L.l1 + L.travel);
  const short = u0 < run.lo - T / 2 - TOL || u1 > run.hi + T / 2 + TOL;
  const bent = !pocket && walls.some(w => !w.virtual && !run.ids.has(w.id) && obbOverlap(box, wallBox(w), TOL));
  const items = [];
  let hole = false;
  for (const it of floor.items ?? []) {
    if (it.id === door.id || it.hidden) continue;
    if (isEmbed(it)) {
      const other = isAutoDoor(it) ? walls.find(w => w.id === it.wallId) : null;
      if (other && zHit(it.z, it.size[2]) && obbOverlap(box, doorBox(it, other.thickness), TOL)) { items.push(it.id); continue; }
      if (!run.ids.has(it.wallId) || (it.kind === 'window' && !pocket)) continue;
      const u = run.along(it.pos), half = it.size[0] / 2;
      if (Math.min(u + half, park[1]) - Math.max(u - half, park[0]) > TOL && it.z < door.z + door.size[2] - TOL && it.z + it.size[2] > door.z + TOL) hole = true;
    } else if (!isFloorInset(it) && zHit(it.z, it.size[2]) && obbOverlap(box, it, TOL)) items.push(it.id);
  }
  return { items, wall: short || bent, hole };
}
export const isClash = c => c.wall || c.hole || c.items.length > 0;

// 자동문 때문에 빨갛게 보일 아이템 id(자동문과 걸린 기구).
export function doorClashIds(floor) {
  const out = new Set();
  for (const d of floor?.items ?? []) {
    if (!isAutoDoor(d)) continue;
    const c = doorClash(floor, d);
    if (isClash(c)) { out.add(d.id); for (const id of c.items) out.add(id); }
  }
  return out;
}

// 층의 충돌 전부(기구끼리 + 자동문). 스토어가 불변 스냅숏이라 아이템·벽 배열이 같으면 같은 답이다. 돌려주는 Set은 읽기 전용이다(memoCollisions와 같다).
const memo = new WeakMap();
export function floorClashes(floor) {
  const items = floor?.items ?? [], base = memoCollisions(items);
  if (!items.some(isAutoDoor)) return base;
  const hit = memo.get(items);
  if (hit && hit.walls === floor.walls) return hit.out;
  const out = new Set([...base, ...doorClashIds(floor)]);
  memo.set(items, { walls: floor.walls, out });
  return out;
}
// 끄는 중(프리뷰 자리를 얹은 층): 끌고 있는 것만 견주는 collidingFor에 자동문 몫을 더한다.
export function dragClashes(floor, ids) {
  const out = collidingFor(floor?.items ?? [], ids);
  if ((floor?.items ?? []).some(isAutoDoor)) for (const id of doorClashIds(floor)) out.add(id);
  return out;
}

// 새로 놓을 때: 오른쪽으로 열 자리가 없고 왼쪽은 되면 왼쪽으로 열리게 놓는다.
export function roomySide(floor, item) {
  if (!isAutoDoor(item) || !item.wallId || !isClash(doorClash(floor, item))) return item;
  const other = { ...item, flipH: !item.flipH };
  return isClash(doorClash(floor, other)) ? item : other;
}
