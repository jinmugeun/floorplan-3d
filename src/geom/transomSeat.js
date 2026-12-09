// 퇴식구 상부 유리창이 앉을 자리(2026-12-09 · 사용자 스크린샷 115641 — 퇴식구·배식구는 벽 없이 스텐바 둘 + 커버 붙은 퇴식대로만 꾸미는 일이 많다).
// 사용자 결정: 한 제품이 알아서 — 놓을 때와 끌어 옮길 때 같은 규칙이다(state/placement · view2d/tools/itemDrag · view3d/bodyDrag).
//  1. 스텐바 · 기둥 · 벽 끝 두 개 사이(커서가 마주 보는 면 사이 · 그 띠 가까이) → 그 틈을 꽉 채운 바닥 제품(너비 20 m까지 · 깊이 · 방향 자동 · 높이 transomHeight).
//  2. 벽 위 → 창처럼 벽 속(kind 'window' · 벽에 구멍 · 3D 틀 깊이 = 벽 두께). 구획선(가상 벽)은 아니다.
//  3. 둘 다 아니면 → 그 자리에 선 바닥 제품(벽 필요 없음 · 다른 아이템 · 벽면에 맞춤 snapItemPos).
// Ctrl(noSnap)이면 맞추지 않고 그 자리. 아이템의 모양은 필드로 가린다(벽 속 = kind window · attach wall · wallId / 홀로 섬 = kind product · attach floor).
// 순수 함수다(스토어 · DOM 없음). 좌표 mm · 회전 규약은 geom/items.js.
import { BAR_ID, TRANSOM } from './finish.js';
import { TRENCH_MAX_LEN } from './trench.js';
import { nearestWallPlacement, snapItemPos, WALL_ATTACH_DIST, RAD, DEG } from './items.js';
import { doorFaces } from './autoDoor.js';
import { dot, add, mul, perp } from './vec.js';

// 틈 너비 범위(20 m = 트렌치와 같은 상한 — 벽과 벽 사이 긴 구간도 한 제품) · 커서가 기둥 띠에서 BAND 안 · 깊이(두 기둥이 마주 보는 띠) 범위
// — DEPTH_MAX는 방의 마주 보는 두 벽(옆면끼리)이나 대각선 짝을 거른다.
export const GAP = Object.freeze({ MIN: 300, MAX: TRENCH_MAX_LEN, BAND: 400, DEPTH_MIN: 50, DEPTH_MAX: 600 });
const AXIS_COS = Math.cos(RAD(0.5));   // 기둥 축과 같은 방향만(0.5° 안)
export const isPost = it => !!it && !it.hidden && (it.productId === BAR_ID || it.kind === 'column');

// 아이템 사각형이 방향 v(단위 벡터)로 차지하는 반 길이 · v가 아이템 축과 나란한가
const axes = it => { const c = Math.cos(RAD(it.rot)), s = Math.sin(RAD(it.rot)); return [[c, s], [-s, c]]; };
const half = (it, v) => { const [x, y] = axes(it); return (Math.abs(dot(x, v)) * it.size[0] + Math.abs(dot(y, v)) * it.size[1]) / 2; };
const along = (it, v) => Math.abs(dot(axes(it)[0], v)) >= AXIS_COS;
const square = (it, v) => axes(it).some(a => Math.abs(dot(a, v)) >= AXIS_COS);
const top = it => (Number(it.z) || 0) + it.size[2];
// 벽 = 제 길이 방향으로만 기둥(끝면 — 퇴식구가 벽 줄을 끊고 뚫린 곳) · 옆면은 아니다(방 건너편 벽과 잇지 않게). 구획선은 아니다.
const wallPost = w => {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
  return w.virtual || len < 1 ? null : { id: w.id, wall: true, pos: [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], rot: DEG(Math.atan2(dy, dx)), size: [len, w.thickness, w.height ?? 0], z: 0 };
};
const fold = deg => (((Math.round(deg * 1e4) / 1e4) % 180) + 180) % 180;   // 앞뒤 · 좌우가 같은 모양이라 180°로 접는다

