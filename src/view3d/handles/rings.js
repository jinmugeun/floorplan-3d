// 돌리기 고리의 모양과 셈(2026-12-02 넷째 판 → 다섯째 판에서 handles/로). 사용자가 클립 스튜디오 루트 매니퓰레이터 그림 둘을 보여 주며
// "이런 식으로 더 디테일하면서도 사용자가 편하게"(tips.clip-studio.com/ko-kr/articles/5814).
//  - 고리마다 색이 다르다. 잡은 고리만 주황으로 바뀌고 잘게 눈금 친 각도기가 나온다. 돌린 부분은 부채꼴로 칠하고 그 눈금은 분홍이다. 가운데에서 점선이 이어진다.
// 우리 필드와 색: 좌우 = 세로축(초록 · 수평 고리) · 숙이기 tilt = 기구 가로축(빨강) · 눕히기 roll = 기구 정면축(파랑). 좌우는 벽걸이면 swing(벽에서 ±90), 바닥·천장 기구면 rot(한 바퀴)다.
// 축은 items3d의 회전 rotation.set(tilt, −rot, roll, 'YXZ') 그대로다(R = Ry·Rx·Rz). 고리 하나는 제 필드 하나만 바꾼다 — Euler를 되읽지 않는다
// (첫 판 TransformControls 고리 셋은 되읽다가 다른 각도가 튀었다).
import * as THREE from 'three';
import { RAD, normDeg } from '../../geom/items.js';
import { wallPose, swingOf, tiltOf, rollOf, clampSwing, clampTilt, clampRoll } from '../../geom/wallSwing.js';
import { mat, lmat, put, lines } from './parts.js';

export const RING_KEYS = ['swing', 'tilt', 'roll'];
export const RING_COLORS = { swing: '#22c55e', tilt: '#ef4444', roll: '#3b82f6', active: '#f59e0b', tick: '#2563eb', swept: '#ec4899', wedge: '#fde68a' };
export const RING_SNAP = 5, RING_SNAP_SHIFT = 15;      // 눈금(도) · Shift 15° · Ctrl 1°
export const RING_PX = 90;                             // 화면에서 고리 반지름이 적어도 이만큼(px)
export const RING_MAX = 0.36;                          // 많아야 화면 세로의 이만큼 — 큰 기구를 가까이서 봐도 고리가 화면 안에 있다
// 오른손 회전 Δ(축 둘레) → 필드 변화. 좌우는 +가 위에서 보아 시계(= +Y 둘레 −)라 부호가 반대다.
export const FIELD_SIGN = { swing: -1, rot: -1, tilt: 1, roll: 1 };
export const FIELD_OF = { swing: swingOf, rot: it => normDeg(it.rot), tilt: tiltOf, roll: rollOf };
const CLAMP = { swing: clampSwing, rot: v => normDeg(Math.round(v)), tilt: clampTilt, roll: clampRoll };
const ZAX = new THREE.Vector3(0, 0, 1);

// 고리 자리: 가운데(three m) · 축 셋(단위) · 고리 틀 방향(로컬 +Z → 축).
export function ringFrame(item) {
  const ps = wallPose(item), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -RAD(item.rot));
  const qyx = qy.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), RAD(ps.tilt)));
  const axes = { swing: new THREE.Vector3(0, 1, 0), tilt: new THREE.Vector3(1, 0, 0).applyQuaternion(qy), roll: new THREE.Vector3(0, 0, 1).applyQuaternion(qyx) };
  const q = {};
  for (const k of RING_KEYS) q[k] = new THREE.Quaternion().setFromUnitVectors(ZAX, axes[k]);
  return { center: new THREE.Vector3(ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000), axes, q };
}
// 기구를 감싸는 공의 반지름(mm) — 고리가 기구 밖을 돈다.
export const itemRadius = item => (Math.hypot(...item.size) / 2) * 1.1;
// 시작 값 + 오른손 Δ(도) → 필드 값(눈금 snap · 0이면 1° · 벽걸이는 범위에서 자르고 바닥 기구의 rot은 한 바퀴를 돈다).
export function fieldValue(field, start, delta, snap = RING_SNAP) {
  const raw = start + FIELD_SIGN[field] * delta;
  return CLAMP[field](snap ? Math.round(raw / snap) * snap : raw);
}
// 로컬 XY 평면(반지름 1)의 눈금: 5°마다 · 15°마다 길게. from~to(도)만.
export function tickPoints(from = 0, to = 360) {
  const out = [], [a0, a1] = from <= to ? [from, to] : [to, from];
  for (let a = Math.ceil(a0 / 5) * 5; a <= a1 + 1e-9; a += 5) {
    const r = RAD(a), o = a % 15 ? 1.08 : 1.14;
    out.push(Math.cos(r) * 1.02, Math.sin(r) * 1.02, 0, Math.cos(r) * o, Math.sin(r) * o, 0);
  }
  return out;
}

