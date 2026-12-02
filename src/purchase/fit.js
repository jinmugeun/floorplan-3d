// 짝지은 기구의 크기·회전 맞추기(2026-11-09 · 계획 20 최종 리뷰 · 2026-11-27 엑셀 규격 — tools/products/sinsang-remap.mjs에서 앱으로 옮겼다: 도구와 앱이 한 구현).
// 왜: 템플릿의 모델 44대 가운데 20대가 축 하나로 2배 넘게 늘어나 보였다. 까닭 둘 — ① DXF 가져오기가 블록 안에서 돌려 그린 기구를 rot 0 · 너비·깊이
// 바뀐 크기로 넣었다('세정대 2조 1500-750' → [750, 1500] rot 0) ② 높이는 DXF에 없어 고른 엑셀 제품 높이가 남았다.
// 앱 정면 규약: 제품 정면 = 아이템 로컬 +y(3D +Z — itemAssets.js 규약 · items3d rotation.y = −rot · 2D ctx.rotate(rot) · geom placeOnWall
// "로컬 −y가 뒷면") → 평면(y = 남쪽 · 화면 아래)에서 rot 0은 정면이 +y, rot 90은 −x(roomTemplates "0 = 북쪽 벽에 등"). flipV는 로컬 깊이를 뒤집어 정면도 뒤집힌다.
// SWAP_MARGIN 0.1 → 0.05(2026-11-27): 엑셀 규격으로 깊이를 늘리자 취반기 두 대(그림 600×570 · 규격 572×800 · 차 0.096)가 앞뒤로 230 겹쳤다 —
// 가운데 570 간격이라 너비 축으로 나란히 선 것이다. 신상중 짝 가운데 0.05~0.1에 드는 것은 이 두 대뿐이다.
import { placeOnWall, isEmbed, normDeg, RAD } from '../geom/items.js';
import { SKIP_KINDS } from './match.js';
import { seatOpts } from '../geom/wallSwing.js';   // 벽걸이 돌린 각도도 함께 다시 앉힌다(2026-12-02)

export const SWAP_MARGIN = 0.05, FACE_MM = 1500;
export const frontDir = (rot, flipV = false) => { const s = flipV ? -1 : 1; return [-Math.sin(RAD(rot)) * s, Math.cos(RAD(rot)) * s]; };
const planGap = (a, b) => Math.abs(Math.log(a[0] / b[0])) + Math.abs(Math.log(a[1] / b[1]));   // 정렬하지 않은 축별 Σ|ln|(너비↔너비 · 깊이↔깊이)
export const goodSize = s => Array.isArray(s) && s.length >= 3 && s.slice(0, 3).every(v => Number.isFinite(v) && v > 0);
// 점 p에서 방향 u(단위)로 처음 만나는 벽 면까지의 거리(mm · 가상 벽 빼고 · 없으면 Infinity). 벽 중심선과의 교차 거리에서 두께 반을 비스듬함만큼 뺀다.
export function wallRay(walls, p, u) {
  let best = Infinity;
  for (const w of walls) {
    if (w.virtual) continue;
    const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.a[0] - p[0], qy = w.a[1] - p[1], t = (qx * ey - qy * ex) / den, s = (qx * u[1] - qy * u[0]) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t - w.thickness / 2 / (Math.abs(den) / Math.hypot(ex, ey)));
  }
  return best;
}
// 정면이 가까운 벽을 등지는 회전: rot과 rot + 180 가운데 뒤쪽(깊이 축 −정면) 벽이 더 가까운 것. "가까운 벽"은 깊이 축 위에서 잰다 — 짧은 끝(너비 축)
// 쪽 벽은 앞뒤를 가르지 못한다. 둘 다 아이템 면에서 FACE_MM 밖이면(섬 기구) null. 같으면 rot 그대로(다시 돌려도 뒤집지 않는다).
function awayFromWall(walls, it, rot, depth) {
  const f = frontDir(rot, it.flipV), ahead = wallRay(walls, it.pos, f) - depth / 2, behind = wallRay(walls, it.pos, [-f[0], -f[1]]) - depth / 2;
  if (Math.min(ahead, behind) > FACE_MM) return null;
  return ahead < behind ? normDeg(rot + 180) : rot;
}
const signedAbs = r => Math.abs(normDeg(r) > 180 ? normDeg(r) - 360 : normDeg(r));
// 점 p에서 방향 u로 처음 만나는 볼록 다각형(기구 바닥 네모) 변까지의 거리(없으면 Infinity · p가 안이면 나가는 변).
function polyRay(P, p, u) {
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = a[0] - p[0], qy = a[1] - p[1], t = (qx * ey - qy * ex) / den, s = (qx * u[1] - qy * u[0]) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t);
  }
  return best;
}
// 섬 기구를 돌려 되돌릴 때(2026-11-27) 두 회전 a·b 가운데 앞이 더 트인 쪽(벽·이웃 기구 네모까지 · OPEN_MARGIN 넘게 차이 날 때만 · 아니면 null).
// 신상중 취반기 두 대: 뒤(−x)는 그리들 줄 등판까지 384 · 앞(+x)은 배식대까지 통로 1.6 m — '회전 값이 0에 가까운 쪽'은 등판을 보았다.
export const OPEN_MARGIN = 100;
function moreOpen(walls, others, it, a, b, depth) {
  const free = r => { const f = frontDir(r, it.flipV); return Math.min(wallRay(walls, it.pos, f), ...others.map(P => polyRay(P, it.pos, f))) - depth / 2; };
  const fa = free(a), fb = free(b);
  return Math.abs(fa - fb) > OPEN_MARGIN && Number.isFinite(Math.min(fa, fb)) ? (fa > fb ? a : b) : null;
}

