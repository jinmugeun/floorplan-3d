// @vitest-environment jsdom
import { describe, test, expect, vi } from 'vitest';
import * as THREE from 'three';
import { elevationFrame, planFrame } from '../src/geom/elevation.js';   // M-7: 프레임 규칙은 geom/에 산다(io/가 아니다)
import { orthoViewParams, createItemPicker, createDragLatch, itemMeshOf, previewItemMesh } from '../src/view3d/pick3d.js';
import { createItem, createEmptyProject, activeFloor } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { addItem } from '../src/state/floorOps.js';
import { productById } from '../src/products/catalog.js';

describe('3D 편집 계산', () => {
  test('직교 프리셋 6종의 방향과 up이 다르다', () => {
    const opts = { center: [2000, 1500], extent: 6000, height: 2300, aspect: 2 };
    const front = orthoViewParams('front', opts);
    expect(front.target).toEqual([2, 1.15, 1.5]);
    expect(front.pos[2]).toBeGreaterThan(front.target[2]);
    expect(front.up).toEqual([0, 1, 0]);
    expect(orthoViewParams('back', opts).pos[2]).toBeLessThan(front.target[2]);
    expect(orthoViewParams('left', opts).pos[0]).toBeLessThan(front.target[0]);
    expect(orthoViewParams('right', opts).pos[0]).toBeGreaterThan(front.target[0]);
    const top = orthoViewParams('top', opts);
    expect(top.pos[1]).toBeGreaterThan(top.target[1]);
    expect(top.up).toEqual([0, 0, -1]);
    expect(orthoViewParams('bottom', opts).pos[1]).toBeLessThan(top.target[1]);
    expect(orthoViewParams('bottom', opts).up).toEqual([0, 0, 1]);
  });

  test('직교 프레임은 도면 크기와 화면 비율을 따른다', () => {
    const a = orthoViewParams('front', { center: [0, 0], extent: 6000, height: 2300, aspect: 2 });
    const b = orthoViewParams('front', { center: [0, 0], extent: 12000, height: 2300, aspect: 2 });
    expect(b.halfH).toBeGreaterThan(a.halfH);
    expect(a.halfW / a.halfH).toBeCloseTo(2);
    const small = orthoViewParams('front', { center: [0, 0], extent: 100, height: 2300, aspect: 1 });
    expect(small.halfH).toBeGreaterThan(1); // 아주 작은 도면도 최소 크기를 갖는다
  });

  // 리뷰 I-3 · 감사 §37: 입면도가 "회색 띠 하나"였던 원인은 컷어웨이가 아니라 프레이밍이었다.
  // 샘플(평면 18.6 × 20.0 m · 층고 3.5 m)에서 세로 절두체 23 m · 건물 15.2%가 나왔다.
  test('입면 프레임은 건물 높이에서 나오고 도면 폭을 자르지 않는다(소수 입력)', () => {
    // 세로가 이기는 도면: 16:9 그림에서 건물이 세로의 대부분을 채운다.
    const tall = elevationFrame({ extent: 8400.5, height: 3500.25, aspect: 16 / 9 });
    expect(tall.fill).toBeGreaterThanOrEqual(0.6);
    expect(tall.halfW * 2).toBeGreaterThanOrEqual(8.4005);          // 도면 폭이 그대로 들어간다
    expect(tall.halfW / tall.halfH).toBeCloseTo(16 / 9, 9);
    // 바닥선·천장선은 그림 가운데를 기준으로 대칭이고, 둘 사이가 곧 층고다.
    expect(tall.floorFrac + tall.ceilFrac).toBeCloseTo(1, 9);
    expect(tall.floorFrac - tall.ceilFrac).toBeCloseTo(tall.fill, 9);
    expect(tall.centerY).toBeCloseTo(1.750125, 9);
    // 가로가 이기는 도면(샘플): 세로를 건물 높이로 줄이되 벽 전체가 보이게 남긴다.
    const wide = elevationFrame({ extent: 20000.5, height: 3500.25, aspect: 16 / 9 });
    expect(wide.halfW * 2).toBeCloseTo((20000.5 * 1.15) / 1000, 9); // 폭 여백은 15%로 그대로
    expect(wide.fill).toBeGreaterThan(0.25);                        // 예전 규칙은 0.152였다
    expect(wide.fill).toBeGreaterThan(elevationFrame({ extent: 20000.5, height: 3500.25, aspect: 16 / 9, margin: 2 }).fill);
    // orthoViewParams가 같은 값을 쓴다: 입면 넷만 바뀌고 평면도·저면도는 size 없이 부르면 예전 규칙이다(I-6).
    const opts = { center: [0, 0], extent: 20000.5, height: 3500.25, aspect: 16 / 9 };
    for (const n of ['front', 'back', 'left', 'right']) {
      expect(orthoViewParams(n, opts).halfH).toBeCloseTo(wide.halfH, 9);
      expect(orthoViewParams(n, opts).target[1]).toBeCloseTo(wide.centerY, 9);
    }
    const plan = (Math.max(20000.5, 2000) * 1.15) / 1000;
    expect(orthoViewParams('top', opts).halfH).toBeCloseTo(plan / 2, 9);
    expect(orthoViewParams('bottom', opts).halfH).toBeCloseTo(plan / 2, 9);
  });


  // 최종 리뷰 I-6(Task 10 N-4): 평면·저면 절두체가 max(가로, 세로)라 가로로 납작한 도면이
  // 가로·세로 모두 22%만 찼다(시방서의 천장 평면도가 그 크기로 인쇄됐다). size를 받으면 planFrame이 잡는다.
  test('평면·저면 프레임은 size를 받으면 도면의 가로·세로로 잡는다(소수 좌표)', () => {
    const size = [20000.5, 5000.25], aspect = 4;
    const opts = { center: [0, 0], extent: Math.max(...size), height: 3500.25, aspect, size };
    const fr = planFrame({ width: size[0], depth: size[1], aspect });
    for (const n of ['top', 'bottom']) {
      const p = orthoViewParams(n, opts);
      expect(p.halfH).toBeCloseTo(fr.halfH, 9);
      expect(p.halfW).toBeCloseTo(fr.halfW, 9);
      expect(p.halfW / p.halfH).toBeCloseTo(aspect, 9);              // 절두체 비율은 그림 비율 그대로다
      expect(size[0] / 1000 / (2 * p.halfW)).toBeGreaterThanOrEqual(0.8);   // 예전에는 0.22였다
      expect(size[1] / 1000 / (2 * p.halfH)).toBeGreaterThanOrEqual(0.8);
    }
    // 입면 넷은 size를 줘도 건물 높이에서 나온다(planFrame을 타지 않는다).
    expect(orthoViewParams('front', opts).halfH).toBeCloseTo(elevationFrame({ extent: opts.extent, height: opts.height, aspect }).halfH, 9);
    // 카메라 거리·시선은 예전 그대로다(extent만 본다).
    expect(orthoViewParams('top', opts).pos).toEqual(orthoViewParams('top', { ...opts, size: null }).pos);
  });
  test('모르는 이름은 정면으로 떨어진다', () => {
    const p = orthoViewParams('없음', { center: [0, 0], extent: 6000, height: 2300, aspect: 1 });
    expect(p.pos[2]).toBeGreaterThan(0);
    expect(p.up).toEqual([0, 1, 0]);
  });
});

