// 벽걸이 기구 돌리기(2026-12-02 · 사용자 "워터릴 기준축을 통해서 각도 조절이 가능하게" + "다른 벽걸이 기구도 같이 돌릴 수 있게").
// 축은 벽 설치 자리(뒷면 가운데가 벽면에 닿는 점)를 지나는 세로축이다(사용자 선택). 돌린 각도 swing(정수 도 · ±90)은 아이템 필드이고,
// pos·rot은 지금처럼 (wallId, t, side, size, swing)의 결과다 — 벽 다시 앉히기 경로는 모두 seatOpts(item)을 placeOnWall에 넘긴다.
// 문·창·개구부(isEmbed)는 벽 속에 박히므로 돌리지 않는다.
import { wallAxis, isEmbed, normDeg, DEG } from './items.js';
import { add, mul, sub } from './vec.js';

export const SWING_MAX = 90;
export const canSwing = it => !!it && it.attach === 'wall' && typeof it.wallId === 'string' && it.wallId !== '' && !isEmbed(it);
// 정수 도 · ±90에서 자른다 · 숫자가 아니면 0(−0은 0으로 — 저장값 비교가 흔들리지 않게).
export const clampSwing = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-SWING_MAX, Math.min(SWING_MAX, n)) || 0 : 0; };
export const swingOf = it => (canSwing(it) ? clampSwing(it.swing ?? 0) : 0);
export const seatOpts = it => ({ embed: isEmbed(it), swing: swingOf(it) });
// 돌리기 전(swing 0) 아이템 각도 — placeOnWall의 side 규칙과 같다.
export const wallBaseRot = (wall, side) => { const { rot } = wallAxis(wall); return side >= 0 ? rot : normDeg(rot + 180); };
export const foldDeg = d => { const n = normDeg(d); return n > 180 ? n - 360 : n; };
export const swingFromRot = (baseRot, rot) => clampSwing(foldDeg(rot - baseRot));
// 설치 자리 M(월드 mm): 벽 중심선 위 t 자리에서 side 쪽 벽면까지.
export function wallMount(wall, t, side) {
  const { dir, n, len } = wallAxis(wall), s = side >= 0 ? 1 : -1;
  return add(add(wall.a, mul(dir, Math.max(0, Math.min(1, t)) * len)), mul(n, (s * wall.thickness) / 2));
}
// 돌린 벽걸이의 설치 자리를 pos·rot·size·swing에서 되짚는다(벽을 몰라도 된다) — 벽 찾기(nearestWallPlacement)의 기준점.
// 돌리면 가운데가 벽면에서 (W/2)|sin θ| + (D/2)cos θ까지 떨어져 벽 찾기 거리(300)를 넘을 수 있다(복사·밀기가 벽에서 떨어졌다).
// 안 돌렸으면 pos 그대로다(옛 동작).
export function seatPoint(item) {
  const sw = swingOf(item);
  if (!sw) return item.pos;
  const r = (item.rot * Math.PI) / 180, b = ((item.rot - sw) * Math.PI) / 180, k = (item.size[0] / 2) * Math.abs(Math.sin((sw * Math.PI) / 180));
  return [item.pos[0] + Math.sin(r) * item.size[1] / 2 + Math.sin(b) * k, item.pos[1] - Math.cos(r) * item.size[1] / 2 - Math.cos(b) * k];
}
// 끄는 동안 각도를 이어 붙인다: 시작 swing + 누적 회전(자르기 전 값). 매번 절대 각도를 (−180, 180]으로 접어 자르면
// 끝값(90) 너머로 더 끌 때 반대 끝(−90)으로 튀었다(검토 2026-12-02). 한 번에 180° 넘게 움직이지 않는다고 본다(포인터 이동 한 번).
export function swingTracker(startSwing, startDeg) {
  let last = startDeg, cum = 0;
  return deg => { cum += foldDeg(deg - last); last = deg; return startSwing + cum; };
}
// 2D 회전 손잡이: 잡은 자리에서 설치 자리를 중심으로 움직인 각도만큼 돈다(잡자마자 튀지 않는다 — 손잡이는 기구 가운데 앞쪽이라
// 설치 자리에서 잰 절대 각도가 지금 각도와 다르다 · 검토 2026-12-02). snapDeg = 0이면 정수 도. 설치 자리 바로 위는 그대로.
export function swingDragger(wall, item, startP) {
  const m = wallMount(wall, item.t, item.side), ang = p => DEG(Math.atan2(p[1] - m[1], p[0] - m[0]));
  const track = swingTracker(swingOf(item), ang(startP));
  let now = swingOf(item);
  return (p, snapDeg = 15) => {
    const v = sub(p, m);
    if (!v[0] && !v[1]) return now;
    const raw = track(ang(p));
    return (now = clampSwing(snapDeg ? Math.round(raw / snapDeg) * snapDeg : raw));
  };
}