// 아이템 하나를 목표 크기 want(엑셀 규격 [w, d, h] — 짝이면 그 구입목록 행 · 아니면 제품 크기)에 맞춘다(제자리 · 바꿨으면 참).
// 문·창·개구부·기둥·천장 부착·크기 모르는 것은 건드리지 않는다. 이름·dxfBlock·z는 그대로.
// 2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로 제품사이즈를 만들어야 한다": 너비·깊이·높이 모두 엑셀 규격이다 — 11-09의 "평면 발자국 그대로"를 바꾼다.
// 도면 그림 바깥 크기는 문 여는 호·급배수 기호까지 잡히거나(보냉고 깊이 850 → 1279) 도면이 다른 크기 제품으로 그려져(세정대 1500 · 산 것 900) 규격과 다르다.
//  · 바닥 기구: 먼저 방향 — 너비·깊이를 [d, w]로 바꾼 쪽이 축별 Σ|ln|로 SWAP_MARGIN 넘게 맞으면 바꾸고 rot ± 90 — 부호는 정면이 가까운 벽을
//    등지는 쪽, 벽이 FACE_MM 안에 없으면 앞이 더 트인 쪽(이웃 기구 네모 others까지 · moreOpen), 그래도 못 가르면 회전 값이 0에 가까운 쪽(같으면
//    rot + 90). 바꾸지 않으면 정면이 벽을 보고 있을 때만 180° 돌린다(섬 기구는 그대로 — 11-09에 보신 방향).
//    시작 발자국 = drawn(짝 표에 적은 도면 몸체 — 급배수·전기 기호를 뺀 것 · 같은 회전)이 있으면 그것, 없으면 지금 발자국.
//    그다음 크기 = want, 자리 = 뒷면이 벽에 붙어 있으면(뒤 벽 면까지 −ANCHOR_IN ~ ANCHOR_MM · 도면이 벽에 조금 묻힌 것도) 뒷면 자리를 지키고(문 여는 선처럼 앞에 붙은 선이 빠지면
//    앞쪽이 물러난다 · 규격이 더 깊으면 앞으로 나온다) 아니면(떨어져 섰거나 벽이 기구를 지나간다 — 앞뒤양문 보냉고) 가운데 자리를 지킨다 · 너비는
//    가운데 그대로. 다시 돌리면 크기가 같아 되바꾸지 않고 정면은 이미 벽을 등지며 깊이 차가 0이라 자리도 그대로(멱등 · drawn은 매번 같은 시작).
//  · 벽 부착 기구: 방향은 벽이 정한다(뒷면이 벽 — placeOnWall · reattach가 rot·pos를 다시 만든다) → 돌리지 않고 너비·깊이·높이를 want로 해
//    벽 위 자리 t 그대로 placeOnWall로 다시 앉힌다(pos는 (wallId, t)의 결과 — 앱 불변식). 벽을 못 찾으면 높이만.
export const ANCHOR_MM = 150, ANCHOR_IN = 50;
export function fitItem(it, p, walls = [], { want = p?.size, others = [], drawn = null } = {}) {
  if (SKIP_KINDS.has(it.kind) || it.attach === 'ceiling' || !goodSize(want) || !goodSize(it.size)) return false;
  const before = JSON.stringify([it.size, it.rot, it.pos]);
  let size = [...it.size];
  if (drawn && it.attach !== 'wall') { it.pos = [...drawn.pos]; size[0] = drawn.size[0]; size[1] = drawn.size[1]; }
  if (it.attach === 'wall') {
    const w = it.wallId && walls.find(x => x.id === it.wallId);
    if (w) {
      size = want.slice(0, 3);
      const r = placeOnWall(w, it.t, it.side, size, seatOpts(it));
      it.pos = [Math.round(r.pos[0]), Math.round(r.pos[1])]; it.rot = r.rot;
    } else size[2] = want[2];
  } else {
    const rot = it.rot ?? 0;
    if (planGap(size, want) - planGap([size[1], size[0]], want) > SWAP_MARGIN) {
      [size[0], size[1]] = [size[1], size[0]];
      const a = normDeg(rot + 90), b = normDeg(rot - 90);
      it.rot = awayFromWall(walls, it, a, size[1]) ?? moreOpen(walls, others, it, a, b, size[1]) ?? (signedAbs(b) < signedAbs(a) ? b : a);
    } else it.rot = awayFromWall(walls, it, rot, size[1]) ?? rot;
    const f = frontDir(it.rot, it.flipV), behind = wallRay(walls, it.pos, [-f[0], -f[1]]) - size[1] / 2;
    if (behind >= -ANCHOR_IN && behind <= ANCHOR_MM) {
      const k = (want[1] - size[1]) / 2;                         // 뒷면 = pos − f·d/2 그대로 → 새 가운데 = pos + f·(d새 − d옛)/2
      if (k) it.pos = [Math.round(it.pos[0] + f[0] * k) || 0, Math.round(it.pos[1] + f[1] * k) || 0];   // || 0: −0 없이
    }
    size = want.slice(0, 3);
  }
  it.size = size;
  return JSON.stringify([it.size, it.rot, it.pos]) !== before;
}
