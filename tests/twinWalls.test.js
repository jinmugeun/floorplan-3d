// 등을 맞댄 벽(2026-12-03 · 사용자 "한쪽면에서는 투명하게 문이 보이는데 반대쪽에서는 그냥 벽만 보임"): 방을 따로 그리면 벽 두 장이 조금 어긋나 겹쳐 선다(합쳐지지 않는다).
// 문은 한 벽에만 구멍을 내서 뒤쪽 벽이 문길을 막았다. 문·창·통로는 나란히 붙은 벽을 함께 뚫고, 자동문의 틀은 겹친 벽의 바깥 면에 선다.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { makeWall, rectWalls } from '../src/geom/walls.js';
import { wallAxis } from '../src/geom/items.js';
import { openingsOnWall, floorHoles, wallBand, TWIN_GAP } from '../src/geom/openings.js';
import { doorBox, doorFaces } from '../src/geom/autoDoor.js';
import { doorClash } from '../src/geom/doorClash.js';
import { createStore } from '../src/state/store.js';
import { createEmptyProject, activeFloor } from '../src/state/schema.js';
import { addWalls, addItem } from '../src/state/floorOps.js';
import { setDoor, flipDoorFace } from '../src/state/doorOps.js';
import { placeGhost } from '../src/state/placement.js';
import { faceArea } from '../src/state/materialOps.js';
import { productById } from '../src/products/catalog.js';
import { wallSpans } from '../src/view2d/walls2d.js';
import { buildFloorGroup } from '../src/view3d/build.js';

// 방 둘(위 0~4000 · 아래 4000+gap~8000). gap = 벽 중심선 사이 거리. 문은 아래 방에서 벽을 눌러 놓는다.
function rooms(gap, productId = 'door-slide-auto', x = 2500) {
  const store = createStore(createEmptyProject());
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200, 2700)); addWalls(store, rectWalls([0, 4000 + gap], [6000, 8000], 200, 2700));
  const floor = () => activeFloor(store.get()), g = placeGhost(floor(), productById(productId), [x, 4000 + gap + 150]);
  const id = addItem(store, { ...g.item, pos: g.item.pos.map(Math.round) });
  return { store, floor, id, item: () => floor().items.find(i => i.id === id) };
}
// 문 한가운데를 벽과 수직으로 꿰뚫어 만나는 벽 메시 이름
function through(floor, it, y = 1.2, reach = 0.7) {
  const g = buildFloorGroup(floor, {}); g.updateMatrixWorld(true);
  const n = wallAxis(floor.walls.find(w => w.id === it.wallId)).n, walls = g.children.filter(o => o.isMesh && o.userData.wallId);
  const from = new THREE.Vector3(it.pos[0] / 1000 - n[0] * reach, y, it.pos[1] / 1000 - n[1] * reach);
  return new THREE.Raycaster(from, new THREE.Vector3(n[0], 0, n[1]), 0, reach * 2).intersectObjects(walls, false).map(h => h.object.name);
}

