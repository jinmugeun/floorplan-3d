// 벽걸이 좌우 돌리기 고리(2026-12-02 셋째 판). 사용자: 첫 판 고리 셋(three TransformControls)은 "너무 불편하고 어려워" → 도구 막대 →
// "지금 너가 만든 기구 옆 도구 막대가 편하다고 생각해?" → 클립 스튜디오 방식이 "좋아 보이는데" → "더 서칭을 해보고 좋은 방법을 찾아서 적용".
// 조사한 방식:
//  - 쿠홈: 기구 둘레의 파란 원호를 끌어 돌린다.
//  - 하우즈: 고리를 끌면 45° 눈금.
//  - 클립 스튜디오: 손잡이를 모드 전환 없이 늘 보이고, 돌린 만큼 눈금을 칠한다.
//  - 스케치업: 각도기 눈금 15°.
//  - 블렌더 R: 축을 중심으로 포인터가 돈 **각도**만큼 돈다.
// 첫 판 고리가 불편했던 까닭: TransformControls 회전은 끈 **거리**에 비례해 돌았다(60 px에 75°). 그래서 손과 기구가 따로 놀았고, 모드 전환도 숨어 있었다.
// 그래서 이렇게 만든다:
//  - 설치 자리 M을 중심으로, 벽 앞 반원(±90 — 돌릴 수 있는 범위 그대로)을 기구 밑 높이에 눕혀 그린다.
//  - 포인터가 M 둘레를 돈 각도만큼 그대로 돌린다(2D 회전 손잡이와 같은 swingDragger · 15° 눈금 · Ctrl = 1°).
//  - 끄는 동안에는 store에 쓰지 않고(§15.2 — 메시만 옮긴다) 놓을 때 한 번 쓴다(되돌리기 한 단계).
// 고리는 기즈모처럼 늘 위에 그린다(깊이 시험 없음). 그래서 보이는 그대로 먼저 잡는다(캡처 단계 — 궤도·기즈모·몸체 끌기보다 먼저).
import * as THREE from 'three';
import { RAD } from '../geom/items.js';
import { activeFloor } from '../state/schema.js';
import { canSwing, wallMount, wallBaseRot, swingOf, wallPose, swingDragger, SWING_MAX } from '../geom/wallSwing.js';
import { swingSeat, swingItem } from '../state/wallSwingOps.js';
import { previewItemMesh, itemMeshOf } from './pick3d.js';
import { createReadout, readoutText } from './dragReadout.js';

export const RING_SNAP = 15;      // 눈금(도) — 스케치업 각도기 · 2D 회전 손잡이와 같다. Ctrl을 누르면 1°
export const RING_MIN_PX = 4;     // 이보다 덜 움직이면 클릭이다(몸체 끌기 DRAG_MIN_PX와 같다)
export const RING_COLOR = '#0090ff';   // 쿠홈의 파란 원호 — 주황 점(벽 따라 밀기)과 헷갈리지 않게 다른 색
export const RING_PX = 90;        // 화면에서 고리 반지름이 적어도 이만큼(px) — 멀리서 골라도 잡을 수 있게(기즈모처럼 화면 크기 · 2026-12-02 화면 확인: 워터릴 고리가 45 px로 작았다)
export const RING_MIN_ELEV = 20;  // 카메라가 이보다 낮게(거의 수평으로) 보면 고리를 숨긴다 — 납작해져 잡기 어렵고 높이 화살표 아래 끝을 가린다('벽 앞에서 보기' 10° · 2026-12-02 화면 확인)
const ORDER = 999;

