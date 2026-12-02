// 벽걸이 3축 고리를 잡아 돌리는 기계(2026-12-02 넷째 판 — 모양과 셈은 wallManip.js).
//  - 잡기: 화면에서 고리 선까지의 거리(px)로 고른다. 납작하게 보이는 고리도 같은 폭으로 잡힌다. 보이는 고리를 궤도·기즈모·몸체 끌기보다 먼저 잡는다(캡처 단계).
//  - 돌기: 포인터가 고리 가운데 둘레를 돈 **각도**만큼 그대로 돈다(끈 거리가 아니다). 고리가 거의 옆에서(납작하게) 보이면 면 위 각도가
//    몇 px에 크게 튀므로, 고리의 앞쪽 면을 손으로 미는 것처럼 잰다(반지름만큼 밀면 1라디안). 잡을 때 정하고 끄는 동안 바꾸지 않는다.
//  - 눈금: 5°(Shift 15° · Ctrl 1°). 끄는 동안 store에 쓰지 않고(§15.2 — 메시만 옮긴다) 놓을 때 한 번 쓴다(되돌리기 한 단계). Esc·Ctrl+Z는 취소.
//  - 고리 가운데는 끄는 동안 고정한다(기구는 벽 설치 자리를 축으로 돌아 가운데가 움직인다 — 따라가면 각도가 되먹임된다).
import * as THREE from 'three';
import { activeFloor } from '../state/schema.js';
import { canSwing, swingTracker } from '../geom/wallSwing.js';
import { swingSeat, stepWallItem } from '../state/wallSwingOps.js';
import { previewItemMesh, itemMeshOf } from './pick3d.js';
import { createReadout } from './dragReadout.js';
import { onArrowHead } from './gizmoSwing.js';
import { MANIP_KEYS, MANIP_LABEL, MANIP_VALUE, MANIP_SNAP, MANIP_SNAP_SHIFT, MANIP_PICK_PX, FIELD_SIGN, FIELD_OF, manipFrame, itemRadius, fieldValue, screenRadius, buildManip, placeManip, placeBox, setDial, ringPoints } from './wallManip.js';

export const MANIP_MIN_PX = 4;       // 이보다 덜 움직이면 클릭이다(몸체 끌기 DRAG_MIN_PX와 같다)
const FACING = 0.3;                  // 고리 축과 시선의 |cos|이 이보다 크면 면 위 각도로 잰다(아니면 밀기)
const DEG = r => (r * 180) / Math.PI;

