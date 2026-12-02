// 벽걸이 3축 고리(2026-12-02 넷째 판). 사용자가 클립 스튜디오 루트 매니퓰레이터 그림 둘을 보여 주며 "이런 식으로 더 디테일하면서도
// 사용자가 편하게 — 이런 방식이 좋아 보이는데"(tips.clip-studio.com/ko-kr/articles/5814).
// 클립 스튜디오에서 가져온 것:
//  - 기구 둘레에 고리 셋이 늘 보인다(모드 전환 없음). 고리마다 색이 다르다.
//  - 잡은 고리만 주황으로 바뀌고, 잘게 눈금 친 각도기가 나온다. 돌린 부분은 부채꼴로 칠하고 그 눈금은 분홍이다. 가운데에서 점선이 이어진다.
//  - 기구에 빨간 테두리 상자를 두른다.
// 우리 필드와 색: 좌우 swing = 세로축(초록 · 수평 고리) · 숙이기 tilt = 기구 가로축(빨강) · 눕히기 roll = 기구 정면축(파랑).
// 축은 items3d의 회전 rotation.set(tilt, −rot, roll, 'YXZ') 그대로다(R = Ry·Rx·Rz). 고리 하나는 제 필드 하나만 바꾼다 — Euler를 되읽지 않는다
// (첫 판 TransformControls 고리 셋은 되읽다가 다른 각도가 튀었다).
// 모양(지오메트리)은 한 번만 짓고 자리·방향·크기(변환)만 바꾼다. 메시 지오메트리를 새로 지으면 윤곽선 법선 묶음(normalBatch)이
// 장면 전체를 다시 묶는다(신상중 한 프레임 76 ms — 셋째 판에서 잰 것).
import * as THREE from 'three';
import { RAD } from '../geom/items.js';
import { wallPose, swingOf, tiltOf, rollOf, clampSwing, clampTilt, clampRoll } from '../geom/wallSwing.js';

export const MANIP_KEYS = ['swing', 'tilt', 'roll'];
export const MANIP_COLORS = { swing: '#22c55e', tilt: '#ef4444', roll: '#3b82f6', active: '#f59e0b', tick: '#2563eb', swept: '#ec4899', wedge: '#fde68a', box: '#ef4444' };
export const MANIP_LABEL = { swing: '좌우로 돌리기', tilt: '앞뒤로 숙이기', roll: '옆으로 눕히기' };
export const MANIP_VALUE = { swing: '벽에서', tilt: '숙임', roll: '눕힘' };
export const MANIP_SNAP = 5, MANIP_SNAP_SHIFT = 15;   // 눈금(도) · Shift 15° · Ctrl 1°
export const MANIP_PX = 90;                            // 화면에서 고리 반지름이 적어도 이만큼(px)
export const MANIP_PICK_PX = 10;                       // 고리 선에서 이만큼(px) 안이면 잡는다
// 오른손 회전 Δ(축 둘레) → 필드 변화. 좌우는 swing +가 위에서 보아 시계(= +Y 둘레 −)라 부호가 반대다.
export const FIELD_SIGN = { swing: -1, tilt: 1, roll: 1 };
export const FIELD_OF = { swing: swingOf, tilt: tiltOf, roll: rollOf };
const CLAMP = { swing: clampSwing, tilt: clampTilt, roll: clampRoll };
const ORDER = 999, ZAX = new THREE.Vector3(0, 0, 1);

