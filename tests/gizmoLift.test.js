// @vitest-environment jsdom
// 3D 위아래 이동(2026-11-27 · 사용자 "3D에서 제품을 위아래로 옮길 수 없다"): 이동 기즈모에 초록 수직 화살표(three Y)가
// 더해지고, 그 화살표를 끌면 아이템의 z(바닥으로부터의 높이, mm)가 10 mm 격자로 바뀐다(0 아래로는 내려가지 않는다).
// 드래그 계약은 바닥면 이동과 같다: 끄는 동안 dispatch 0 · 놓을 때 한 번 · 되돌리기 한 단계 · [Esc]·Ctrl+Z는 취소.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { isLift, liftZ, liftPatch, trimTranslateHandles, LIFT_MAX_MM } from '../src/view3d/gizmoLift.js';
import { gizmoAxes, createItemPicker } from '../src/view3d/pick3d.js';
import { createItem, createEmptyProject, activeFloor } from '../src/state/schema.js';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { addItem } from '../src/state/floorOps.js';
import { productById } from '../src/products/catalog.js';

describe('위아래 이동의 순수 조각', () => {
  test('이동 기즈모는 X·Y·Z 세 축을 다 보인다(회전은 그대로 수직축만)', () => {
    expect(gizmoAxes('translate')).toEqual({ showX: true, showY: true, showZ: true });
    expect(gizmoAxes('rotate')).toEqual({ showX: false, showY: true, showZ: false });
  });

  test('isLift는 이동 모드의 Y 축 드래그만 참이다(회전 모드의 Y는 회전이다)', () => {
    expect(isLift({ mode: 'translate', axis: 'Y' })).toBe(true);
    expect(isLift({ mode: 'translate', axis: 'XZ' })).toBe(false);
    expect(isLift({ mode: 'translate', axis: 'X' })).toBe(false);
    expect(isLift({ mode: 'rotate', axis: 'Y' })).toBe(false);
    expect(isLift({ mode: 'translate', axis: null })).toBe(false);
    expect(isLift(null)).toBe(false);
  });

  test('liftZ는 10 mm 격자 · 0 이상 · 8000 이하다(속성 패널의 최대 높이와 같다)', () => {
    expect(LIFT_MAX_MM).toBe(8000);
    expect(liftZ(1234.5)).toBe(1230);
    expect(liftZ(1235.1)).toBe(1240);
    expect(liftZ(-0.4)).toBe(0);
    expect(liftZ(-350.25)).toBe(0);
    expect(liftZ(9000.5)).toBe(8000);
    expect(liftZ(NaN)).toBe(0);
  });

  test('liftPatch는 z만 바꾸고 pos·rot은 아이템 값 그대로다(소수 좌표도 반올림하지 않는다)', () => {
    const it = createItem(productById('storage-box'), { pos: [1000.5, 2000.25], rot: 30, z: 0 });   // 높이 400
    const obj = { position: { x: 1.0005, y: 0.95, z: 2.00025 }, rotation: { y: 0 } };
    const patch = liftPatch(obj, it);
    expect(patch).toEqual({ pos: [1000.5, 2000.25], z: 750, rot: 30 });
    expect(patch.pos).not.toBe(it.pos);                 // 스냅숏 배열을 그대로 넘기지 않는다
    // 높이의 절반이 10 mm 격자가 아니어도(835/2 = 417.5) z는 격자 위에 남는다.
    const odd = { ...it, size: [400, 400, 835] };
    expect(liftPatch({ position: { x: 0, y: 1.92, z: 0 } }, odd).z).toBe(1500);
    expect(liftPatch({ position: { x: 0, y: 1.93, z: 0 } }, odd).z).toBe(1510);
    // 바닥 아래로 끌어도 0에서 멈춘다.
    expect(liftPatch({ position: { x: 0, y: -0.5, z: 0 } }, it).z).toBe(0);
  });
});

function setupGizmo() {
  const store = createStore(createEmptyProject()), ui = createUiState();
  const domElement = document.createElement('div'); document.body.appendChild(domElement);
  domElement.setPointerCapture = () => {}; domElement.releasePointerCapture = () => {}; domElement.hasPointerCapture = () => false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items);
  const id = addItem(store, createItem(productById('storage-box'), { pos: [1000.5, 2000.25], z: 300 }));   // 높이 400
  const it = activeFloor(store.get()).items.find(x => x.id === id);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  mesh.userData.itemId = id;
  mesh.position.set(it.pos[0] / 1000, (it.z + it.size[2] / 2) / 1000, it.pos[1] / 1000);
  items.add(mesh); scene.add(group);
  const picker = createItemPicker({ renderer: { domElement }, getCamera: () => camera, controls: { enabled: true }, scene, store, ui, getGroup: () => group, requestRender: () => {} });
  const gizmo = scene.children.find(c => c.isTransformControlsRoot).controls;
  picker.attach({ type: 'item', id });
  const count = () => { const raw = store.dispatch.bind(store); const box = { n: 0 }; store.dispatch = (fn, opts) => { box.n += 1; return raw(fn, opts); }; return box; };
  return { store, ui, picker, gizmo, mesh, id, count, item: () => activeFloor(store.get()).items.find(x => x.id === id) };
}

