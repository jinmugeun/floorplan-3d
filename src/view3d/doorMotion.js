// 자동문 문짝의 움직임(2026-12-03): 문짝 묶음(autoDoor3d의 'doorLeaf')의 로컬 x만 옮긴다 — 장면을 다시 짓지 않아 큰 도면에서도 미끄러지듯 열린다.
//  - slideLeaf: [열기]·[닫기]를 눌렀을 때 새 자리까지 SLIDE_MS 동안 민다(그사이 장면을 다시 지었으면 새 문짝이 이미 그 자리라 멈춘다).
//  - createDoorSensor: 1인칭으로 걸을 때 가까이 가면 저절로 열리고 멀어지면 저장된 상태로 돌아간다. 화면만 바꾸고 프로젝트에는 쓰지 않는다.
import { isAutoDoor, doorLayout } from '../geom/autoDoor.js';

export const SLIDE_MS = 700, SENSOR_MM = 1800;
export const leafX = it => (doorLayout(it.size[0], it.door.way).travel * it.door.open) / 100000;   // m
export const leafOf = obj => obj?.children?.find(c => c.name === 'doorLeaf') ?? null;
const ease = k => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);

export function slideLeaf(obj, item, { requestRender = () => {}, raf = globalThis.requestAnimationFrame, now = () => performance.now() } = {}) {
  const leaf = leafOf(obj), to = leafX(item);
  if (!leaf) return false;
  const from = leaf.position.x, t0 = now(), run = (leaf.userData.run ?? 0) + 1;
  leaf.userData.run = run;   // 움직이는 중에 다시 누르면 앞의 움직임은 멈추고 지금 자리에서 이어 간다
  const step = () => {
    if (leaf.userData.run !== run) return;
    const k = raf ? Math.min(1, (now() - t0) / SLIDE_MS) : 1;
    leaf.position.x = from + (to - from) * ease(k);
    requestRender();
    if (k < 1) raf(step);
  };
  step();
  return true;
}

// getItems = 활성 층 아이템, meshOf(id) = 그 아이템의 3D 오브젝트. step은 1인칭 프레임마다 부른다(eye = 눈 자리 mm [x, y]).
export function createDoorSensor({ getItems, meshOf }) {
  let last = 0;
  return {
    step(t, eye) {
      const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t;
      for (const it of getItems()) {
        const leaf = isAutoDoor(it) ? leafOf(meshOf(it.id)) : null;
        if (!leaf) continue;
        const near = Math.hypot(eye[0] - it.pos[0], eye[1] - it.pos[1]) < SENSOR_MM + it.size[0] / 2, full = doorLayout(it.size[0], it.door.way).travel / 1000;
        const to = near ? full : leafX(it), d = to - leaf.position.x, max = (full * dt * 1000) / SLIDE_MS;
        leaf.position.x += Math.abs(d) <= max ? d : Math.sign(d) * max;
      }
    },
    // 1인칭을 나가면 문짝을 저장된 자리로.
    reset() { last = 0; for (const it of getItems()) { const leaf = isAutoDoor(it) ? leafOf(meshOf(it.id)) : null; if (leaf) leaf.position.x = leafX(it); } },
  };
}