// 한 벌: 고리 셋(가는 것 · 잡을 때 굵은 주황) · 끄는 동안의 각도기(눈금 · 분홍 눈금 · 부채꼴 · 점선).
export function buildRings() {
  const g = new THREE.Group(), rings = {};
  g.name = 'turnHandles';
  for (const k of RING_KEYS) {
    const frame = new THREE.Group(), thin = put(new THREE.Mesh(new THREE.TorusGeometry(1, 0.015, 6, 128), mat(RING_COLORS[k], 0.95)), `ring-${k}`);
    const hot = put(new THREE.Mesh(new THREE.TorusGeometry(1, 0.026, 8, 128), mat(RING_COLORS.active, 1)), `ringHot-${k}`);
    frame.name = `ringFrame-${k}`; hot.visible = false;
    frame.add(thin, hot); g.add(frame); rings[k] = { frame, thin, hot };
  }
  // 각도기: 잡은 고리의 틀에 맞춰 돌린다(끄는 동안만 보인다). 부채꼴은 1° 조각 360개를 한 번 짓고 보이는 조각 수(drawRange)만 바꾼다.
  const dial = new THREE.Group();
  dial.name = 'ringDial'; dial.visible = false;
  dial.add(put(new THREE.LineSegments(lines(tickPoints()), lmat(RING_COLORS.tick, 0.9)), 'ringTicks'));
  dial.add(put(new THREE.LineSegments(lines([]), lmat(RING_COLORS.swept)), 'ringSwept'));
  const fan = [];
  for (let a = 0; a < 360; a++) fan.push(0, 0, 0, Math.cos(RAD(a)), Math.sin(RAD(a)), 0, Math.cos(RAD(a + 1)), Math.sin(RAD(a + 1)), 0);
  const wedge = put(new THREE.Mesh(lines(fan), mat(RING_COLORS.wedge, 0.4)), 'ringWedge');
  wedge.geometry.setDrawRange(0, 0);
  dial.add(wedge);
  const dash = put(new THREE.Line(lines([0, 0, 0, 1.25, 0, 0]), new THREE.LineDashedMaterial({ color: '#374151', dashSize: 0.05, gapSize: 0.035, transparent: true, depthTest: false, depthWrite: false })), 'ringDash');
  dash.computeLineDistances();
  dial.add(dash); g.add(dial);
  g.userData.rings = rings;
  return g;
}

// 자리 맞추기: 고리 방향 · 크기(R m). 가운데는 손잡이 뿌리(index.js)가 맡는다. keys = 보일 고리.
export function placeRings(g, frame, R, keys = RING_KEYS) {
  for (const k of RING_KEYS) { const f = g.userData.rings[k].frame; f.quaternion.copy(frame.q[k]); f.scale.setScalar(R); f.visible = keys.includes(k); }
  g.getObjectByName('ringDial').scale.setScalar(R);
  g.userData.frame = frame; g.userData.R = R;
}
// 끄는 동안의 각도기: 잡은 고리 틀 방향 · 시작 각도(틀 로컬, 도)에서 sweep(도, 오른손)까지 부채꼴 · 분홍 눈금 · 점선.
export function setDial(g, key, startDeg, sweep) {
  const dial = g.getObjectByName('ringDial'), wedge = g.getObjectByName('ringWedge'), swept = g.getObjectByName('ringSwept'), dash = g.getObjectByName('ringDash');
  dial.quaternion.copy(g.userData.frame.q[key]);
  const n = Math.min(360, Math.round(Math.abs(sweep)));
  wedge.rotation.set(0, 0, RAD(startDeg)); wedge.scale.set(1, sweep < 0 ? -1 : 1, 1);
  wedge.geometry.setDrawRange(0, n * 3);
  swept.geometry.dispose();
  swept.geometry = lines(tickPoints(startDeg, startDeg + sweep));
  const e = RAD(startDeg + sweep), p = dash.geometry.attributes.position;
  p.array.set([0, 0, 0, Math.cos(e) * 1.25, Math.sin(e) * 1.25, 0]); p.needsUpdate = true;
  dash.computeLineDistances();
}
// 고리 선 위의 점(three m): 로컬 각도 deg. 뿌리의 행렬에 기대지 않는다(그리기 전에도 맞게).
export function ringPoint(g, key, deg) {
  const r = RAD(deg), f = g.userData.frame;
  return new THREE.Vector3(Math.cos(r), Math.sin(r), 0).multiplyScalar(g.userData.R).applyQuaternion(f.q[key]).add(f.center);
}
export const ringPoints = (g, key, n = 96) => Array.from({ length: n }, (_, i) => ringPoint(g, key, (i / n) * 360));
