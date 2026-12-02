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
export const seatPoint = item => (swingOf(item) ? mountOf(item) : item.pos);
// 설치 자리(placeOnWall의 M)를 pos·rot·size·swing에서 되짚는다 — swing 0이어도(가운데 − 정면 × D/2).
export function mountOf(item) {
  const sw = swingOf(item), r = (item.rot * Math.PI) / 180, b = ((item.rot - sw) * Math.PI) / 180, k = (item.size[0] / 2) * Math.abs(Math.sin((sw * Math.PI) / 180));
  return [item.pos[0] + Math.sin(r) * item.size[1] / 2 + Math.sin(b) * k, item.pos[1] - Math.cos(r) * item.size[1] / 2 - Math.cos(b) * k];
}

// 위아래 숙이기(tilt · + = 앞이 바닥 쪽) · 옆으로 눕히기(roll) — 2026-12-02 사용자 "y축으로는 각도가 안 바뀌는 것 같은데" → 그림으로 물어 "둘 다".
// 축은 둘 다 벽 설치 자리(숙이기 = 벽을 따라 가는 가로축 · 눕히기 = 정면 축)다. 숙이기는 ±85(±90에서 좌우·눕히기 각도가 엉킨다 — 짐벌).
// **3D 표현만이다**: pos·rot은 (벽 · t · side · 크기 · swing)의 결과 그대로라 2D 도면·치수·DXF는 흔들리지 않는다(items3d가 wallPose로 세운다).
export const TILT_MAX = 85, ROLL_MAX = 90;
const clampTo = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) || 0 : 0; };
export const clampTilt = v => clampTo(v, TILT_MAX);
export const clampRoll = v => clampTo(v, ROLL_MAX);
export const tiltOf = it => (canSwing(it) ? clampTilt(it.tilt ?? 0) : 0);
export const rollOf = it => (canSwing(it) ? clampRoll(it.roll ?? 0) : 0);
// normalizeItem이 부른다: 벽걸이 각도 셋을 정수·범위로 맞추고, 0 · 벽 없음 · 문·창이면 필드를 지운다(저장 형식 — 없으면 0).
export function normWallAngles(out) {
  for (const [k, of] of [['swing', swingOf], ['tilt', tiltOf], ['roll', rollOf]]) if (k in out) { const v = of(out); if (v) out[k] = v; else delete out[k]; }
  return out;
}
// three 축(X = 너비 · Y = 위 · Z = 정면)의 YXZ 회전(items3d의 rotation.set(tilt, −rot, roll, 'YXZ')와 같다) — v에 R = Ry·Rx·Rz.
function rotYXZ(a, b, c) {
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return ([x, y, z]) => {
    const x1 = x * cc - y * sc, y1 = x * sc + y * cc;           // Rz
    const y2 = y1 * cb - z * sb, z2 = y1 * sb + z * cb;         // Rx
    return [x1 * ca + z2 * sa, y2, -x1 * sa + z2 * ca];         // Ry
  };
}
// 3D 자세: 가운데(앱 mm [x, y] · 높이 h) · 맨 윗점 높이(top — 주황 점·이름표 자리)와 숙이기·눕히기. 기울이지 않았으면 pos · z + H/2 · z + H 그대로(옛 모습 — 부동소수까지).
// 기울이면 설치 자리 M을 축으로 돌리고, 벽 속으로 들어간 꼭짓점만큼 벽면 바깥으로 띄운다(placeOnWall의 swing과 같은 규칙).
export function wallPose(item) {
  const tilt = tiltOf(item), roll = rollOf(item), h = item.z + item.size[2] / 2;
  if (!tilt && !roll) return { pos: item.pos, h, top: item.z + item.size[2], tilt: 0, roll: 0 };
  const [W, D, H] = item.size, m = mountOf(item), b = ((item.rot - swingOf(item)) * Math.PI) / 180, u = [-Math.sin(b), Math.cos(b)];
  const R = rotYXZ(-(item.rot * Math.PI) / 180, (tilt * Math.PI) / 180, (roll * Math.PI) / 180);
  let low = 0, up = -Infinity;
  for (const x of [-W / 2, W / 2]) for (const y of [-H / 2, H / 2]) for (const z of [0, D]) { const v = R([x, y, z]); low = Math.min(low, v[0] * u[0] + v[2] * u[1]); up = Math.max(up, v[1]); }
  const c = R([0, 0, D / 2]);
  return { pos: [m[0] - u[0] * low + c[0], m[1] - u[1] * low + c[2]], h: h + c[1], top: h + up, tilt, roll };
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