describe('겹친 벽을 함께 뚫는다', () => {
  test.each([0, 100, 150, 200, 280])('벽 중심선이 %i mm 어긋난 두 방 — 앞에서도 뒤에서도 문길이 트인다', gap => {
    for (const id of ['door-slide-auto', 'door-swing-900', 'opening-pass']) { const a = rooms(gap, id); expect(through(a.floor(), a.item()), `${id} ${gap}`).toEqual([]); }
  });
  test('떨어진 벽(사이가 TWIN_GAP보다 넓다)은 뚫지 않는다 · 문길 밖의 벽은 그대로 막혀 있다', () => {
    const a = rooms(200 + TWIN_GAP + 50);
    expect(through(a.floor(), a.item()).length).toBeGreaterThan(0);
    const b = rooms(200), side = { ...b.item(), pos: [b.item().pos[0] + 2400, b.item().pos[1]] };
    expect(through(b.floor(), side).length).toBeGreaterThan(0);
  });
  test('floorHoles: 자기 벽은 openingsOnWall과 같고, 겹친 벽에는 같은 자리·높이로 하나 더 · 숨긴 문은 없다', () => {
    const a = rooms(200), f = a.floor(), it = a.item(), H = floorHoles(f.items, f.walls), host = f.walls.find(w => w.id === it.wallId);
    expect(H.get(host.id)).toEqual(openingsOnWall(f.items, host));
    const twins = [...H].filter(([id, h]) => id !== host.id && h.length);
    expect(twins).toHaveLength(1);
    const w = f.walls.find(q => q.id === twins[0][0]), o = twins[0][1][0], at = u => w.a[0] + wallAxis(w).dir[0] * u;
    expect([at(o.u0), at(o.u1)].sort((p, q) => p - q).map(Math.round)).toEqual([2000, 3000]);
    expect(o).toMatchObject({ z0: 0, z1: 2100, itemId: it.id, twin: true });
    expect([...floorHoles([{ ...it, hidden: true }], f.walls).values()].flat()).toEqual([]);
  });
  test('벽 한 장짜리 도면은 예전 구멍과 글자까지 같다', () => {
    const a = rooms(0), f = a.floor();
    expect(f.walls).toHaveLength(7);
    for (const w of f.walls) expect(floorHoles(f.items, f.walls).get(w.id) ?? []).toEqual(openingsOnWall(f.items, w));
  });
  test('문보다 짧은 벽 조각에 앉으면 이어진 조각도 뚫는다(조각 이음매에 기둥이 남지 않는다)', () => {
    const W = (a, b, id) => ({ ...makeWall({ a, b, thickness: 200, height: 2700 }), id }), walls = [W([0, 0], [2000, 0], 'a'), W([2000, 0], [2600, 0], 'b'), W([2600, 0], [6000, 0], 'c')];
    const items = [{ id: 'd', kind: 'door', wallId: 'b', t: 0.5, size: [1000, 40, 2100], z: 0 }], H = floorHoles(items, walls);
    expect(H.get('b')).toMatchObject([{ u0: 0, u1: 600 }]); expect(H.get('a')).toMatchObject([{ u0: 1800, u1: 2000 }]); expect(H.get('c')).toMatchObject([{ u0: 0, u1: 200 }]);
  });
  test('2D도 겹친 벽을 비우고, 벽 순면적도 함께 뺀다', () => {
    const a = rooms(200), f = a.floor(), it = a.item(), H = floorHoles(f.items, f.walls);
    const twin = f.walls.find(w => w.id !== it.wallId && H.get(w.id)?.length);
    const spans = wallSpans(twin, f.walls, f.items, { openings: H.get(twin.id), holesOf: w => H.get(w.id) ?? [] });
    expect(spans).toHaveLength(2);
    expect(faceArea(f, { kind: 'wall', id: twin.id }) - faceArea(f, { kind: 'wall', id: twin.id }, { netOpenings: true })).toBeCloseTo(2.1, 6);
  });
  test('wallBand: 나란히 붙은 벽을 이어서 묶는다 — 직각 벽·구획선·구간 밖 벽은 빼고', () => {
    const W = (a, b, id, extra = {}) => ({ ...makeWall({ a, b, thickness: 200, height: 2700 }), id, ...extra });
    const h = W([0, 0], [6000, 0], 'h'), walls = [h, W([6000, 200], [0, 200], 'p'), W([0, 400], [6000, 400], 'q'), W([0, 900], [6000, 900], 'far'), W([2000, 0], [2000, 3000], 'cross'), W([0, -200], [6000, -200], 'line', { virtual: true }), W([4000, -200], [6000, -200], 'off')];
    const b = wallBand(h, walls, 1000, 2000);
    expect([...b.ids].sort()).toEqual(['h', 'p', 'q']); expect([b.lo, b.hi]).toEqual([-100, 500]);
    expect([...wallBand(h, walls, 1000, 5000).ids].sort()).toEqual(['h', 'off', 'p', 'q']);
  });
});

