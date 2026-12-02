// @vitest-environment jsdom
// 벽걸이 좌우 돌리기 고리(2026-12-02 셋째 판 · 사용자 "더 서칭을 해보고 좋은 방법을 찾아서 적용").
// 포인터가 설치 자리 둘레를 돈 **각도**만큼 그대로 돈다(블렌더 R · 2D 회전 손잡이와 같은 swingDragger) · 15° 눈금 · Ctrl 1° ·
// 끄는 동안 store에 쓰지 않고 놓을 때 한 번(되돌리기 한 단계) · Esc 취소. 그리고 '벽 앞에서 보기' 카메라 자리.
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem, setItemFlag } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, wallAxis, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallMount, wallPose } from '../src/geom/wallSwing.js';
import { createDragLatch } from '../src/view3d/pick3d.js';
import { ringSpec, ringPoint, ringDir, buildRing, updateRing, createSwingRing, screenRadius, viewElev, hideEditOnly, RING_SNAP, RING_MIN_ELEV } from '../src/view3d/swingRing.js';
import { wallFrontView, flyCamera, FRONT_ELEV } from '../src/view3d/frontView.js';

function setup(productId = 'hood-wall') {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId);
  const s = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST);
  const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot, z: 1200 }));
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  return { store, id, item, wall };
}

describe('고리 치수', () => {
  test('가운데 = 설치 자리 · 높이 = 기구 밑 · 0°는 벽 법선 쪽 · 어느 각도로 돌려도 기구 바닥이 고리 안', () => {
    const a = setup(), it = a.item(), w = a.wall(), spec = ringSpec(w, it);
    expect(spec.m).toEqual(wallMount(w, it.t, it.side));
    expect(spec.y).toBeCloseTo(1200, 6);
    const { n } = wallAxis(w), u = [n[0] * it.side, n[1] * it.side], d0 = ringDir(spec, 0);
    expect(d0[0]).toBeCloseTo(u[0], 9); expect(d0[1]).toBeCloseTo(u[1], 9);
    expect(spec.r).toBeGreaterThanOrEqual(Math.hypot(it.size[0], it.size[1]));
    const p = ringPoint(spec, 90);
    expect(Math.hypot(p[0] - spec.m[0], p[1] - spec.m[1])).toBeCloseTo(spec.r, 6);
  });
  test('작은 기구도 고리 반지름은 300 mm 이상 · 띠 폭은 반지름의 12% · 화면에서 작으면 minR까지 키운다', () => {
    const spec = ringSpec({ a: [0, 0], b: [1000, 0], thickness: 100 }, { t: 0.5, side: 1, size: [50, 50, 50], z: 0, pos: [500, 75], rot: 0, attach: 'wall', wallId: 'w' });
    expect(spec.r).toBe(300);
    expect(spec.band).toBeCloseTo(36, 9);
    const big = ringSpec({ a: [0, 0], b: [1000, 0], thickness: 100 }, { t: 0.5, side: 1, size: [50, 50, 50], z: 0, pos: [500, 75], rot: 0, attach: 'wall', wallId: 'w' }, 900);
    expect(big.r).toBe(900);
    // 화면 반지름: 직교 4 m / 400 px에서 90 px = 900 mm · 원근 50°는 거리에 비례
    expect(screenRadius(new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100), new THREE.Vector3(), 400)).toBeCloseTo(900, 6);
    const pc = new THREE.PerspectiveCamera(50, 1, 0.1, 100); pc.position.set(0, 0, 10);
    expect(screenRadius(pc, new THREE.Vector3(), 1000)).toBeCloseTo(90 * 2 * 10 * Math.tan((25 * Math.PI) / 180), 6);
  });
  test('고리 한 벌: 띠 · 눈금(15°마다 13개) · 칠한 띠 · 바늘 · 손잡이 · 잡는 띠(보이지 않는다) — 모두 깊이 시험 없이 위에 그린다', () => {
    const a = setup(), spec = ringSpec(a.wall(), a.item()), g = buildRing(spec, 30);
    for (const n of ['swingRingBand', 'swingRingTicks', 'swingRingFill', 'swingRingFillNeg', 'swingRingNeedle', 'swingRingKnob', 'swingRingHit']) expect(g.getObjectByName(n)).toBeTruthy();
    expect(g.getObjectByName('swingRingTicks').geometry.attributes.position.count).toBe(13 * 2);
    expect(g.getObjectByName('swingRingHit').material.visible).toBe(false);
    for (const n of ['swingRingBand', 'swingRingKnob', 'swingRingFill']) expect(g.getObjectByName(n).material.depthTest).toBe(false);
    const k = g.getObjectByName('swingRingKnob').position, p = ringPoint(spec, 30);
    expect([k.x, k.y, k.z].map(v => +v.toFixed(6))).toEqual([p[0] / 1000, spec.y / 1000, p[1] / 1000].map(v => +v.toFixed(6)));
    const fill = g.getObjectByName('swingRingFill').geometry, neg = g.getObjectByName('swingRingFillNeg').geometry;
    expect([fill.drawRange.count, neg.drawRange.count]).toEqual([30 * 6, 0]);   // 1° 조각 30개
    updateRing(g, -45);
    expect([fill.drawRange.count, neg.drawRange.count]).toEqual([0, 45 * 6]);
    expect(g.getObjectByName('swingRingFill').geometry).toBe(fill);               // 지오메트리는 그대로(윤곽선 묶음을 다시 짓지 않게)
    updateRing(g, 0);
    expect([fill.drawRange.count, neg.drawRange.count]).toEqual([0, 0]);          // 0°면 칠할 것이 없다
  });
});

