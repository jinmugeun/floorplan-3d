// @vitest-environment jsdom
// 3D 배치(2026-11-27 · 사용자 "3D에서 새 제품을 놓을 수 없다"): 배치 도구가 켜진 동안 3D 화면 위에서 커서를 따라오는
// 고스트를 보이고, 클릭(또는 끌어 놓기)이 2D와 같은 결과로 놓는다 — 커서 광선이 층 바닥면과 만나는 점이 2D의 클릭 점이다.
// 피커 셋(아이템 → 면 → 몸체 드래그)과 3D 배치를 view3d와 같은 순서로 한 요소에 건다. WebGL은 쓰지 않는다.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { buildFloorGroup } from '../src/view3d/build.js';
import { createItemPicker, createDragLatch } from '../src/view3d/pick3d.js';
import { createFacePicker } from '../src/view3d/facePick.js';
import { createBodyDrag, dragPointOnPlane, makeGhost, GHOST_OPACITY } from '../src/view3d/bodyDrag.js';
import { createPlace3D, placePoint, buildPlaceGhost, PLACE_GHOST_OPACITY, PLACE_OUTLINE } from '../src/view3d/place3d.js';
import { placeGhost } from '../src/state/placement.js';
import { setCanvasFactory, clearTextureCache } from '../src/materials/texture.js';
import { DROP_NEEDS_WALL } from '../src/ui/messages.js';

function fakeCanvas() {
  const ctx = { fillStyle: '', strokeStyle: '', lineWidth: 1, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, fillText() {}, measureText: () => ({ width: 10 }), save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {}, createLinearGradient: () => ({ addColorStop() {} }), getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {} };
  return { width: 0, height: 0, getContext: () => ctx };
}
beforeAll(() => setCanvasFactory(fakeCanvas));
afterAll(() => { clearTextureCache(); setCanvasFactory(null); });

const noId = it => ({ ...it, id: '-' });

// 방 4000 × 3000(벽 두께 200) · 위에서 내려보는 직교 카메라 · 화면 한가운데(100, 100)가 카메라 중심 광선이다.
function setup({ mode = 'iso', ortho = false, product = 'sofa-3', tool = 'place' } = {}) {
  const store = createStore(createEmptyProject()), ui = createUiState();
  addWalls(store, rectWalls([0, 0], [4000.5, 3000.25], 200));
  const group = buildFloorGroup(activeFloor(store.get()), store.get().view);
  const domElement = document.createElement('div'); document.body.appendChild(domElement);
  domElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });
  domElement.setPointerCapture = () => {}; domElement.releasePointerCapture = () => {}; domElement.hasPointerCapture = () => false;
  const scene = new THREE.Scene(); scene.add(group); group.updateMatrixWorld(true);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  const aim = (from, to, up = [0, 1, 0]) => { camera.up.set(...up); camera.position.set(...from); camera.lookAt(new THREE.Vector3(...to)); camera.updateMatrixWorld(); };
  const aimDown = (x, y) => aim([x / 1000, 10, y / 1000], [x / 1000, 0, y / 1000], [0, 0, -1]);
  let pending = productById(product);
  const done = [], toasts = [], drags = [], menus = [];
  const common = { renderer: { domElement }, getCamera: () => camera, scene, getGroup: () => group, store, ui, requestRender: () => {}, getMode: () => mode, openMenu: (x, y, its) => menus.push(its) };
  const dragLatch = createDragLatch(), controls = { enabled: true };
  const picker = createItemPicker({ ...common, controls, dragLatch });
  const face = createFacePicker({ ...common, dragLatch });
  const body = createBodyDrag({ ...common, controls, dragLatch, isOrtho: () => ortho, toast: () => {} });
  const placer = createPlace3D({
    ...common, isOrtho: () => ortho, toast: m => toasts.push(m),
    getProduct: () => pending,
    onDone: id => { done.push(id ?? null); ui.set({ tool: 'select' }); },   // main.js: setTool('select')
    onDragOver: p => drags.push(['over', p]), onDrop: p => drags.push(['drop', p]), onDragLeave: () => drags.push(['leave']),
  });
  ui.set({ tool, mode });                                // main.setMode가 ui.mode와 view3d 모드를 함께 바꾼다
  const fire = (type, x = 100, y = 100, extra = {}) => { const ev = new MouseEvent(type, { clientX: x, clientY: y, cancelable: true, bubbles: true, ...extra }); domElement.dispatchEvent(ev); return ev; };
  const dragEv = (type, x = 100, y = 100) => { const ev = new MouseEvent(type, { clientX: x, clientY: y, cancelable: true, bubbles: true }); ev.dataTransfer = { dropEffect: 'none' }; domElement.dispatchEvent(ev); return ev; };
  return {
    store, ui, scene, group, picker, face, body, placer, aim, aimDown, done, toasts, drags, menus, fire, dragEv, domElement,
    floor: () => activeFloor(store.get()), setProduct: id => { pending = productById(id); },
    setMode: m => { mode = m; }, setOrtho: v => { ortho = v; },
    ghost: () => scene.children.find(c => c.name === 'placeGhost') ?? null,
    move: (x = 100, y = 100, extra) => fire('pointermove', x, y, { button: -1, ...extra }),
    click: (x = 100, y = 100, to = null, extra = {}) => { fire('pointerdown', x, y, { button: 0, ...extra }); const [ux, uy] = to ?? [x, y]; fire('pointerup', ux, uy, { button: 0, ...extra }); },
    rightClick: (x = 100, y = 100) => { fire('pointerdown', x, y, { button: 2 }); fire('pointerup', x, y, { button: 2 }); return fire('contextmenu', x, y, { button: 2 }); },
  };
}