// 몸체 드래그(bodyDrag.js)와 손잡이(handles/)가 나눠 쓰는 조각들(리뷰 I-4 · Task 6 리뷰 M-4).
describe('드래그 미리보기의 순수 조각', () => {
  test('previewItemMesh는 패치의 pos·z·rot만 적용하고 나머지는 아이템 값을 쓴다', () => {
    const item = { pos: [1000.5, 2000.25], z: 700, size: [600, 600, 900], rot: 0 };
    const obj = new THREE.Object3D();
    expect(previewItemMesh(obj, item, { pos: [2000, 3000] })).toBe(obj);
    expect(obj.position.x).toBeCloseTo(2, 6);
    expect(obj.position.y).toBeCloseTo((700 + 450) / 1000, 6);   // items3d.js와 같은 수식(z + 높이/2)
    expect(obj.position.z).toBeCloseTo(3, 6);
    previewItemMesh(obj, item, { rot: 90 });
    expect(obj.rotation.y).toBeCloseTo(-Math.PI / 2, 6);
    expect(obj.position.x).toBeCloseTo(1.0005, 6);               // 패치에 없는 필드는 아이템 값으로
    expect(previewItemMesh(null, item)).toBeNull();
    expect(previewItemMesh(obj, null)).toBeNull();
  });

  test('itemMeshOf는 items 그룹에서 그 아이템의 오브젝트만 찾는다', () => {
    const group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items);
    const a = new THREE.Object3D(); a.userData.itemId = 'i1'; items.add(a);
    expect(itemMeshOf(group, 'i1')).toBe(a);
    expect(itemMeshOf(group, 'i2')).toBeNull();   // 개구부처럼 메시가 없는 아이템
    expect(itemMeshOf(null, 'i1')).toBeNull();
  });
});

