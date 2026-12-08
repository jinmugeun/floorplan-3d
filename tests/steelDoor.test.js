// @vitest-environment jsdom
// 양여닫이 철문 + 방충망문(2026-12-08 · 사용자 사진 2장 — 전처리실 출입문: 아이보리 철문 두 짝 · 그 앞의 흰 틀 다이아몬드 방충망 4짝 접이문).
// 철문은 뒤로 열리고(방충망 쪽에서 경첩이 안 보인다) 방충망은 앞으로 양옆에 접힌다. 방충망은 철문에 달고 떼는 선택이다.
import { describe, test, expect, afterEach, beforeEach } from 'vitest';
import * as THREE from 'three';
import { createItem } from '../src/state/schema.js';
import { addWalls } from '../src/state/floorOps.js';
import { replaceProduct } from '../src/state/itemOps.js';
import { setDoor, flipDoorFace } from '../src/state/doorOps.js';
import { productById } from '../src/products/catalog.js';
import { openingsOnWall } from '../src/geom/openings.js';
import { isAutoDoor, isModelDoor, doorBox, doorFaces, doorTop } from '../src/geom/autoDoor.js';
import { STEEL, STEEL_DOOR_ID, STEEL_NET_ID, isSteelDoor, steelLayout } from '../src/geom/steelDoor.js';
import { doorClash, isClash, floorClashes } from '../src/geom/doorClash.js';
import { symbolParts } from '../src/products/symbols.js';
import { steelDoorThumb } from '../src/products/steelDoorSymbol.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { swingSteel } from '../src/view3d/steelMotion.js';
import { SLIDE_MS } from '../src/view3d/doorMotion.js';
import { doorOpenChange } from '../src/view3d/poseFast.js';
import { doorRowsHtml, doorRowsClick } from '../src/ui/doorRows.js';
import { createDoorBar } from '../src/view3d/doorBar.js';
import { doorScene, putFloor } from './helpers/autoDoorScene.js';

const ONE = { front: 100, back: 100 }, L = steelLayout(1800);
const mm = v => Math.round(v * 1000);
const boxOf = obj => { let top = obj; while (top.parent) top = top.parent; top.updateMatrixWorld(true); return new THREE.Box3().setFromObject(obj); };
const named = (g, name) => { const out = []; g.traverse(o => { if (o.name === name) out.push(o); }); return out; };
const steel = (patch = {}) => doorScene({ id: STEEL_DOOR_ID, x: 4500, patch });
const withNet = () => doorScene({ id: STEEL_NET_ID, x: 4500 });
const at = (it, door) => ({ ...it, door: { ...it.door, ...door } });
const real = HTMLCanvasElement.prototype.getContext;
const pen = new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 10 }) : k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
beforeEach(() => { HTMLCanvasElement.prototype.getContext = () => pen; });   // 방충망 무늬 그림(jsdom에는 캔버스가 없다)
afterEach(() => { HTMLCanvasElement.prototype.getContext = real; document.body.innerHTML = ''; });

describe('제품 · 필드', () => {
  test('벽 구멍 1800 × 2100 · 단가 미정 0원 · 철문은 자동문이 아니다', () => {
    for (const id of [STEEL_DOOR_ID, STEEL_NET_ID]) {
      expect(productById(id)).toMatchObject({ kind: 'door', attach: 'wall', symbol: 'doorSteel', size: [1800, 40, 2100], opening: { w: 1800, h: 2100, sill: 0 }, price: 0, sub: '문' });
    }
    const it = createItem(productById(STEEL_DOOR_ID));
    expect([isSteelDoor(it), isModelDoor(it), isAutoDoor(it)]).toEqual([true, true, false]);
    expect(it.door).toEqual({ open: 0, screen: false, net: 0 });
    expect(createItem(productById(STEEL_NET_ID)).door).toEqual({ open: 0, screen: true, net: 0 });
    expect(createItem(productById(STEEL_NET_ID), { door: { open: 130, screen: 'yes', net: -5, way: 'fix' } }).door).toEqual({ open: 100, screen: true, net: 0 });
    expect(createItem(productById('door-double-1800')).door).toBeUndefined();   // 예전 양여닫이문은 그대로
    const a = steel(), o = openingsOnWall(a.floor().items, a.wall);
    expect(o).toMatchObject([{ z0: 0, z1: 2100 }]); expect(o[0].u1 - o[0].u0).toBe(1800);
  });
  test('제품 교체: 철문 ↔ 자동문은 새 제품의 기본 문 상태가 된다(itemOps.replaceProduct 규칙)', () => {
    const a = steel({ door: { open: 100, screen: true, net: 100 } });
    replaceProduct(a.store, [a.door], productById('door-slide-auto'));
    expect(a.item().door).toEqual({ open: 0, way: 'face', glass: 'clear', text: '' });
    replaceProduct(a.store, [a.door], productById(STEEL_NET_ID));
    expect(a.item().door).toEqual({ open: 0, screen: true, net: 0 });
  });
});