describe('placePoint(화면 광선 → 배치 점)', () => {
  test('바닥 제품은 층 바닥면(y = 0)과 만나는 점이다(소수 좌표)', () => {
    const a = setup();
    const ray = new THREE.Raycaster(new THREE.Vector3(1.0005, 5, 2.00025), new THREE.Vector3(0, -1, 0));
    const p = placePoint(ray, a.group, productById('sofa-3'));
    expect(p[0]).toBeCloseTo(1000.5, 6);
    expect(p[1]).toBeCloseTo(2000.25, 6);
    expect(placePoint(ray, a.group, productById('light-pendant'))).toEqual(dragPointOnPlane(ray, 0));   // 천장 제품도 바닥 점(2D의 평면 점)
  });

  test('벽 부착 제품은 보이는 벽을 먼저 본다 — 벽을 가리키면 그 벽의 면 위 점이다', () => {
    const a = setup();
    // 방 안에서 남쪽 벽(z ≈ 0)을 수평으로 겨눈다: 바닥면과는 평행이라 바닥 점이 없다.
    const ray = new THREE.Raycaster(new THREE.Vector3(2.0, 1.5, 1.5), new THREE.Vector3(0, 0, -1));
    expect(dragPointOnPlane(ray, 0)).toBeNull();
    const p = placePoint(ray, a.group, productById('hood-wall'));
    expect(p[0]).toBeCloseTo(2000, 3);
    expect(p[1]).toBeGreaterThan(90);                    // 안쪽 면(벽 축 + 두께/2 ≈ 100) 근처
    expect(p[1]).toBeLessThan(110);
    // 바닥 제품은 벽을 보지 않는다(같은 광선이면 바닥 점이 없다).
    expect(placePoint(ray, a.group, productById('sofa-3'))).toBeNull();
    // 컷어웨이로 숨긴 벽은 맞히지 않는다(레이캐스터는 visible을 보지 않는다).
    for (const m of a.group.children) if (m.userData.wallId) m.visible = false;
    expect(placePoint(ray, a.group, productById('hood-wall'))).toBeNull();
  });
});

