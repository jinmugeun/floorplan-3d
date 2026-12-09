// 3D 몸체 드래그(§17.5 · 감사 §2·§6)와 손잡이·아래 줄 묶기. 기구 몸체를 끌면 바닥 기구는 바닥 위에서, 벽걸이는 벽면 위에서(좌우 · 높이) 자유롭게 움직인다.
// 축 화살표 · 돌리기 고리 · 크기 상자는 handles/가 맡는다(2026-12-02 다섯째 판 — 그 전의 TransformControls 기즈모는 잡는 폭이 보이는 것보다 넓어
// 몸체를 끌어도 축이 잡혔다). 문·창·개구부는 벽 속에 박히므로 예전처럼 주황 점으로 벽을 따라 민다.
// 순수 조각(snapMm·dragPointOnPlane·makeGhost·slidePlacement)은 WebGL 없이 테스트된다.
// 드래그 중에는 store에 쓰지 않는다(§15.2의 프리뷰 계약을 3D에도 — 리뷰 I-4): 아이템 메시·고스트·
// 핸들만 옮기고 pointerup에서 딱 한 번 dispatch한다(되돌리기는 그대로 한 단계이고 sceneSignature도
// 드래그 중에는 그대로다). [Esc]·Ctrl+Z는 2D와 같이 드래그 취소다(리뷰 I-5).
import * as THREE from 'three';
import { activeFloor } from '../state/schema.js';
import { updateItem } from '../state/floorOps.js';
import { nearestWallPlacement, wallAxis, WALL_ATTACH_DIST } from '../geom/items.js';
import { toThree } from './build.js';
import { itemMeshOf, previewItemMesh } from './pick3d.js';
import { itemVisible3 } from './items3d.js';
import { toast as showToast } from '../ui/toast.js';
import { LOCKED_ITEM_EDIT } from '../ui/messages.js';
import { seatOpts, seatPoint, canSwing } from '../geom/wallSwing.js';   // 벽걸이 돌린 각도도 함께 다시 앉힌다(2026-12-02)
import { wallPlaneHit, wallDragTarget, grabOffset, wallDragSeat, seatAlong } from './wallDrag.js';   // 벽걸이 몸체 끌기(2026-12-02)
import { createReadout } from './dragReadout.js';
import { createItemHandles, canHandle } from './handles/index.js';
import { isModelDoor, doorTop } from '../geom/autoDoor.js';   // 자동 슬라이딩도어(2026-12-03): 몸체를 잡고 벽을 따라 민다 · 아래 줄
import { createDoorBar, doorDragText } from './doorBar.js';
import { createItemToolbar } from './itemToolbar.js';   // 기구 아래 줄: 이동 · 돌리기 · 크기
import { wallFrontView, flyCamera } from './frontView.js';
import { runWhenIdle } from './rebuildGate.js';
import { isTransom } from '../geom/finish.js';
import { seatTransom } from '../geom/transomSeat.js';   // 퇴식구 상부 유리창(2026-12-09): 놓을 때와 같은 규칙으로 끈다

export const DRAG_SNAP_MM = 10;      // 이동 화살표(handles/move.js)와 같은 격자
export const DRAG_MIN_PX = 4;        // 선택 판정의 문턱과 같은 값(그보다 작으면 클릭이다)
export const GHOST_OPACITY = 0.25;   // cutawayMeshStyle의 벽 투명화 값과 같은 수
export const SLIDE_HANDLE_R = 0.06;  // 지름 0.12 m
const SLIDE_COLOR = '#f5a524';
// 아이템 윗면에서 핸들까지(mm). labels3d.js:23의 비공개 LABEL_LIFT와 **의도적으로 같은 값**이다
// (핸들과 라벨이 같은 높이에서 뜬다 — §17.5). 한쪽을 바꾸면 다른 쪽도 함께 바꾼다(사전 검토 M-14).
export const SLIDE_LIFT = 150;

