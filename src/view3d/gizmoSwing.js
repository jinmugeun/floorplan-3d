// 벽걸이 기구의 3D 기즈모(2026-12-02 · 사용자 "워터릴 기준축을 통해서 각도 조절 · 높이조절도 · 3D 안에서 자리배치가 너무 까다로움").
// pick3d.js(266줄)의 좁은 조각: 벽걸이는 이동 모드에서 위아래 화살표만(벽에서 떼지 않는다 — 벽을 따라 밀기는 주황 점·몸체 끌기),
// 회전 모드에서 벽 설치 자리(geom/wallSwing.wallMount)에 세로축 고리다. 돌린 각도는 ±90에서 멈춘다.
// Ctrl을 누르는 동안 회전 눈금을 끈다(2D 회전 손잡이 · 아키스케치와 같은 규칙) — 바닥 기구의 고리에도 같다.
import { normDeg } from '../geom/items.js';
import { wallMount, wallBaseRot, swingFromRot, clampSwing, swingOf, swingTracker, wallPose, tiltOf, rollOf, clampTilt, clampRoll } from '../geom/wallSwing.js';
import { swingSeat } from '../state/wallSwingOps.js';

export const WALL_AXES = Object.freeze({ showX: false, showY: true, showZ: false });
// 회전 모드는 고리 셋(2026-12-02 · 사용자 "y축으로는 각도가 안 바뀌는 것 같은데" → 숙이기·눕히기도): 초록 = 좌우(세로축) · 빨강 = 숙이기(벽을 따라 가는 축) ·
// 파랑 = 눕히기(정면 축). 기즈모를 기구의 지금 자세(로컬 공간)에 맞춘다. 화면 방향 고리(E)·구 손잡이(XYZE)는 trimRotateHandles가 뺀다.
export const WALL_ROT_AXES = Object.freeze({ showX: true, showY: true, showZ: true });
const D2R = Math.PI / 180;

// 오브젝트의 수평 방향(rot, 도). object.rotation.y는 Euler XYZ라 |각| > 90°에서 (π, 180−θ, π)로 뒤집혀 읽힌다 —
// 쿼터니언으로 로컬 +Z가 가리키는 쪽을 직접 잰다(rotation.y = −rot 규약: items3d · previewItemMesh와 같다).
export function yawDeg(object) {
  const q = object.quaternion;
  return normDeg(-(Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180) / Math.PI);
}

// 프록시 자리(three m). 이동 = 기구 가운데(기울였으면 3D 가운데 — 높이는 z + H/2: liftPatch가 그 높이로 z를 되읽는다), 회전 = 벽 설치 자리.
export function wallProxyPose(item, wall, mode) {
  const p = mode === 'rotate' ? wallMount(wall, item.t, item.side) : wallPose(item).pos;
  return { position: [p[0] / 1000, (item.z + item.size[2] / 2) / 1000, p[1] / 1000], rotationY: -item.rot * D2R, tilt: tiltOf(item), roll: rollOf(item) };
}
// 오브젝트 자세 = 좌우(rot) · 숙이기 · 눕히기(items3d와 같은 YXZ).
export const setWallRotation = (o, { rot, tilt = 0, roll = 0 }) => o.rotation.set(tilt * D2R, -rot * D2R, roll * D2R, 'YXZ');
// 벽걸이에 기즈모를 맞춘다: 이동 = 위아래 화살표(세계 공간 — 늘 세로) · 회전 = 고리 셋(로컬 공간 — 기구 자세에 맞춘 축).
export function placeWallGizmo(gizmo, proxy, item, wall, mode) {
  Object.assign(gizmo, mode === 'rotate' ? WALL_ROT_AXES : WALL_AXES);
  gizmo.setSpace?.(mode === 'rotate' ? 'local' : 'world');
  const ps = wallProxyPose(item, wall, mode);
  proxy.position.set(...ps.position);
  setWallRotation(proxy, { rot: item.rot, tilt: ps.tilt, roll: ps.roll });
}
// 세 축을 다 켜면 three가 화면 방향 고리(E)와 구 손잡이(XYZE)도 띄운다 — 벽걸이가 마음대로 돌지 않게 뺀다(바닥 기구는 세로축 하나만 켜서 원래 안 보였다).
export function trimRotateHandles(gizmo) {
  const g = gizmo?._gizmo; let n = 0;
  for (const grp of [g?.gizmo?.rotate, g?.picker?.rotate]) for (const o of [...(grp?.children ?? [])]) if (o.name === 'E' || o.name === 'XYZE') { grp.remove(o); o.geometry?.dispose?.(); n += 1; }
  return n;
}
// 고리 드래그의 이어 붙이기(좌우 · 눕히기는 ±180에서 접힌다 — 숙이기는 YXZ 분해가 ±90 안이라 필요 없다).
export const wallTracks = item => ({ yaw: swingTracker(swingOf(item), item.rot), roll: swingTracker(rollOf(item), rollOf(item)) });

// 회전 드래그의 미리보기 패치: 프록시 방향 → swing → 벽에 다시 앉힌 pos·rot. 높이는 그대로.
// track(geom/wallSwing.swingTracker)을 주면 드래그 시작부터 이어 붙인 각도를 쓴다 — 고리는 시작 기준으로 끝없이 돌아서
// 절대 각도를 접어 자르면 +90 너머로 더 끌 때 −90으로 뒤집혔다(검토 2026-12-02). 없으면 절대 각도(한 번 읽기).
// 프록시 쿼터니언을 YXZ로 나눠 좌우(rot) · 숙이기 · 눕히기를 읽는다(어느 고리를 끌었든 보이는 자세 그대로). 숙이기 ±85 · 눕히기 ±90.
export function swingPatch(object, item, wall, track = null) {
  const e = object.rotation.clone().setFromQuaternion(object.quaternion, 'YXZ'), rot = normDeg(-e.y / D2R), rl = e.z / D2R;
  const sw = track ? clampSwing((track.yaw ?? track)(rot)) : swingFromRot(wallBaseRot(wall, item.side), rot);
  return { ...swingSeat(wall, item, sw), tilt: clampTilt(e.x / D2R), roll: clampRoll(track?.roll ? track.roll(rl) : rl), z: item.z };
}

// Ctrl을 누르는 동안 회전 눈금을 끈다. 창이 흐려지면(Alt+Tab 등 keyup을 못 받는다) 되돌린다. 해제 함수를 돌려준다.
export function bindFreeRotate(gizmo, snapRad) {
  const on = ev => { if (ev.key === 'Control') gizmo.setRotationSnap(null); };
  const off = ev => { if (!ev || ev.type === 'blur' || ev.key === 'Control') gizmo.setRotationSnap(snapRad); };
  window.addEventListener('keydown', on); window.addEventListener('keyup', off); window.addEventListener('blur', off);
  return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', off); window.removeEventListener('blur', off); gizmo.setRotationSnap(snapRad); };
}