function setupPicker() {
  const store = createStore(createEmptyProject());
  const ui = createUiState();
  const domElement = document.createElement('div'); document.body.appendChild(domElement);
  // jsdom에는 포인터 캡처가 없다. TransformControls가 같은 요소의 pointer 이벤트를 듣고 부른다.
  domElement.setPointerCapture = () => {}; domElement.releasePointerCapture = () => {}; domElement.hasPointerCapture = () => false;
  const scene = new THREE.Scene();
  const persp = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const ortho2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  let useOrtho = false, mode = 'iso';
  const getCamera = vi.fn(() => (useOrtho ? ortho2 : persp));
  const dragLatch = createDragLatch();
  const picker = createItemPicker({ renderer: { domElement }, getCamera, store, ui, getGroup: () => null, getMode: () => mode, dragLatch });
  return {
    store, ui, scene, picker, dragLatch, getCamera, persp, ortho2, domElement,
    setOrtho: v => { useOrtho = v; }, setMode: m => { mode = m; },
    click: (x, y) => {
      domElement.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: x, clientY: y }));
      domElement.dispatchEvent(new MouseEvent('pointerup', { button: 0, clientX: x, clientY: y }));
    },
  };
}

describe('3D 아이템 피커', () => {
  test('1인칭에서는 클릭·우클릭이 선택을 건드리지 않는다', () => {
    const a = setupPicker();
    const id = addItem(a.store, createItem(productById('sofa-3'), { pos: [0, 0] }));
    a.ui.set({ selection: { type: 'item', id } });
    a.setMode('fp');
    a.click(10, 10);
    expect(a.ui.get().selection).toEqual({ type: 'item', id });
    const menuEv = new MouseEvent('contextmenu', { button: 2, clientX: 10, clientY: 10, cancelable: true });
    a.domElement.dispatchEvent(menuEv);
    expect(a.ui.get().selection).toEqual({ type: 'item', id });   // 메뉴도 선택도 없다
    expect(menuEv.defaultPrevented).toBe(true);    // 2026-11-16 ui/rightClick.js: 캔버스에서는 브라우저 기본 메뉴(뒤로·새로고침)를 늘 막는다
  });

  test('손잡이를 끌고 놓은 클릭은 선택을 풀지 않는다 · 빗장은 한 번만(오른쪽 버튼을 떼는 경로로도) 쓰인다', () => {
    const a = setupPicker(), sel = { type: 'item', id: 'x' };
    a.ui.set({ selection: sel });
    a.dragLatch.arm(); a.click(10, 10);
    expect(a.ui.get().selection).toEqual(sel);
    a.click(10, 10);                                      // 다음 클릭은 평소처럼 빈 곳을 눌러 선택을 비운다
    expect(a.ui.get().selection).toBeNull();
    a.ui.set({ selection: sel });
    a.dragLatch.arm();
    a.domElement.dispatchEvent(new MouseEvent('pointerup', { button: 2, clientX: 10, clientY: 10 }));   // 오른쪽 버튼 up이 빗장을 소모한다
    a.click(10, 10);
    expect(a.ui.get().selection).toBeNull();
  });

  test('피커는 씬에 아무것도 두지 않고, destroy 뒤에는 클릭을 듣지 않는다(손잡이는 handles/ · bodyDrag가 맡는다)', () => {
    const a = setupPicker();
    expect(a.scene.children).toHaveLength(0);
    a.ui.set({ selection: { type: 'item', id: 'x' } });
    a.picker.destroy();
    a.click(10, 10);
    expect(a.ui.get().selection).toEqual({ type: 'item', id: 'x' });
  });
});

