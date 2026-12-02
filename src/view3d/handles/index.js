// 3D 손잡이(2026-12-02 다섯째 판 · 사용자 "높이를 조정할려고 하는데 각도 조절하는게 클릭되는 경우가 너무 빈번함 · 크기를 키우고 줄이고하는 것도 아직없고 ·
// 좌우이동하는것도 없음 · 모든걸 고려를 잘해서"). 고른 기구 하나에 **지금 하는 일의 손잡이만** 보인다: 이동(move.js) · 돌리기(turn.js) · 크기(size.js).
// 일은 기구 아래 단추(itemToolbar.js)로 바꾸고, 기구를 새로 고르면 늘 이동이다. 벽걸이·바닥·천장 기구가 모두 같다(문·창·개구부는 주황 점 — bodyDrag.js).
// 손잡이 하나의 생애는 셋이 같다(도구마다 place · handles · begin · update만 다르다):
//  - 잡기: 캡처 단계 pointerdown에서 화면 거리(px)로 고른다. 손잡이가 아니면 그대로 흘려보낸다(몸체 끌기 · 궤도 · 선택).
//  - 끌기: store에 쓰지 않고(§15.2) 기구 메시와 손잡이만 옮긴다. 놓을 때 한 번 쓴다(되돌리기 한 단계). Esc·Ctrl+Z는 취소.
import * as THREE from 'three';
import { activeFloor } from '../../state/schema.js';
import { updateItem } from '../../state/floorOps.js';
import { itemAABB, wallGaps } from '../../geom/items.js';
import { canSwing } from '../../geom/wallSwing.js';
import { previewItemMesh, itemMeshOf } from '../pick3d.js';
import { createReadout, infoText } from '../dragReadout.js';
import { itemFrame, HANDLE_COLORS } from './frame.js';
import { createScreen, polyDist } from './screen.js';
import { lmat, put } from './parts.js';
import { createMoveTool, movePatch, MOVE_SNAP, MOVE_SNAP_SHIFT } from './move.js';
import { createTurnTool } from './turn.js';
import { createSizeTool } from './size.js';

export const HANDLE_MODES = ['move', 'turn', 'size'];
export const HANDLE_MIN_PX = 4;      // 이보다 덜 움직이면 클릭이다(몸체 끌기 DRAG_MIN_PX와 같다)
export const BODY_PX = 20;           // 화면에서 기구 가운데 이만큼(px) 안은 몸체로 친다 — 멀리 있는 작은 기구도 잡힌다
const NUDGE = { ArrowLeft: ['h', -1], ArrowRight: ['h', 1], ArrowUp: ['v', 1], ArrowDown: ['v', -1] };
// 손잡이를 줄 기구인가: 잠긴 것 · 벽 속에 박힌 것(문·창·개구부)은 아니다.
export const canHandle = it => !!it && !it.locked && (!(it.attach === 'wall' && it.wallId) || canSwing(it));
const changed = (it, patch) => Object.keys(patch).some(k => JSON.stringify(patch[k]) !== JSON.stringify(it[k] ?? 0));