describe('자동문의 틀은 겹친 벽 바깥 면에 선다', () => {
  const zs = (f, it, part = 'door-steel') => { const g = buildFloorGroup(f, {}); g.updateMatrixWorld(true); const o = g.children.find(c => c.name === 'items').children.find(c => c.userData.itemId === it.id), b = new THREE.Box3(); o.traverse(m => { if (m.name === part || part === 'all') b.expandByObject(m); }); return [b.min.z, b.max.z].map(v => Math.round(v * 1000)); };
  test('벽 반대쪽으로 옮기면 뒤쪽 벽 속에 묻히지 않고 그 바깥 면 앞에 선다', () => {
    const a = rooms(200), y = a.item().pos[1];
    const near = zs(a.floor(), a.item());
    flipDoorFace(a.store, a.id);
    const far = zs(a.floor(), a.item()), other = y === 4200 ? 4000 : 4200, outer = side => (side > 0 ? Math.max(y, other) + 100 : Math.min(y, other) - 100);
    const faces = [near, far].map(([lo, hi]) => (lo >= outer(1) ? 'south' : hi <= outer(-1) ? 'north' : 'buried')).sort();
    expect(faces).toEqual(['north', 'south']);
    expect(doorClash(a.floor(), a.item())).toMatchObject({ wall: false, path: false });   // 겹친 벽은 걸리는 것이 아니다
  });
  test('doorFaces · doorBox: 벽 한 장이면 두께의 절반씩', () => {
    const a = rooms(0); expect(doorFaces(a.item(), a.floor().walls)).toEqual({ front: 100, back: 100 });
    const b = rooms(150), f = doorFaces(b.item(), b.floor().walls);
    expect(Math.round(f.front + f.back)).toBe(350); expect(doorBox(b.item(), f).size[1]).toBe(160);
    expect(doorFaces({ ...b.item(), wallId: null }, b.floor().walls)).toBeUndefined();
  });
  test('벽 속으로 들어가는 문의 테두리도 겹친 벽 양쪽 바깥 면에', () => {
    const a = rooms(200); setDoor(a.store, a.id, { way: 'pocket' });
    expect(zs(a.floor(), a.item(), 'all')).toEqual([3885, 4330]);   // 테두리 15 · 앞쪽은 번호판 15 더
  });
});

describe('문길이 막힌 자리는 알려 준다', () => {
  test('직각 벽이 문 뒤 한가운데 붙어 있거나, 바로 뒤(500 mm 안)에 다른 벽이 서 있으면 path', () => {
    const a = rooms(0); expect(doorClash(a.floor(), a.item()).path).toBe(false);
    const f = a.floor(), tee = { ...makeWall({ a: [2500, 4000], b: [2500, 1500], thickness: 150, height: 2700 }), id: 'tee' }, shaft = { ...makeWall({ a: [0, 3550], b: [6000, 3550], thickness: 100, height: 2700 }), id: 'shaft' };
    expect(doorClash({ ...f, walls: [...f.walls, tee] }, a.item()).path).toBe(true);
    expect(doorClash({ ...f, walls: [...f.walls, shaft] }, a.item()).path).toBe(true);
  });
  test('이미 있는 문·창 위에 겹쳐 놓으면 same · 통로 위는 괜찮다', () => {
    for (const [id, same] of [['door-swing-900', true], ['window-slide-1200', true], ['opening-pass', false]]) {
      const a = rooms(0), f = a.floor(), g = placeGhost(f, productById(id), [2700, 4150]);
      expect(doorClash({ ...f, items: [...f.items, { ...g.item, id: 'old' }] }, a.item()).same, id).toBe(same);
    }
  });
});
