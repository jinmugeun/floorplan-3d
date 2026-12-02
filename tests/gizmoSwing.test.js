// @vitest-environment jsdom
// 3D 기즈모로 벽걸이 기구 돌리기·올리기(2026-12-02 · 사용자 "기준축을 통해서 각도 조절 · 높이조절도 · 3D 안에서 자리배치가 까다로움").
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, normDeg, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallBaseRot, wallMount } from '../src/geom/wallSwing.js';
import { createItemPicker } from '../src/view3d/pick3d.js';
import { WALL_AXES, yawDeg, wallProxyPose, bindFreeRotate } from '../src/view3d/gizmoSwing.js';
import { wallPose } from '../src/geom/wallSwing.js';

const RAD = d => (d * Math.PI) / 180;
const made = [];
afterEach(() => { for (const m of made) { m.picker.destroy(); m.domElement.remove(); } made.length = 0; });
function setup() {
  const store = createStore(createEmptyProject()), ui = createUiState();
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById('hood-wall');
  const seat = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST);
  const id = addItem(store, createItem(p, { pos: seat.pos, wallId: seat.wallId, t: seat.t, side: seat.side, rot: seat.rot }));
  const domElement = document.createElement('div'); document.body.appendChild(domElement);
  domElement.setPointerCapture = () => {}; domElement.releasePointerCapture = () => {}; domElement.hasPointerCapture = () => false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene.add(group);
  const it0 = activeFloor(store.get()).items[0];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); mesh.userData.itemId = id;
  mesh.position.set(it0.pos[0] / 1000, (it0.z + it0.size[2] / 2) / 1000, it0.pos[1] / 1000); items.add(mesh);
  const picker = createItemPicker({ renderer: { domElement }, getCamera: () => camera, controls: { enabled: true }, scene, store, ui, getGroup: () => group, requestRender: () => {} });
  made.push({ picker, domElement });
  const gizmo = scene.children.find(c => c.isTransformControlsRoot).controls;
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  return { store, picker, gizmo, mesh, id, item, wall };
}

describe('순수 조각', () => {
  test('yawDeg는 120° 같은 큰 각도도 바로 읽는다(Euler 뒤집힘 없음)', () => {
    const o = new THREE.Object3D();
    for (const rot of [0, 30, 120, 200, 300]) { o.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -RAD(rot)); expect(yawDeg(o)).toBeCloseTo(rot, 6); }
  });
  test('프록시는 기구 가운데(기울였으면 3D 가운데 · 높이는 z + H/2)', () => {
    const a = setup(), it = { ...a.item(), roll: 30 }, ps = wallProxyPose(it), wp = wallPose(it);
    expect(ps.position[0]).toBeCloseTo(wp.pos[0] / 1000, 9);
    expect(ps.position[1]).toBeCloseTo((it.z + it.size[2] / 2) / 1000, 9);
    expect(ps.rotationY).toBeCloseTo(-RAD(it.rot), 12);
  });
  test('bindFreeRotate: Ctrl을 누르는 동안 회전 눈금을 끄고, 떼면(창이 흐려져도) 되돌린다', () => {
    const g = { rotationSnap: RAD(15), setRotationSnap(v) { this.rotationSnap = v; } };
    const off = bindFreeRotate(g, RAD(15));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control' }));
    expect(g.rotationSnap).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control' }));
    expect(g.rotationSnap).toBeCloseTo(RAD(15), 12);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control' }));
    window.dispatchEvent(new Event('blur'));
    expect(g.rotationSnap).toBeCloseTo(RAD(15), 12);
    off();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control' }));
    expect(g.rotationSnap).toBeCloseTo(RAD(15), 12);
  });
});