// 고리 자리: 가운데(three m) · 축 셋(단위) · 고리 틀 방향(로컬 +Z → 축) · 기구 회전.
export function manipFrame(item) {
  const ps = wallPose(item), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -RAD(item.rot));
  const qyx = qy.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), RAD(ps.tilt)));
  const axes = { swing: new THREE.Vector3(0, 1, 0), tilt: new THREE.Vector3(1, 0, 0).applyQuaternion(qy), roll: new THREE.Vector3(0, 0, 1).applyQuaternion(qyx) };
  const q = {};
  for (const k of MANIP_KEYS) q[k] = new THREE.Quaternion().setFromUnitVectors(ZAX, axes[k]);
  return { center: new THREE.Vector3(ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000), axes, q, rot: new THREE.Euler(RAD(ps.tilt), -RAD(item.rot), RAD(ps.roll), 'YXZ'), pose: ps };
}
// 기구를 감싸는 공의 반지름(mm) — 고리가 기구 밖을 돈다.
export const itemRadius = item => (Math.hypot(...item.size) / 2) * 1.1;
// 시작 값 + 오른손 Δ(도) → 필드 값(눈금 snap · 0이면 1° · 범위에서 자른다).
export function fieldValue(key, start, delta, snap = MANIP_SNAP) {
  const raw = start + FIELD_SIGN[key] * delta;
  return CLAMP[key](snap ? Math.round(raw / snap) * snap : raw);
}
// 화면에서 반지름 px가 되는 월드 길이(mm) — 원근은 거리 · 화각, 직교는 절두체 높이로.
export function screenRadius(camera, at, viewH, px = MANIP_PX) {
  if (!camera || !viewH) return 0;
  const span = camera.isOrthographicCamera ? (camera.top - camera.bottom) / (camera.zoom || 1) : 2 * camera.position.distanceTo(at) * Math.tan(((camera.fov ?? 50) * Math.PI) / 360);
  return ((px * span) / viewH) * 1000;
}
// 편집용 표시(userData.editOnly)를 잠시 숨기고 숨긴 것을 돌려준다 — 렌더샷이 찍는 동안만(view3d.renderImage).
export function hideEditOnly(scene) {
  const off = [];
  scene?.traverse?.(o => { if (o.userData?.editOnly && o.visible) { o.visible = false; off.push(o); } });
  return off;
}

const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const lmat = (color, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
const put = (o, name) => { o.name = name; o.renderOrder = ORDER; o.frustumCulled = false; return o; };
const lines = pts => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
// 로컬 XY 평면(반지름 1)의 눈금: 5°마다 · 15°마다 길게. from~to(도)만.
export function tickPoints(from = 0, to = 360) {
  const out = [], [a0, a1] = from <= to ? [from, to] : [to, from];
  for (let a = Math.ceil(a0 / 5) * 5; a <= a1 + 1e-9; a += 5) {
    const r = RAD(a), o = a % 15 ? 1.08 : 1.14;
    out.push(Math.cos(r) * 1.02, Math.sin(r) * 1.02, 0, Math.cos(r) * o, Math.sin(r) * o, 0);
  }
  return out;
}

// 한 벌: 고리 셋(가는 것 · 잡을 때 굵은 주황) · 끄는 동안의 각도기(눈금 · 분홍 눈금 · 부채꼴 · 점선) · 테두리 상자.
export function buildManip() {
  const g = new THREE.Group(), rings = {};
  g.name = 'wallManip'; g.visible = false;
  g.userData.editOnly = true;   // 렌더샷에는 찍지 않는다
  for (const k of MANIP_KEYS) {
    const frame = new THREE.Group(), thin = put(new THREE.Mesh(new THREE.TorusGeometry(1, 0.015, 6, 128), mat(MANIP_COLORS[k], 0.95)), `manipRing-${k}`);
    const hot = put(new THREE.Mesh(new THREE.TorusGeometry(1, 0.026, 8, 128), mat(MANIP_COLORS.active, 1)), `manipHot-${k}`);
    frame.name = `manipFrame-${k}`; hot.visible = false;
    frame.add(thin, hot); g.add(frame); rings[k] = { frame, thin, hot };
  }
  // 각도기: 잡은 고리의 틀에 맞춰 돌린다(끄는 동안만 보인다). 부채꼴은 1° 조각 360개를 한 번 짓고 보이는 조각 수(drawRange)만 바꾼다.
  const dial = new THREE.Group();
  dial.name = 'manipDial'; dial.visible = false;
  dial.add(put(new THREE.LineSegments(lines(tickPoints()), lmat(MANIP_COLORS.tick, 0.9)), 'manipTicks'));
  dial.add(put(new THREE.LineSegments(lines([]), lmat(MANIP_COLORS.swept)), 'manipSwept'));
  const fan = [];
  for (let a = 0; a < 360; a++) fan.push(0, 0, 0, Math.cos(RAD(a)), Math.sin(RAD(a)), 0, Math.cos(RAD(a + 1)), Math.sin(RAD(a + 1)), 0);
  const wedge = put(new THREE.Mesh(lines(fan), mat(MANIP_COLORS.wedge, 0.4)), 'manipWedge');
  wedge.geometry.setDrawRange(0, 0);
  dial.add(wedge);
  const dash = put(new THREE.Line(lines([0, 0, 0, 1.25, 0, 0]), new THREE.LineDashedMaterial({ color: '#374151', dashSize: 0.05, gapSize: 0.035, transparent: true, depthTest: false, depthWrite: false })), 'manipDash');
  dash.computeLineDistances();
  dial.add(dash);
  g.add(dial);
  const box = put(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), lmat(MANIP_COLORS.box, 0.85)), 'manipBox');
  g.add(box);
  g.userData.rings = rings;
  return g;
}