export function createWallManip({ renderer, getCamera, scene, store, getGroup, controls = null, requestRender = () => {}, dragLatch = null, onStart = () => {}, onEnd = () => {} }) {
  const el = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), readout = createReadout();
  let g = null, itemId = null, drag = null, hot = null;
  const floor = () => activeFloor(store.get());
  const current = () => { const it = itemId ? floor().items.find(x => x.id === itemId) : null; return it && canSwing(it) && !it.locked ? it : null; };
  const rect = () => el.getBoundingClientRect();
  const setRay = ev => { const r = rect(); ndc.set(((ev.clientX - r.left) / (r.width || 1)) * 2 - 1, -((ev.clientY - r.top) / (r.height || 1)) * 2 + 1); ray.setFromCamera(ndc, getCamera()); };
  const toScreen = p => { const v = p.clone().project(getCamera()), r = rect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
  const radius = (it, center) => Math.max(itemRadius(it), screenRadius(getCamera(), center, rect().height)) / 1000;

  function place(it) { const f = manipFrame(it); placeManip(g, f, radius(it, f.center), it); }
  function show(item) {
    if (drag) return;
    itemId = item?.id ?? null;
    const it = current();
    if (!it) { if (g) g.visible = false; setHot(null); return; }
    if (!g) { g = buildManip(); scene.add(g); }   // 한 번만 짓고 계속 쓴다(고를 때마다 새로 지으면 윤곽선 묶음이 다시 지어진다)
    g.visible = true;
    place(it);
  }
  // 카메라가 움직이면(궤도 'change') 화면 크기에 다시 맞춘다.
  function fit() { const it = !drag && g?.visible ? current() : null; if (it) place(it); }

  // 포인터에서 가장 가까운 고리와 그 점의 로컬 각도(도) — 멀면 null.
  function pick(ev) {
    if (!g?.visible) return null;
    setRay(ev);
    if (onDot() || onArrowHead(scene, ray)) return null;
    let best = null;
    for (const k of MANIP_KEYS) {
      const pts = ringPoints(g, k).map(toScreen);
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        const t = L ? Math.max(0, Math.min(1, ((ev.clientX - ax) * dx + (ev.clientY - ay) * dy) / L)) : 0;
        const d = Math.hypot(ev.clientX - ax - t * dx, ev.clientY - ay - t * dy);
        if (d <= MANIP_PICK_PX && (!best || d < best.d)) best = { key: k, d, deg: ((i + t) / pts.length) * 360 };
      }
    }
    return best;
  }
  function setHot(k) {
    if (hot === k) return false;
    hot = k;
    if (g) for (const key of MANIP_KEYS) g.userData.rings[key].hot.visible = key === k;
    el.style.cursor = k ? 'grab' : '';
    return true;
  }
  const onDot = () => { const h = scene.getObjectByName('slideHandle'); return !!h && h.visible && ray.intersectObject(h, false).length > 0; };   // 주황 점이 먼저다

  const calmGizmo = () => { const c = scene.children.find(o => o.isTransformControlsRoot)?.controls; if (c?.axis) c.axis = null; };

  // 고리 면 위의 각도(틀 로컬, 도) — 면과 나란하면 null.
  function planeAngle(ev, center, axis, qi) {
    setRay(ev);
    const h = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(axis, center), new THREE.Vector3());
    if (!h) return null;
    const v = h.sub(center).applyQuaternion(qi);
    return DEG(Math.atan2(v.y, v.x));
  }
  // 옆에서 보이는 고리 밀기: 앞쪽 점이 오른손으로 1라디안 돌 때 화면에서 움직이는 px 벡터. 뒤쪽을 잡았고 앞뒤가 눈에 구별되면 반대로.
  function pushVector(center, axis, eye, R, grabbed) {
    const near = eye.clone().addScaledVector(axis, -axis.dot(eye)).normalize(), tan = axis.clone().cross(near), c = toScreen(center), q = toScreen(center.clone().addScaledVector(tan, R));
    const v = [q[0] - c[0], q[1] - c[1]], back = grabbed.clone().sub(center).dot(near) < 0 && Math.hypot(...v) * Math.abs(axis.dot(eye)) > MANIP_PICK_PX;
    return back ? [-v[0], -v[1]] : v;
  }
  // 시선(가운데 → 카메라) 단위 벡터
  const toEye = center => { const cam = getCamera(); return cam.isOrthographicCamera ? cam.getWorldDirection(new THREE.Vector3()).negate() : cam.position.clone().sub(center).normalize(); };

  function onDown(ev) {
    if (ev.button !== 0 || drag || !g?.visible) return;
    const got = pick(ev), it = got && current(), wall = it && floor().walls.find(w => w.id === it.wallId);
    if (!wall) { if (setHot(null)) requestRender(); readout.hide(); return; }
    ev.stopImmediatePropagation();   // 궤도·기즈모·몸체 끌기·클릭 선택에 넘기지 않는다
    calmGizmo();
    const key = got.key, f = g.userData.frame, axis = f.axes[key], qi = f.q[key].clone().invert(), eye = toEye(f.center), start = FIELD_OF[key](it);
    const r = (got.deg * Math.PI) / 180, grabbed = new THREE.Vector3(Math.cos(r), Math.sin(r), 0).applyMatrix4(g.userData.rings[key].frame.matrixWorld);
    const push = Math.abs(axis.dot(eye)) > FACING ? null : pushVector(f.center, axis, eye, g.userData.R, grabbed);
    drag = { key, id: it.id, base: it, wall, start, value: start, push, axis, qi, center: f.center.clone(), track: swingTracker(0, planeAngle(ev, f.center, axis, qi) ?? got.deg), from: got.deg, px: [ev.clientX, ev.clientY], open: false, wasEnabled: controls ? controls.enabled : true };
    if (controls) controls.enabled = false;
    try { el.setPointerCapture?.(ev.pointerId); } catch { /* 합성 포인터 */ }
  }
  function onMove(ev) {
    if (!drag) {   // 올려놓기: 잡힐 고리를 주황으로 · 무엇을 돌리는지 글자로
      if (!g?.visible) return;
      const k = ev.buttons ? null : pick(ev)?.key ?? null;
      if (setHot(k)) requestRender();
      if (k) { ev.stopImmediatePropagation(); calmGizmo(); }   // 켜진 것이 곧 잡힐 것이다 — 겹친 높이 화살표는 끈다
      const dot = !k && !ev.buttons && onDot() && !onArrowHead(scene, ray);
      if (dot) { ev.stopImmediatePropagation(); calmGizmo(); }
      if (k || dot) readout.show(`${k ? MANIP_LABEL[k] : '벽을 따라 옮기기'} — 끌어서`, ev.clientX, ev.clientY); else readout.hide();
      return;
    }
    ev.stopImmediatePropagation();   // 끄는 동안 기즈모 화살표가 지나가는 포인터로 켜지지 않게
    if (!drag.open) {
      if (Math.hypot(ev.clientX - drag.px[0], ev.clientY - drag.px[1]) <= MANIP_MIN_PX) return;
      drag.open = true;
      dragLatch?.arm();   // 끝난 pointerup이 클릭 선택이 되지 않게
      setHot(drag.key);
      for (const k of MANIP_KEYS) g.userData.rings[k].thin.visible = k === drag.key;   // 잡은 고리만 남긴다(클립 스튜디오)
      g.getObjectByName('manipDial').visible = true;
      onStart();
    }
    const a = drag.push ? 0 : planeAngle(ev, drag.center, drag.axis, drag.qi);
    if (a === null) return;
    const u = drag.push, delta = u ? DEG(((ev.clientX - drag.px[0]) * u[0] + (ev.clientY - drag.px[1]) * u[1]) / (u[0] * u[0] + u[1] * u[1])) : drag.track(a), v = fieldValue(drag.key, drag.start, delta, ev.ctrlKey ? 0 : ev.shiftKey ? MANIP_SNAP_SHIFT : MANIP_SNAP);
    if (v !== drag.value) { drag.value = v; preview(drag, v); }
    setDial(g, drag.key, drag.from, (v - drag.start) * FIELD_SIGN[drag.key]);   // 칠한 부채꼴 = 기구가 실제로 돈 만큼(눈금·끝값)
    readout.show(`${MANIP_VALUE[drag.key]} ${v}°`, ev.clientX, ev.clientY);
    requestRender();
  }
  // 끄는 동안 기구 메시와 테두리 상자만 옮긴다(store는 놓을 때).
  function preview(d, v) {
    const patch = d.key === 'swing' ? swingSeat(d.wall, d.base, v) : { [d.key]: v };
    previewItemMesh(itemMeshOf(getGroup(), d.id), d.base, patch);
    placeBox(g, { ...d.base, ...patch });
  }
  function finish(commit) {
    const d = drag;
    drag = null;
    readout.hide();
    if (controls) controls.enabled = d.wasEnabled;
    if (d.open) {
      for (const k of MANIP_KEYS) g.userData.rings[k].thin.visible = true;
      g.getObjectByName('manipDial').visible = false;
      setHot(null);
      if (commit && d.value !== d.start) stepWallItem(store, d.id, { [d.key]: d.value - d.start });   // 한 번 = 되돌리기 한 단계
      else preview(d, d.start);
      onEnd();
    }
    requestRender();
  }
  const onUp = ev => { if (drag && !(ev?.type === 'pointerup' && ev.button !== 0)) finish(true); };
  const onLeave = () => { if (!drag) { if (setHot(null)) requestRender(); readout.hide(); } };
  // [Esc]·Ctrl+Z는 끄기 취소다(몸체 끌기와 같은 규칙): 시작 각도로 되돌리고 키를 여기서 먹는다.
  function onKey(ev) {
    if (!drag || !(ev.key === 'Escape' || ((ev.ctrlKey || ev.metaKey) && String(ev.key ?? '').toLowerCase() === 'z'))) return;
    const open = drag.open;
    finish(false);
    if (open) { ev.stopPropagation(); ev.preventDefault(); }
  }

  el.addEventListener('pointerdown', onDown, true);
  el.addEventListener('pointermove', onMove, true);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('pointerleave', onLeave);
  window.addEventListener('keydown', onKey, true);
  return {
    show, fit,
    object: () => g,
    isDragging: () => !!drag?.open,
    // 도구 막대가 고리를 가리지 않게 — 고리 위 점들(three m). 숨었으면 빈 목록.
    points: () => (g?.visible ? MANIP_KEYS.flatMap(k => ringPoints(g, k, 16)) : []),
    destroy() {
      el.removeEventListener('pointerdown', onDown, true);
      el.removeEventListener('pointermove', onMove, true);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('keydown', onKey, true);
      setHot(null); drag = null; itemId = null; readout.destroy();
      if (g) { scene.remove(g); g.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); g = null; }
    },
  };
}