describe('렌더샷에는 찍지 않는다', () => {
  test('고리는 편집용 표시(editOnly) · hideEditOnly가 잠시 숨기고 숨긴 것만 돌려준다', () => {
    const a = setup(), g = buildRing(ringSpec(a.wall(), a.item()), 0), scene = new THREE.Scene(), other = new THREE.Mesh();
    scene.add(g, other);
    expect(g.userData.editOnly).toBe(true);
    const off = hideEditOnly(scene);
    expect(off).toEqual([g]);
    expect(g.visible).toBe(false);
    expect(other.visible).toBe(true);
    for (const o of off) o.visible = true;
    expect(hideEditOnly(null)).toEqual([]);
  });
});

describe('고리 끌기', () => {
  const SIZE = 400, made = [];
  afterEach(() => { for (const m of made.splice(0)) { m.ring.destroy(); m.dom.remove(); } });
  // 위에서 똑바로 내려다보는 직교 카메라(화면 x = 동쪽 · 화면 아래 = 남쪽). 기구 바닥 높이 평면과 만나는 점을 화면 점으로 되돌린다.
  function drive(a, opts = {}) {
    const dom = document.createElement('div'); document.body.appendChild(dom);
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
    const it = a.item(), cx = it.pos[0] / 1000, cz = it.pos[1] / 1000;
    const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100);
    camera.position.set(cx, 20, cz); camera.up.set(0, 0, -1); camera.lookAt(cx, 0, cz); camera.updateMatrixWorld();
    const scene = new THREE.Scene(), group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene.add(group);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); mesh.name = 'item'; mesh.userData.itemId = a.id; items.add(mesh);
    const controls = { enabled: true }, starts = [], ends = [], latch = createDragLatch();
    const ring = createSwingRing({ renderer: { domElement: dom }, getCamera: () => camera, scene, store: a.store, getGroup: () => group, controls, dragLatch: latch, onStart: () => starts.push(1), onEnd: () => ends.push(1), ...opts });
    made.push({ ring, dom });
    ring.show(it);
    const toScreen = p => { const v = new THREE.Vector3(p[0] / 1000, 0, p[1] / 1000).project(camera); return [((v.x + 1) / 2) * SIZE, ((1 - v.y) / 2) * SIZE]; };
    const ptr = (type, [x, y], extra = {}) => { const ev = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, ...extra }); dom.dispatchEvent(ev); return ev; };
    const spec = () => ring.object().userData.spec;
    return { ring, dom, camera, scene, mesh, controls, starts, ends, ptr, toScreen, spec };
  }

  test('손잡이를 잡아 설치 자리 둘레로 37° 돌리면 30°(15° 눈금) — 끄는 동안 store는 그대로, 놓으면 한 단계', () => {
    const a = setup(), d = drive(a), s0 = a.store.get(), spec = d.spec();
    let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);   // 고리가 잡으면 다른 리스너(궤도·기즈모·선택)에 넘기지 않는다
    d.ptr('pointerdown', d.toScreen(ringPoint(spec, 0)));
    expect(seen).toBe(0);
    expect(d.controls.enabled).toBe(false);
    d.ptr('pointermove', d.toScreen(ringPoint(spec, 20)));
    d.ptr('pointermove', d.toScreen(ringPoint(spec, 37)));
    expect(a.store.get()).toBe(s0);                       // 끄는 동안에는 쓰지 않는다(§15.2)
    expect(d.starts).toHaveLength(1);
    expect(d.ring.object().userData.swing).toBe(30);
    expect(d.mesh.position.x).not.toBe(0);                // 메시는 미리 옮긴다
    d.ptr('pointerup', d.toScreen(ringPoint(spec, 37)));
    expect(a.item().swing).toBe(30);
    expect(d.controls.enabled).toBe(true);
    expect(d.ends).toHaveLength(1);
    a.store.undo();
    expect(a.store.get().floors).toEqual(s0.floors);    // 되돌리기 한 번에 끝
  });
  test('Ctrl을 누른 채 끌면 1°씩 · 끝값(±90)에서 멈춘다', () => {
    const a = setup(), d = drive(a), spec = d.spec();
    d.ptr('pointerdown', d.toScreen(ringPoint(spec, 0)));
    d.ptr('pointermove', d.toScreen(ringPoint(spec, -20)), { ctrlKey: true });
    d.ptr('pointermove', d.toScreen(ringPoint(spec, -37)), { ctrlKey: true });
    d.ptr('pointerup', d.toScreen(ringPoint(spec, -37)));
    expect(a.item().swing).toBe(-37);
    const d2 = drive(a), sp2 = d2.spec();
    d2.ptr('pointerdown', d2.toScreen(ringPoint(sp2, -37)));
    for (const ang of [0, 45, 90, 120, 150]) d2.ptr('pointermove', d2.toScreen(ringPoint(sp2, ang)));
    d2.ptr('pointerup', d2.toScreen(ringPoint(sp2, 150)));
    expect(a.item().swing).toBe(90);
  });
  test('Esc는 끄기 취소(시작 각도 · 단계 없음) · 움직이지 않은 클릭은 아무것도 바꾸지 않는다', () => {
    const a = setup(), d = drive(a), spec = d.spec(), s0 = a.store.get();
    d.ptr('pointerdown', d.toScreen(ringPoint(spec, 0)));
    d.ptr('pointermove', d.toScreen(ringPoint(spec, 60)));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    d.ptr('pointerup', d.toScreen(ringPoint(spec, 60)));
    expect(a.store.get()).toBe(s0);
    expect(d.ring.object().userData.swing).toBe(0);
    expect(d.controls.enabled).toBe(true);
    d.ptr('pointerdown', d.toScreen(ringPoint(spec, 0)));
    d.ptr('pointerup', d.toScreen(ringPoint(spec, 0)));
    expect(a.store.get()).toBe(s0);
    expect(d.ends).toHaveLength(1);                       // 취소한 끄기만 알렸다(클릭은 아니다)
  });
  test('화면에서 90 px보다 작지 않다 · 카메라가 멀어지면 fit()이 고리를 키운다(15% 넘게 달라질 때만) · 끄는 동안 움직임은 다른 리스너에 넘기지 않는다', () => {
    const a = setup(), d = drive(a), r0 = d.spec().r;
    expect(r0).toBeCloseTo(Math.max(900, ringSpec(a.wall(), a.item()).r), 6);   // 직교 4 m / 400 px · 90 px = 900 mm(후드는 기구 둘레가 더 크다)
    const g0 = d.ring.object();
    d.ring.fit();
    expect(d.ring.object()).toBe(g0);                     // 그대로면 다시 짓지 않는다
    d.camera.top = 4; d.camera.bottom = -4; d.camera.updateProjectionMatrix();
    d.ring.fit();
    expect(d.spec().r).toBeCloseTo(1800, 6);
    let moves = 0; d.dom.addEventListener('pointermove', () => moves++);
    const spec = d.spec();
    d.ptr('pointermove', d.toScreen(ringPoint(spec, 10)));
    expect(moves).toBe(1);                                // 끄지 않을 때는 그냥 지나간다
    d.ptr('pointerdown', d.toScreen(ringPoint(spec, 0)));
    d.ptr('pointermove', d.toScreen(ringPoint(spec, 20)));
    expect(moves).toBe(1);
    d.ptr('pointerup', d.toScreen(ringPoint(spec, 20)));
    expect(a.item().swing).toBe(15);
  });
  test('카메라가 거의 수평(20° 아래)이면 고리를 숨기고, 다시 올라오면 fit()이 세운다', () => {
    const a = setup(), d = drive(a), it = a.item();
    const at = new THREE.Vector3(d.spec().m[0] / 1000, 1.2, d.spec().m[1] / 1000);
    expect(viewElev(d.camera, at)).toBeCloseTo(90, 6);
    const low = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    low.position.set(at.x, at.y + 0.3, at.z + 3); low.lookAt(at); low.updateMatrixWorld();   // 약 5.7°
    expect(viewElev(low, at)).toBeLessThan(RING_MIN_ELEV);
    const cam = { now: low }, dom = document.createElement('div'); document.body.appendChild(dom);
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 });
    const scene = new THREE.Scene(), ring = createSwingRing({ renderer: { domElement: dom }, getCamera: () => cam.now, scene, store: a.store, getGroup: () => null });
    made.push({ ring, dom });
    ring.show(it);
    expect(ring.object()).toBeNull();
    const high = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    high.position.set(at.x, at.y + 3, at.z + 3); high.lookAt(at); high.updateMatrixWorld();   // 45°
    cam.now = high; ring.fit();
    expect(ring.object()).toBeTruthy();
    cam.now = low; ring.fit();
    expect(ring.object()).toBeNull();
  });
  test('고리 밖을 누르면 그냥 지나간다 · 잠긴 기구·문에는 고리가 없다', () => {
    const a = setup(), d = drive(a);
    let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);
    d.ptr('pointerdown', d.toScreen(d.spec().m));        // 고리 가운데(설치 자리)는 띠가 아니다
    expect(seen).toBe(1);
    expect(d.controls.enabled).toBe(true);
    setItemFlag(a.store, [a.id], 'locked');
    d.ring.show(a.item());
    expect(d.ring.object()).toBeNull();
    const door = setup('door-swing-900'), dd = drive(door);
    expect(dd.ring.object()).toBeNull();
  });
});

