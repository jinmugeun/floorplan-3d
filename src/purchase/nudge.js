// 밀기(2026-11-27 · 엑셀 규격 — tools/products/sinsang-remap.mjs에서 앱으로 옮겼다: 도구와 앱이 한 구현).
// 규격이 도면 그림보다 커진 바닥 기구가 벽·이웃(바닥 기구·기둥)과 새로 겹치면 겹친 깊이가 가장 작은 가까운 자리로 민다(1 mm 걸음).
// 겹친 깊이 = 겹친 다각형을 미는 기구의 로컬 두 축에 비춘 길이 가운데 짧은 것(빠져나오려면 움직일 거리). 고르는 차례 = COLLIDE_TOL 넘는 깊이의 합 →
// 그런 이웃 수(남는 겹침을 양쪽에 나눠 둘 다 붉게 하지 않게) → 맞춘 자리에서 가까운 쪽. 넓이로 재면 겹친 길이를 줄이려 다른 축으로 미끄러진다
// (취반기 두 대의 2 mm를 줄이려 한 대를 깊이 쪽으로 100 밀었다). COLLIDE_TOL = 앱 충돌 판정(geom/collide.js obbOverlap tol 1 mm)과 같다 — 취반기
// 두 대(도면 570 간격 · 규격 너비 572)는 2 mm 겹쳐 앱이 붉은 충돌 상자를 띄웠다 → 1 mm 민다. 미는 범위 = 커진 축마다 새 발자국이 옛 발자국을 덮는 범위(옛 가운데 ± 커진 만큼의
// 반) — 도면이 비워 둔 자리를 벗어나 멀리 가지 않는다 · 줄었거나 같은 축은 맞춘 자리(뒷면 맞춤) 그대로. 전부터(도면에서) 겹쳐 있던 이웃·벽은 셈하지
// 않는다(도면 아래 기구 등). 벽 부착·천장·문·창·개구부는 밀지도 막지도 않는다. 다시 돌리면 커진 것이 없어 0(멱등).
// 신상중(2026-11-27): 민 것 둘 — 22 세미기 600 → 756(벽·세정대에서 떨어짐) · 53 고정식 작업대 1200 → 1500(선반과 튀김 운반차 사이가 1465뿐이라
// 선반과 겹친 채 남는다 — 사람이 옮길 자리) · 취반기 1 mm.
import { RAD, itemCorners } from '../geom/items.js';
import { goodSize } from './fit.js';

