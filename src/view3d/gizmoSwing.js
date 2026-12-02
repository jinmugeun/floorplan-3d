// 벽걸이 기구의 3D 기즈모(2026-12-02 · 사용자 "워터릴 기준축을 통해서 각도 조절 · 높이조절도 · 3D 안에서 자리배치가 너무 까다로움").
// pick3d.js의 좁은 조각: 벽걸이에는 위아래 화살표만 붙는다(벽에서 떼지 않는다 — 벽을 따라 밀기는 주황 점·몸체 끌기). 이동/회전 모드와 상관없다.
// 돌리기(좌우·숙이기·눕히기)는 기구 옆 도구 막대(wallToolbar.js)가 맡는다 — 처음에는 설치 자리에 고리(좌우 → 고리 셋)를 붙였지만
// 사용자 "회전하는게 너무 불편하고 어려워 · 버벅거리는 경우도 너무 많음 · 다른 업체도 이렇게 만들었나?"(2026-12-02) → 아키스케치처럼 눌러서 돌리기로 바꿨다.
// Ctrl을 누르는 동안 회전 눈금을 끈다(2D 회전 손잡이 · 아키스케치와 같은 규칙) — 바닥 기구의 고리에 쓴다.
import { normDeg } from '../geom/items.js';
import { wallPose } from '../geom/wallSwing.js';

export const WALL_AXES = Object.freeze({ showX: false, showY: true, showZ: false });

// 오브젝트의 수평 방향(rot, 도). object.rotation.y는 Euler XYZ라 |각| > 90°에서 (π, 180−θ, π)로 뒤집혀 읽힌다 —
// 쿼터니언으로 로컬 +Z가 가리키는 쪽을 직접 잰다(rotation.y = −rot 규약: items3d · previewItemMesh와 같다).
export function yawDeg(object) {
  const q = object.quaternion;
  return normDeg(-(Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 180) / Math.PI);
}

// 프록시 자리(three m): 기구 가운데(기울였으면 3D 가운데) — 높이는 z + H/2(liftPatch가 그 높이로 z를 되읽는다).
export function wallProxyPose(item) {
  const p = wallPose(item).pos;
  return { position: [p[0] / 1000, (item.z + item.size[2] / 2) / 1000, p[1] / 1000], rotationY: -(item.rot * Math.PI) / 180 };
}
// 벽걸이에 기즈모를 맞춘다: 늘 이동 모드 · 위아래 화살표만 · 세계 공간(늘 세로). 바닥 기구로 돌아가면 pick3d가 고른 모드로 되돌린다.
export function placeWallGizmo(gizmo, proxy, item) {
  gizmo.setMode?.('translate');
  Object.assign(gizmo, WALL_AXES);
  gizmo.setSpace?.('world');
  const ps = wallProxyPose(item);
  proxy.position.set(...ps.position);
  proxy.rotation.set(0, ps.rotationY, 0);
}

// Ctrl을 누르는 동안 회전 눈금을 끈다. 창이 흐려지면(Alt+Tab 등 keyup을 못 받는다) 되돌린다. 해제 함수를 돌려준다.
export function bindFreeRotate(gizmo, snapRad) {
  const on = ev => { if (ev.key === 'Control') gizmo.setRotationSnap(null); };
  const off = ev => { if (!ev || ev.type === 'blur' || ev.key === 'Control') gizmo.setRotationSnap(snapRad); };
  window.addEventListener('keydown', on); window.addEventListener('keyup', off); window.addEventListener('blur', off);
  return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', off); window.removeEventListener('blur', off); gizmo.setRotationSnap(snapRad); };
}