describe('자리', () => {
  test('문틀 안쪽 850씩 두 짝(가운데 틈 4) · 방충망 한 짝 425', () => {
    expect(L).toEqual({ c: 850, lw: 848, p: 425 });
  });
  test('차지하는 상자 = 구멍 + 문선(벽 양면) · 구멍 위로 나가는 기계함은 없다', () => {
    const a = steel(), it = a.item();
    expect(doorTop(it)).toBe(0);
    expect(doorFaces(it, a.floor().walls)).toEqual(ONE);
    const b = doorBox(it, ONE);
    expect(b.size).toEqual([1800 + STEEL.CASING * 2, 200 + STEEL.LIP * 2, 2100 + STEEL.CASING]);
    expect(b.pos.map(Math.round)).toEqual(it.pos);
  });
});

describe('열릴 자리', () => {
  test('빈 방에서는 걸림 없음', () => {
    expect(isClash(doorClash(steel().floor(), steel().item()))).toBe(false);
    expect(isClash(doorClash(withNet().floor(), withNet().item()))).toBe(false);
  });
  test('철문이 도는 자리(뒤 · 방 밖)에 기구가 있으면 걸린다 · 앞은 방충망이 달렸을 때만', () => {
    const a = steel(), back = putFloor(a.store, 'equip-generic', [4500, -500], [600, 600, 850]);
    expect(doorClash(a.floor(), a.item()).items).toEqual([back]);
    expect(floorClashes(a.floor()).has(a.door)).toBe(true);
    const b = steel(), front = putFloor(b.store, 'equip-generic', [4500 + 500, 450], [600, 600, 850]);
    expect(doorClash(b.floor(), b.item()).items).toEqual([]);
    setDoor(b.store, b.door, { screen: true });
    expect(doorClash(b.floor(), b.item()).items).toEqual([front]);
  });
  test('뒤에서 벽이 문 도는 자리를 막으면 벽에 걸린다', () => {
    const a = steel();
    addWalls(a.store, [{ a: [4900, -100], b: [4900, -2500], thickness: 200, height: 2700 }]);
    expect(doorClash(a.floor(), a.item()).wall).toBe(true);
  });
});

