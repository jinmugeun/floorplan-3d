// 3D 배치(2026-11-27 · 사용자 "3D에서 새 제품을 놓을 수 없다"): 라이브러리 타일을 누른 뒤(배치 도구) 3D 화면 위에서
// 커서를 따라오는 반투명 고스트를 보이고, 클릭하면 놓는다. 타일을 3D 화면으로 끌어 놓아도 같다.
// 규칙은 2D와 한 벌이다(state/placement.js): 커서 광선이 층 바닥면(y = 0)과 만나는 점이 2D의 클릭 점이고, 그 점에서
// placeGhost → commitPlace가 2D 배치 도구와 똑같이 돈다(필드·스냅·Ctrl·벽 부착·천장 z·선택·되돌리기 한 단계).
// 벽 부착 제품만 보이는 벽을 먼저 본다: 벽을 가리킨 광선은 바닥면과 벽 뒤에서 만나 300 mm 밖이 되기 때문이다.
// 끌어 놓기는 2D와 같은 배선(app/dndActions.js)에 3D 점을 넘길 뿐이다. 클릭 = 누른 자리에서 놓기(4 px 안) —
// 끌면 예전처럼 궤도 회전이다. 끝내기: [Esc](배치 도구의 onKey가 keymap에서 받는다)·제자리 오른쪽 클릭·안내 문구.
// 1인칭과 고정 투영 뷰(정면·평면 도면)에서는 물러난다(편집하지 않는 화면 — bodyDrag.js와 같은 규칙).
// 피커 셋(pick3d·facePick·bodyDrag)은 배치 도구가 켜진 동안 클릭·우클릭에서 물러난다(ui.tool === 'place').
import * as THREE from 'three';
import { activeFloor } from '../state/schema.js';
import { placeGhost, commitPlace } from '../state/placement.js';
import { productById } from '../products/catalog.js';
import { itemMesh, collideBox } from './items3d.js';
import { perfSettings } from './perfMode.js';
import { templateOf } from './itemAssets.js';
import { dragPointOnPlane, makeGhost, DRAG_MIN_PX } from './bodyDrag.js';
import { previewItemMesh } from './pick3d.js';
import { attachRightClickMenu } from '../ui/rightClick.js';
import { toast as showToast } from '../ui/toast.js';
import { DROP_NEEDS_WALL } from '../ui/messages.js';
import { TRANSOM_ID } from '../geom/finish.js';

export const PLACE_GHOST_OPACITY = 0.6;   // 2D 배치 고스트(placeTool.drawGhost의 alpha)와 같은 값
export const PLACE_OUTLINE = '#14b8c4';   // 2D 배치 고스트 윤곽(view2d COLORS.wallSel)과 같은 색
const WALL_MESHES = new Set(['wall', 'wallFace', 'wallRegion', 'wallTop']);   // facePick.FACE_NAMES의 벽 몫(build.js가 붙인다)

// 화면 광선 → 배치 점(월드 mm [x, y]). 벽 부착 제품은 보이는 벽 메시를 먼저 맞힌다(컷어웨이가 숨긴 벽은 거른다 —
// 레이캐스터는 visible을 보지 않는다). 그 밖은 층 바닥면 y = 0과의 교점이다. 바닥면과 만나지 않으면(하늘) null.
export function placePoint(raycaster, group, product) {
  if (product?.attach === 'wall' && group) {
    const walls = group.children.filter(o => WALL_MESHES.has(o.name) && o.visible && o.userData.wallId);
    const hit = raycaster.intersectObjects(walls, false)[0];
    if (hit) return [hit.point.x * 1000, hit.point.z * 1000];
  }
  // 퇴식구 상부 유리창(2026-12-09): 유리 가운데 높이의 수평면 — 스텐바 사이 위쪽을 가리키면 그 아래 바닥이 아니라 그 자리(geom/transomSeat.js가 틈 · 벽을 찾는다)
  if (product?.id === TRANSOM_ID) { const at = dragPointOnPlane(raycaster, ((product.zDefault ?? 0) + product.size[2] / 2) / 1000); if (at) return at; }
  return dragPointOnPlane(raycaster, 0);
}

// 배치 고스트 = 제품 메시의 반투명 복제(makeGhost — 재질만 복제한다) + 아이템 크기 윤곽 상자. 윤곽은 깊이 검사를 끈다:
// 벽 두께 안에 박히는 문·창(embed)은 몸체가 벽 속에 숨는다. 메시가 없는 개구부는 윤곽만 있다.
export function buildPlaceGhost(item, { assets = true, faces } = {}) {
  const body = itemMesh(item, { assets, faces });
  const g = body ? makeGhost(body, PLACE_GHOST_OPACITY) : new THREE.Group();
  g.name = 'placeGhost';
  const line = collideBox(item, PLACE_OUTLINE);
  line.material.depthTest = false; line.renderOrder = 10;
  g.add(line);
  return previewItemMesh(g, item);
}

// 고스트 정리: 복제 재질과 윤곽 재질은 모두 이 고스트 것이다. 지오메트리는 disposeGroup과 같은 규칙(스프라이트·공유 제외)이다.
function disposeGhost(g) {
  g.traverse(o => {
    if (o.geometry && !o.isSprite && !o.userData.shared) o.geometry.dispose();
    for (const m of [].concat(o.material ?? [])) m.dispose?.();
  });
}

