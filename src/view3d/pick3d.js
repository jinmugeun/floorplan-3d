import * as THREE from 'three';
import { activeFloor } from '../state/schema.js';
import { RAD } from '../geom/items.js';
import { itemMenuItems } from '../ui/itemMenu.js'; import { attachRightClickMenu } from '../ui/rightClick.js';
// 입면 프레이밍의 정본은 geom/elevation.js 한 곳이다(리뷰 M-7): 시방서가 그리는 바닥선·천장선이
// 이 카메라와 같은 값을 써야 자리가 맞는다. 인쇄물 포매터(io/specSheet.js)가 아니라 geom/에 두어
// 3D 카메라가 카탈로그·풍량까지 딸린 모듈에 의존하지 않는다(view3d → geom은 이미 여는 방향이다).
import { elevationFrame, planFrame } from '../geom/elevation.js';
import { wallPose } from '../geom/wallSwing.js';
import { isTransom } from '../geom/finish.js';
import { buildTransom } from './transom3d.js';

// items 그룹에서 아이템 하나의 오브젝트를 찾는다(조합 형상은 Group이고, 개구부는 메시가 없어 null이다).
export const itemMeshOf = (group, id) => group?.children.find(c => c.name === 'items')?.children.find(o => o.userData?.itemId === id) ?? null;

// 드래그 중 미리보기: store에 쓰지 않고 아이템 오브젝트만 옮긴다(§15.2의 프리뷰 계약을 3D에도 — 리뷰 I-4).
// 패치의 pos·z·rot을 items3d.js:53-54와 **같은 수식**으로 되돌린다(패치에 없는 필드는 아이템 값 그대로).
// size가 바뀌면(크기 손잡이 — 2026-12-02) 지은 크기(item.size)와의 비율만큼 로컬 축으로 늘린다 — 놓으면 새 크기로 다시 짓는다.
// matrixWorld까지 갱신한다: 레이캐스트(아이템·면 피커)와 다음 렌더가 최신 행렬을 본다.
export function previewItemMesh(obj, item, patch = {}) {
  if (!obj || !item) return null;
  const it = { ...item, ...patch }, ps = wallPose(it);   // 벽걸이 숙이기·눕히기(2026-12-02) — 아니면 pos · z + H/2 · rot 그대로
  obj.position.set(ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000);
  obj.rotation.set(RAD(ps.tilt), -RAD(it.rot), RAD(ps.roll), 'YXZ');
  // 퇴식구 상부 유리창(2026-12-09): 늘이면 틀 두께 · 살까지 늘어 보여 칸 크기가 바뀌는 것처럼 보였다 — 새 크기로 다시 짓는다(같은 크기는 형상 캐시 · 고스트는 아니다)
  if (obj.name === 'item' && isTransom(it) && (patch.size || patch.kind || obj.userData.sized)) {
    const fresh = buildTransom(it, { faces: it.attach === 'wall' && it.wallId ? obj.userData.faces : undefined });
    for (const c of [...obj.children]) { obj.remove(c); if (c.material?.userData?.perMesh) { c.geometry?.dispose(); c.material.dispose(); } }   // 형상 메시는 캐시 공유 · 충돌 상자 선만 이 아이템 것
    for (const c of [...fresh.children]) { c.traverse(o => { o.userData.itemId = obj.userData.itemId; }); obj.add(c); }
    obj.scale.set(it.flipH ? -1 : 1, 1, it.flipV ? -1 : 1);
    obj.userData.sized = !!(patch.size || patch.kind);
  } else if (patch.size || obj.userData.sized) {
    const k = i => it.size[i] / item.size[i];
    obj.scale.set((it.flipH ? -1 : 1) * k(0), k(2), (it.flipV ? -1 : 1) * k(1));   // items3d의 반전(로컬 x = 너비 · z = 깊이)과 같은 축
    obj.userData.sized = !!patch.size;
  }
  obj.updateMatrixWorld(true);
  return obj;
}

// 손잡이·몸체 드래그가 끝난 pointerup 하나를 막는 빗장. 아이템 피커와 면 피커가 같은 빗장을 나눠 본다:
// 한 이벤트에 두 번 물어도 같은 답을 주고(둘 다 물러난다), 다음 pointerup부터는 평소대로 선택이 된다.
export function createDragLatch() {
  let armed = false, ev = null;
  return {
    arm() { armed = true; ev = null; },
    latched(e) {
      if (!armed) return false;
      if (ev === null) { ev = e; return true; }  // 드래그 직후 첫 pointerup이 바로 이것이다
      if (ev === e) return true;                 // 다른 피커가 같은 이벤트로 다시 물었다
      armed = false; ev = null; return false;
    },
  };
}

const DIRS = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] };
const UPS = { top: [0, 0, -1], bottom: [0, 0, 1] };

