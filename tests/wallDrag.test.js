// @vitest-environment jsdom
// 3D 몸체로 벽걸이 끌기(2026-12-02 · 업계 조사: 심즈 · 언리얼 표면 스냅 · 스케치업 glue — 벽에 붙는 물건은 커서를 따라 벽면에 붙어 다닌다).
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, placeOnWall, wallAxis, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { createDragLatch } from '../src/view3d/pick3d.js';
import { createBodyDrag } from '../src/view3d/bodyDrag.js';
import { wallPlaneHit, wallUnderRay, grabOffset, wallDragSeat, WALL_MESH_NAMES } from '../src/view3d/wallDrag.js';

const N = { id: 'n', a: [0, 0], b: [6000, 0], thickness: 200 };   // 북쪽 벽(안쪽 면 y = 100)
const E = { id: 'e', a: [6000, 0], b: [6000, 4000], thickness: 200 };
const IT = { attach: 'wall', kind: 'product', wallId: 'n', t: 0.5, side: 1, z: 1000, size: [460, 220, 480], swing: 0 };
// three 광선: 월드 mm 점 from → to
const rayMm = (from, to) => { const o = new THREE.Vector3(from[0] / 1000, from[2] / 1000, from[1] / 1000), d = new THREE.Vector3(to[0] / 1000, to[2] / 1000, to[1] / 1000).sub(o).normalize(); return new THREE.Ray(o, d); };

describe('순수 조각', () => {
  test('wallPlaneHit: 벽 면 평면과의 교점(mm) · 나란한 광선은 null', () => {
    const p = wallPlaneHit(rayMm([2500, 3000, 1500], [2500, 0, 1500]), N, 1);
    expect(p[0]).toBeCloseTo(2500, 6); expect(p[1]).toBeCloseTo(100, 6); expect(p[2]).toBeCloseTo(1500, 6);
    expect(wallPlaneHit(rayMm([2500, 3000, 5000], [2500, 3000, 0]), N, 1)).toBeNull();   // 위에서 똑바로 내려다봄
  });
  test('grabOffset · wallDragSeat: 잡은 점이 기구 위에서 그대로 · 10 mm · 벽 끝에서 멈춤 · 높이 0 아래 없음', () => {
    const p0 = [3100, 100, 1300], g = grabOffset(N, IT, p0);
    expect(g.along).toBeCloseTo(100, 6); expect(g.h).toBeCloseTo(300, 6);
    const s = wallDragSeat(N, IT, [3604, 100, 1803], g);
    expect(s).toMatchObject({ wallId: 'n', side: 1, z: 1500 });
    expect(s.t * 6000).toBeCloseTo(3500, 6);
    const r = placeOnWall(N, s.t, 1, IT.size);
    expect(s.pos).toEqual([Math.round(r.pos[0]), Math.round(r.pos[1])]);
    expect(wallDragSeat(N, IT, [99999, 100, 1300], g).t * 6000).toBeCloseTo(6000 - 230, 6);   // 벽 끝 안쪽에서 멈춘다
    expect(wallDragSeat(N, IT, [3100, 100, -5000], g).z).toBe(0);
  });
  test('wallDragSeat: 다른 벽 · 맞은 면 쪽 side · 돌린 각도 유지', () => {
    const g = { along: 0, h: 0 };
    const s = wallDragSeat(E, { ...IT, swing: 30 }, [5900, 2000, 1200], g);
    expect(s).toMatchObject({ wallId: 'e', z: 1200 });
    const { n } = wallAxis(E);
    expect(s.side).toBe(n[0] * (5900 - 6000) >= 0 ? 1 : -1);
    const r = placeOnWall(E, s.t, s.side, IT.size, { swing: 30 });
    expect(s.rot).toBeCloseTo(r.rot, 9);
  });
  test('wallUnderRay: 보이고 불투명한 벽 메시만 · 감춘·투명 벽은 건너뛴다', () => {
    const group = new THREE.Group();
    const mk = (wall, name = 'wall') => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 6), new THREE.MeshBasicMaterial()); m.name = name; m.userData.wallId = wall.id; return m; };
    const east = mk(E); east.position.set(6, 1.5, 2); group.add(east);
    const ray = rayMm([3000, 2000, 1500], [7000, 2000, 1500]);
    group.updateMatrixWorld(true);
    const hit = wallUnderRay(ray, group, [N, E]);
    expect(hit.wall.id).toBe('e'); expect(hit.p[0]).toBeCloseTo(5900, 3); expect(hit.p[2]).toBeCloseTo(1500, 3);
    east.visible = false;
    expect(wallUnderRay(ray, group, [N, E])).toBeNull();
    east.visible = true; east.material.opacity = 0.25;
    expect(wallUnderRay(ray, group, [N, E])).toBeNull();
    expect([...WALL_MESH_NAMES].sort()).toEqual(['wall', 'wallFace', 'wallRegion']);
  });
});

