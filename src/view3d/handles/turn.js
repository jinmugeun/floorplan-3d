// 돌리기 손잡이(2026-12-02 넷째 판의 고리 셋 → 다섯째 판에서 '돌리기'를 골랐을 때만 보인다).
//  - 잡기: 화면에서 고리 선까지의 거리(px)로 고른다. 납작하게 보이는 고리도 같은 폭으로 잡힌다.
//  - 돌기: 포인터가 고리 가운데 둘레를 돈 **각도**만큼 그대로 돈다(끈 거리가 아니다). 고리가 거의 옆에서(납작하게) 보이면 면 위 각도가
//    몇 px에 크게 튀므로, 고리의 앞쪽 면을 손으로 미는 것처럼 잰다(반지름만큼 밀면 1라디안). 잡을 때 정하고 끄는 동안 바꾸지 않는다.
//  - 고리 가운데는 끄는 동안 고정한다(벽걸이는 벽 설치 자리를 축으로 돌아 가운데가 움직인다 — 따라가면 각도가 되먹임된다).
//  - 바닥·천장 기구는 수평 고리 하나(rot)만이다.
import * as THREE from 'three';
import { swingTracker } from '../../geom/wallSwing.js';
import { swingSeat } from '../../state/wallSwingOps.js';
import { RING_KEYS, RING_SNAP, RING_SNAP_SHIFT, RING_PX, RING_MAX, FIELD_SIGN, FIELD_OF, ringFrame, itemRadius, fieldValue, buildRings, placeRings, setDial, ringPoints, ringPoint } from './rings.js';

export const RING_PICK = 11;
const FACING = 0.3;                  // 고리 축과 시선의 |cos|이 이보다 크면 면 위 각도로 잰다(아니면 밀기)
const DEG = r => (r * 180) / Math.PI;
const LABEL = { swing: '좌우로 돌리기', tilt: '앞뒤로 숙이기', roll: '옆으로 눕히기' };

export function createTurnTool({ screen }) {
  const group = buildRings();
  let keys = RING_KEYS;
  // 고리 면 위의 각도(틀 로컬, 도) — 면과 나란하면 null.
  function planeAngle(ev, d) {
    const h = screen.setRay(ev.clientX, ev.clientY).ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(d.axis, d.center), new THREE.Vector3());
    if (!h) return null;
    const v = h.sub(d.center).applyQuaternion(d.qi);
    return DEG(Math.atan2(v.y, v.x));
  }
  // 옆에서 보이는 고리 밀기: 앞쪽 점이 오른손으로 1라디안 돌 때 화면에서 움직이는 px 벡터. 뒤쪽을 잡았고 앞뒤가 눈에 구별되면 반대로.
  function pushVector(center, axis, eye, R, grabbed) {
    const near = eye.clone().addScaledVector(axis, -axis.dot(eye)).normalize(), tan = axis.clone().cross(near), c = screen.toScreen(center), q = screen.toScreen(center.clone().addScaledVector(tan, R));
    const v = [q[0] - c[0], q[1] - c[1]], back = grabbed.clone().sub(center).dot(near) < 0 && Math.hypot(...v) * Math.abs(axis.dot(eye)) > RING_PICK;
    return back ? [-v[0], -v[1]] : v;
  }
  return {
    group, name: 'turn',
    place({ item, wall, s, plan }) {
      keys = wall && !plan ? RING_KEYS : ['swing'];   // 위에서 보면 숙이기·눕히기는 보이지 않는다
      placeRings(group, ringFrame(item), Math.min(Math.max(itemRadius(item) / 1000, RING_PX * s), RING_MAX * screen.rect().height * s), keys);
    },
    handles: () => keys.map(key => ({ key, pts: ringPoints(group, key), closed: true, r: RING_PICK, label: `${LABEL[key]} — 끌어서` })),
    hot(key) { for (const k of RING_KEYS) group.userData.rings[k].hot.visible = k === key; },
    active(key, on) {
      for (const k of RING_KEYS) group.userData.rings[k].thin.visible = !on || k === key;   // 잡은 고리만 남긴다(클립 스튜디오)
      group.getObjectByName('ringDial').visible = on;
    },
    begin(key, ev, { item, wall }, at) {
      const f = group.userData.frame, axis = f.axes[key].clone(), center = f.center.clone(), eye = screen.toEye(center), field = wall ? key : key === 'swing' ? 'rot' : key;
      const from = (at / 96) * 360, d = { key, field, item, wall, axis, center, qi: f.q[key].clone().invert(), from, px: [ev.clientX, ev.clientY], start: FIELD_OF[field](item) };
      d.push = Math.abs(axis.dot(eye)) > FACING ? null : pushVector(center, axis, eye, group.userData.R, ringPoint(group, key, from));
      d.track = swingTracker(0, planeAngle(ev, d) ?? from);
      return d;
    },
    update(d, ev) {
      const a = d.push ? 0 : planeAngle(ev, d);
      if (a === null) return null;
      const u = d.push, delta = u ? DEG(((ev.clientX - d.px[0]) * u[0] + (ev.clientY - d.px[1]) * u[1]) / (u[0] * u[0] + u[1] * u[1])) : d.track(a), snap = ev.ctrlKey ? 0 : ev.shiftKey ? RING_SNAP_SHIFT : RING_SNAP;
      const v = fieldValue(d.field, d.start, delta, snap);
      // 칠한 부채꼴 = 기구가 실제로 돈 만큼(눈금·끝값). 한 바퀴 도는 rot은 접히기 전의 값으로 칠한다.
      const turned = d.field === 'rot' ? (snap ? Math.round((d.start - delta) / snap) * snap : Math.round(d.start - delta)) - d.start : v - d.start;
      setDial(group, d.key, d.from, turned * FIELD_SIGN[d.field]);
      return { patch: d.field === 'swing' ? swingSeat(d.wall, d.item, v) : { [d.field]: v }, info: { turn: d.field, value: v }, still: true };
    },
  };
}