// 자리 맞추기: 가운데 · 고리 방향 · 크기(R m) · 테두리 상자(기구 자세 — 미리보기 중에는 그 자세).
export function placeManip(g, frame, R, boxItem = null) {
  g.position.copy(frame.center);
  for (const k of MANIP_KEYS) { const f = g.userData.rings[k].frame; f.quaternion.copy(frame.q[k]); f.scale.setScalar(R); }
  g.getObjectByName('manipDial').scale.setScalar(R);
  if (boxItem) placeBox(g, boxItem);
  g.userData.frame = frame; g.userData.R = R;
  g.updateMatrixWorld(true);
}
export function placeBox(g, item) {
  const ps = wallPose(item), box = g.getObjectByName('manipBox');
  box.position.set(ps.pos[0] / 1000 - g.position.x, ps.h / 1000 - g.position.y, ps.pos[1] / 1000 - g.position.z);
  box.rotation.set(RAD(ps.tilt), -RAD(item.rot), RAD(ps.roll), 'YXZ');
  box.scale.set(item.size[0] / 1000, item.size[2] / 1000, item.size[1] / 1000);   // three x = 너비 · y = 높이 · z = 깊이
  box.updateMatrixWorld(true);
}
// 끄는 동안의 각도기: 잡은 고리 틀 방향 · 시작 각도(틀 로컬, 도)에서 sweep(도, 오른손)까지 부채꼴 · 분홍 눈금 · 점선.
export function setDial(g, key, startDeg, sweep) {
  const dial = g.getObjectByName('manipDial'), wedge = g.getObjectByName('manipWedge'), swept = g.getObjectByName('manipSwept'), dash = g.getObjectByName('manipDash');
  dial.quaternion.copy(g.userData.frame.q[key]);
  const n = Math.min(360, Math.round(Math.abs(sweep)));
  wedge.rotation.set(0, 0, RAD(startDeg)); wedge.scale.set(1, sweep < 0 ? -1 : 1, 1);
  wedge.geometry.setDrawRange(0, n * 3);
  swept.geometry.dispose();
  swept.geometry = lines(tickPoints(startDeg, startDeg + sweep));   // 선은 윤곽선 묶음 밖이라 새로 지어도 된다
  const e = RAD(startDeg + sweep), p = dash.geometry.attributes.position;
  p.array.set([0, 0, 0, Math.cos(e) * 1.25, Math.sin(e) * 1.25, 0]); p.needsUpdate = true;
  dash.computeLineDistances();
  dial.updateMatrixWorld(true);
}
// 고리 선 위 점들(three m) — 화면 잡기와 도구 막대 자리에 쓴다.
export function ringPoints(g, key, n = 96) {
  const f = g.userData.rings[key].frame, out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyMatrix4(f.matrixWorld)); }
  return out;
}
