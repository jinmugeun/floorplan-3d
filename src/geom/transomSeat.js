// 퇴식구 상부 유리창이 앉을 자리(2026-12-09 · 사용자 스크린샷 115641 — 퇴식구·배식구는 벽 없이 스텐바 둘 + 커버 붙은 퇴식대로만 꾸미는 일이 많다).
// 사용자 결정: 한 제품이 알아서 — 놓을 때와 끌어 옮길 때 같은 규칙이다(state/placement · view2d/tools/itemDrag · view3d/bodyDrag).
//  1. 스텐바 · 기둥 두 개 사이(커서가 마주 보는 면 사이 · 두 기둥 중심선 가까이) → 그 틈을 꽉 채운 바닥 제품(너비 · 깊이 · 방향 자동 · 높이 transomHeight).
//  2. 벽 위 → 창처럼 벽 속(kind 'window' · 벽에 구멍 · 3D 틀 깊이 = 벽 두께). 구획선(가상 벽)은 아니다.
//  3. 둘 다 아니면 → 그 자리에 선 바닥 제품(벽 필요 없음 · 다른 아이템 · 벽면에 맞춤 snapItemPos).
// Ctrl(noSnap)이면 맞추지 않고 그 자리. 아이템의 모양은 필드로 가린다(벽 속 = kind window · attach wall · wallId / 홀로 섬 = kind product · attach floor).
// 순수 함수다(스토어 · DOM 없음). 좌표 mm · 회전 규약은 geom/items.js.
import { BAR_ID, TRANSOM } from './finish.js';
import { nearestWallPlacement, snapItemPos, WALL_ATTACH_DIST, RAD, DEG } from './items.js';
import { doorFaces } from './autoDoor.js';
import { sub, dot, dist, add, mul, perp } from './vec.js';

export const GAP = Object.freeze({ MIN: 300, MAX: 6000, BAND: 400 });   // 틈 너비 범위 · 커서가 중심선에서 (깊이/2 + BAND) 안
const AXIS_COS = Math.cos(RAD(5));   // 두 기둥이 이은 선과 같은 축으로 서 있어야 한다(대각선으로 잇지 않는다)
export const isPost = it => !!it && !it.hidden && (it.productId === BAR_ID || it.kind === 'column');

// 아이템 사각형이 방향 v(단위 벡터)로 차지하는 반 길이 · v가 아이템 축과 나란한가
const axes = it => { const c = Math.cos(RAD(it.rot)), s = Math.sin(RAD(it.rot)); return [[c, s], [-s, c]]; };
const half = (it, v) => { const [x, y] = axes(it); return (Math.abs(dot(x, v)) * it.size[0] + Math.abs(dot(y, v)) * it.size[1]) / 2; };
const square = (it, v) => axes(it).some(a => Math.abs(dot(a, v)) >= AXIS_COS);
const top = it => (Number(it.z) || 0) + it.size[2];

// 커서 p가 든 두 기둥 사이 틈(가장 좁은 것) — { a, b, u(a→b 단위), gap, depth, center, rot(0 이상 180 미만), top } 또는 null
export function postGap(items, p) {
  const posts = (items ?? []).filter(isPost);
  let best = null;
  for (let i = 0; i < posts.length; i++) for (let j = i + 1; j < posts.length; j++) {
    const a = posts[i], b = posts[j], L = dist(a.pos, b.pos);
    if (L < 1) continue;
    const u = mul(sub(b.pos, a.pos), 1 / L), n = perp(u);
    if (!square(a, u) || !square(b, u)) continue;
    const fa = half(a, u), fb = half(b, u), gap = L - fa - fb;
    if (gap < GAP.MIN || gap > GAP.MAX || (best && gap >= best.gap)) continue;
    const q = sub(p, a.pos), s = dot(q, u), depth = Math.min(half(a, n), half(b, n)) * 2;
    if (s <= fa || s >= L - fb || Math.abs(dot(q, n)) > depth / 2 + GAP.BAND) continue;
    const rot = (((Math.round(DEG(Math.atan2(u[1], u[0])) * 1e4) / 1e4) % 180) + 180) % 180;   // 앞뒤 · 좌우가 같은 모양이라 180°로 접는다
    best = { a, b, u, gap, depth, center: add(a.pos, mul(u, fa + gap / 2)), rot, top: Math.min(top(a), top(b)) };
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
    const g = postGap(items, p);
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