const NUDGE_EPS = 1, COLLIDE_TOL = 1;   // mm² · mm
const polyArea = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
const ccw = P => (polyArea(P) < 0 ? [...P].reverse() : P);
// 볼록 다각형 둘이 겹친 넓이(mm²).
export const overlapArea = (P, Q) => { const X = overlapPoly(P, Q); return X.length >= 3 ? Math.abs(polyArea(X)) : 0; };
// 볼록 다각형 둘이 겹친 다각형(Sutherland–Hodgman 자르기 · 없으면 점 3개 미만).
function overlapPoly(P, Q) {
  let out = ccw(P); const C = ccw(Q);
  for (let i = 0; i < C.length && out.length; i++) {
    const a = C[i], b = C[(i + 1) % C.length], inp = out, side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
  }
  return out;
}
// 겹친 깊이(mm): 겹친 다각형을 축 ex·ey에 비춘 길이 가운데 짧은 것 · 넓이가 NUDGE_EPS 이하면 0.
function overlapDepth(P, Q, ex, ey) {
  const X = overlapPoly(P, Q);
  if (X.length < 3 || Math.abs(polyArea(X)) <= NUDGE_EPS) return 0;
  const len = e => { const t = X.map(p => p[0] * e[0] + p[1] * e[1]); return Math.max(...t) - Math.min(...t); };
  return Math.min(len(ex), len(ey));
}
const wallPoly = w => {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w.thickness / 2, ny = dx / L * w.thickness / 2;
  return [[w.a[0] + nx, w.a[1] + ny], [w.b[0] + nx, w.b[1] + ny], [w.b[0] - nx, w.b[1] - ny], [w.a[0] - nx, w.a[1] - ny]];
};
const boxOf = P => [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
const boxHit = (a, b, m = 0) => a[0] - m < b[2] && b[0] - m < a[2] && a[1] - m < b[3] && b[1] - m < a[3];
const isSolid = it => it.attach !== 'wall' && it.attach !== 'ceiling' && !['door', 'window', 'opening'].includes(it.kind) && goodSize(it.size);
// 이웃 기구 바닥 네모(fitItem others · 앞이 트인 쪽 재기): 바닥 기구·기둥 가운데 이 기구와 지금 겹치지 않는 것(도면 아래 기구 등은 뺀다).
export function neighbors(items, it) {
  const me = itemCorners(it);
  return items.filter(x => x !== it && isSolid(x)).map(itemCorners).filter(P => overlapArea(me, P) <= NUDGE_EPS);
}
// orig = 아이템 → 맞추기 전 { pos, size, rot }(applyPairs가 만든다). 돌려줌 = 민 기구 수.
export function nudgeGrown(items, walls, orig) {
  const solid = items.filter(isSolid);
  const wallPs = walls.filter(w => !w.virtual).map(wallPoly);
  let n = 0;
  for (const it of solid) {
    const o = orig.get(it); if (!o || it.kind === 'column') continue;
    const r = RAD(it.rot ?? 0), ex = [Math.cos(r), Math.sin(r)], ey = [-Math.sin(r), Math.cos(r)];   // 로컬 x·y 축(itemCorners와 같은 회전)
    const oc = itemCorners(o), half = e => Math.max(...oc.map(p => Math.abs((p[0] - o.pos[0]) * e[0] + (p[1] - o.pos[1]) * e[1])));
    const gw = it.size[0] - 2 * half(ex), gd = it.size[1] - 2 * half(ey);
    if (gw <= 0.5 && gd <= 0.5) continue;
    const reach = Math.max(gw, gd, 0), me = boxOf(itemCorners(it)), oc0 = oc;
    const others = solid.filter(x => x !== it && boxHit(me, boxOf(itemCorners(x)), reach) && overlapArea(oc0, itemCorners(orig.get(x) ?? x)) <= NUDGE_EPS).map(itemCorners);
    const obst = [...others, ...wallPs.filter(P => boxHit(me, boxOf(P), reach) && overlapArea(oc0, P) <= NUDGE_EPS)];
    const at = (u, v) => [o.pos[0] + u * ex[0] + v * ey[0], o.pos[1] + u * ex[1] + v * ey[1]];
    const cost = (u, v) => {   // [COLLIDE_TOL 넘는 깊이 합, 그런 이웃 수]
      const C = itemCorners({ ...it, pos: at(u, v) }), ds = obst.map(P => overlapDepth(C, P, ex, ey) - COLLIDE_TOL).filter(x => x > 1e-6);
      return [ds.reduce((s, x) => s + x, 0), ds.length];
    };
    const d = [it.pos[0] - o.pos[0], it.pos[1] - o.pos[1]], u0 = d[0] * ex[0] + d[1] * ex[1], v0 = d[0] * ey[0] + d[1] * ey[1];
    const c0 = cost(u0, v0);
    if (c0[0] <= 0) continue;
    // 범위 끝은 1e-6 여유(돌린 기구는 cos·sin 부동소수로 커진 만큼이 1.9999…가 돼 ±1이 0으로 잘렸다 — 취반기 rot 270)
    const span = (g, c) => (g > 0.5 ? [Math.ceil(-g / 2 - 1e-6), Math.floor(g / 2 + 1e-6)] : [c, c]), [ua, ub] = span(gw, u0), [va, vb] = span(gd, v0);
    let best = [...c0, 0, u0, v0];
    for (let u = ua; u <= ub; u += gw > 0.5 ? 1 : Infinity) for (let v = va; v <= vb; v += gd > 0.5 ? 1 : Infinity) {
      const [a, b] = cost(u, v), dist = Math.hypot(u - u0, v - v0);
      if (a < best[0] - 1e-6 || (a <= best[0] + 1e-6 && (b < best[1] - 1e-6 || (b <= best[1] + 1e-6 && dist < best[2])))) best = [a, b, dist, u, v];
    }
    const p = at(best[3], best[4]).map(x => Math.round(x) || 0);
    if (p[0] !== it.pos[0] || p[1] !== it.pos[1]) { it.pos = p; n++; }
  }
  return n;
}