export const snapMm = (v, step = DRAG_SNAP_MM) => Math.round(v / step) * step;

// 법선 +Y·높이 y(m)인 평면과 광선의 교점 → 월드 mm [x, y]. 평행하면 null.
// Raycaster와 Ray를 모두 받는다(리뷰 M-5): 옵셔널 호출로 감싸면 "Raycaster에는 intersectPlane이
// 없다"는 인자 타입 오류를 조용히 삼켜 null만 돌려준다 — 그 결함이 순수 테스트에 잡히지 않았다.
export function dragPointOnPlane(ray, y) {
  const r = ray?.ray ?? ray;   // three 0.169의 Raycaster에는 isRaycaster 표시가 없다 — 안의 Ray로 판별한다
  const hit = r ? r.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3()) : null;
  return hit ? [hit.x * 1000, hit.z * 1000] : null;
}

// 원위치 고스트: 선택된 아이템 메시의 복제본을 반투명으로. 재질은 반드시 복제한다(원본을 물들이면
// 드래그가 끝난 뒤에도 그 아이템이 반투명으로 남는다).
// opacity는 3D 배치 고스트(place3d.js — 2D 배치 고스트와 같은 0.6)가 준다. 기본은 원위치 고스트 값 그대로다.
export function makeGhost(object, opacity = GHOST_OPACITY) {
  const g = object.clone(true);
  g.name = 'ghost'; g.isDragGhost = true;
  g.traverse(o => {
    o.castShadow = false;
    if (!o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone();
    for (const m of [].concat(o.material)) { m.transparent = true; m.opacity = opacity; m.depthWrite = false; }
  });
  return g;
}

// 벽 부착 제품의 새 자리. **같은 벽일 때만** 돌려준다(다른 벽으로 넘어가는 이동은 2D 경로가 맡는다).
// pos는 (wallId, t)의 결과다 — 이 함수 밖에서 pos를 직접 쓰지 않는다(전역 불변식).
// embed는 반드시 넘긴다(리뷰 C-1): 없으면 placeOnWall이 문·창·개구부를 벽면 앞으로 (두께/2 +
// 깊이/2)만큼 띄워, 벽 구멍(t·size만 보는 openingsOnWall)과 문짝이 어긋난다. 2D 드래그·재부착·
// 복제·화살표 이동(itemDrag.js:63 · floorInternal.js:23 · floorOps.js:227)이 모두 넘기는 그 플래그다.
export function slidePlacement(floor, item, p) {
  const k = seatPoint(item);   // 돌린 벽걸이(2026-12-02)는 가운데가 벽에서 멀다 — 설치 자리 기준으로 벽을 찾는다(안 돌렸으면 k = pos라 그대로)
  const hit = nearestWallPlacement(floor?.walls ?? [], [p[0] + k[0] - item.pos[0], p[1] + k[1] - item.pos[1]], item.size, WALL_ATTACH_DIST, seatOpts(item));
  if (!hit || hit.wallId !== item.wallId) return null;
  return { t: hit.t, pos: [Math.round(hit.pos[0]), Math.round(hit.pos[1])], side: hit.side, rot: hit.rot };
}

export function createBodyDrag({ renderer, getCamera, getGroup, scene, store, ui, controls = null, requestRender = () => {}, dragLatch = null, toast = showToast, getMode = () => 'iso', isOrtho = () => false, onEnd = () => {} }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let handle = null, ghost = null, drag = null, keep = false;
  // 손잡이와 아래 줄은 같은 때 뜬다(3D 화면 · 잠금 아님 · 보임 · 배치·마감재 적용 중 아님) — 줄은 매 프레임 이 조건을 다시 본다(모드가 바뀌어도 저절로 숨게).
  const editable = () => getMode() !== 'fp' && !isOrtho() && ui.get().tool !== 'place' && !ui.get().matPick && ui.get().mode !== '2d';
  // 고른 것 하나에 줄 하나(2026-12-07 사용자 사진): 제 줄이 있는 기구(자동문 — doorBar)에는 이동·돌리기·크기 줄과 손잡이를 띄우지 않는다.
  // 벽에서 떨어진 자동문에 두 줄이 함께 떠 확대·회전할 때마다 겹쳤다. 떨어진 문은 문 줄의 "가까운 벽에 붙이기"로 되돌린다.
  const ownBar = it => isModelDoor(it);   // 자동문 · 철문(2026-12-08)
  const shown = it => canHandle(it) && !ownBar(it) && editable() && selected()?.id === it.id && itemVisible3(it, store.get().view?.v3 ?? {});
  let stopFly = () => {};
  const flyFront = it => { const w = floor().walls.find(x => x.id === it.wallId), cam = getCamera(); if (!w || !cam) return; stopFly(); stopFly = flyCamera({ controls, getCamera, requestRender }, wallFrontView(w, it, { fov: cam.fov ?? 50 })); };
  // 손잡이는 이 파일의 리스너보다 먼저 건다(캡처 단계 — 보이는 손잡이를 몸체 끌기보다 먼저 잡는다). 끄는 동안 줄은 숨긴다.
  const handles = createItemHandles({ renderer, getCamera, scene, store, getGroup, controls, requestRender, dragLatch, keepRatio: () => keep, isPlan: () => getMode() === 'plan', onStart: () => toolbar.setBusy(true), onEnd: () => { toolbar.setBusy(false); onEnd(); }, onMode: () => toolbar.sync() });
  const toolbar = createItemToolbar({ renderer, getCamera, store, handles, canShow: shown, canFront: () => getMode() !== 'plan', onFront: flyFront, getKeep: () => keep, setKeep: v => { keep = v; } });
  const doorBar = createDoorBar({ renderer, getCamera, store, canShow: it => editable() && selected()?.id === it.id && !it.locked && itemVisible3(it, store.get().view?.v3 ?? {}) });
  controls?.addEventListener?.('change', handles.fit);   // 카메라가 움직이면 손잡이를 화면 크기에 다시 맞춘다
  const readout = createReadout();
  const showReadout = (ev, move) => readout.show(handles.textFor({ move }, drag.base, drag.preview ?? {}), ev.clientX, ev.clientY);
  const floor = () => activeFloor(store.get());
  const selected = () => {
    const s = ui.get().selection;
    const id = s?.type === 'item' ? s.id : null;
    return id ? (floor().items.find(x => x.id === id) ?? null) : null;
  };
  const meshFor = id => itemMeshOf(getGroup(), id);
  // 문·창의 주황 점 자리: 윗면 위 SLIDE_LIFT
  const placeHandle = it => { handle.position.copy(toThree([it.pos[0], it.pos[1], it.z + it.size[2] + doorTop(it) + SLIDE_LIFT])); handle.updateMatrixWorld(); };
  const setRay = ev => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / (r.width || 1)) * 2 - 1, -((ev.clientY - r.top) / (r.height || 1)) * 2 + 1);
    ray.setFromCamera(ndc, getCamera());
  };
  const dropHandle = () => { if (!handle) return; scene.remove(handle); handle.geometry?.dispose?.(); handle.material?.dispose?.(); handle = null; };
  // 복제한 재질은 버린다(M-1: 드래그마다 한 벌씩 샜다). 지오메트리는 원본과 공유하므로 손대지 않는다.
  const freeGhost = g => g?.traverse(o => { for (const m of [].concat(o.material ?? [])) m.dispose?.(); });
  const dropGhost = () => { if (!ghost) return; scene.remove(ghost); if (ghost !== ready?.ghost) freeGhost(ghost); ghost = null; };
  // 고스트는 고른 뒤 한가할 때 미리 만들어 셰이더까지 준비한다: 반투명 재질은 처음 쓰는 순간 컴파일돼 끌기 시작이 0.2 s 멈췄다(신상중 — 2026-12-02).
  let ready = null, alive = true;
  const dropReady = () => { freeGhost(ready?.ghost); ready = null; };
  function prepareGhost(id) {
    const mesh = meshFor(id);
    if (!mesh || ready?.mesh === mesh || drag) return;
    dropReady(); ready = { mesh, ghost: makeGhost(mesh) };
    try { renderer.compile?.(ready.ghost, getCamera(), scene); } catch { /* 준비는 덤이다 */ }
  }
  function ghostOf(mesh) {
    const g = ready?.mesh === mesh ? ready.ghost : makeGhost(mesh);
    g.position.copy(mesh.position); g.quaternion.copy(mesh.quaternion); g.scale.copy(mesh.scale);   // 준비한 뒤 옮겨졌을 수 있다
    return g;
  }

  // 선택이 바뀌거나 씬을 다시 지으면 부른다: 손잡이와 아래 줄을 세우거나 거둔다. **문·창·개구부에만** 주황 점을 세운다(§17.5(2)).
  // 잠긴 아이템에는 아무것도 없다(움직일 수 없는 것에 손잡이를 주지 않는다). 편집할 수 없는 고정
  // 투영 뷰(정면·평면 도면)도 같고(리뷰 I-1), 숨긴 아이템도 같다(M-3: 보이지 않는 것을 끌지 않는다).
  function refresh() {
    const it = selected();
    const dot = !!it && !it.locked && it.attach === 'wall' && !!it.wallId && !canSwing(it) && editable() && itemVisible3(it, store.get().view?.v3 ?? {});
    // 같은 문이면 점을 다시 쓴다: 새 메시를 넣을 때마다 윤곽선 묶음(normalBatch) 전체를 다시 지어 여닫기가 0.1 s 멈췄다(신상중 — 2026-12-03).
    if (handle && (!dot || handle.userData.itemId !== it.id)) dropHandle();
    if (dot && handle) placeHandle(it);
    else if (dot) {
      handle = new THREE.Mesh(new THREE.SphereGeometry(SLIDE_HANDLE_R, 16, 12), new THREE.MeshBasicMaterial({ color: SLIDE_COLOR }));
      handle.name = 'slideHandle';
      handle.userData.itemId = it.id; handle.userData.editOnly = true;   // 렌더샷에는 찍지 않는다
      placeHandle(it);   // 레이캐스트는 matrixWorld를 보는데 렌더 전에 pointerdown이 올 수 있다
      scene.add(handle);
    }
    if (isModelDoor(it)) doorBar.show(it); else doorBar.hide();
    if (it && shown(it)) {
      handles.show(it); toolbar.show(it);
      if (renderer.compile && ready?.mesh !== meshFor(it.id)) runWhenIdle(() => { if (alive && selected()?.id === it.id) prepareGhost(it.id); });
    } else { toolbar.hide(); handles.show(null); if (!drag) dropReady(); }
    requestRender();
  }

  function onDown(ev) {
    // controls.enabled === false이면 다른 드래그가 궤도를 잡고 있다(리뷰 I-3). 고정 투영 뷰도 열지 않는다(I-1).
    // 이미 드래그 중이면 두 번째 pointerdown으로 갈아타지 않는다(M-6). 배치 도구가 켜진 동안의 클릭은 3D 배치(place3d.js)의 몫이다.
    if (ev.button !== 0 || drag || getMode() === 'fp' || isOrtho() || ui.get().matPick || ui.get().tool === 'place' || controls?.enabled === false) return;
    const it = selected();
    if (!it) return;
    setRay(ev);
    const onHandle = !!handle && ray.intersectObject(handle, false).length > 0;
    const mesh = meshFor(it.id);
    const onBody = !onHandle && ((!!mesh && ray.intersectObjects([mesh], true).some(x => x.object.isMesh)) || handles.overBody(ev));
    if (!onHandle && !onBody) return;
    // 불변식 둘이 이긴다(§17.5): 잠긴 아이템은 어떤 경로로도 움직이지 않고,
    // 벽 부착 제품의 pos는 (wallId, t)의 결과이므로 몸체 드래그를 열지 않는다(핸들이 그 일을 한다).
    if (it.locked) { toast(LOCKED_ITEM_EDIT); return; }
    if (onBody && handles.mode() !== 'move') return;   // 돌리기·크기를 하는 동안 몸체를 끌어도 자리가 바뀌지 않는다 — 고른 일만 한다
    // 벽걸이 몸체(2026-12-02): 벽면 위로 끈다(좌우·높이 · 다른 벽으로 — wallDrag.js). 문·창·개구부는 몸체로 열지 않는다(주황 점).
    // 평면 보기이거나 벽면과 나란한 시선이면 높이를 읽을 수 없다(몇 px에 수백 mm가 튄다) — 벽을 따라 좌우로만 민다.
    const onWall = it.attach === 'wall' && !!it.wallId, w = onWall && canSwing(it) ? floor().walls.find(x => x.id === it.wallId) : null;
    const transom = onBody && isTransom(it);   // 상부 유리창은 벽 속이어도 몸체로 끈다 — 스텐바 사이 · 다른 벽 · 빈 곳으로(주황 점은 예전처럼 벽을 따라)
    if (onBody && onWall && !transom) {
      const p = w && getMode() !== 'plan' ? wallPlaneHit(ray, w, it.side) : null;
      if (!w && !isModelDoor(it)) return;
      if (p) {
        drag = { id: it.id, base: it, onWall: true, grab: grabOffset(w, it, p), wallId: w.id, side: it.side, from: [...it.pos], px: [ev.clientX, ev.clientY], open: false, preview: null, wasEnabled: controls ? controls.enabled : true };
        if (controls) controls.enabled = false;
        try { renderer.domElement.setPointerCapture?.(ev.pointerId); } catch { /* 합성 포인터 */ }
        return;
      }
    }
    const y = mesh ? mesh.position.y : handle.position.y;
    // 자동문: 눈높이에서 정면으로 보면 바닥 평행면과는 먼 곳에서 만나 튄다 — 벽면에 비친 점을 쓴다(위에서 보면 예전처럼 평면).
    const dw = isModelDoor(it) ? floor().walls.find(x => x.id === it.wallId) : null, face = !!dw && getMode() !== 'plan' && !!wallPlaneHit(ray, dw, it.side);
    const at = face ? wallPlaneHit(ray, dw, it.side) : dragPointOnPlane(ray, y);
    if (!at) return;
    // base는 시작 시점의 아이템이다: 드래그 중에는 store에 쓰지 않으므로(I-4) 끝까지 유효하고,
    // 취소가 되돌릴 자리(pos·rot)도 여기 있다. wasEnabled는 드래그를 열기 전의 궤도 조작 상태다.
    drag = { id: it.id, base: it, slide: onHandle || (onWall && !transom), transom, rail: w ?? dw, face, y, grab: at, from: [...it.pos], px: [ev.clientX, ev.clientY], open: false, preview: null, wasEnabled: controls ? controls.enabled : true };
    if (controls) controls.enabled = false;   // 궤도 회전이 같은 드래그를 함께 먹지 않게(손잡이와 같은 규칙)
    // 활성 포인터가 아닌 id는 NotFoundError를 던진다(리뷰 m-3 · 합성 포인터 이벤트). 캡처는 "있으면
    // 좋은 것"이지 드래그의 계약이 아니다 — 놓쳤다고 pointerdown이 예외로 끝나서는 안 된다.
    try { renderer.domElement.setPointerCapture?.(ev.pointerId); } catch { /* 합성 포인터 */ }
  }

  // 드래그 중 미리보기(리뷰 I-4): store 대신 아이템 메시와 핸들만 옮긴다. preview가 null이면
  // 시작 자리로 되돌린다 — 취소([Esc]·Ctrl+Z)가 이 길로 원상복구한다.
  function showPreview() {
    const patch = drag.preview ?? { pos: drag.from, rot: drag.base.rot };
    previewItemMesh(meshFor(drag.id), drag.base, patch);
    if (handle) placeHandle({ ...drag.base, ...patch }); else handles.follow({ ...drag.base, ...patch });
  }

  function onMove(ev) {
    if (!drag) return;
    if (!drag.open) {
      if (Math.hypot(ev.clientX - drag.px[0], ev.clientY - drag.px[1]) <= DRAG_MIN_PX) return;
      drag.open = true;
      toolbar.setBusy(true); doorBar.setBusy(true);
      dragLatch?.arm();            // 드래그로 끝난 pointerup 하나는 두 피커가 함께 먹는다
      store.beginTransaction();    // 한 드래그 = 되돌리기 한 단계
      const mesh = meshFor(drag.id);
      if (mesh && !drag.slide) { ghost = ghostOf(mesh); scene.add(ghost); }
    }
    setRay(ev);
    if (drag.onWall) {   // 벽걸이 몸체: 보이는 벽면 → 없으면 지금 벽의 면 평면
      const walls = floor().walls, at = wallDragTarget(ray, getGroup(), walls, walls.find(x => x.id === drag.wallId), drag.side);
      if (!at?.p) return;
      drag.preview = wallDragSeat(at.wall, drag.base, at.p, drag.grab, at.side ?? drag.side);
      drag.wallId = drag.preview.wallId; drag.side = drag.preview.side;
      showPreview(); showReadout(ev, 'wall'); requestRender();
      return;
    }
    const at = drag.face ? wallPlaneHit(ray, drag.rail, drag.base.side) : dragPointOnPlane(ray, drag.y);
    if (!at) return;
    const p = [drag.from[0] + (at[0] - drag.grab[0]), drag.from[1] + (at[1] - drag.grab[1])];
    // §15.2를 3D에도(리뷰 I-4): 여기서는 dispatch하지 않는다. 10 mm마다 쓰면 sceneSignature가
    // 바뀌어 층 전체를 다시 짓고(감사 §29의 480 ms/프레임) 고스트가 원본과 나눠 쓰는 지오메트리도
    // 매 프레임 다시 올라간다. 대가는 2D와 같다: 속성 패널·배너는 놓는 순간의 자리를 보여 준다.
    // 벽걸이는 커서가 벽에서 벗어나도 벽을 따라간다(rail) · 문·창은 예전처럼 벽에서 300 mm 안에서만.
    const { dir, len } = drag.rail ? wallAxis(drag.rail) : {};
    const next = drag.rail ? seatAlong(drag.rail, drag.base, snapMm(drag.base.t * len + (p[0] - drag.from[0]) * dir[0] + (p[1] - drag.from[1]) * dir[1]), drag.base.z)
      : drag.transom ? transomPatch(at, p, ev) : drag.slide ? slidePlacement(floor(), drag.base, p) : { pos: [snapMm(p[0]), snapMm(p[1])] };
    if (!next) return;             // 벽에서 300 mm 밖: 이동을 무시한다(부착을 풀지 않는다 — §17.5)
    drag.preview = next;
    showPreview();
    if (isModelDoor(drag.base) && drag.rail) readout.show(doorDragText({ base: drag.base, patch: next, wall: drag.rail, walls: floor().walls, camera: getCamera(), units: store.get().units ?? 'mm' }), ev.clientX, ev.clientY);
    else showReadout(ev, drag.slide ? 'wall' : 'floor');
    requestRender();
  }

  // 상부 유리창: 커서(at — 유리 가운데 높이의 평면)가 스텐바·기둥 사이면 그 틈 · 벽 위면 벽 속 · 아니면 끈 만큼 옮긴 자리(p · 10 mm) — 모양 · 크기 · 높이까지 바뀐다
  function transomPatch(at, p, ev) {
    const s = seatTransom(floor(), drag.base, at, { pos: [snapMm(p[0]), snapMm(p[1])], noSnap: !!ev?.ctrlKey }), it = s.item;
    return { pos: it.pos, rot: it.rot, size: it.size, z: it.z, kind: it.kind, attach: it.attach, wallId: it.wallId, t: it.t, side: it.side };
  }

  function onUp(ev) {
    if (!drag || (ev?.type === 'pointerup' && ev.button !== 0)) return;   // 오른쪽 버튼을 떼는 것은 이 드래그의 끝이 아니다(M-6)
    const { id, open, preview, wasEnabled } = drag;
    drag = null;
    dropGhost(); readout.hide(); toolbar.setBusy(false); doorBar.setBusy(false);
    if (controls) controls.enabled = wasEnabled;   // 드래그 전 값으로만 되돌린다(고정 투영 뷰의 잠금을 되살리지 않는다 — 리뷰 I-1)
    if (open) {
      // 드래그당 dispatch는 이 하나다. 트랜잭션 안이므로 record: false이고 endTransaction이 그것을
      // 되돌리기 한 단계로 닫는다 — 아무것도 움직이지 않았으면 상태가 그대로라 빈 단계도 남지 않는다.
      if (preview) updateItem(store, id, preview, { record: false });
      store.endTransaction();
      onEnd();   // 손잡이를 아이템의 새 자리로(리뷰 I-2: endTransaction은 알리지 않는다)
    }
    requestRender();
  }

  // [Esc]·Ctrl+Z는 드래그 취소다(2D selectTool.js:183-196과 같은 규칙 — 리뷰 I-5): 트랜잭션을
  // 되돌리고 메시·고스트·핸들을 시작 자리로 돌린다 → 되돌리기 단계가 남지 않는다. 키를 여기서
  // 소비하는 이유도 2D와 같다: keymap(window, 버블)이 이어서 선택을 비우거나 **한 단계 더** 되돌리면
  // 취소 한 번이 두 일을 한다. 아직 열리지 않은 드래그(클릭일 수도 있다)는 조용히 버리고 키는 넘긴다.
  function onKey(ev) {
    // ev.key가 없는 합성 이벤트에서 던지지 않게 감싼다(리뷰 m-2): 던지면 드래그 중 Ctrl을 누른 채 도는 키마다 예외가 보고되고 이 리스너의 취소 경로가 통째로 건너뛰어진다.
    if (!drag || !(ev.key === 'Escape' || ((ev.ctrlKey || ev.metaKey) && String(ev.key ?? '').toLowerCase() === 'z'))) return;
    const { open, wasEnabled } = drag;
    if (open) { drag.preview = null; showPreview(); }
    drag = null;
    dropGhost(); readout.hide(); toolbar.setBusy(false); doorBar.setBusy(false);
    if (controls) controls.enabled = wasEnabled;
    if (open) { store.cancelTransaction(); ev.stopPropagation(); ev.preventDefault(); }
    requestRender();
  }

  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointermove', onMove);
  renderer.domElement.addEventListener('pointerup', onUp);
  renderer.domElement.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey, true);   // 캡처: keymap보다 먼저 본다(destroy에서 해제한다)
  return {
    refresh,
    isDragging: () => !!drag?.open || handles.isDragging(),
    destroy() {
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey, true);
      controls?.removeEventListener?.('change', handles.fit);
      alive = false; stopFly(); dropHandle(); dropGhost(); dropReady(); readout.destroy(); toolbar.destroy(); doorBar.destroy(); handles.destroy();
    },
  };
}
