// @vitest-environment jsdom
// 퇴식구 상부 유리창을 끌어 옮길 때도 놓을 때와 같은 규칙(2026-12-09 사용자 결정 — geom/transomSeat.js):
// 스텐바·기둥 사이면 그 틈을 꽉 채우고 · 벽 위면 벽 속 · 아니면 끈 만큼 옮긴 자리. 2D(itemDrag) · 3D(bodyDrag) 둘 다 · 되돌리기 한 단계.
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { BAR_ID, TRANSOM_ID } from '../src/geom/finish.js';
import { openingsOnWall } from '../src/geom/openings.js';
import { createItemDragger } from '../src/view2d/tools/itemDrag.js';
import { createBodyDrag } from '../src/view3d/bodyDrag.js';
import { createDragLatch } from '../src/view3d/pick3d.js';

// 6 × 4 m 방(벽 200 · 높이 2700) · 방 가운데 줄(y 2000)에 스텐바 둘(2700 높이 · 마주 보는 면 1900 ~ 4100) · 유리창 하나(빈 곳 · 2100 높이)
function scene() {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200, 2700));
  for (const x of [1800, 4200]) addItem(store, createItem(productById(BAR_ID), { pos: [x, 2000], size: [200, 200, 2700] }));
  const id = addItem(store, createItem(productById(TRANSOM_ID), { pos: [3000, 3000], size: [1200, 200, 600] }));
  const floor = () => activeFloor(store.get()), south = floor().walls.find(w => w.a[1] === 0 && w.b[1] === 0);
  return { store, id, floor, south, item: () => floor().items.find(i => i.id === id) };
}

describe('2D에서 끌기', () => {
  const rig = a => createItemDragger({ store: a.store, ui: createUiState(), view: { camera: { scale: 0.1 } } });

  test('스텐바 사이로 끌면 그 틈을 꽉 채운다(너비 2200 · 아래 2100 · 위 = 스텐바 윗면) · 되돌리기 한 단계', () => {
    const a = scene(), d = rig(a), before = a.item();
    d.start('items', [a.id], [3000, 3000]); d.apply([3000, 2050], {}); d.finish();
    expect(a.item()).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, pos: [3000, 2000], rot: 0, size: [2200, 200, 600], z: 2100 });
    a.store.undo();
    expect(a.item()).toEqual(before);
  });

  test('벽으로 끌면 벽 속(창 · 구멍) · 다시 빈 곳으로 끌면 벽에서 풀린다', () => {
    const a = scene(), d = rig(a);
    d.start('items', [a.id], [3000, 3000]); d.apply([3000, 50], {}); d.finish();
    expect(a.item()).toMatchObject({ kind: 'window', attach: 'wall', wallId: a.south.id, pos: [3000, 0], z: 2100 });
    expect(openingsOnWall(a.floor().items, a.south)).toMatchObject([{ z0: 2100, z1: 2700 }]);
    d.start('items', [a.id], [3000, 0]); d.apply([3000, 1000], {}); d.finish();
    expect(a.item()).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, pos: [3000, 1000] });
    expect(openingsOnWall(a.floor().items, a.south)).toEqual([]);
  });

  test('빈 곳에서는 끈 만큼 옮긴다(잡은 자리 그대로 · 크기 그대로) · Ctrl이면 스텐바 사이에서도 맞추지 않는다', () => {
    const a = scene(), d = rig(a);
    d.start('items', [a.id], [3100, 3000]); d.apply([2600, 2800], {}); d.finish();
    expect(a.item()).toMatchObject({ pos: [2500, 2800], size: [1200, 200, 600] });
    d.start('items', [a.id], [2500, 2800]); d.apply([3000, 2000], { ctrlKey: true }); d.finish();
    expect(a.item()).toMatchObject({ pos: [3000, 2000], size: [1200, 200, 600], attach: 'floor' });
  });
});

describe('3D에서 몸체 끌기', () => {
  const SIZE = 200, made = [];
  afterEach(() => { for (const m of made) { m.bd.destroy(); m.dom.remove(); } made.length = 0; });
  // 위에서 내려보는 직교 카메라(10 × 10 m) · 아이템 메시는 화면을 덮는 큰 상자(가운데 높이 = 유리 가운데)
  function rig3(a) {
    const ui = createUiState(), dom = document.createElement('div');
    document.body.appendChild(dom);
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    camera.position.set(3, 20, 2); camera.up.set(0, 0, -1); camera.lookAt(3, 0, 2); camera.updateMatrixWorld();
    const scene3 = new THREE.Scene(), group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene3.add(group);
    const it = a.item(), mesh = new THREE.Mesh(new THREE.BoxGeometry(20, 0.6, 20), new THREE.MeshBasicMaterial());
    mesh.name = 'item'; mesh.userData.itemId = a.id; mesh.position.set(it.pos[0] / 1000, (it.z + it.size[2] / 2) / 1000, it.pos[1] / 1000); items.add(mesh);
    const bd = createBodyDrag({ renderer: { domElement: dom }, getCamera: () => camera, getGroup: () => group, scene: scene3, store: a.store, ui, controls: { enabled: true }, dragLatch: createDragLatch(), toast: () => {} });
    made.push({ bd, dom });
    ui.set({ mode: 'iso', selection: { type: 'item', id: a.id } }); bd.refresh();
    // 월드 mm(x, y) → 화면 px(카메라가 (3, 2) m 위 · 10 m가 200 px)
    const px = ([x, y]) => [((x / 1000 - 3) / 10 + 0.5) * SIZE, ((y / 1000 - 2) / 10 + 0.5) * SIZE];
    const ptr = (type, [x, y], extra = {}) => dom.dispatchEvent(new MouseEvent(type, { button: 0, clientX: x, clientY: y, bubbles: true, ...extra }));
    return { drag: (from, to, extra) => { ptr('pointerdown', px(from)); ptr('pointermove', px(to), extra); ptr('pointerup', px(to), extra); } };
  }

  test('스텐바 사이로 끌면 그 틈을 꽉 채운다 · 벽으로 끌면 벽 속 · 빈 곳으로 끌면 풀린다', () => {
    const a = scene(), r = rig3(a);
    r.drag([3000, 3000], [3000, 2050]);
    expect(a.item()).toMatchObject({ kind: 'product', attach: 'floor', pos: [3000, 2000], size: [2200, 200, 600], z: 2100 });
    const b = scene(), q = rig3(b);
    q.drag([3000, 3000], [3000, 50]);
    expect(b.item()).toMatchObject({ kind: 'window', attach: 'wall', wallId: b.south.id, z: 2100 });
    expect(b.item().pos.map(Math.round)).toEqual([3000, 0]);
  });

  test('벽 속 유리창도 몸체로 끌어 벽에서 뗄 수 있다(창 · 문과 달리)', () => {
    const a = scene(), r = rig3(a);
    r.drag([3000, 3000], [3000, 50]);
    expect(a.item().attach).toBe('wall');
    const s = rig3(a);
    s.drag([3500, 0], [3500, 1000]);   // 가운데 위는 주황 점(벽을 따라 미는 손잡이 — 예전 그대로)이라 몸통 옆을 잡는다
    expect(a.item()).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, pos: [3000, 1000] });
  });
});