export function createPlace3D({ renderer, getCamera, getGroup, scene, store, ui, getProduct = () => null, onDone = () => {}, onDragOver = () => {}, onDrop = () => {}, onDragLeave = () => {}, getMode = () => 'iso', isOrtho = () => false, requestRender = () => {}, toast = showToast }) {
  const dom = renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let ghost = null, down = null;
  const editable = () => getMode() !== 'fp' && !isOrtho();
  const placing = () => (ui.get().tool === 'place' && editable() ? getProduct() ?? null : null);
  const dragged = () => productById(ui.get().dragProduct ?? '') ?? null;   // dragover에서는 dataTransfer.getData가 막혀 있다(dndActions와 같다)
  const assetsOn = () => { const v = store.get().view ?? {}; return v.v3?.assets !== false && perfSettings(v.perfMode).assets; };   // buildItems와 같은 규칙
  const pointAt = (ev, product) => {
    const r = dom.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / (r.width || 1)) * 2 - 1, -((ev.clientY - r.top) / (r.height || 1)) * 2 + 1);
    ray.setFromCamera(ndc, getCamera());
    getGroup()?.updateMatrixWorld();   // 다시 지은 직후(렌더 전) 광선도 맞아야 한다
    return placePoint(ray, getGroup(), product);
  };
  const hide = () => { if (!ghost) return; scene.remove(ghost); disposeGhost(ghost); ghost = null; requestRender(); };

  // 고스트를 점 p로. 제품이 바뀌거나 실사 모델이 도착하면(템플릿 유무가 바뀌면) 새로 짓고, 아니면 자리만 옮긴다.
  function show(product, p, ev) {
    const { item, faces } = placeGhost(activeFloor(store.get()), product, p, { noSnap: !!ev?.ctrlKey });   // faces: 자동문만(틀이 벽면 앞에 선다)
    const assets = assetsOn(), key = `${product.id}|${assets && templateOf(product.id) ? 1 : 0}${faces ? `|${faces.front}|${faces.back}|${item.flipH}` : ''}${product.id === TRANSOM_ID ? `|${item.kind}|${item.size.join('x')}|${item.pane}` : ''}`;   // 상부 유리창: 맞춘 크기 · 모양이 바뀌면 고스트도 새로
    if (ghost?.userData.key !== key) { hide(); ghost = buildPlaceGhost(item, { assets, faces }); ghost.userData.key = key; ghost.userData.productId = product.id; scene.add(ghost); }
    previewItemMesh(ghost, item);
    requestRender();
  }

  function onMove(ev) {
    const product = placing();
    if (!product) { hide(); return; }
    const p = pointAt(ev, product);
    if (p) show(product, p, ev);       // 하늘을 가리키는 동안은 마지막 자리에 둔다
  }
  function onDown(ev) { down = ev.button === 0 && placing() ? [ev.clientX, ev.clientY] : null; }
  function onUp(ev) {
    const start = down; down = null;
    const product = placing();
    if (ev.button !== 0 || !start || !product) return;
    if (Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > DRAG_MIN_PX) return;   // 궤도 회전은 배치가 아니다
    const p = pointAt(ev, product);
    if (!p) return;
    const id = commitPlace(store, ui, product, placeGhost(activeFloor(store.get()), product, p, { noSnap: !!ev.ctrlKey }));
    if (!id) { toast(DROP_NEEDS_WALL); return; }   // 2D와 같다: 도구는 켜진 채 남는다
    hide();
    onDone(id);
  }
  // 제자리 오른쪽 클릭 = 배치 취소(2D 배치 도구의 onContextMenu와 같다). 오른쪽 끌기는 그대로 화면 이동이다(ui/rightClick.js).
  const offMenu = attachRightClickMenu(dom, () => { if (!placing()) return; hide(); onDone(); });

  // 끌어 놓기(§14.11): 점만 3D에서 구해 2D와 같은 배선에 넘긴다. 1인칭·고정 투영 뷰에서는 받지 않는다.
  // stopPropagation은 부르지 않는다: 같은 드롭이 바깥 #canvasWrap의 파일 드롭 경로까지 가야 한다(view2d와 같다).
  function onDragOverEv(ev) {
    const product = dragged();
    if (!product || !editable()) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
    const p = pointAt(ev, product);
    if (!p) return;
    onDragOver(p);            // 배치 도구를 켜고 그 고스트를 옮긴다(dndActions.arm)
    show(product, p, null);   // 끌어 놓기는 Ctrl을 보지 않는다(dndActions와 같다)
  }
  function onDropEv(ev) {
    const product = dragged();
    if (!product || !editable()) return;
    ev.preventDefault();
    const p = pointAt(ev, product);
    hide();
    if (p) onDrop(p); else onDragLeave();   // 바닥 밖에 놓으면 놓지 않고 드래그 전 도구로 되돌린다
  }
  function onDragLeaveEv() { hide(); onDragLeave(); }

  // 도구가 다른 데서 끝나거나([Esc]·안내 문구·다른 도구) 제품이 바뀌거나 2D로 가면 고스트를 거둔다(돌아왔을 때 옛 자리에 남지 않게).
  const offUi = ui.subscribe(() => { const product = placing(); if (ghost && (ghost.userData.productId !== product?.id || ui.get().mode === '2d')) hide(); });
  const on = [['pointermove', onMove], ['pointerdown', onDown], ['pointerup', onUp], ['dragover', onDragOverEv], ['drop', onDropEv], ['dragleave', onDragLeaveEv]];
  for (const [t, f] of on) dom.addEventListener(t, f);
  return {
    isActive: () => !!placing(),
    destroy() { for (const [t, f] of on) dom.removeEventListener(t, f); offMenu(); offUi(); hide(); },
  };
}