describe('buildPlaceGhost', () => {
  test('제품 고스트는 반투명(2D 고스트와 같은 0.6) + 윤곽 상자이고 원본 재질을 물들이지 않는다', () => {
    expect(PLACE_GHOST_OPACITY).toBe(0.6);
    expect(PLACE_OUTLINE).toBe('#14b8c4');
    const item = createItem(productById('storage-box'), { pos: [1000.5, 2000.25] });
    const g = buildPlaceGhost(item, { assets: false });
    expect(g.name).toBe('placeGhost');
    const mats = []; g.traverse(o => { if (o.isMesh) mats.push(...[].concat(o.material)); });
    expect(mats.length).toBeGreaterThan(0);
    expect(mats.every(m => m.transparent && m.opacity === PLACE_GHOST_OPACITY && m.depthWrite === false)).toBe(true);
    const line = g.getObjectByName('collideBox');
    expect(line.material.depthTest).toBe(false);         // 벽 두께 안에 박히는 문·창도 윤곽은 보인다
    expect(line.material.color.getHexString()).toBe('14b8c4');
    expect(g.position.x).toBeCloseTo(1.0005, 6);
    // 메시가 없는 개구부도 윤곽 상자는 있다.
    const hole = buildPlaceGhost(createItem(productById('door-swing-900'), { pos: [0, 0] }), { assets: false });
    expect(hole.getObjectByName('collideBox')).toBeTruthy();
  });

  test('makeGhost는 불투명도를 받을 수 있고 기본은 그대로 0.25다(몸체 드래그의 원위치 고스트)', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    expect(makeGhost(mesh).material.opacity).toBe(GHOST_OPACITY);
    expect(makeGhost(mesh, 0.6).material.opacity).toBe(0.6);
  });
});

