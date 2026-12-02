// 손잡이 재료(2026-12-02 다섯째 판): 깊이를 보지 않는 단색 — 기구·벽·이름표 위에 늘 보인다. 손잡이 뿌리(isHandleRoot)는 겹침(④ — normalBatch.isOverlay)으로 그려
// 윤곽선이 지나가지 않고 이름표보다 위다. 모양은 한 번만 짓고 자리·방향·크기(변환)만 바꾼다.
import * as THREE from 'three';

export const ORDER = 999;
export const mat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
export const lmat = (color, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
export const put = (o, name, order = ORDER) => { o.name = name; o.renderOrder = order; o.frustumCulled = false; return o; };
export const lines = pts => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
export const YAX = new THREE.Vector3(0, 1, 0);

// 편집용 표시(userData.editOnly)를 잠시 숨기고 숨긴 것을 돌려준다 — 렌더샷이 찍는 동안만(view3d.renderImage).
export function hideEditOnly(scene) {
  const off = [];
  scene?.traverse?.(o => { if (o.userData?.editOnly && o.visible) { o.visible = false; off.push(o); } });
  return off;
}