describe('벽 앞에서 보기', () => {
  test('카메라는 벽 법선 쪽(기구가 붙은 쪽)에서 기구 가운데를 살짝 위에서 본다 — 돌린 기구도 벽 기준', () => {
    const a = setup();
    a.store.dispatch(d => { const it = activeFloor(d).items[0]; it.swing = 90; });
    const it = a.item(), w = a.wall(), v = wallFrontView(w, it, { fov: 50 }), ps = wallPose(it);
    expect(v.target).toEqual([ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000]);
    const { n } = wallAxis(w), d = v.position.map((x, i) => x - v.target[i]), len = Math.hypot(...d);
    expect((d[0] * n[0] + d[2] * n[1]) * it.side).toBeCloseTo(len * Math.cos((FRONT_ELEV * Math.PI) / 180), 6);
    expect(d[1]).toBeCloseTo(len * Math.sin((FRONT_ELEV * Math.PI) / 180), 6);
    expect(len).toBeGreaterThan(2);                       // 2 m 폭이 화면 세로에 들도록
  });
  test('flyCamera(ms 0)는 바로 그 자리 · 궤도를 돌리기 시작하면 멈춘다', () => {
    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(5, 5, 5);
    const ls = {}, controls = { target: new THREE.Vector3(), update() {}, addEventListener: (k, f) => { ls[k] = f; }, removeEventListener: k => { delete ls[k]; } };
    flyCamera({ controls, getCamera: () => cam, ms: 0 }, { target: [1, 2, 3], position: [4, 5, 6] });
    expect(controls.target.toArray()).toEqual([1, 2, 3]);
    expect(cam.position.toArray()).toEqual([4, 5, 6]);
    expect(ls.start).toBeUndefined();                     // 끝나면 리스너를 거둔다
  });
});
