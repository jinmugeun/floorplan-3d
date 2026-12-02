// @vitest-environment jsdom
// 벽걸이 3축 고리(2026-12-02 넷째 판 · 사용자가 클립 스튜디오 루트 매니퓰레이터 그림을 보여 주며 "이런 식으로 더 디테일하면서도 사용자가 편하게").
// 고리 하나 = 필드 하나(좌우·숙이기·눕히기) · 포인터가 고리 가운데 둘레를 돈 각도만큼 · 5°(Shift 15° · Ctrl 1°) · 놓을 때 한 번(되돌리기 한 단계).
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem, setItemFlag, updateItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, wallAxis, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallPose } from '../src/geom/wallSwing.js';
import { swingItem } from '../src/state/wallSwingOps.js';
import { createDragLatch, previewItemMesh } from '../src/view3d/pick3d.js';
import { MANIP_KEYS, MANIP_COLORS, FIELD_SIGN, manipFrame, itemRadius, fieldValue, screenRadius, hideEditOnly, tickPoints, buildManip, placeManip, setDial } from '../src/view3d/wallManip.js';
import { createWallManip } from '../src/view3d/wallManipDrag.js';
import { wallFrontView, flyCamera, FRONT_ELEV } from '../src/view3d/frontView.js';

function setup(productId = 'hood-wall', angles = {}) {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId);
  const s = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST);
  const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot, z: 1200 }));
  if (angles.swing) swingItem(store, id, angles.swing);
  if (angles.tilt || angles.roll) updateItem(store, id, { tilt: angles.tilt ?? 0, roll: angles.roll ?? 0 });
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  return { store, id, item, wall };
}
const quatOf = it => previewItemMesh(new THREE.Object3D(), it).quaternion.clone();

describe('고리 축과 셈', () => {
  test('필드를 δ만큼 바꾸면 기구는 그 고리 축 둘레로 정확히 ±δ 돈다(숙이고 눕힌 뒤에도)', () => {
    for (const base of [{}, { swing: 30 }, { swing: -40, tilt: 25, roll: -70 }, { swing: 90, tilt: -60, roll: 35 }]) {
      const it = setup('hood-wall', base).item(), fr = manipFrame(it), q0 = quatOf(it);
      for (const k of MANIP_KEYS) {
        // 좌우는 rot에 들어 있다(rot = 벽 + swing) — 나머지는 필드 그대로
        const next = k === 'swing' ? { ...it, rot: it.rot + 10 } : { ...it, [k]: (it[k] ?? 0) + 10 };
        const want = new THREE.Quaternion().setFromAxisAngle(fr.axes[k], (FIELD_SIGN[k] * 10 * Math.PI) / 180).multiply(q0);
        expect(Math.abs(quatOf(next).dot(want))).toBeCloseTo(1, 9);
        // 고리 틀의 로컬 +Z가 그 축이다
        expect(new THREE.Vector3(0, 0, 1).applyQuaternion(fr.q[k]).distanceTo(fr.axes[k])).toBeLessThan(1e-9);
      }
    }
  });
  test('눈금(5° · 15° · 1°)에 맞추고 끝값에서 자른다 · 좌우는 부호가 반대다', () => {
    expect(fieldValue('swing', 0, -32)).toBe(30);
    expect(fieldValue('tilt', 0, 32)).toBe(30);
    expect(fieldValue('roll', -90, 33, 15)).toBe(-60);
    expect(fieldValue('tilt', 0, 31.6, 0)).toBe(32);
    expect(fieldValue('tilt', 80, 50)).toBe(85);
    expect(fieldValue('swing', 80, -50)).toBe(90);
  });
  test('고리는 기구를 감싸고, 멀면 화면에서 90 px까지 키운다', () => {
    expect(itemRadius({ size: [300, 400, 1200] })).toBeCloseTo(650 * 1.1, 6);
    expect(screenRadius(new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100), new THREE.Vector3(), 400)).toBeCloseTo(900, 6);
    const pc = new THREE.PerspectiveCamera(50, 1, 0.1, 100); pc.position.set(0, 0, 10);
    expect(screenRadius(pc, new THREE.Vector3(), 1000)).toBeCloseTo(90 * 2 * 10 * Math.tan((25 * Math.PI) / 180), 6);
  });
  test('눈금은 5°마다 · 15°마다 길게', () => {
    expect(tickPoints(0, 355)).toHaveLength(72 * 6);
    const p = tickPoints(0, 5), len = i => Math.hypot(p[i * 6 + 3], p[i * 6 + 4]);
    expect(len(0)).toBeCloseTo(1.14, 6); expect(len(1)).toBeCloseTo(1.08, 6);
    expect(tickPoints(20, -20)).toHaveLength(9 * 6);      // 거꾸로 돈 범위도
  });
  test('메시 지오메트리는 한 번만 짓는다(자리·각도기는 변환과 보이는 범위만) · 렌더샷에는 찍지 않는다', () => {
    const it = setup().item(), g = buildManip(), meshes = [];
    g.traverse(o => { if (o.isMesh) meshes.push([o, o.geometry, o.geometry.attributes.position.version]); });
    placeManip(g, manipFrame(it), 1, it);
    setDial(g, 'tilt', 40, -25);
    const wedge = g.getObjectByName('manipWedge');
    expect(wedge.geometry.drawRange.count).toBe(25 * 3);
    expect(wedge.scale.y).toBe(-1);
    setDial(g, 'swing', 0, 60);
    expect(wedge.geometry.drawRange.count).toBe(60 * 3);
    for (const [o, geo, ver] of meshes) { expect(o.geometry).toBe(geo); expect(geo.attributes.position.version).toBe(ver); }
    const box = g.getObjectByName('manipBox');            // 테두리 상자 = 기구 크기(three x 너비 · y 높이 · z 깊이)
    expect(box.scale.toArray()).toEqual([it.size[0] / 1000, it.size[2] / 1000, it.size[1] / 1000]);
    const scene = new THREE.Scene(), other = new THREE.Mesh(); scene.add(g, other); g.visible = true;
    expect(hideEditOnly(scene)).toEqual([g]);
    expect([g.visible, other.visible]).toEqual([false, true]);
    expect(hideEditOnly(null)).toEqual([]);
  });
});