export function createItemHandles({ renderer, getCamera, scene, store, getGroup, controls = null, requestRender = () => {}, dragLatch = null, keepRatio = () => false, isPlan = () => false, onStart = () => {}, onEnd = () => {}, onMode = () => {} }) {
  const screen = createScreen({ renderer, getCamera }), el = screen.el, readout = createReadout();
  const tools = { move: createMoveTool({ screen }), turn: createTurnTool({ screen }), size: createSizeTool({ screen, keepRatio }) };
  const root = new THREE.Group(), box = put(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), lmat(HANDLE_COLORS.box, 0.9)), 'handleBox', 990);
  root.name = 'itemHandles'; root.visible = false;
  root.isHandleRoot = true;         // 윤곽선 합성 위에 그린다(normalBatch.isOverlay)
  root.userData.editOnly = true;    // 렌더샷에는 찍지 않는다(hideEditOnly)
  root.add(box, ...HANDLE_MODES.map(m => tools[m].group));
  let id = null, mode = 'move', drag = null, hot = null, ctx = null, overBodyNow = false;
  const floor = () => activeFloor(store.get());
  const current = () => { const it = id ? floor().items.find(x => x.id === id) : null; return canHandle(it) ? it : null; };
  const wallOf = it => (canSwing(it) ? floor().walls.find(w => w.id === it.wallId) ?? null : null);
  const tool = () => tools[mode];

  function placeBox(frame) { box.position.copy(frame.center).sub(root.position); box.quaternion.copy(frame.q); box.scale.set(...frame.half.map(h => h * 2)); }
  function place(item) {
    const wall = wallOf(item), frame = itemFrame(item, wall);
    ctx = { item, wall, frame, plan: isPlan(), s: screen.pxAt(frame.center), eye: screen.toEye(frame.center) };
    root.position.copy(frame.center);
    for (const m of HANDLE_MODES) tools[m].place(ctx);   // 셋 다 놓는다 — 아래 줄이 일을 바꿔도 제자리에 있게(points)
    placeBox(frame);
    root.updateMatrixWorld(true);
  }
  const showMode = () => { for (const m of HANDLE_MODES) tools[m].group.visible = m === mode; };
  function show(item) {
    if (drag) return;
    const next = canHandle(item) ? item.id : null;
    if (next !== id) { id = next; setHot(null); if (mode !== 'move') setMode('move'); }   // 새로 고르면 늘 이동부터
    const it = current();
    root.visible = !!it;
    if (!it) return;
    if (!root.parent) scene.add(root);   // 한 번만 짓고 계속 쓴다
    showMode(); place(it);
  }
  // 카메라가 움직이면(궤도 'change') 화면 크기에 다시 맞춘다.
  function fit() { const it = !drag && root.visible ? current() : null; if (it) place(it); }
  function setMode(m) {
    if (drag || !HANDLE_MODES.includes(m)) return;
    mode = m; setHot(null); showMode(); onMode(m); requestRender();
  }

  // 이동일 때 기구 가운데는 늘 몸체 몫이다 — 작은 기구에서 화살표의 잡는 폭이 몸체를 먹지 않게.
  const inCore = ev => { if (mode !== 'move' || !ctx) return false; const c = screen.toScreen(ctx.frame.center); return Math.hypot(ev.clientX - c[0], ev.clientY - c[1]) <= BODY_PX; };
  // 포인터에서 가장 가까운 손잡이(잡는 폭 안) — 없으면 null.
  function pick(ev) {
    if (!root.visible || inCore(ev)) return null;
    let best = null;
    for (const h of tool().handles()) {
      const { d, at } = polyDist([ev.clientX, ev.clientY], h.pts.map(screen.toScreen), h.closed);
      if (d <= h.r && (!best || d / h.r < best.k)) best = { ...h, k: d / h.r, at };
    }
    return best;
  }
  function setHot(k) {
    if (hot === k) return false;
    hot = k;
    for (const m of HANDLE_MODES) tools[m].hot(m === mode ? k : null);
    el.style.cursor = k ? 'grab' : '';
    return true;
  }
  // 기구 몸체 위인가(이동일 때만): 화면 가운데 근처이거나 광선이 기구에 맞는다. 몸체 끌기는 bodyDrag.js가 맡는다.
  function overBody(ev) {
    if (!root.visible || mode !== 'move' || !ctx) return false;
    if (inCore(ev)) return true;
    const mesh = itemMeshOf(getGroup(), id);
    return !!mesh && screen.setRay(ev.clientX, ev.clientY).intersectObjects([mesh], true).some(x => x.object.isMesh);
  }
  function setBody(on) {
    if (overBodyNow === on) return false;
    overBodyNow = on; box.material.color.set(on ? HANDLE_COLORS.hot : HANDLE_COLORS.box);
    if (!hot) el.style.cursor = on ? 'move' : '';
    return true;
  }
  // 벽까지 거리(mm) — 화면 왼쪽 · 오른쪽 차례. 축에 평행한 방향만(2D 노란 가이드와 같은 셈 — geom/items.wallGaps).
  function gapsOf(line, item) {
    const k = Math.abs(line.x) > 0.999 ? ['left', 'right', 1, 0] : Math.abs(line.z) > 0.999 ? ['up', 'down', 0, 1] : null;
    if (!k || !ctx) return null;
    const g = wallGaps(itemAABB(item), floor().walls), c = ctx.frame.center, a = screen.toScreen(c), b = screen.toScreen(c.clone().add(new THREE.Vector3(k[2], 0, k[3]).multiplyScalar(ctx.s * 40)));
    return b[0] >= a[0] ? [g[k[0]], g[k[1]]] : [g[k[1]], g[k[0]]];
  }
  function textFor(info, base, patch) {
    const it = { ...base, ...patch }, wall = wallOf(it), side = info.move === 'x' || info.move === 'z' || info.move === 'wall';
    const line = wall ? itemFrame(it, wall).along : new THREE.Vector3(info.move === 'z' ? 0 : 1, 0, info.move === 'z' ? 1 : 0);
    return infoText(info, base, patch, { units: store.get().units ?? 'mm', gaps: side ? gapsOf(line, it) : null });
  }

  function onDown(ev) {
    if (ev.button !== 0 || drag || !root.visible) return;
    const got = pick(ev), it = got && current();
    if (!it) { readout.hide(); return; }
    ev.stopImmediatePropagation();   // 궤도·몸체 끌기·클릭 선택에 넘기지 않는다
    const d = tool().begin(got.key, ev, ctx, got.at);
    if (!d) return;
    drag = { d, key: got.key, base: it, patch: null, px: [ev.clientX, ev.clientY], open: false, wasEnabled: controls ? controls.enabled : true };
    if (controls) controls.enabled = false;
    try { el.setPointerCapture?.(ev.pointerId); } catch { /* 합성 포인터 */ }
  }
  function onMove(ev) {
    if (!drag) {   // 올려놓기: 잡힐 손잡이를 주황으로 · 무엇을 하는지 글자로. 켜진 것이 곧 잡힐 것이다.
      if (!root.visible || controls?.enabled === false) return;   // 다른 드래그(몸체 끌기)가 열려 있다
      const got = ev.buttons ? null : pick(ev), body = !got && !ev.buttons && overBody(ev);
      const a = setHot(got?.key ?? null), b = setBody(body);
      if (a || b) requestRender();
      if (got) readout.show(got.label, ev.clientX, ev.clientY);
      else if (body) readout.show(ctx.wall ? '끌어서 벽을 따라 옮기기(좌우 · 높이)' : '끌어서 옮기기', ev.clientX, ev.clientY);
      else if (!ev.buttons) readout.hide();   // 몸체 끌기의 숫자는 bodyDrag가 쓴다
      return;
    }
    ev.stopImmediatePropagation();
    if (!drag.open) {
      if (Math.hypot(ev.clientX - drag.px[0], ev.clientY - drag.px[1]) <= HANDLE_MIN_PX) return;
      drag.open = true;
      dragLatch?.arm();   // 끝난 pointerup이 클릭 선택이 되지 않게
      setHot(drag.key); tool().active(drag.key, true);
      onStart();
    }
    const r = tool().update(drag.d, ev);
    if (!r) return;
    drag.patch = r.patch;
    preview(r.patch, r.still);
    readout.show(textFor(r.info, drag.base, r.patch), ev.clientX, ev.clientY);
    requestRender();
  }
  // 끄는 동안 기구 메시와 손잡이만 옮긴다(store는 놓을 때). still(돌리기)이면 손잡이는 그대로 두고 테두리 상자만.
  function preview(patch, still = false) {
    const it = { ...drag.base, ...patch };
    previewItemMesh(itemMeshOf(getGroup(), drag.base.id), drag.base, patch);
    if (still) { placeBox(itemFrame(it, wallOf(it))); box.updateMatrixWorld(true); return; }
    place(it);
    if (drag.open) tool().active(drag.key, true);   // 다시 놓으면 숨긴 손잡이가 켜진다
  }
  function finish(commit) {
    const { open, base, patch, wasEnabled, key } = drag;
    readout.hide();
    if (controls) controls.enabled = wasEnabled;
    if (open) {
      const write = commit && patch && changed(base, patch);
      if (!write) preview({});
      tool().active(key, false);
      drag = null; setHot(null);
      if (write) updateItem(store, base.id, patch);   // 한 번 = 되돌리기 한 단계
      onEnd();
    }
    drag = null;
    requestRender();
  }
  const onUp = ev => { if (drag && !(ev?.type === 'pointerup' && ev.button !== 0)) finish(true); };
  const onLeave = () => { if (drag) return; const a = setHot(null), b = setBody(false); if (a || b) requestRender(); readout.hide(); };
  // [Esc]·Ctrl+Z는 끄기 취소다(몸체 끌기와 같은 규칙): 시작 자리로 되돌리고 키를 여기서 먹는다.
  function onKey(ev) {
    if (!drag || !(ev.key === 'Escape' || ((ev.ctrlKey || ev.metaKey) && String(ev.key ?? '').toLowerCase() === 'z'))) return;
    const open = drag.open;
    finish(false);
    if (open) { ev.stopPropagation(); ev.preventDefault(); }
  }
  // 한 칸 옮기기(아래 줄 단추 · 방향키) — **보이는 그대로**다: h = 화면 오른쪽(+) · v = 화면 위(+) · y = 높이. 벽걸이는 h가 벽을 따라, v가 높이다.
  // 바닥 기구는 도면 축(x · z) 가운데 화면과 맞는 쪽으로 간다(카메라를 반대편으로 돌려도 ←가 왼쪽이다). 어중간하면 2D 방향키와 같은 x다.
  function screenAxis(way) {
    const { frame, s, wall } = ctx, c = screen.toScreen(frame.center), at = v => { const q = screen.toScreen(frame.center.clone().addScaledVector(v, s * 40)); return [q[0] - c[0], c[1] - q[1]]; };
    if (way === 'y' || (wall && way === 'v')) return ['y', 1];
    if (wall) return ['x', at(frame.along)[0] >= 0 ? 1 : -1];
    const x = at(new THREE.Vector3(1, 0, 0)), z = at(new THREE.Vector3(0, 0, 1)), flip = Math.abs(z[0]) > 1.25 * Math.abs(x[0]);
    const [axis, v] = (way === 'h') === flip ? ['z', z] : ['x', x];
    return [axis, v[way === 'h' ? 0 : 1] >= 0 ? 1 : -1];
  }
  function nudge(way, dir, step) {
    const it = current();
    if (!it || drag || !root.visible) return false;
    const [axis, sign] = screenAxis(way), patch = movePatch(it, wallOf(it), axis, sign * dir * step);
    if (changed(it, patch)) updateItem(store, it.id, patch);
    return true;
  }
  // document의 버블에서 본다: 창(모달)이 먹은 키는 오지 않고, 2D 방향키(단축키 표 — window)보다는 먼저다.
  function onArrow(ev) {
    const n = NUDGE[ev.key];
    if (!n || !root.visible || ev.ctrlKey || ev.metaKey || ev.altKey || ['INPUT', 'SELECT', 'TEXTAREA'].includes(ev.target?.tagName)) return;
    if (nudge(n[0], n[1], ev.shiftKey ? MOVE_SNAP_SHIFT : MOVE_SNAP)) { ev.stopPropagation(); ev.preventDefault(); }
  }

  const on = [[el, 'pointerdown', onDown, true], [el, 'pointermove', onMove, true], [el, 'pointerup', onUp], [el, 'pointercancel', onUp], [el, 'pointerleave', onLeave], [window, 'keydown', onKey, true], [document, 'keydown', onArrow]];
  for (const [t, ...a] of on) t.addEventListener(...a);
  return {
    show, fit, overBody, nudge, setMode, textFor,
    mode: () => mode,
    object: () => root,
    isDragging: () => !!drag?.open,
    // 몸체를 끄는 동안(bodyDrag) 손잡이와 테두리 상자가 따라간다.
    follow(item) { if (root.visible) { place(item); } },
    // 아래 줄이 손잡이를 가리지 않게 — 세 일의 손잡이 점 모두(three m). 일을 바꿔도 줄이 움직이지 않는다.
    points: () => (root.visible ? HANDLE_MODES.flatMap(m => tools[m].handles().flatMap(h => (h.closed ? h.pts.filter((_, i) => i % 6 === 0) : h.pts))) : []),
    destroy() {
      for (const [t, ...a] of on) t.removeEventListener(...a);
      setHot(null); drag = null; id = null; readout.destroy(); el.style.cursor = '';
      scene.remove(root); root.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    },
  };
}