describe('피커에 연결', () => {
  test('벽걸이를 고르면 기즈모가 붙고 위아래 화살표만 보인다', () => {
    const a = setup();
    a.picker.attach({ type: 'item', id: a.id });
    expect(a.gizmo.object).toBeTruthy();
    expect({ showX: a.gizmo.showX, showY: a.gizmo.showY, showZ: a.gizmo.showZ }).toEqual(WALL_AXES);
  });
  test('초록 화살표로 올리면 z만 바뀌고 벽 자리는 그대로다(놓을 때 한 번 · 되돌리기 한 단계)', () => {
    const a = setup(), before = a.item();
    a.picker.attach({ type: 'item', id: a.id });
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    a.gizmo.object.position.y += 0.2; a.gizmo.dispatchEvent({ type: 'objectChange' });
    expect(document.querySelector('.drag-readout')?.textContent).toBe(`바닥에서 ${before.z + 200} mm`);   // 끄는 동안 숫자
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(document.querySelector('.drag-readout')?.hidden).toBe(true);
    expect(a.item().z).toBe(before.z + 200);
    expect([a.item().wallId, a.item().t, a.item().pos, a.item().rot]).toEqual([before.wallId, before.t, before.pos, before.rot]);
    a.store.undo();
    expect(a.item()).toEqual(before);
  });
  // 2026-12-02 사용자 "회전하는게 너무 불편하고 어려워" → 벽걸이 돌리기는 도구 막대(wallToolbar.js). 기즈모 회전 모드여도 벽걸이에는 고리가 없다.
  test('회전 모드여도 벽걸이에는 고리 없이 위아래 화살표만 · 바닥 기구로 가면 회전 모드가 돌아온다', () => {
    const a = setup();
    a.picker.setGizmoMode('rotate');
    a.picker.attach({ type: 'item', id: a.id });
    expect(a.gizmo.mode).toBe('translate');
    expect({ showX: a.gizmo.showX, showY: a.gizmo.showY, showZ: a.gizmo.showZ }).toEqual(WALL_AXES);
    const sofa = addItem(a.store, createItem(productById('sofa-3'), { pos: [3000, 2000] }));
    a.picker.attach({ type: 'item', id: sofa });
    expect(a.gizmo.mode).toBe('rotate');
    expect(a.picker.getGizmoMode()).toBe('rotate');
  });
  test('벽걸이에서 화살표가 아닌 축 이동은 무시한다(벽에서 떼지 않는다)', () => {
    const a = setup(), before = a.item();
    a.picker.attach({ type: 'item', id: a.id });
    a.gizmo.axis = 'X';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    a.gizmo.object.position.x += 0.5; a.gizmo.dispatchEvent({ type: 'objectChange' });
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(a.item()).toEqual(before);
  });
  test('문은 여전히 기즈모가 없다', () => {
    const a = setup();
    const door = addItem(a.store, createItem(productById('door-swing-900'), { pos: [3000, 0], wallId: a.item().wallId, t: 0.5 }));
    a.picker.attach({ type: 'item', id: door });
    expect(a.gizmo.object).toBeUndefined();
  });
});

// 2026-12-02 넷째 판: 겹친 주황 점·고리와 다투지 않게 — 보이는 화살표 머리 위에서만 화살표가 이긴다(실제 TransformControls 모양으로).
test('onArrowHead: 높이 화살표의 머리(위·아래)만 참 · 가는 대와 빈 곳 · 떼어 낸 기즈모는 거짓', async () => {
  const THREE = await import('three'), { TransformControls } = await import('three/examples/jsm/controls/TransformControls.js'), { onArrowHead } = await import('../src/view3d/gizmoSwing.js');
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const scene = new THREE.Scene(), obj = new THREE.Object3D(), tc = new TransformControls(cam, document.createElement('div'));
  scene.add(obj, tc.getHelper()); tc.setMode('translate'); tc.showX = tc.showZ = false; tc.attach(obj); scene.updateMatrixWorld(true);
  const f = (5 * Math.min(1.9 * Math.tan((Math.PI * 50) / 360), 7)) / 4, hit = (x, y) => { const r = new THREE.Raycaster(), v = new THREE.Vector3(x, y, 0).project(cam); r.setFromCamera(new THREE.Vector2(v.x, v.y), cam); return onArrowHead(scene, r); };
  expect([hit(0, 0.5 * f), hit(0, -0.5 * f)]).toEqual([true, true]);
  expect([hit(0, 0.25 * f), hit(0.1 * f, 0.5 * f)]).toEqual([false, false]);
  tc.detach(); scene.updateMatrixWorld(true);
  expect(hit(0, 0.5 * f)).toBe(false);
  expect(onArrowHead(new THREE.Scene(), new THREE.Raycaster())).toBe(false);
});