describe('bodyDrag에 연결', () => {
  const SIZE = 200;
  const made = [];
  afterEach(() => { for (const m of made) { m.bd.destroy(); m.domElement.remove(); } made.length = 0; });
  // 북쪽 벽에 건 벽걸이를 방 안에서 수평으로 바라본다(정사영 ±2.5 m · 1 px = 25 mm · 화면 오른쪽 = +x · 위 = +높이).
  function setup(productId = 'hood-wall') {
    const store = createStore(createEmptyProject()), ui = createUiState();
    addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
    const f = activeFloor(store.get()), p = productById(productId);
    const seat = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST, { embed: p.kind === 'door' });
    const id = addItem(store, createItem(p, { pos: seat.pos, wallId: seat.wallId, t: seat.t, side: seat.side, rot: seat.rot }));
    const it = activeFloor(store.get()).items.find(x => x.id === id);
    const domElement = document.createElement('div'); document.body.appendChild(domElement);
    domElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
    const cy = (it.z + it.size[2] / 2) / 1000;
    const camera = new THREE.OrthographicCamera(-2.5, 2.5, 2.5, -2.5, 0.1, 100);
    camera.position.set(it.pos[0] / 1000, cy, 3); camera.up.set(0, 1, 0); camera.lookAt(it.pos[0] / 1000, cy, 0); camera.updateMatrixWorld();
    const scene = new THREE.Scene(), group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene.add(group);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(it.size[0] / 1000, it.size[2] / 1000, it.size[1] / 1000), new THREE.MeshBasicMaterial());
    mesh.userData.itemId = id; mesh.position.set(it.pos[0] / 1000, cy, it.pos[1] / 1000); mesh.rotation.y = -(it.rot * Math.PI) / 180; items.add(mesh);
    group.updateMatrixWorld(true);
    const controls = { enabled: true };
    const bd = createBodyDrag({ renderer: { domElement }, getCamera: () => camera, getGroup: () => group, scene, store, ui, controls, dragLatch: createDragLatch() });
    made.push({ bd, domElement });
    ui.set({ selection: { type: 'item', id } }); bd.refresh();
    const ptr = (type, x, y) => domElement.dispatchEvent(new MouseEvent(type, { button: 0, clientX: x, clientY: y, bubbles: true }));
    return { store, scene, id, controls, ptr, item: () => activeFloor(store.get()).items.find(x => x.id === id) };
  }

  test('몸체를 끌면 벽을 따라 좌우·높이가 한 번에 바뀌고(고스트 · 놓을 때 한 번) 되돌리기 한 단계다', () => {
    const a = setup(), before = a.item();
    a.ptr('pointerdown', 100, 100);
    expect(a.controls.enabled).toBe(false);
    a.ptr('pointermove', 120, 80);                     // 오른쪽 +500 mm · 위 +500 mm
    expect(document.querySelector('.drag-readout')?.textContent).toBe(`바닥에서 ${before.z + 500} mm`);
    expect(a.scene.children.filter(o => o.name === 'ghost')).toHaveLength(1);
    a.ptr('pointerup', 120, 80);
    const it = a.item();
    expect(it.wallId).toBe(before.wallId);
    expect(it.pos[0]).toBe(before.pos[0] + 500);
    expect(it.z).toBe(before.z + 500);
    expect(a.scene.children.filter(o => o.name === 'ghost')).toHaveLength(0);
    a.store.undo();
    expect(a.item()).toEqual(before);
  });
  test('[Esc]는 취소다(단계 없음)', () => {
    const a = setup(), before = a.item(), s = a.store.get();
    a.ptr('pointerdown', 100, 100);
    a.ptr('pointermove', 130, 70);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    a.ptr('pointerup', 130, 70);
    expect(a.item()).toEqual(before);
    expect(a.store.get()).toBe(s);
  });
  test('문은 몸체 끌기가 열리지 않는다(벽 속 개구부)', () => {
    const a = setup('door-swing-900'), s = a.store.get();
    a.ptr('pointerdown', 100, 100);
    expect(a.controls.enabled).toBe(true);
    a.ptr('pointermove', 130, 70);
    a.ptr('pointerup', 130, 70);
    expect(a.store.get()).toBe(s);
  });
});
