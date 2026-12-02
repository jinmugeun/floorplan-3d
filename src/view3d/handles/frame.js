// 고른 기구의 틀(three m): 가운데 · 회전 · 로컬 축(x 너비 · y 높이 · z 깊이) · 반쪽 크기. 벽걸이면 벽을 따라 가는 방향과 벽 바깥 방향도.
// 회전은 items3d · previewItemMesh와 같은 rotation.set(tilt, −rot, roll, 'YXZ')다(바닥 기구는 tilt = roll = 0).
import * as THREE from 'three';
import { RAD, wallAxis } from '../../geom/items.js';
import { wallPose } from '../../geom/wallSwing.js';

export const HANDLE_COLORS = { x: '#e5484d', y: '#22a55a', z: '#2f7ff0', hot: '#f59e0b', box: '#8b5cf6', all: '#f5a524' };   // 좌우 빨강 · 위아래 초록 · 앞뒤 파랑 · 잡으면 주황 · 테두리는 2D 선택 색(빨강은 충돌이다)

export function itemFrame(item, wall = null) {
  const ps = wallPose(item), rot = new THREE.Euler(RAD(ps.tilt), -RAD(item.rot), RAD(ps.roll), 'YXZ'), q = new THREE.Quaternion().setFromEuler(rot);
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => new THREE.Vector3(...v).applyQuaternion(q)), { dir, n } = wall ? wallAxis(wall) : {};
  return {
    center: new THREE.Vector3(ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000), rot, q, axes,
    half: [item.size[0] / 2000, item.size[2] / 2000, item.size[1] / 2000],
    along: wall ? new THREE.Vector3(dir[0], 0, dir[1]) : null,
    out: wall ? new THREE.Vector3(n[0], 0, n[1]).multiplyScalar(item.side >= 0 ? 1 : -1) : null,
  };
}
// 돌아간 상자가 가운데에서 dir 쪽으로 뻗는 길이(m).
export const extentAlong = (fr, dir) => fr.axes.reduce((s, a, i) => s + Math.abs(a.dot(dir)) * fr.half[i], 0);
// 로컬 점(반쪽 크기의 비율 [−1, 1]³ — 너비 · 높이 · 깊이)의 월드 자리.
export const localPoint = (fr, k) => fr.axes.reduce((p, a, i) => p.addScaledVector(a, k[i] * fr.half[i]), fr.center.clone());
// 화면에서 손잡이가 놓일 거리(m): 기구 밖 gap px, 적어도 min px · 많아야 max px. 축이 카메라 쪽으로 누우면(화면에서 짧아짐) 그만큼 늘려 화면 거리를 지킨다.
export const placeDist = (ext, s, sin, { gap, min, max }) => Math.max((min * s) / sin, Math.min(ext + (gap * s) / sin, (max * s) / sin));
export const FLAT_SIN = 0.25;   // 축과 시선의 sin이 이보다 작으면(거의 카메라를 향하면) 손잡이를 숨긴다 — 끌어도 화면에서 움직이지 않는다
export const sinTo = (dir, eye) => Math.sqrt(Math.max(0, 1 - dir.dot(eye) ** 2));