// 2D 투영(정면/배면/좌/우/평면/저면) 직교 카메라 값. 모두 three 좌표(m).
// 입면(dir[1] === 0: 정면·배면·좌·우)의 세로 절두체는 **건물 높이**에서 나온다(§17.4(2) 개정 ·
// 리뷰 I-3): 평면 크기로 잡으면 층고 3.5 m 건물이 세로 23 m 화면의 15%짜리 회색 띠가 된다.
// 평면도·저면도는 size(도면의 가로·세로 mm)를 받으면 planFrame이 잡는다(최종 리뷰 I-6): 예전
// 규칙(max(가로, 세로))은 폭 20 m · 깊이 5 m 도면을 가로·세로 모두 22%로 그렸다. size를 주지
// 않는 부름은 옛 규칙 그대로다(두 호출자 view3d.renderImage·orthoView.setOrthoView가 모두 준다).
export function orthoViewParams(name, { center = [0, 0], extent = 6000, height = 2300, aspect = 1, size = null } = {}) {
  const dir = DIRS[name] ?? DIRS.front;
  const up = UPS[name] ?? [0, 1, 0];
  const span = (Math.max(extent, 2000) * 1.15) / 1000;
  const target = [center[0] / 1000, height / 2000, center[1] / 1000];
  const dist = span * 2 + 10;
  const fr = dir[1] === 0 ? elevationFrame({ extent, height, aspect })
    : size ? planFrame({ width: size[0], depth: size[1], aspect }) : null;
  return {
    target, up, dist,
    pos: [target[0] + dir[0] * dist, target[1] + dir[1] * dist, target[2] + dir[2] * dist],
    halfH: fr ? fr.halfH : span / 2,
    halfW: fr ? fr.halfW : (span / 2) * aspect,
  };
}

// 3D에서 아이템을 고르고(클릭) 우클릭 메뉴를 연다. 옮기기·돌리기·크기는 손잡이(handles/)와 몸체 끌기(bodyDrag.js)가 맡는다. 렌더러·카메라는 view3d가 준다.
// getCamera는 매번 읽는다: 투영 전환(persp/ortho)과 2D 투영 뷰가 카메라를 바꾼다.
export function createItemPicker({ renderer, getCamera, store, ui, getGroup, getMode = () => 'iso', openMenu = () => {}, itemActions = {}, dragLatch = createDragLatch() }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pointFrom = ev => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, getCamera());
    const g = getGroup()?.children.find(c => c.name === 'items'); g?.updateMatrixWorld();   // 다시 지은 직후(렌더 전) 클릭도 맞아야 한다
    // 조합 형상은 Group이라 재귀로 맞힌다. 엣지 선(LineSegments)은 건너뛴다 — Raycaster의 Line
    // 허용치는 월드 1 m라 선이 먼 거리에서 엉뚱하게 이긴다. visible도 여기서 본다(레이캐스터는
    // 보지 않으므로 숨긴 아이템이 모든 픽을 이겼다 — facePick.js:36과 같은 규칙, Task 6 리뷰 M-4).
    const hit = g ? ray.intersectObjects(g.children, true).find(x => x.object.isMesh && x.object.visible) : null;
    return hit?.object?.userData?.itemId ?? null;
  };

  let down = null;
  const placing = () => ui.get().tool === 'place';   // 배치 도구가 켜진 동안 3D 클릭·우클릭은 3D 배치(place3d.js)의 몫이다
  const onDown = ev => { if (getMode() === 'fp' || ui.get().matPick || placing()) return; if (ev.button === 0) down = [ev.clientX, ev.clientY]; };
  const onUp = ev => {
    const latched = dragLatch.latched(ev); // 빗장은 어느 경로로 나가든 한 번만 쓴다(오른쪽 버튼·fp 진입으로 새지 않게)
    if (getMode() === 'fp' || ui.get().matPick) return; // 마감재 적용 모드의 클릭은 면 피커가 쓴다
    if (ev.button !== 0 || !down) return;
    const moved = Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4;
    down = null;
    // 궤도 회전이나 손잡이 드래그는 선택이 아니다 — 드래그가 걸어 둔 빗장(dragLatch)을 본다(면 피커도 같은 것을 본다).
    if (moved || latched) return;
    const id = pointFrom(ev);
    ui.set({ selection: id ? { type: 'item', id } : null });
  };
  const onMenu = ev => {
    if (getMode() === 'fp' || ui.get().matPick || placing()) return; // 적용 모드에서는 면 메뉴가 뜬다(아이템 메뉴가 가로채지 않는다) · 배치 중 우클릭은 배치 취소다
    const id = pointFrom(ev);
    if (!id) return;
    ev.preventDefault();
    ui.set({ selection: { type: 'item', id } });
    openMenu(ev.clientX, ev.clientY, itemMenuItems({ store, ui, ids: [id], itemActions }) ?? []);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  const offMenu = attachRightClickMenu(renderer.domElement, onMenu);   // 제자리 오른쪽 클릭에만(끌기 = 궤도 이동 · ui/rightClick.js)

  return {
    destroy() {
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      offMenu();
    },
  };
}
