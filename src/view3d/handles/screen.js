// 손잡이 셋(이동 · 돌리기 · 크기)이 함께 쓰는 화면 셈(2026-12-02 다섯째 판).
// 손잡이는 화면에서 늘 같은 크기(px)로 두고, 잡기도 화면 거리(px)로 고른다 — three TransformControls는 잡는 폭이 보이는 것보다 훨씬 넓어서
// (±45 px쯤) 기구 몸체와 겹친 손잡이를 모두 가로챘다.
import * as THREE from 'three';

// 화면에서 px 픽셀이 되는 월드 길이(mm) — 원근은 거리 · 화각, 직교는 절두체 높이로.
export function screenRadius(camera, at, viewH, px) {
  if (!camera || !viewH) return 0;
  const span = camera.isOrthographicCamera ? (camera.top - camera.bottom) / (camera.zoom || 1) : 2 * camera.position.distanceTo(at) * Math.tan(((camera.fov ?? 50) * Math.PI) / 360);
  return ((px * span) / viewH) * 1000;
}

// 점 [x, y]에서 화면 꺾은선(pts = [[x, y]…])까지의 거리와 그 자리(토막 번호 + 토막 안 비율). closed면 끝과 처음을 잇는다.
export function polyDist([x, y], pts, closed = false) {
  let best = { d: Infinity, at: 0 };
  if (pts.length === 1) return { d: Math.hypot(x - pts[0][0], y - pts[0][1]), at: 0 };
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0, d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < best.d) best = { d, at: i + t };
  }
  return best;
}

export function createScreen({ renderer, getCamera }) {
  const el = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const rect = () => el.getBoundingClientRect();
  const setRay = (x, y) => { const r = rect(); ndc.set(((x - r.left) / (r.width || 1)) * 2 - 1, -((y - r.top) / (r.height || 1)) * 2 + 1); ray.setFromCamera(ndc, getCamera()); return ray; };
  const toScreen = p => { const v = p.clone().project(getCamera()), r = rect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
  // 시선(점 → 카메라) 단위 벡터
  const toEye = p => { const cam = getCamera(); return cam.isOrthographicCamera ? cam.getWorldDirection(new THREE.Vector3()).negate() : cam.position.clone().sub(p).normalize(); };
  // 점 at에서 화면 1 px의 길이(m)
  const pxAt = at => screenRadius(getCamera(), at, rect().height, 1) / 1000;
  // 축(origin + u · axis) 위의 자리 u(m): 포인터를 화면에 비친 축 위로 내린 발에서 쏜 광선이 축과 가장 가까운 점.
  // 포인터가 축에서 옆으로 벗어나도 흔들리지 않고, 원근에서도 손잡이가 커서를 그대로 따라온다. 축이 시선과 나란하면 null.
  function alongAxis(origin, axis, x, y) {
    const a = toScreen(origin), b = toScreen(origin.clone().addScaledVector(axis, pxAt(origin) * 40)), d = [b[0] - a[0], b[1] - a[1]], L = d[0] * d[0] + d[1] * d[1];
    if (L < 4) return null;
    const t = ((x - a[0]) * d[0] + (y - a[1]) * d[1]) / L, r = setRay(a[0] + t * d[0], a[1] + t * d[1]).ray;
    const w = r.origin.clone().sub(origin), B = r.direction.dot(axis), den = 1 - B * B;
    return den < 1e-6 ? null : (axis.dot(w) - B * r.direction.dot(w)) / den;
  }
  return { el, rect, setRay, toScreen, toEye, pxAt, alongAxis, camera: getCamera };
}