describe('고리 끌기', () => {
  const SIZE = 800, made = [];
  afterEach(() => { for (const m of made.splice(0)) { m.manip.destroy(); m.dom.remove(); document.querySelectorAll('.drag-readout').forEach(e => e.remove()); } });
  // dir: 가운데에서 카메라 쪽(three). 원근 카메라 4 m.
  function drive(a, dir = [1, 1.4, 2]) {
    const dom = document.createElement('div'); document.body.appendChild(dom);
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100), c = manipFrame(a.item()).center;
    const look = d => { camera.position.copy(c).add(new THREE.Vector3(...d).normalize().multiplyScalar(4)); camera.lookAt(c); camera.updateMatrixWorld(); };
    look(dir);
    const scene = new THREE.Scene(), group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene.add(group);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); mesh.name = 'item'; mesh.userData.itemId = a.id; items.add(mesh);
    previewItemMesh(mesh, a.item());
    const controls = { enabled: true }, starts = [], ends = [];
    const manip = createWallManip({ renderer: { domElement: dom }, getCamera: () => camera, scene, store: a.store, getGroup: () => group, controls, dragLatch: createDragLatch(), onStart: () => starts.push(1), onEnd: () => ends.push(1) });
    made.push({ manip, dom });
    manip.show(a.item());
    const toScreen = p => { const v = p.clone().project(camera); return [((v.x + 1) / 2) * SIZE, ((1 - v.y) / 2) * SIZE]; };
    // 고리 위 로컬 각도 deg의 화면 점 — 잡은 때의 고리 자리를 쓴다(끄는 동안 고리는 움직이지 않는다)
    const at = (key, deg) => toScreen(new THREE.Vector3(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0).applyMatrix4(manip.object().userData.rings[key].frame.matrixWorld));
    const ptr = (type, [x, y], extra = {}) => dom.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, ...extra }));
    // 다른 고리와 10 px 안에서 겹치지 않는 시작 각도
    const free = key => { for (let d = 20; d < 380; d += 5) { const p = at(key, d); if (MANIP_KEYS.every(k => k === key || Array.from({ length: 72 }, (_, i) => at(k, i * 5)).every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 40))) return d; } throw new Error('자리 없음'); };
    const part = n => manip.object().getObjectByName(n);
    return { manip, dom, camera, look, scene, mesh, controls, starts, ends, at, ptr, toScreen, free, part };
  }

  test('고리마다 제 각도 하나만 바꾼다: 로컬로 +32° 돌면 좌우 −30 · 숙이기 +30 · 눕히기 +30 · 놓을 때 한 단계', () => {
    for (const key of MANIP_KEYS) {
      const a = setup('hood-wall', { swing: 20, tilt: 10, roll: -15 }), before = a.item(), s0 = a.store.get(), d = drive(a), st = d.free(key);
      let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);
      d.ptr('pointerdown', d.at(key, st));
      expect(seen).toBe(0);                                 // 궤도·기즈모·선택에 넘기지 않는다
      expect(d.controls.enabled).toBe(false);
      for (const k of [10, 20, 32]) d.ptr('pointermove', d.at(key, st + k));
      expect(a.store.get()).toBe(s0);                       // 끄는 동안에는 쓰지 않는다(§15.2)
      const want = { swing: 20, tilt: 10, roll: -15 };
      want[key] = fieldValue(key, want[key], 32);
      expect(d.mesh.quaternion.angleTo(quatOf({ ...before, ...want, rot: before.rot + want.swing - 20 }))).toBeLessThan(1e-6);   // 메시는 미리 돈다
      d.ptr('pointerup', d.at(key, st + 32));
      expect({ swing: a.item().swing ?? 0, tilt: a.item().tilt ?? 0, roll: a.item().roll ?? 0 }).toEqual(want);
      expect([d.controls.enabled, d.starts.length, d.ends.length]).toEqual([true, 1, 1]);
      a.store.undo();
      expect(a.item()).toEqual(before);
    }
  });
  test('끄는 동안: 잡은 고리만 남고 주황 · 각도기(부채꼴 = 실제로 돈 만큼) · 숫자 — 놓으면 고리 셋으로 돌아온다', () => {
    const a = setup(), d = drive(a), st = d.free('tilt');
    expect(d.part('manipDial').visible).toBe(false);
    d.ptr('pointerdown', d.at('tilt', st));
    d.ptr('pointermove', d.at('tilt', st + 41));
    expect(MANIP_KEYS.map(k => d.part(`manipRing-${k}`).visible)).toEqual([false, true, false]);
    expect(d.part('manipHot-tilt').visible).toBe(true);
    expect(d.part('manipHot-tilt').material.color.getHexString()).toBe(MANIP_COLORS.active.slice(1));
    expect(d.part('manipDial').visible).toBe(true);
    expect(d.part('manipWedge').geometry.drawRange.count).toBe(40 * 3);
    expect(document.querySelector('.drag-readout').textContent).toBe('숙임 40°');
    d.ptr('pointerup', d.at('tilt', st + 41));
    expect(MANIP_KEYS.map(k => d.part(`manipRing-${k}`).visible)).toEqual([true, true, true]);
    expect(d.part('manipDial').visible).toBe(false);
    expect(a.item().tilt).toBe(40);
  });
  test('옆에서 납작하게 보이는 고리는 앞쪽 면을 미는 만큼(반지름 = 1라디안) 돈다 — 조금 위·조금 아래 어디서 봐도 같다', () => {
    // 벽을 정면에서: 앞쪽을 오른쪽(동)으로 밀면 위에서 보아 반시계 = swing −
    for (const y of [0.1, 0, -0.1]) {
      const a = setup(), d = drive(a, [0, y, 1]), ring = Array.from({ length: 360 }, (_, i) => d.at('swing', i)), xs = ring.map(p => p[0]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, R = (Math.max(...xs) - Math.min(...xs)) / 2;
      const near = ring.filter(p => Math.abs(p[0] - cx - 60) < 4).sort((p, q) => (y >= 0 ? q[1] - p[1] : p[1] - q[1]))[0];   // 앞쪽 = 위에서 보면 화면 아래 · 아래에서 보면 화면 위(눕히기·숙이기 고리를 피해 60 px 옆)
      d.ptr('pointerdown', near);
      for (const k of [10, 20, 30]) d.ptr('pointermove', [near[0] + (R * k * Math.PI) / 180, near[1]]);
      d.ptr('pointerup', [near[0] + (R * 30 * Math.PI) / 180, near[1]]);
      expect(a.item().swing).toBe(-30);
    }
  });
  test('Ctrl 1° · Shift 15° · 끝값 너머로 더 끌어도 반대 끝으로 튀지 않는다', () => {
    const a = setup(), d = drive(a), st = d.free('roll');
    d.ptr('pointerdown', d.at('roll', st));
    d.ptr('pointermove', d.at('roll', st + 23), { ctrlKey: true });
    expect(document.querySelector('.drag-readout').textContent).toBe('눕힘 23°');
    d.ptr('pointermove', d.at('roll', st + 23), { shiftKey: true });
    expect(document.querySelector('.drag-readout').textContent).toBe('눕힘 30°');
    for (let k = 40; k <= 250; k += 30) d.ptr('pointermove', d.at('roll', st + k));
    d.ptr('pointerup', d.at('roll', st + 250));
    expect(a.item().roll).toBe(90);
  });
  test('Esc는 취소(시작 자세 · 단계 없음) · 움직이지 않은 클릭은 아무것도 바꾸지 않는다', () => {
    const a = setup(), d = drive(a), st = d.free('swing'), s0 = a.store.get(), q0 = d.mesh.quaternion.clone();
    d.ptr('pointerdown', d.at('swing', st));
    d.ptr('pointermove', d.at('swing', st + 50));
    expect(d.mesh.quaternion.angleTo(q0)).toBeGreaterThan(0.5);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    d.ptr('pointerup', d.at('swing', st + 50));
    expect(a.store.get()).toBe(s0);
    expect(d.mesh.quaternion.angleTo(q0)).toBeLessThan(1e-6);
    d.ptr('pointerdown', d.at('swing', st)); d.ptr('pointerup', d.at('swing', st));
    expect(a.store.get()).toBe(s0);
    expect([d.controls.enabled, d.ends.length]).toEqual([true, 1]);
  });
  test('올려놓으면 주황 + 무엇을 돌리는지 글자 · 벗어나면 되돌아온다 · 고리 밖은 그냥 지나간다 · 주황 점이 먼저', () => {
    const a = setup(), d = drive(a), p = d.at('roll', d.free('roll'));
    const root = new THREE.Object3D(); root.isTransformControlsRoot = true; root.controls = { axis: 'Y' }; d.scene.add(root);
    let moves = 0; d.dom.addEventListener('pointermove', () => moves++);
    d.ptr('pointermove', p);
    expect([root.controls.axis, moves]).toEqual([null, 0]);   // 겹친 높이 화살표는 꺼진다(켜진 것이 곧 잡힐 것)
    expect(d.part('manipHot-roll').visible).toBe(true);
    expect(document.querySelector('.drag-readout').textContent).toBe('옆으로 눕히기 — 끌어서');
    expect(d.dom.style.cursor).toBe('grab');
    let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);
    d.ptr('pointermove', [5, 5]);
    expect([d.part('manipHot-roll').visible, d.dom.style.cursor, document.querySelector('.drag-readout').hidden]).toEqual([false, '', true]);
    d.ptr('pointerdown', [5, 5]);
    expect([seen, d.controls.enabled]).toEqual([1, true]);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshBasicMaterial()); dot.name = 'slideHandle';
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((p[0] / SIZE) * 2 - 1, 1 - (p[1] / SIZE) * 2), d.camera);
    dot.position.copy(ray.ray.at(3, new THREE.Vector3())); d.scene.add(dot); dot.updateMatrixWorld();
    d.ptr('pointermove', p);
    expect(d.part('manipHot-roll').visible).toBe(false);   // 점이 잡히는 자리에서는 고리를 켜지 않는다
    expect(document.querySelector('.drag-readout').textContent).toBe('벽을 따라 옮기기 — 끌어서');
    d.ptr('pointerdown', p);
    expect([seen, d.controls.enabled]).toEqual([2, true]);
  });
  test('고를 때마다 새로 짓지 않는다 · 잠긴 기구·문·선택 없음에는 숨는다 · 멀어지면 fit()이 키운다', () => {
    const a = setup(), d = drive(a), g = d.manip.object(), R = g.userData.R;
    d.camera.position.multiplyScalar(5); d.camera.updateMatrixWorld(); d.manip.fit();
    expect(g.userData.R).toBeGreaterThan(R);
    expect(d.manip.points()).toHaveLength(48);
    d.manip.show(null);
    expect([g.visible, d.manip.points().length]).toEqual([false, 0]);
    d.manip.show(a.item());
    expect(d.manip.object()).toBe(g);
    setItemFlag(a.store, [a.id], 'locked'); d.manip.show(a.item());
    expect(g.visible).toBe(false);
    const door = setup('door-swing-900'), dd = drive(door);
    expect(dd.manip.object()).toBeNull();
  });
});