describe('3D', () => {
  const leaves = g => named(g, 'steelLeaf'), nets = g => named(g, 'netPair');
  test('문틀은 구멍 + 문선 — 폭 1880 · 높이 2140 · 벽 두께 + 문선 안', () => {
    const g = itemMesh(steel().item(), { faces: ONE }), b = boxOf(g.children.find(o => o.name === 'door-frame'));
    expect([mm(b.min.y), mm(b.max.y)]).toEqual([0, 2100 + STEEL.CASING]);
    expect(mm(b.max.x) - mm(b.min.x)).toBe(1800 + STEEL.CASING * 2);
    expect(mm(b.min.z)).toBeGreaterThanOrEqual(-110); expect(mm(b.max.z)).toBeLessThanOrEqual(110);
  });
  test('닫힌 두 짝은 벽 안 · 열면 둘 다 뒤(방 밖)로 90° — 여는 쪽을 바꾸면 방 안으로', () => {
    const a = steel(), shut = itemMesh(a.item(), { faces: ONE });
    expect(leaves(shut)).toHaveLength(2);
    for (const l of leaves(shut)) { const b = boxOf(l); expect(mm(b.min.z)).toBeGreaterThanOrEqual(-100 - 70); expect(mm(b.max.z)).toBeLessThanOrEqual(100); }   // 손잡이만 벽면 밖
    const open = itemMesh(at(a.item(), { open: 100 }), { faces: ONE });
    for (const l of leaves(open)) { const b = boxOf(l); expect(mm(b.min.z)).toBeLessThan(-100 - 800); expect(mm(b.max.z)).toBeLessThanOrEqual(-100 + 120); }
    const xs = leaves(open).map(l => mm(boxOf(l).getCenter(new THREE.Vector3()).x) - 4500).sort((p, q) => p - q);
    expect(xs[0]).toBeLessThan(-800); expect(xs[1]).toBeGreaterThan(800);   // 양쪽 문틀 곁에 선다
    flipDoorFace(a.store, a.door);
    const flipped = itemMesh(at(a.item(), { open: 100 }), { faces: ONE });
    for (const l of leaves(flipped)) expect(mm(boxOf(l).max.z)).toBeGreaterThan(100 + 800);
  });
  test('방충망: 없으면 없다 · 닫히면 벽 앞면 안쪽 한 줄 · 열면 양옆에 접혀 앞(방 안)으로 한 짝 폭만큼 나온다', () => {
    expect(nets(itemMesh(steel().item(), { faces: ONE }))).toHaveLength(0);
    const a = withNet(), shut = itemMesh(a.item(), { faces: ONE });
    expect(nets(shut)).toHaveLength(2);
    for (const n of nets(shut)) { const b = boxOf(n); expect(mm(b.max.z)).toBeLessThanOrEqual(100 + 20); expect(mm(b.min.z)).toBeGreaterThanOrEqual(100 - STEEL.NET_T * 2); }   // 손잡이만 벽면 밖
    const open = itemMesh(at(a.item(), { net: 100 }), { faces: ONE });
    for (const n of nets(open)) {
      const b = boxOf(n), cx = mm(b.getCenter(new THREE.Vector3()).x) - 4500;
      expect(Math.abs(mm(b.max.z) - (100 + L.p))).toBeLessThanOrEqual(3);
      expect(Math.abs(cx)).toBeGreaterThan(L.c - STEEL.NET_T * 2 - 5);   // 문틀 곁
    }
  });
  test('여닫는 것(문짝 · 방충망)은 그림자를 던지지 않는다 · 문틀은 던진다', () => {
    const g = itemMesh(withNet().item(), { faces: ONE });
    expect(g.children.find(o => o.name === 'door-frame').castShadow).toBe(true);
    const moving = [...leaves(g), ...nets(g)].flatMap(x => { const m = []; x.traverse(o => { if (o.isMesh) m.push(o); }); return m; });
    expect(moving.length).toBeGreaterThan(4);
    expect(moving.some(o => o.castShadow)).toBe(false);
  });
  test('[열기] · [방충망 열기]는 장면을 다시 짓지 않고 돌린다', () => {
    const a = withNet(), before = a.store.get();
    setDoor(a.store, a.door, { open: 100 });
    expect(doorOpenChange(before, a.store.get())?.id).toBe(a.door);
    const mid = a.store.get(); setDoor(a.store, a.door, { net: 100 });
    expect(doorOpenChange(mid, a.store.get())?.id).toBe(a.door);
    const on = a.store.get(); setDoor(a.store, a.door, { screen: false });
    expect(doorOpenChange(on, a.store.get())).toBeNull();   // 방충망을 떼면 다시 짓는다
    const obj = itemMesh(at(a.item(), { open: 0, screen: true, net: 0 }), { faces: ONE });
    let t = 0; const q = [], c = { now: () => t, raf: f => q.push(f), requestRender() {} }, run = ms => { t += ms; for (const f of q.splice(0)) f(); };
    expect(swingSteel(obj, at(a.item(), { open: 100, screen: true, net: 100 }), c)).toBe(true);
    run(SLIDE_MS + 5);
    const ref = itemMesh(at(a.item(), { open: 100, screen: true, net: 100 }), { faces: ONE });
    for (const [x, y] of [[leaves(obj), leaves(ref)], [nets(obj), nets(ref)]]) {
      x.forEach((o, i) => { const p = boxOf(o), r = boxOf(y[i]); expect(p.min.distanceTo(r.min)).toBeLessThan(1e-6); expect(p.max.distanceTo(r.max)).toBeLessThan(1e-6); });
    }
  });
});

