import { dist } from './vec.js';

const HOLE_KINDS = ['door', 'window', 'opening'];

// 벽 위 개구부를 벽 a→b 방향 구간 [u0, u1](mm)과 높이 구간 [z0, z1](mm)로 바꾼다.
// 개구부 크기는 아이템 자신의 크기다(너비 size[0], 높이 size[2], sill = z).
export function openingsOnWall(items, wall) {
  const len = dist(wall.a, wall.b);
  const out = [];
  for (const it of items ?? []) {
    if (it.hidden || it.wallId !== wall.id || !HOLE_KINDS.includes(it.kind)) continue;
    const uc = it.t * len, half = it.size[0] / 2;
    out.push({ u0: uc - half, u1: uc + half, z0: it.z, z1: it.z + it.size[2], itemId: it.id });
  }
  return out.sort((a, b) => a.u0 - b.u0);
}

// 나란히 붙은 벽(2026-12-03 · 사용자 "한쪽면에서는 … 문이 보이는데 반대쪽에서는 그냥 벽만 보임"): 방을 따로 그리면 벽 두 장이 조금 어긋나 겹쳐 서고
// (중심선이 1 mm라도 다르면 normalizeWalls가 합치지 않는다) 문은 한 벽에만 구멍을 내서 뒤쪽 벽이 문길을 막았다.
// wall의 축 구간 [u0, u1]에서 wall과 나란하고 면 사이가 TWIN_GAP 이하인 벽들을 이어서 묶는다(같은 줄에 이어진 조각도 든다).
// lo·hi = 묶음의 양쪽 바깥 면(wall 중심선에서 법선 +n 쪽 mm). 2D가 프레임마다 부르므로 각도 계산 없이 좌표로만 센다.
export const TWIN_GAP = 100;
const TWIN_SIN = Math.sin((2 * Math.PI) / 180), TWIN_LAP = 5;
export function wallBand(wall, walls, u0, u1) {
  const L = dist(wall.a, wall.b) || 1, dx = (wall.b[0] - wall.a[0]) / L, dy = (wall.b[1] - wall.a[1]) / L, ids = new Set([wall.id]), near = [];
  let lo = -wall.thickness / 2, hi = wall.thickness / 2;
  for (const w of walls ?? []) {
    if (w.id === wall.id || w.virtual) continue;
    const ax = w.a[0] - wall.a[0], ay = w.a[1] - wall.a[1], bx = w.b[0] - wall.a[0], by = w.b[1] - wall.a[1], wl = Math.hypot(bx - ax, by - ay);
    if (!wl || Math.abs(dx * (by - ay) - dy * (bx - ax)) > TWIN_SIN * wl) continue;
    const ua = ax * dx + ay * dy, ub = bx * dx + by * dy;
    if (Math.min(Math.max(ua, ub), u1) - Math.max(Math.min(ua, ub), u0) <= TWIN_LAP) continue;
    const off = (dx * (ay + by) - dy * (ax + bx)) / 2;
    near.push({ id: w.id, lo: off - w.thickness / 2, hi: off + w.thickness / 2 });
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const c of near) if (!ids.has(c.id) && c.lo <= hi + TWIN_GAP && c.hi >= lo - TWIN_GAP) { ids.add(c.id); lo = Math.min(lo, c.lo); hi = Math.max(hi, c.hi); grew = true; }
  }
  return { ids, lo, hi };
}