describe('벽 앞에서 보기', () => {
  test('카메라는 벽 법선 쪽(기구가 붙은 쪽)에서 기구 가운데를 살짝 위에서 본다 — 돌린 기구도 벽 기준', () => {
    const a = setup('hood-wall', { swing: 90 }), it = a.item(), w = a.wall(), v = wallFrontView(w, it, { fov: 50 }), ps = wallPose(it);
    expect(v.target).toEqual([ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000]);
    const { n } = wallAxis(w), d = v.position.map((x, i) => x - v.target[i]), len = Math.hypot(...d);
    expect((d[0] * n[0] + d[2] * n[1]) * it.side).toBeCloseTo(len * Math.cos((FRONT_ELEV * Math.PI) / 180), 6);
    expect(d[1]).toBeCloseTo(len * Math.sin((FRONT_ELEV * Math.PI) / 180), 6);
    expect(len).toBeGreaterThan(3);                       // 3 m 폭이 화면 세로에 들도록
  });
  test('flyCamera(ms 0)는 바로 그 자리 · 끝나면 궤도 리스너를 거둔다', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(5, 5, 5);
    const ls = {}, controls = { target: new THREE.Vector3(), update() {}, addEventListener: (k, f) => { ls[k] = f; }, removeEventListener: k => { delete ls[k]; } };
    flyCamera({ controls, getCamera: () => cam, ms: 0 }, { target: [1, 2, 3], position: [4, 5, 6] });
    expect(controls.target.toArray()).toEqual([1, 2, 3]);
    expect(cam.position.toArray()).toEqual([4, 5, 6]);
    expect(ls.start).toBeUndefined();
  });
});
