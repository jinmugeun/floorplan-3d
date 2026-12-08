// 철문 · 방충망문의 움직임(2026-12-08 · steelDoor3d.js의 경첩 묶음): 장면을 다시 짓지 않고 각도만 돌린다(자동문 doorMotion.slideLeaf와 같은 규칙).
//  - 철문 짝 'steelLeaf' → 자식 'steelSwing'이 뒤로 −θ(거울 묶음 안이라 왼쪽 짝도 같은 값)
//  - 방충망 'netPair' → 'netOuter'가 앞으로 φ · 그 안의 'netInner'가 −2φ(접이문: 안쪽 짝 끝이 벽 줄을 따라 문틀 쪽으로 온다)
import { leafAngle, netAngle } from '../geom/steelDoor.js';
import { SLIDE_MS, ease } from './doorMotion.js';

const RAD = d => (d * Math.PI) / 180;
const kids = (obj, name) => obj?.children?.filter(c => c.name === name) ?? [];
export const steelPose = door => ({ leaf: leafAngle(door), net: netAngle(door) });

export function poseSteel(obj, pose) {
  for (const l of kids(obj, 'steelLeaf')) for (const s of kids(l, 'steelSwing')) s.rotation.y = -RAD(pose.leaf);
  for (const n of kids(obj, 'netPair')) for (const o of kids(n, 'netOuter')) {
    o.rotation.y = RAD(pose.net);
    for (const i of kids(o, 'netInner')) i.rotation.y = -2 * RAD(pose.net);
  }
  obj.userData.pose = { ...pose };
}

// [철문 열기] · [방충망 열기]를 눌렀을 때 지금 각도에서 새 각도까지 SLIDE_MS 동안 돌린다(움직이는 중에 다시 누르면 지금 자리에서 이어 간다).
export function swingSteel(obj, item, { requestRender = () => {}, raf = globalThis.requestAnimationFrame, now = () => performance.now() } = {}) {
  const from = obj?.userData?.pose;
  if (!from) return false;
  const to = steelPose(item.door), t0 = now(), run = (obj.userData.run ?? 0) + 1;
  obj.userData.run = run;
  const step = () => {
    if (obj.userData.run !== run) return;
    const k = raf ? Math.min(1, (now() - t0) / SLIDE_MS) : 1, e = ease(k);
    poseSteel(obj, { leaf: from.leaf + (to.leaf - from.leaf) * e, net: from.net + (to.net - from.net) * e });
    requestRender();
    if (k < 1) raf(step);
  };
  step();
  return true;
}