// 층의 벽마다 뚫을 구멍(Map 벽 id → 구멍들). 자기 문·창(openingsOnWall과 같은 값)에, 나란히 붙은 벽에 앉은 문·창의 구멍(twin: true)을 더한다.
// 문이 벽 조각 끝을 넘어 이어진 조각까지 걸치면 구멍을 조각 안으로 자른다 — 이음매의 벽 연장(wallExtent)이 문길에 기둥을 세우지 않게.
const holeMemo = new WeakMap();
export function floorHoles(items, walls) {
  const list = items ?? [], hit = holeMemo.get(list);
  if (hit && hit.walls === walls) return hit.out;
  const out = new Map(), byId = new Map((walls ?? []).map(w => [w.id, w]));
  const put = (id, o) => { if (out.has(id)) out.get(id).push(o); else out.set(id, [o]); };
  for (const it of list) {
    const host = !it.hidden && it.wallId && HOLE_KINDS.includes(it.kind) ? byId.get(it.wallId) : null;
    if (!host) continue;
    const len = dist(host.a, host.b), uc = it.t * len, half = it.size[0] / 2, own = { u0: uc - half, u1: uc + half, z0: it.z, z1: it.z + it.size[2], itemId: it.id };
    const { ids } = wallBand(host, walls, own.u0, own.u1), cut = (o, w) => ({ ...o, u0: Math.max(0, o.u0), u1: Math.min(dist(w.a, w.b), o.u1) });
    put(host.id, ids.size > 1 ? cut(own, host) : own);
    if (ids.size < 2) continue;
    const c = [host.a[0] + (host.b[0] - host.a[0]) * it.t, host.a[1] + (host.b[1] - host.a[1]) * it.t];
    for (const id of ids) {
      if (id === host.id) continue;
      const w = byId.get(id), l = dist(w.a, w.b), u = ((c[0] - w.a[0]) * (w.b[0] - w.a[0]) + (c[1] - w.a[1]) * (w.b[1] - w.a[1])) / l;
      put(id, { ...cut({ ...own, u0: u - half, u1: u + half }, w), twin: true });
    }
  }
  for (const a of out.values()) a.sort((p, q) => p.u0 - q.u0);
  holeMemo.set(list, { walls, out });
  return out;
}

// 벽면 위 사각형 [u0, u1] × [z0, z1]에서 개구부를 뺀 조각들(벽 축 좌표 mm, 개구부는 u0 오름차순).
// 개구부마다 좌측 전체 높이 · 하단(sill 밑) · 상단(lintel 위)을 내고, 마지막에 오른쪽 남은 부분을 낸다.
// 사각형 밖으로 나간 개구부는 사각형에 맞춰 자르고, 사각형과 겹치지 않는(u 또는 z가 어긋난) 개구부는
// 사각형을 나누지 않는다. 사각형이 개구부 안에 완전히 잠기면 조각이 하나도 나오지 않는다.
export function clipRectByOpenings(rect, openings) {
  const out = [];
  let u = rect.u0;
  for (const o of openings ?? []) {
    const u0 = Math.max(rect.u0, Math.min(o.u0, rect.u1)), u1 = Math.max(rect.u0, Math.min(o.u1, rect.u1));
    const z0 = Math.max(rect.z0, Math.min(o.z0, rect.z1)), z1 = Math.max(rect.z0, Math.min(o.z1, rect.z1));
    if (u1 - u0 <= 1 || z1 - z0 <= 1) continue;        // 사각형 밖이거나 높이가 없는 개구부는 무시
    // u 구간이 앞 개구부에 완전히 잠긴 개구부는 건너뛰고, 걸친 개구부는 겹치는 앞부분을 잘라 쓴다.
    // (자르지 않으면 이 개구부의 sill·lintel 조각이 앞 개구부의 구멍을 다시 막는다.)
    if (u1 <= u + 1) continue;
    const a0 = Math.max(u0, u), a1 = u1;
    if (a0 > u + 1) out.push({ u0: u, u1: a0, z0: rect.z0, z1: rect.z1 });
    if (z0 > rect.z0 + 1) out.push({ u0: a0, u1: a1, z0: rect.z0, z1: z0 });   // 창 밑
    if (z1 < rect.z1 - 1) out.push({ u0: a0, u1: a1, z0: z1, z1: rect.z1 });   // 문·창 위
    u = Math.max(u, a1);
  }
  if (rect.u1 - u > 1) out.push({ u0: u, u1: rect.u1, z0: rect.z0, z1: rect.z1 });
  return out;
}

// 개구부를 뺀 벽 조각(개구부 1개 = 최대 4조각). start/end로 벽 접합 연장분을 넘긴다.
// 벽 한 면 전체(높이 0~wall.height)를 사각형으로 보고 자르는 것과 같다.
export function wallPieces(wall, openings, { start = 0, end = null } = {}) {
  const L = end ?? dist(wall.a, wall.b);
  return clipRectByOpenings({ u0: start, u1: L, z0: 0, z1: wall.height }, openings);
}