// 고리 치수(앱 mm). 반지름은 어느 각도로 돌려도 기구 바닥 둘레가 안에 들도록 잡는다(90°로 돌리면 기구가 벽에서 W까지 나온다) — 화면에서 너무 작으면 minR까지 키운다.
// 높이는 기구 3D 밑면이다.
export function ringSpec(wall, item, minR = 0) {
  const ps = wallPose(item), [W, D] = item.size, r = Math.max(300, Math.hypot(W, D) + 60, minR);
  return { m: wallMount(wall, item.t, item.side), base: wallBaseRot(wall, item.side), r, y: Math.max(0, 2 * ps.h - ps.top), band: Math.max(24, r * 0.12) };
}
// 화면에서 반지름 px가 되는 월드 길이(mm) — 원근은 거리 · 화각, 직교는 절두체 높이로.
export function screenRadius(camera, at, viewH, px = RING_PX) {
  if (!camera || !viewH) return 0;
  const span = camera.isOrthographicCamera ? (camera.top - camera.bottom) / (camera.zoom || 1) : 2 * camera.position.distanceTo(at) * Math.tan(((camera.fov ?? 50) * Math.PI) / 360);
  return ((px * span) / viewH) * 1000;
}
// 카메라가 점 at(three m)을 내려다보는 각도(도). 직교는 시선 방향으로.
export function viewElev(camera, at) {
  if (!camera) return 90;
  if (camera.isOrthographicCamera) { const d = camera.getWorldDirection(new THREE.Vector3()); return (Math.asin(Math.max(-1, Math.min(1, -d.y))) * 180) / Math.PI; }
  const p = camera.position;
  return (Math.atan2(p.y - at.y, Math.hypot(p.x - at.x, p.z - at.z)) * 180) / Math.PI;
}
// 돌린 각도 swing일 때 정면이 가리키는 쪽(placeOnWall의 f와 같은 식) · 고리 위 그 점(앱 mm).
export const ringDir = (spec, swing) => { const a = RAD(spec.base + swing); return [-Math.sin(a), Math.cos(a)]; };
export const ringPoint = (spec, swing, r = spec.r) => { const d = ringDir(spec, swing); return [spec.m[0] + d[0] * r, spec.m[1] + d[1] * r]; };
const v3 = (spec, p) => [p[0] / 1000, spec.y / 1000, p[1] / 1000];

// a0 → a1(돌린 각도, 도) 사이의 띠(반지름 r0 ~ r1) 삼각형. 조각 하나가 step도(a0 쪽부터 차례로 — 칠한 띠는 drawRange로 앞에서부터 보인다).
function arcBand(spec, a0, a1, r0, r1, step = 3) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / step)), pos = [];
  const at = (a, r) => v3(spec, ringPoint(spec, a, r));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n;
    pos.push(...at(a, r0), ...at(b, r0), ...at(b, r1), ...at(a, r0), ...at(b, r1), ...at(a, r1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const mat = (color, opacity, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...extra });
const put = (o, name) => { o.name = name; o.renderOrder = ORDER; return o; };

// 고리 한 벌: 반원 띠 · 15° 눈금(45°마다 길게) · 0에서 지금 각도까지 칠한 띠 · 바늘 · 손잡이 공 · 잡는 띠(보이지 않고 조금 더 넓다 —
// 너무 넓으면 바로 옆 높이 화살표의 아래 끝을 누를 때 고리가 대신 잡힌다).
export function buildRing(spec, swing) {
  const g = new THREE.Group(), { r, band } = spec, lo = r - band / 2, hi = r + band / 2;
  g.name = 'swingRing';
  g.userData.editOnly = true;   // 렌더샷(view3d.renderImage)에는 찍지 않는다
  g.add(put(new THREE.Mesh(arcBand(spec, -SWING_MAX, SWING_MAX, lo, hi), mat('#bfdbfe', 0.75)), 'swingRingBand'));
  const ticks = [];
  for (let a = -SWING_MAX; a <= SWING_MAX; a += RING_SNAP) ticks.push(...v3(spec, ringPoint(spec, a, a % 45 ? lo : lo - band * 0.6)), ...v3(spec, ringPoint(spec, a, hi)));
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(ticks, 3));
  g.add(put(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: '#1e3a8a', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false })), 'swingRingTicks'));
  // 칠한 띠는 처음에 0 → ±90을 1° 조각으로 한 번 짓고, 끄는 동안 보이는 조각 수(drawRange)만 바꾼다. 지오메트리를 매번 새로 지으면
  // 윤곽선 패스의 법선 묶음(normalBatch — 후보 메시의 지오메트리가 바뀌면 장면 전체를 다시 묶는다)이 각도가 바뀔 때마다 다시 지어져
  // 신상중 도면에서 그 프레임이 76 ms였다(궤도 19 ms · 2026-12-02 잼).
  g.add(put(new THREE.Mesh(arcBand(spec, 0, SWING_MAX, lo, hi, 1), mat(RING_COLOR, 0.9)), 'swingRingFill'));
  g.add(put(new THREE.Mesh(arcBand(spec, 0, -SWING_MAX, lo, hi, 1), mat(RING_COLOR, 0.9)), 'swingRingFillNeg'));
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.Float32BufferAttribute(new Array(6).fill(0), 3));
  g.add(put(new THREE.Line(ng, new THREE.LineBasicMaterial({ color: RING_COLOR, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false })), 'swingRingNeedle'));
  g.add(put(new THREE.Mesh(new THREE.SphereGeometry((band * 1.1) / 1000, 20, 14), mat(RING_COLOR, 1)), 'swingRingKnob'));
  const hit = put(new THREE.Mesh(arcBand(spec, -SWING_MAX - 6, SWING_MAX + 6, r - band * 1.2, r + band * 1.2), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })), 'swingRingHit');
  g.add(hit);
  g.userData.spec = spec;
  g.userData.pickables = [g.getObjectByName('swingRingKnob'), hit];
  updateRing(g, swing);
  return g;
}
// 돌린 각도를 바꾼다(끄는 동안 매 움직임): 칠한 띠의 보이는 범위 · 바늘 · 손잡이 공만 바꾼다(지오메트리는 새로 짓지 않는다).
export function updateRing(g, swing) {
  const spec = g.userData.spec, { r, band } = spec, k = Math.round(swing);
  g.getObjectByName('swingRingFill').geometry.setDrawRange(0, Math.max(0, k) * 6);
  g.getObjectByName('swingRingFillNeg').geometry.setDrawRange(0, Math.max(0, -k) * 6);
  const needle = g.getObjectByName('swingRingNeedle').geometry.attributes.position;
  needle.array.set([...v3(spec, spec.m), ...v3(spec, ringPoint(spec, swing, r - band / 2))]);
  needle.needsUpdate = true;
  g.getObjectByName('swingRingKnob').position.set(...v3(spec, ringPoint(spec, swing)));
  g.userData.swing = swing;
  g.updateMatrixWorld(true);
}