// 마감재 적용 모드에서는 아이템 피커가 물러나고 그 클릭·우클릭을 면 피커가 쓴다(아키텍처 §10.3).
function setupMatPick() {
  const store = createStore(createEmptyProject()), ui = createUiState();
  const domElement = document.createElement('div'); document.body.appendChild(domElement);
  domElement.setPointerCapture = () => {}; domElement.releasePointerCapture = () => {}; domElement.hasPointerCapture = () => false;
  domElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const group = new THREE.Group(); const items = new THREE.Group(); items.name = 'items'; group.add(items);
  const id = addItem(store, createItem(productById('sofa-3'), { pos: [1000.5, 2000.25] }));
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  box.userData.itemId = id; items.add(box);
  scene.add(group); group.updateMatrixWorld(true);
  const menu = [];
  const picker = createItemPicker({
    renderer: { domElement }, getCamera: () => camera, store, ui,
    getGroup: () => group, openMenu: (x, y, its) => menu.push(its),
  });
  return {
    store, ui, picker, menu, id, box, group,
    click: () => {
      domElement.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 100, clientY: 100 }));
      domElement.dispatchEvent(new MouseEvent('pointerup', { button: 0, clientX: 100, clientY: 100 }));
    },
    rightClick: () => { const ev = new MouseEvent('contextmenu', { button: 2, clientX: 100, clientY: 100, cancelable: true }); domElement.dispatchEvent(ev); return ev; },
  };
}

describe('마감재 적용 모드의 아이템 피커', () => {
  test('평소에는 아이템 좌클릭이 그 아이템을 고른다', () => {
    const a = setupMatPick();
    a.click();
    expect(a.ui.get().selection).toEqual({ type: 'item', id: a.id });
  });

  test('적용 모드의 좌클릭은 선택을 바꾸지 않는다(면 피커가 재질을 바른다)', () => {
    const a = setupMatPick();
    a.ui.set({ matPick: { assignment: { id: 'wood-oak', offset: [0, 0], angle: 0 } } });
    a.click();
    expect(a.ui.get().selection).toBeNull();
    expect(a.ui.get().matPick).not.toBeNull();     // 모드는 Esc까지 유지된다
  });

  // M-33: 적용 모드에서 아이템 메뉴가 뜨면 면 메뉴를 가로챈다.
  test('적용 모드의 우클릭은 아이템 메뉴를 열지 않는다', () => {
    const a = setupMatPick();
    a.ui.set({ matPick: { assignment: { id: 'wood-oak', offset: [0, 0], angle: 0 } } });
    const ev = a.rightClick();
    expect(a.menu).toHaveLength(0);
    expect(ev.defaultPrevented).toBe(true);        // 브라우저 기본 메뉴는 늘 막는다(ui/rightClick.js) — 면 피커는 defaultPrevented를 보지 않고 자기 판정으로 연다
  });
});

// Task 6 리뷰 M-4: 레이캐스터는 object.visible을 보지 않는다 — 숨긴 아이템이 광선 위에 있으면
// 모든 클릭을 이겼다. 면 피커(facePick.js:36)와 같은 규칙을 아이템 피커에도 쓴다.
test('숨긴 아이템 메시는 3D 클릭으로 잡히지 않는다', () => {
  const a = setupMatPick();
  a.box.visible = false;
  a.click();
  expect(a.ui.get().selection).toBeNull();
  a.box.visible = true;
  a.click();
  expect(a.ui.get().selection).toEqual({ type: 'item', id: a.id });
});

describe('손잡이 드래그 빗장(createDragLatch)', () => {
  test('드래그 직후 pointerup 하나만 막고, 두 피커가 같은 답을 받는다', () => {
    const l = createDragLatch();
    const up0 = {}, up1 = {}, up2 = {};
    expect(l.latched(up0)).toBe(false);   // 드래그가 없으면 아무것도 막지 않는다
    l.arm();
    expect(l.latched(up1)).toBe(true);
    expect(l.latched(up1)).toBe(true);    // 같은 이벤트를 두 피커가 물어본다
    expect(l.latched(up2)).toBe(false);   // 다음 클릭부터는 평소대로
    expect(l.latched(up2)).toBe(false);
  });
});