describe('3D 배치', () => {
  test('커서를 따라 고스트가 뜨고 클릭이 그 바닥 점에 2D와 같은 아이템을 놓는다(선택 · 도구 끝 · 되돌리기 한 단계)', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.move();
    const ghost = a.ghost();
    expect(ghost).toBeTruthy();
    expect(a.group.children).not.toContain(ghost);       // 층 그룹 밖(다시 지어도 남지 않는다 · 피커가 맞히지 않는다)
    const expected = placeGhost(a.floor(), productById('sofa-3'), [2000.25, 1500.75]).item;
    expect(ghost.position.x).toBeCloseTo(expected.pos[0] / 1000, 3);
    expect(ghost.position.z).toBeCloseTo(expected.pos[1] / 1000, 3);
    a.click();
    const items = a.floor().items;
    expect(items).toHaveLength(1);
    expect(noId(items[0])).toEqual(noId({ ...expected, pos: [Math.round(expected.pos[0]), Math.round(expected.pos[1])] }));
    expect(a.ui.get().selection).toEqual({ type: 'item', id: items[0].id });   // 면 피커가 방 선택으로 덮어쓰지 않는다
    expect(a.done).toEqual([items[0].id]);
    expect(a.ghost()).toBeNull();                        // 도구가 끝나면 고스트도 없다
    a.store.undo();
    expect(a.floor().items).toHaveLength(0);
  });

  test('벽 근처 바닥 제품은 2D처럼 벽면에 스냅하고 Ctrl은 스냅을 끈다', () => {
    const a = setup();
    a.aimDown(2000.25, 560.75);
    a.click();
    expect(a.floor().items[0].pos[1]).toBe(550);         // 깊이 900 → 위 모서리가 벽 안쪽 면 100에 붙는다(placeTool.test.js와 같은 값)
    const b = setup();
    b.aimDown(2000.25, 560.75);
    b.click(100, 100, null, { ctrlKey: true });
    expect(b.floor().items[0].pos).toEqual([2000, 561]);   // .5가 아닌 소수: 광선 교점의 부동소수 오차(2000.2499…)가 반올림을 바꾸지 않는다
  });

  test('궤도 회전(끌기)은 배치가 아니다', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.click(100, 100, [150, 120]);
    expect(a.floor().items).toHaveLength(0);
    expect(a.ui.get().tool).toBe('place');
  });

  test('벽 부착 제품은 가리킨 벽에 붙고, 벽이 없는 곳에서는 놓지 않고 2D와 같은 문구로 알린다(도구는 남는다)', () => {
    const a = setup({ product: 'hood-wall' });
    a.aimDown(2000.25, 1500.75);                          // 방 한가운데 바닥: 300 mm 안에 벽이 없다
    a.click();
    expect(a.floor().items).toHaveLength(0);
    expect(a.toasts).toEqual([DROP_NEEDS_WALL]);
    expect(a.ui.get().selection).toBeNull();             // 놓지 못한 클릭이 방·벽을 고르지도 않는다(피커가 물러난다)
    expect(a.ui.get().tool).toBe('place');
    a.aim([2.0, 1.5, 1.5], [2.0, 1.5, -1]);              // 방 안에서 남쪽 벽을 겨눈다
    a.click();
    const south = a.floor().walls.find(w => w.a[1] === 0 && w.b[1] === 0);
    const it = a.floor().items[0];
    expect(it.wallId).toBe(south.id);
    expect(it.side).toBe(1);                             // 방 쪽 면
    expect(it.z).toBe(1500);                             // 카탈로그 높이 그대로(2D와 같다)
    expect(a.done).toEqual([it.id]);
  });

  test('천장 제품은 2D처럼 층 높이에 매달린다', () => {
    const a = setup({ product: 'light-pendant' });
    a.aimDown(2000.25, 1500.75);
    a.click();
    expect(a.floor().items[0].z).toBe(a.floor().height - 600);
  });

  test('제자리 오른쪽 클릭은 배치를 끝내고 아이템·면 메뉴를 열지 않는다(선택도 그대로)', () => {
    const a = setup();
    const id = addItem(a.store, createItem(productById('storage-box'), { pos: [2000.5, 1500.25] }));
    a.ui.set({ selection: { type: 'item', id } });
    a.aimDown(2000.25, 1500.75);
    a.move();
    a.rightClick();
    expect(a.done).toEqual([null]);                      // 취소 경로는 인자 없음(placeTool과 같다)
    expect(a.menus).toEqual([]);                         // 아이템 메뉴도 방 메뉴도 열리지 않는다
    expect(a.ui.get().tool).toBe('select');
    expect(a.ui.get().selection).toEqual({ type: 'item', id });
    expect(a.ghost()).toBeNull();
  });

  test('배치 중에는 기즈모가 붙지 않고 몸체 드래그·선택 클릭이 열리지 않는다', () => {
    const a = setup();
    const id = addItem(a.store, createItem(productById('storage-box'), { pos: [2000.5, 1500.25] }));
    a.ui.set({ selection: { type: 'item', id } });
    a.picker.attach({ type: 'item', id });
    const gizmo = a.scene.children.find(c => c.isTransformControlsRoot).controls;
    expect(gizmo.object).toBeUndefined();
    a.ui.set({ tool: 'select' });
    a.picker.attach({ type: 'item', id });
    expect(gizmo.object).toBeTruthy();                   // 배치가 끝나면 다시 붙는다
    a.ui.set({ tool: 'place' });
    a.fire('pointerdown', 100, 100, { button: 0 });
    expect(a.body.isDragging()).toBe(false);
  });

  test('1인칭·고정 투영 뷰·배치 도구가 아닐 때는 아무것도 하지 않는다', () => {
    for (const opt of [{ mode: 'fp' }, { ortho: true }, { tool: 'select' }]) {
      const a = setup(opt);
      a.aimDown(2000.25, 1500.75);
      a.move(); a.click();
      expect(a.ghost(), JSON.stringify(opt)).toBeNull();
      expect(a.floor().items).toHaveLength(0);
      expect(a.done).toEqual([]);
    }
  });

  test('평면 뷰어(plan)에서도 놓는다', () => {
    const a = setup({ mode: 'plan' });
    a.aimDown(2000.25, 1500.75);
    a.click();
    expect(a.floor().items).toHaveLength(1);
  });

  test('도구가 다른 데서 끝나면([Esc] — 배치 도구의 onKey) 고스트를 거둔다', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.move();
    expect(a.ghost()).toBeTruthy();
    a.ui.set({ tool: 'select' });
    expect(a.ghost()).toBeNull();
  });

  test('2D로 가면 고스트를 거둔다(3D로 돌아왔을 때 옛 자리에 남지 않는다)', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.move();
    expect(a.ghost()).toBeTruthy();
    a.ui.set({ mode: '2d' });
    expect(a.ghost()).toBeNull();
  });

  test('다른 제품으로 바꾸면 고스트를 새로 짓는다', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.move();
    const first = a.ghost();
    a.setProduct('storage-box'); a.ui.set({ tool: 'place' });
    a.move();
    expect(a.ghost()).not.toBe(first);
    expect(a.scene.children.filter(c => c.name === 'placeGhost')).toHaveLength(1);
  });

  test('destroy가 리스너와 고스트를 걷는다', () => {
    const a = setup();
    a.aimDown(2000.25, 1500.75);
    a.move();
    a.placer.destroy();
    expect(a.ghost()).toBeNull();
    a.click();
    expect(a.floor().items).toHaveLength(0);
  });
});