// 편집용 표시(userData.editOnly)를 잠시 숨기고 숨긴 것을 돌려준다 — 렌더샷이 찍는 동안만(view3d.renderImage).
export function hideEditOnly(scene) {
  const off = [];
  scene?.traverse?.(o => { if (o.userData?.editOnly && o.visible) { o.visible = false; off.push(o); } });
  return off;
}

// 고리를 세우고 끄는 기계. show(item | null)는 선택·장면이 바뀔 때마다 부른다(bodyDrag.refresh). 끄는 동안에는 다시 세우지 않는다.
export function createSwingRing({ renderer, getCamera, scene, store, getGroup, controls = null, requestRender = () => {}, dragLatch = null, onStart = () => {}, onEnd = () => {} }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), readout = createReadout();
  let ring = null, drag = null, wantId = null;   // wantId: 고리를 세울 기구(숨긴 동안에도 기억한다 — 카메라가 올라가면 다시 세운다)
  const floor = () => activeFloor(store.get());
  const setRay = ev => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / (r.width || 1)) * 2 - 1, -((ev.clientY - r.top) / (r.height || 1)) * 2 + 1);
    ray.setFromCamera(ndc, getCamera());
  };
  const planeHit = (ev, y) => { setRay(ev); const h = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y / 1000), new THREE.Vector3()); return h ? [h.x * 1000, h.z * 1000] : null; };
  const drop = () => { if (!ring) return; scene.remove(ring); ring.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); ring = null; };
  // 세울 기구·벽과 치수. 화면에서 RING_PX보다 작지 않게(카메라가 멀면 키운다) · 거의 수평으로 보면 null(숨긴다).
  function target() {
    const f = floor(), it = wantId && f.items.find(x => x.id === wantId), wall = it && canSwing(it) && !it.locked ? f.walls.find(w => w.id === it.wallId) : null;
    if (!wall) return null;
    const s0 = ringSpec(wall, it), at = new THREE.Vector3(s0.m[0] / 1000, s0.y / 1000, s0.m[1] / 1000), cam = getCamera();
    if (viewElev(cam, at) < RING_MIN_ELEV) return null;
    return { it, spec: ringSpec(wall, it, screenRadius(cam, at, renderer.domElement.getBoundingClientRect().height)) };
  }
  function build() {
    drop();
    const t = target();
    if (!t) return;
    ring = buildRing(t.spec, swingOf(t.it));
    ring.userData.itemId = t.it.id;
    scene.add(ring);
  }
  function show(item) {
    if (drag) return;
    wantId = item?.id ?? null;
    build();
  }
  // 카메라가 움직이면(궤도 'change') 다시 맞춘다: 수평 가까이 내려가면 숨기고 올라오면 세운다 · 화면 크기가 15% 넘게 달라질 때만 다시 짓는다.
  function fit() {
    if (drag || !wantId) return;
    const t = target();
    if (!t) { if (ring) { drop(); requestRender(); } return; }
    if (!ring || Math.abs(t.spec.r - ring.userData.spec.r) > ring.userData.spec.r * 0.15) { build(); requestRender(); }
  }
  // 끄는 동안 기구 메시와 고리만 옮긴다(store는 놓을 때 — §15.2).
  const preview = (d, s) => { previewItemMesh(itemMeshOf(getGroup(), d.id), d.base, swingSeat(d.wall, d.base, s)); if (ring) updateRing(ring, s); };

  function onDown(ev) {
    if (ev.button !== 0 || drag || !ring) return;
    setRay(ev);
    if (!ray.intersectObjects(ring.userData.pickables, false).length) return;
    const f = floor(), it = f.items.find(x => x.id === ring.userData.itemId), wall = it && f.walls.find(w => w.id === it.wallId);
    const spec = ring.userData.spec, p = it && wall && !it.locked ? planeHit(ev, spec.y) : null;
    if (!p) return;
    ev.stopImmediatePropagation();   // 궤도·기즈모·몸체 끌기·클릭 선택에 넘기지 않는다
    drag = { id: it.id, base: it, wall, spec, turn: swingDragger(wall, it, p), swing: swingOf(it), px: [ev.clientX, ev.clientY], open: false, wasEnabled: controls ? controls.enabled : true };
    if (controls) controls.enabled = false;
    try { renderer.domElement.setPointerCapture?.(ev.pointerId); } catch { /* 합성 포인터 */ }
  }
  function onMove(ev) {
    if (!drag) return;
    ev.stopImmediatePropagation();   // 끄는 동안 기즈모 화살표가 지나가는 포인터로 노랗게 켜지지 않게(2026-12-02 화면 확인)
    if (!drag.open) {
      if (Math.hypot(ev.clientX - drag.px[0], ev.clientY - drag.px[1]) <= RING_MIN_PX) return;
      drag.open = true;
      dragLatch?.arm();   // 끝난 pointerup이 클릭 선택이 되지 않게
      onStart();
    }
    const p = planeHit(ev, drag.spec.y);
    if (!p) return;
    const s = drag.turn(p, ev.ctrlKey ? 0 : RING_SNAP);
    if (s !== drag.swing) { drag.swing = s; preview(drag, s); }
    readout.show(readoutText({ swing: s }), ev.clientX, ev.clientY);
    requestRender();
  }
  function finish(commit) {
    const d = drag;
    drag = null;
    readout.hide();
    if (controls) controls.enabled = d.wasEnabled;
    if (d.open) {
      if (commit && d.swing !== swingOf(d.base)) swingItem(store, d.id, d.swing);   // 한 번 = 되돌리기 한 단계
      else preview(d, swingOf(d.base));
      onEnd();
    }
    requestRender();
  }
  const onUp = ev => { if (drag && !(ev?.type === 'pointerup' && ev.button !== 0)) finish(true); };
  // [Esc]·Ctrl+Z는 끄기 취소다(몸체 끌기와 같은 규칙): 시작 각도로 되돌리고 키를 여기서 먹는다.
  function onKey(ev) {
    if (!drag || !(ev.key === 'Escape' || ((ev.ctrlKey || ev.metaKey) && String(ev.key ?? '').toLowerCase() === 'z'))) return;
    const open = drag.open;
    finish(false);
    if (open) { ev.stopPropagation(); ev.preventDefault(); }
  }

  const el = renderer.domElement;
  el.addEventListener('pointerdown', onDown, true);
  el.addEventListener('pointermove', onMove, true);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey, true);
  return {
    show,
    fit,
    object: () => ring,
    isDragging: () => !!drag?.open,
    destroy() {
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('pointermove', onMove, true);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey, true);
      drag = null; wantId = null; drop(); readout.destroy();
    },
  };
}