describe('2D', () => {
  const parts = door => symbolParts('doorSteel', 1800, 40, { door: { open: 0, screen: false, net: 0, ...door }, faces: ONE });
  test('기호: 뒤로 90° 연 두 짝 + 부채꼴 둘 · 방충망이 달리면 앞에 접이 표시(꺾인 선 넷)', () => {
    const p = parts({}), arcs = p.filter(x => x.t === 'arc');
    expect(arcs).toHaveLength(2);
    for (const a of arcs) { expect(a.r).toBe(L.lw); expect(a.y).toBe(-100); expect(Math.abs(a.x)).toBe(L.c); }
    const front = q => q.filter(x => x.t === 'line' && Math.min(x.y1, x.y2) >= 100 && Math.max(x.y1, x.y2) > 100);
    expect(front(p)).toHaveLength(0);
    expect(front(parts({ screen: true }))).toHaveLength(4);
  });
  test('라이브러리 타일 그림: 철문 두 짝(아이보리) · 방충망 제품은 그 앞에 망 네 짝', () => {
    expect(steelDoorThumb(STEEL_DOOR_ID).match(/fill="#e7e2d1"/g)).toHaveLength(2);
    expect(steelDoorThumb(STEEL_DOOR_ID)).not.toContain('url(#sdn)');
    expect(steelDoorThumb(STEEL_NET_ID).match(/url\(#sdn\)/g)).toHaveLength(4);
  });
});

describe('조작', () => {
  test('속성 패널: 철문 열기 · 방충망(없음 · 닫힘 · 열림) · 여는 쪽 바꾸기 — 자동문 칸은 없다', () => {
    const a = steel(), html = doorRowsHtml(a.floor(), a.item());
    for (const n of ['doorOpen', 'doorNet', 'doorFace']) expect(html).toContain(`name="${n}"`);
    for (const n of ['doorWay', 'doorLeaf', 'doorGlass', 'doorText']) expect(html).not.toContain(`name="${n}"`);
    const sel = { type: 'item', id: a.door }, press = (name, v) => { const el = document.createElement('button'); el.name = name; el.dataset.v = v; return doorRowsClick(a.store, sel, el); };
    expect(press('doorNet', '100')).toBe(true); expect(a.item().door).toMatchObject({ screen: true, net: 100 });
    press('doorNet', 'off'); expect(a.item().door.screen).toBe(false);
    press('doorOpen', '50'); expect(a.item().door.open).toBe(50);
    const flip = a.item().flipV; press('doorFace'); expect(a.item().flipV).toBe(!flip);
  });
  test('3D 문 줄: 철문 · 방충망 줄만 · 자동문을 고르면 자동문 줄로 돌아간다', () => {
    const a = withNet(), dom = document.createElement('canvas');
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 });
    const cam = new THREE.PerspectiveCamera(45, 1.25, 0.1, 100); cam.position.set(4.5, 1.6, 7); cam.lookAt(4.5, 1.2, 0); cam.updateMatrixWorld(true);
    const bar = createDoorBar({ renderer: { domElement: dom }, getCamera: () => cam, store: a.store });
    const vis = sel => [...bar.el().querySelectorAll(sel)].every(e => e.style.display !== 'none');
    bar.show(a.item());
    expect(vis('[data-row="steel"]')).toBe(true); expect(vis('[data-row="auto"]')).toBe(false);
    expect(vis('[data-k="way"]')).toBe(false);
    bar.el().querySelector('[data-k="net"][data-v="100"]').click();
    expect(a.item().door.net).toBe(100);
    expect(bar.el().querySelector('[data-k="net"][data-v="100"]').getAttribute('aria-pressed')).toBe('true');
    bar.el().querySelector('[data-k="flip"]').click();
    expect(a.item().flipV).toBe(true);
    const auto = a.put('door-slide-auto', 1500);
    bar.show(a.item(auto));
    expect(vis('[data-row="steel"]')).toBe(false); expect(vis('[data-row="auto"]')).toBe(true); expect(vis('[data-k="way"]')).toBe(true);
    bar.destroy();
  });
});