describe('3D 화면에 끌어 놓기', () => {
  test('dragover는 바닥 점을 2D와 같은 배선(onDragOver)에 넘기고 고스트를 띄운다 · drop은 onDrop으로 넘긴다', () => {
    const a = setup({ tool: 'select' });
    a.ui.set({ dragProduct: 'sofa-3' });
    a.aimDown(2000.25, 1500.75);
    a.ui.set({ tool: 'place' });                         // 배선(dndActions.arm)이 배치 도구를 켠 것과 같다
    const over = a.dragEv('dragover');
    expect(over.defaultPrevented).toBe(true);            // 드롭을 받는다
    expect(over.dataTransfer.dropEffect).toBe('copy');
    expect(a.drags[0][0]).toBe('over');
    expect(a.drags[0][1][0]).toBeCloseTo(2000.25, 3);
    expect(a.drags[0][1][1]).toBeCloseTo(1500.75, 3);
    expect(a.ghost()).toBeTruthy();
    a.dragEv('drop');
    expect(a.drags[1][0]).toBe('drop');
    expect(a.drags[1][1][0]).toBeCloseTo(2000.25, 3);
  });

  test('끄는 제품이 없거나 1인칭이면 받지 않는다 · 나가면 onDragLeave', () => {
    const a = setup({ tool: 'select' });
    a.aimDown(2000.25, 1500.75);
    expect(a.dragEv('dragover').defaultPrevented).toBe(false);
    a.ui.set({ dragProduct: 'sofa-3' });
    a.setMode('fp');
    expect(a.dragEv('dragover').defaultPrevented).toBe(false);
    expect(a.drags).toEqual([]);
    a.setMode('iso');
    a.dragEv('dragleave');
    expect(a.drags).toEqual([['leave']]);
  });

  test('바닥을 벗어난 곳(하늘)에 놓으면 놓지 않고 되돌린다(onDragLeave)', () => {
    const a = setup({ tool: 'place' });
    a.ui.set({ dragProduct: 'sofa-3' });
    a.aim([2, 1, 1.5], [2, 3, 1.5], [0, 0, -1]);         // 위를 본다
    a.dragEv('drop');
    expect(a.drags).toEqual([['leave']]);
  });
});
