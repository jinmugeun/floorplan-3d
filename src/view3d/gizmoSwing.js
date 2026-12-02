// 벽걸이 기구의 3D 기즈모(2026-12-02 · 사용자 "워터릴 기준축을 통해서 각도 조절 · 높이조절도 · 3D 안에서 자리배치가 너무 까다로움").
// pick3d.js(266줄)의 좁은 조각: 벽걸이는 이동 모드에서 위아래 화살표만(벽에서 떼지 않는다 — 벽을 따라 밀기는 주황 점·몸체 끌기),
// 회전 모드에서 벽 설치 자리(geom/wallSwing.wallMount)에 세로축 고리다. 돌린 각도는 ±90에서 멈춘다.
// Ctrl을 누르는 동안 회전 눈금을 끈다(2D 회전 손잡이 · 아키스케치와 같은 규칙) — 바닥 기구의 고리에도 같다.
import { normDeg } from '../geom/items.js';
import { wallMount, wallBaseRot, swingFromRot, clampSwing } from '../geom/wallSwing.js';
import { swingSeat } from '../state/wallSwingOps.js';

export const WALL_AXES = Object.freeze({ showX: false, showY: true, showZ: false });

// 오브젝트의 수평 방향(rot, 도). object.rotation.y는 Euler XYZ라 |각| > 90°에서 (π, 180−θ, π)로 뒤집혀 읽힌다 —
// 쿼터니언으로 로컬 +Z가 가리키는 쪽을 직접 잰다(rotation.y = −rot 규약: items3d · previewItemMesh와 같다).
export function yawDeg(object) {
  const q = object.quaternion;
  return normDeg(-(Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180) / Math.PI);
}

// 프록시 자리(three m · y = 기구 가운데 높이). 이동 = 기구 가운데, 회전 = 벽 설치 자리.
export function wallProxyPose(item, wall, mode) {
  const p = mode === 'rotate' ? wallMount(wall, item.t, item.side) : item.pos;
  return { position: [p[0] / 1000, (item.z + item.size[2] / 2) / 1000, p[1] / 1000], rotationY: -(item.rot * Math.PI) / 180 };
}

// 회전 드래그의 미리보기 패치: 프록시 방향 → swing → 벽에 다시 앉힌 pos·rot. 높이는 그대로.
// track(geom/wallSwing.swingTracker)을 주면 드래그 시작부터 이어 붙인 각도를 쓴다 — 고리는 시작 기준으로 끝없이 돌아서
// 절대 각도를 접어 자르면 +90 너머로 더 끌 때 −90으로 뒤집혔다(검토 2026-12-02). 없으면 절대 각도(한 번 읽기).
export function swingPatch(object, item, wall, track = null) {
  const sw = track ? clampSwing(track(yawDeg(object))) : swingFromRot(wallBaseRot(wall, item.side), yawDeg(object));
  return { ...swingSeat(wall, item, sw), z: item.z };
}

// Ctrl을 누르는 동안 회전 눈금을 끈다. 창이 흐려지면(Alt+Tab 등 keyup을 못 받는다) 되돌린다. 해제 함수를 돌려준다.
export function bindFreeRotate(gizmo, snapRad) {
  const on = ev => { if (ev.key === 'Control') gizmo.setRotationSnap(null); };
  const off = ev => { if (!ev || ev.type === 'blur' || ev.key === 'Control') gizmo.setRotationSnap(snapRad); };
  window.addEventListener('keydown', on); window.addEventListener('keyup', off); window.addEventListener('blur', off);
  return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', off); window.removeEventListener('blur', off); gizmo.setRotationSnap(snapRad); };
}
