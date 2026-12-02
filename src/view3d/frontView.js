// '벽 앞에서 보기'(2026-12-02 · 클립 스튜디오 오브젝트 런처의 카메라 각도 프리셋 — 정면·옆을 보고). 벽걸이를 고르고 누르면 카메라가 그 벽을
// 똑바로 마주 보는 자리로 옮겨 간다. 높이·좌우 자리는 벽을 정면에서 볼 때 가장 쉽게 맞는다. 방향은 기구 정면이 아니라 **벽 법선**이다:
// 워터릴처럼 90° 돌린 기구도 벽 기준으로 본다. 살짝 위(10°)에서 내려다보고, 기구 둘레(옆 기구 · 바닥)까지 담는다.
import { wallAxis } from '../geom/items.js';
import { wallPose } from '../geom/wallSwing.js';

export const FRONT_ELEV = 10;      // 도
export const FRONT_SPAN = 3000;    // 화면 세로에 적어도 이만큼(mm) — 기구가 크면 그 네 배(2026-12-02 화면 확인: 2 m는 옆 기구·바닥이 안 보였다)
export const FRONT_FLY_MS = 350;

// three m 좌표 { target, position }.
export function wallFrontView(wall, item, { fov = 50 } = {}) {
  const { n } = wallAxis(wall), s = item.side >= 0 ? 1 : -1, ps = wallPose(item), [W, , H] = item.size;
  const span = Math.max(FRONT_SPAN, 4 * Math.max(W, H));
  const d = span / 2 / Math.tan((fov * Math.PI) / 360) / 1000, el = (FRONT_ELEV * Math.PI) / 180;
  const target = [ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000];
  return { target, position: [target[0] + n[0] * s * d * Math.cos(el), target[1] + d * Math.sin(el), target[2] + n[1] * s * d * Math.cos(el)] };
}

// 카메라를 부드럽게 옮긴다(감속 3차). 사용자가 그 사이 궤도를 돌리면(controls 'start') 거기서 멈춘다. 멈추는 함수를 돌려준다.
export function flyCamera({ controls, getCamera, requestRender = () => {}, ms = FRONT_FLY_MS }, { target, position }) {
  const cam = getCamera?.();
  if (!cam || !controls?.target) return () => {};
  const t0 = controls.target.clone(), p0 = cam.position.clone(), t1 = t0.clone().set(...target), p1 = p0.clone().set(...position);
  let raf = 0, done = false, start = null;
  const stop = () => { done = true; if (raf) globalThis.cancelAnimationFrame?.(raf); raf = 0; controls.removeEventListener?.('start', stop); };
  const step = now => {
    if (done) return;
    start ??= now;
    const k = ms > 0 ? Math.min(1, (now - start) / ms) : 1, e = 1 - (1 - k) ** 3;
    controls.target.lerpVectors(t0, t1, e);
    cam.position.lerpVectors(p0, p1, e);
    controls.update?.();
    requestRender();
    if (k < 1) raf = globalThis.requestAnimationFrame(step); else stop();
  };
  controls.addEventListener?.('start', stop);
  if (ms > 0 && globalThis.requestAnimationFrame) raf = globalThis.requestAnimationFrame(step); else step(0);
  return stop;
}
