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
import { WALL_AXES, WALL_ROT_AXES, yawDeg, wallProxyPose, wallRotatePatch, bindFreeRotate } from '../src/view3d/gizmoSwing.js';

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
  test('프록시: 이동은 기구 가운데, 회전은 벽 설치 자리(높이는 가운데)', () => {
    const a = setup(), it = a.item(), w = a.wall();
    const tr = wallProxyPose(it, w, 'translate'), ro = wallProxyPose(it, w, 'rotate'), m = wallMount(w, it.t, it.side), y = (it.z + it.size[2] / 2) / 1000;
    expect(tr.position).toEqual([it.pos[0] / 1000, y, it.pos[1] / 1000]);
    expect(ro.position).toEqual([m[0] / 1000, y, m[1] / 1000]);
    expect(ro.rotationY).toBeCloseTo(-RAD(it.rot), 12);
  });
  // 검토 2026-12-02: 돌린 뒤의 자세 전체를 YXZ로 되읽으면 숙이기가 90°를 넘을 때 좌우·눕히기가 ±180 뒤집히고, 기울인 뒤에는 고리가
  // 엉뚱한 각도를 바꿨다 — 잡은 고리(axis)의 각도 하나만 three가 돌린 양(rotationAngle · 시작 기준 누적)만큼 바꾼다.
  test('wallRotatePatch: 잡은 고리의 각도 하나만 바꾸고 끝값에서 멈춘다 · z는 그대로', () => {
    const a = setup(), it = { ...a.item(), tilt: 10, roll: 5 }, w = a.wall();
    expect(wallRotatePatch(it, w, 'Y', RAD(-45))).toMatchObject({ swing: 45, tilt: 10, roll: 5, z: it.z });
    expect(wallRotatePatch(it, w, 'X', RAD(30))).toMatchObject({ swing: 0, tilt: 40, roll: 5 });
    expect(wallRotatePatch(it, w, 'Z', RAD(-30))).toMatchObject({ swing: 0, tilt: 10, roll: -25 });
    expect(wallRotatePatch(it, w, 'X', RAD(120))).toMatchObject({ swing: 0, tilt: 85, roll: 5 });   // 90 너머도 뒤집히지 않는다
    expect(wallRotatePatch(it, w, 'Y', RAD(-240)).swing).toBe(90);
    expect(wallRotatePatch(it, w, null, RAD(30))).toMatchObject({ swing: 0, tilt: 10, roll: 5 });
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
  test('회전 모드: 고리가 설치 자리에 서고, 돌리면 swing · rot · pos가 함께 바뀐다', () => {
    const a = setup(), it = a.item(), w = a.wall(), m = wallMount(w, it.t, it.side);
    a.picker.attach({ type: 'item', id: a.id });
    a.picker.setGizmoMode('rotate');
    expect(a.gizmo.object.position.x).toBeCloseTo(m[0] / 1000, 9);
    expect(a.gizmo.object.position.z).toBeCloseTo(m[1] / 1000, 9);
    expect({ showX: a.gizmo.showX, showY: a.gizmo.showY, showZ: a.gizmo.showZ }).toEqual(WALL_ROT_AXES);   // 좌우 · 숙이기 · 눕히기 고리 셋(2026-12-02)
    expect(a.gizmo.space).toBe('local');
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    a.gizmo.rotationAngle = RAD(-45);
    a.gizmo.dispatchEvent({ type: 'objectChange' });
    expect(document.querySelector('.drag-readout')?.textContent).toBe('벽에서 45°');
    expect(a.mesh.rotation.y).toBeCloseTo(-RAD(normDeg(wallBaseRot(w, it.side) + 45)), 9);   // 미리보기
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(a.item().swing).toBe(45);
    expect(a.item().rot).toBeCloseTo(normDeg(wallBaseRot(w, it.side) + 45), 9);
    a.store.undo();
    expect(a.item().swing).toBeUndefined();
  });
  // 검토 2026-12-02: 고리는 시작 기준으로 끝없이 돈다 — 절대 각도를 접어 자르면 +90 너머로 더 끌 때 −90으로 뒤집혔다.
  test('회전 고리를 끝값 너머로 더 끌어도 +90에서 멈춘다(반대 끝으로 튀지 않음)', () => {
    const a = setup(), it = a.item(), w = a.wall(), base = wallBaseRot(w, it.side);
    a.picker.attach({ type: 'item', id: a.id });
    a.picker.setGizmoMode('rotate');
    a.gizmo.axis = 'Y';
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
    for (const d of [30, 60, 90, 120, 150, 180, 210, 240]) {
      a.gizmo.rotationAngle = RAD(-d);
      a.gizmo.dispatchEvent({ type: 'objectChange' });
    }
    a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    expect(a.item().swing).toBe(90);
  });

  // 2026-12-02 사용자 "y축으로는 각도가 안 바뀌는 것 같은데" → 숙이기(빨강 고리 · 벽을 따라 가는 축) · 눕히기(파랑 고리 · 정면 축)
  test('회전 모드의 빨강 고리는 숙이기, 파랑 고리는 눕히기 — 2D 자리(pos·rot)는 그대로', () => {
    const a = setup(), it = a.item();
    a.picker.attach({ type: 'item', id: a.id });
    a.picker.setGizmoMode('rotate');
    const turn = (axis, deg) => {
      a.gizmo.axis = axis;
      a.gizmo.dispatchEvent({ type: 'dragging-changed', value: true });
      a.gizmo.rotationAngle = RAD(deg);
      a.gizmo.dispatchEvent({ type: 'objectChange' });
      a.gizmo.dispatchEvent({ type: 'dragging-changed', value: false });
    };
    turn('X', 20);
    expect(a.item()).toMatchObject({ tilt: 20, pos: it.pos, rot: it.rot });
    expect(a.item().swing).toBeUndefined();
    turn('Z', -30);
    expect(a.item()).toMatchObject({ tilt: 20, roll: -30 });
    turn('Y', -45);                                          // 기울인 뒤 초록 고리도 좌우만 바꾼다(검토 2026-12-02)
    expect(a.item()).toMatchObject({ swing: 45, tilt: 20, roll: -30 });
    turn('X', 105);                                          // 끝값 너머로 더 끌어도
    expect(a.item()).toMatchObject({ swing: 45, tilt: 85, roll: -30 });   // 숙이기만 ±85에서 멈추고 다른 각도는 그대로
    expect(a.gizmo.object.rotation.z).toBeCloseTo(0, 12);   // 고리 축 = 숙이기·눕히기 축(프록시는 눕히기를 빼고 맞춘다)
    a.picker.setGizmoMode('translate');
    expect(a.gizmo.space).toBe('world');                     // 위아래 화살표는 늘 세로
    expect({ showX: a.gizmo.showX, showY: a.gizmo.showY, showZ: a.gizmo.showZ }).toEqual(WALL_AXES);
  });
  test('세 고리를 켜도 화면 방향 고리(E)·구 손잡이(XYZE)는 없다(벽걸이가 마음대로 돌지 않게)', () => {
    const a = setup(), g = a.gizmo._gizmo;
    const names = [...g.gizmo.rotate.children, ...g.picker.rotate.children].map(c => c.name);
    expect(names).not.toContain('E');
    expect(names).not.toContain('XYZE');
    expect(names).toContain('X');
  });

  test('문은 여전히 기즈모가 없다', () => {
    const a = setup();
    const door = addItem(a.store, createItem(productById('door-swing-900'), { pos: [3000, 0], wallId: a.item().wallId, t: 0.5 }));
    a.picker.attach({ type: 'item', id: door });
    expect(a.gizmo.object).toBeUndefined();
  });
});