// 커서 p가 든 두 기둥(스텐바 · 기둥 · 벽 끝) 사이 틈(가장 좁은 것) — { a, b, u, gap, depth, center, rot(0 이상 180 미만), top } 또는 null.
// 방향은 기둥 자신의 축이다(2026-12-09 사용자 스크린샷 135706: 두 기둥 가운데를 이은 선을 따르면 조금 어긋난 짝 사이에서 유리창이 삐뚤게 섰다).
// 방향마다 커서 앞뒤로 가장 가까운 기둥을 하나씩 고른다(커서가 그 기둥의 옆 띠 안에 있는 것만) · 커서가 기둥 몸통 위면 그 방향은 아니다.
// 깊이와 가운데 줄은 두 기둥이 마주 보는 띠(옆 방향 겹침)다.
export function postGap(items, p, walls = []) {
  const posts = [...(items ?? []).filter(isPost), ...(walls ?? []).map(wallPost).filter(Boolean)];
  const dirs = new Set();
  for (const q of posts) { dirs.add(fold(q.rot)); if (!q.wall) dirs.add(fold(q.rot + 90)); }
  let best = null;
  for (const a of dirs) {
    const v = [Math.cos(RAD(a)), Math.sin(RAD(a))], n = perp(v), sp = dot(p, v), op = dot(p, n);
    let L = null, R = null, over = false;
    for (const q of posts) {
      if (q.wall ? !along(q, v) : !square(q, v)) continue;
      const c = dot(q.pos, v), hv = half(q, v), o = dot(q.pos, n), hn = half(q, n);
      if (Math.abs(op - o) > hn + GAP.BAND) continue;
      const side = { q, o0: o - hn, o1: o + hn };
      if (c + hv <= sp) { if (!L || c + hv > L.s) L = { ...side, s: c + hv }; }
      else if (c - hv >= sp) { if (!R || c - hv < R.s) R = { ...side, s: c - hv }; }
      else if (Math.abs(op - o) <= hn) { over = true; break; }   // 커서가 이 기둥(벽) 몸통 위 — 옆을 지나는 벽은 막지 않는다
    }
    if (over || !L || !R) continue;
    const gap = R.s - L.s, lo = Math.max(L.o0, R.o0), hi = Math.min(L.o1, R.o1), depth = hi - lo;
    if (gap < GAP.MIN || gap > GAP.MAX || depth < GAP.DEPTH_MIN || depth > GAP.DEPTH_MAX || op < lo - GAP.BAND || op > hi + GAP.BAND) continue;
    if (best && gap >= best.gap) continue;
    best = { a: L.q, b: R.q, u: v, gap, depth, center: add(mul(v, L.s + gap / 2), mul(n, (lo + hi) / 2)), rot: a, top: Math.min(top(L.q), top(R.q)) };
  }
  return best;
}

// 스텐바 사이에 맞춘 높이(사용자 결정 2026-12-09): 아래 2100 · 위 = 스텐바 윗면 · 그러면 MIN_H보다 낮아지는 스텐바(2400 미만)는 높이 600으로 윗면만 맞춘다
export function transomHeight(postTop) {
  const { SILL, H, MIN_H } = TRANSOM;
  return postTop - SILL >= MIN_H ? { z: SILL, h: postTop - SILL } : { z: Math.max(0, postTop - H), h: H };
}

const FREE = { kind: 'product', attach: 'floor', wallId: null, t: 0, side: 1 };
// 앉힌 아이템 · 안내선 · 벽 속이면 벽면까지 거리(faces) · 모양(mode: 'posts' | 'wall' | 'free')
export function seatTransom(floor, item, p, { pos = p, noSnap = false } = {}) {
  const walls = floor?.walls ?? [], items = (floor?.items ?? []).filter(i => i.id !== item.id && !i.hidden);
  if (!noSnap) {
    const g = postGap(items, p, walls);
    if (g) {
      const { z, h } = transomHeight(g.top), faceAt = k => add(g.center, mul(g.u, k * g.gap / 2));
      const seated = { ...item, ...FREE, pos: g.center, rot: g.rot, z, size: [Math.floor(g.gap), Math.round(g.depth), Math.round(h)] };
      const [f0, f1] = [faceAt(-1), faceAt(1)], r = Math.round(g.rot);
      const guides = r === 0 ? [f0[0], f1[0]].sort((x, y) => x - y).map(x => ({ type: 'v', x: Math.round(x * 10) / 10 }))
        : r === 90 ? [f0[1], f1[1]].sort((x, y) => x - y).map(y => ({ type: 'h', y: Math.round(y * 10) / 10 })) : [];
      return { item: seated, guides, mode: 'posts' };
    }
    const hit = nearestWallPlacement(walls.filter(w => !w.virtual), p, item.size, WALL_ATTACH_DIST, { embed: true });
    if (hit) {
      const seated = { ...item, kind: 'window', attach: 'wall', pos: hit.pos, rot: hit.rot, wallId: hit.wallId, t: hit.t, side: hit.side };
      return { item: seated, guides: [], faces: doorFaces(seated, walls), mode: 'wall' };
    }
  }
  const free = { ...item, ...FREE, pos: [...pos] };
  if (noSnap) return { item: free, guides: [], mode: 'free' };
  const s = snapItemPos(free, { walls, items });
  return { item: { ...free, pos: s.pos }, guides: s.guides, mode: 'free' };
}