describe('이동 기즈모의 핸들', () => {
  const names = grp => [...new Set(grp.children.map(o => o.name))].sort();

  test('이동 기즈모에는 X·Y·Z 화살표와 바닥 평면(XZ) 핸들만 있다 — 세로 평면·가운데 점은 없다', () => {
    const a = setupGizmo();
    const g = a.gizmo._gizmo;
    expect(names(g.gizmo.translate)).toEqual(['X', 'XZ', 'Y', 'Z']);
    expect(names(g.picker.translate)).toEqual(['X', 'XZ', 'Y', 'Z']);
    // 크기 기즈모는 손대지 않는다. 회전은 축 고리만 남긴다(2026-12-02 벽걸이 고리 셋 — 화면 방향 고리 E · 구 손잡이 XYZE는 gizmoSwing.trimRotateHandles가 뺀다).
    expect(names(g.gizmo.rotate)).toEqual(['X', 'Y', 'Z']);
    expect(names(g.gizmo.scale)).toContain('XY');
    expect(a.gizmo.showY).toBe(true);
  });

  test('trimTranslateHandles는 두 번 불러도 같고 기즈모가 없으면 0이다', () => {
    const a = setupGizmo();
    expect(trimTranslateHandles(a.gizmo)).toBe(0);      // 피커가 이미 한 번 다듬었다
    expect(trimTranslateHandles(null)).toBe(0);
    expect(trimTranslateHandles({})).toBe(0);
  });
});

describe('초록 화살표 드래그(위아래 이동)', () => {
  test('끄는 동안 dispatch는 0이고 메시만 오르며, 놓을 때 z가 한 번 커밋되고 되돌리기 한 단계로 돌아온다', () => {
    const a = setupGizmo();
    const before = a.item(), n = a.count();
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    const proxy = a.gizmo.object;
    for (const y of [0.6, 0.8, 1.0]) { proxy.position.y = y; a.gizmo.dispatchEvent({ type: 'objectChange' }); }
    expect(n.n).toBe(0);
    expect(a.mesh.position.y).toBeCloseTo(1.0, 6);       // 메시가 따라 오른다(씬을 다시 짓지 않는다)
    expect(a.mesh.position.x).toBeCloseTo(1.0005, 6);    // 바닥 위 자리는 그대로
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(n.n).toBe(1);
    expect(a.item().z).toBe(800);                        // 중심 1.0 m − 높이/2 0.2 m
    expect(a.item().pos).toEqual([1000.5, 2000.25]);     // 위아래 이동은 pos를 반올림하지도 않는다
    expect(a.item().rot).toBe(before.rot);
    a.store.undo();
    expect(a.item().z).toBe(300);
  });

  test('바닥 아래로 끌면 z는 0에서 멈추고 기즈모(프록시)도 아이템에 붙어 있다', () => {
    const a = setupGizmo();
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    const proxy = a.gizmo.object;
    proxy.position.y = -0.7; a.gizmo.dispatchEvent({ type: 'objectChange' });
    expect(proxy.position.y).toBeCloseTo(0.2, 6);        // z 0 + 높이/2
    expect(a.mesh.position.y).toBeCloseTo(0.2, 6);
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(a.item().z).toBe(0);
  });

  test('[Esc]는 위아래 드래그도 취소한다(단계 없음 · 메시 원위치)', () => {
    const a = setupGizmo();
    const before = a.store.get(), canUndo = a.store.canUndo(), n = a.count();
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    a.gizmo.object.position.y = 1.4; a.gizmo.dispatchEvent({ type: 'objectChange' });
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(a.mesh.position.y).toBeCloseTo(0.5, 6);       // z 300 + 200
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(n.n).toBe(0);
    expect(a.store.get()).toBe(before);
    expect(a.store.canUndo()).toBe(canUndo);
  });

  test('바닥면(XZ) 드래그는 예전 그대로 z를 바꾸지 않는다', () => {
    const a = setupGizmo();
    a.gizmo.axis = 'XZ';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    const proxy = a.gizmo.object;
    proxy.position.x = 1.5; a.gizmo.dispatchEvent({ type: 'objectChange' });
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(a.item().pos[0]).toBe(1500);
    expect(a.item().z).toBe(300);
  });
});
