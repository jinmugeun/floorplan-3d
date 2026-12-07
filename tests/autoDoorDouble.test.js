// @vitest-environment jsdom
// 자동 양개 슬라이딩도어(2026-12-07 · 사용자 사진 "양쪽이 열리는 자동문"): 벽 구멍 안에 [고정 유리 | 문짝 | 문짝 | 고정 유리] · 가운데에서 두 짝이 양옆으로 갈라진다.
import { describe, test, expect, afterEach, beforeEach } from 'vitest';
import * as THREE from 'three';
import { createItem } from '../src/state/schema.js';
import { addWalls } from '../src/state/floorOps.js';
import { replaceProduct } from '../src/state/itemOps.js';
import { setDoor } from '../src/state/doorOps.js';
import { productById } from '../src/products/catalog.js';
import { openingsOnWall } from '../src/geom/openings.js';
import { DOOR, isAutoDoor, isDoubleDoor, doorLayout, doorBox, doorTop, doorFaces } from '../src/geom/autoDoor.js';
import { doorClash, isClash } from '../src/geom/doorClash.js';
import { symbolParts } from '../src/products/symbols.js';
import { autoDoorThumb, GLASS_FILL } from '../src/products/doorSymbol.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { leavesOf, leafOf, slideLeaf, createDoorSensor, SLIDE_MS } from '../src/view3d/doorMotion.js';
import { doorRowsHtml } from '../src/ui/doorRows.js';
import { createDoorBar } from '../src/view3d/doorBar.js';
import { doorScene, putFloor } from './helpers/autoDoorScene.js';

const ID = 'door-slide-auto-double', ONE = { front: 100, back: 100 }, Q = (3600 - DOOR.POST * 2) / 4;
const mm = v => Math.round(v * 1000);
const boxOf = obj => { let top = obj; while (top.parent) top = top.parent; top.updateMatrixWorld(true); return new THREE.Box3().setFromObject(obj); };
const double = () => doorScene({ id: ID, x: 4500 });
const real = HTMLCanvasElement.prototype.getContext;
let drawn = [];
beforeEach(() => {
  drawn = [];
  HTMLCanvasElement.prototype.getContext = () => ({ beginPath() {}, arc() { drawn.push('arc'); }, stroke() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() { drawn.push('tri'); }, fillText(t) { drawn.push(t); }, measureText: t => ({ width: t.length * 20 }) });
});
afterEach(() => { HTMLCanvasElement.prototype.getContext = real; document.body.innerHTML = ''; });

describe('제품 · 필드', () => {
  test('벽 구멍 = 고정 유리까지 전체(3600 × 2300) · 단가 미정 0원 · 자동문이다', () => {
    const p = productById(ID);
    expect(p).toMatchObject({ kind: 'door', attach: 'wall', symbol: 'doorAuto', size: [3600, 40, 2300], opening: { w: 3600, h: 2300, sill: 0 }, price: 0, sub: '문' });
    const it = createItem(p);
    expect([isAutoDoor(it), isDoubleDoor(it)]).toEqual([true, true]);
    expect(it.door).toEqual({ open: 0, way: 'fix', glass: 'clear', text: '' });
    expect(createItem(p, { door: { way: 'face' } }).door.way).toBe('fix');                              // 양개는 한 방식뿐
    expect(createItem(productById('door-slide-auto'), { door: { way: 'fix' } }).door.way).toBe('face'); // 외짝에는 없는 방식
    expect(isDoubleDoor(createItem(productById('door-slide-auto')))).toBe(false);
    const a = double();
    expect(openingsOnWall(a.floor().items, a.wall)).toMatchObject([{ z0: 0, z1: 2300 }]);
    expect(openingsOnWall(a.floor().items, a.wall)[0].u1 - openingsOnWall(a.floor().items, a.wall)[0].u0).toBe(3600);
  });
  test('제품 교체: 외짝 ↔ 양개는 새 제품의 기본 방식이 된다', () => {
    const a = doorScene();
    replaceProduct(a.store, [a.door], productById(ID));
    expect(a.item().door.way).toBe('fix');
    replaceProduct(a.store, [a.door], productById('door-slide-auto'));
    expect(a.item().door.way).toBe('face');
  });
});

describe('자리', () => {
  test('구멍 안에 고정 유리 | 문짝 | 문짝 | 고정 유리 — 다 열면 가운데 절반이 트인다', () => {
    const L = doorLayout(3600, 'fix');
    expect(L).toMatchObject({ x0: -1800, x1: 1800, l0: 0, l1: Q + DOOR.LAP, travel: Q });
    expect(2 * L.travel).toBe(1730);
  });
  test('틀은 벽 구멍 안에만 — 구멍 위로 기계함이 나가지 않는다 · 차지하는 상자는 벽 두께(+테두리)', () => {
    const a = double(), it = a.item();
    expect(doorTop(it)).toBe(0);
    const b = doorBox(it, ONE);
    expect(b.size).toEqual([3600, 200 + DOOR.TRIM * 2, 2300]);
    expect(b.pos.map(Math.round)).toEqual(it.pos);
    expect(doorFaces(it, a.floor().walls)).toEqual(ONE);
  });
});

describe('열릴 자리', () => {
  test('비어 있으면 걸림 없음 · 등을 맞댄 벽이 있어도 벽에 걸린다고 하지 않는다', () => {
    const a = double();
    expect(isClash(doorClash(a.floor(), a.item()))).toBe(false);
    addWalls(a.store, [{ a: [0, -250], b: [9000, -250], thickness: 200, height: 2700 }]);   // 바깥에 등을 맞댄 벽(면 사이 50)
    expect(doorClash(a.floor(), a.item())).toMatchObject({ wall: false, path: false, items: [] });
  });
  test('고정 유리 앞 벽에 붙여 놓은 기구는 걸린다 · 떨어져 있으면 아니다', () => {
    const a = double();
    const hit = putFloor(a.store, 'equip-generic', [4500 + 1300, 400], [600, 600, 850]);    // 벽면(100)에 붙음
    putFloor(a.store, 'equip-generic', [4500 - 1300, 600], [600, 600, 850]);                 // 200 떨어짐
    expect(doorClash(a.floor(), a.item()).items).toEqual([hit]);
  });
});

describe('3D', () => {
  const open = (it, n) => ({ ...it, door: { ...it.door, open: n } });
  const centre = obj => mm(boxOf(obj).getCenter(new THREE.Vector3()).x);
  test('틀은 구멍 안 — 폭 3600 · 높이 2300 · 벽 두께 안', () => {
    const g = itemMesh(double().item(), { faces: ONE }), b = boxOf(g.children.find(o => o.name === 'door-steel'));
    expect([mm(b.min.y), mm(b.max.y)]).toEqual([0, 2300]);
    expect(mm(b.max.x) - mm(b.min.x)).toBe(3600);
    expect(mm(b.min.z)).toBeGreaterThanOrEqual(-100); expect(mm(b.max.z)).toBeLessThanOrEqual(100);
  });
  test('두 짝이 가운데에서 맞닿고 열림만큼 각자 반대쪽으로 간다', () => {
    const it = double().item(), x0 = it.pos[0];
    for (const n of [0, 50, 100]) {
      const g = itemMesh(open(it, n), { faces: ONE }), [p, q] = leavesOf(g).map(centre).sort((u, v) => u - v);
      expect(leavesOf(g)).toHaveLength(2);
      const reach = (Q + DOOR.LAP) / 2 + (Q * n) / 100;
      expect(Math.abs(x0 - p - reach)).toBeLessThanOrEqual(1); expect(Math.abs(q - x0 - reach)).toBeLessThanOrEqual(1);
    }
  });
  test('고정 유리도 문짝도 그림자를 던지지 않는다 · 틀은 던진다', () => {
    const g = itemMesh(double().item(), { faces: ONE });
    expect(g.children.find(o => o.name === 'door-steel').castShadow).toBe(true);
    const glass = []; g.traverse(o => { if (o.name === 'door-glass') glass.push(o); });
    expect(glass.length).toBeGreaterThanOrEqual(2);   // 고정 유리 + 문짝 유리
    expect(glass.some(o => o.castShadow)).toBe(false);
  });
  test('유리에 가운데에서 갈라지는 화살표(◀ ▶)가 붙는다 — 맑은 유리·글자 없음이어도 · 글자는 두 짝 모두에 · 문 앞에서 바로 읽힌다', () => {
    const a = double(), sheets = g => { const out = []; g.updateMatrixWorld(true); g.traverse(o => { if (o.name === 'doorSheet') out.push(o); }); return out; };
    expect(sheets(itemMesh(a.item(), { faces: ONE }))).toHaveLength(2);
    setDoor(a.store, a.door, { text: '식당' }); drawn = [];
    const s = sheets(itemMesh(a.item(), { faces: ONE }));
    expect(drawn.filter(d => d === '식당')).toHaveLength(2); expect(drawn.filter(d => d === 'tri')).toHaveLength(2);
    for (const o of s) expect(o.matrixWorld.determinant()).toBeGreaterThan(0);   // 거울 짝(왼쪽)의 시트는 한 번 더 뒤집혀 바로 선다
  });
  test('slideLeaf · 1인칭 센서가 두 짝을 함께 민다(반대 방향)', () => {
    const a = double(), obj = itemMesh(a.item(), { faces: ONE }), [r, l] = leavesOf(obj);
    let t = 0; const q = [], c = { now: () => t, raf: f => q.push(f), requestRender() {} }, run = ms => { t += ms; for (const f of q.splice(0)) f(); };
    slideLeaf(obj, open(a.item(), 100), c); run(SLIDE_MS + 5);
    expect(r.position.x).toBeCloseTo(Q / 1000, 6); expect(l.position.x).toBeCloseTo(-Q / 1000, 6);
    expect(leafOf(obj)).toBe(r);
    const s = createDoorSensor({ getItems: () => a.floor().items, meshOf: () => obj });
    s.reset(); expect(Math.abs(r.position.x) + Math.abs(l.position.x)).toBe(0);
    let k = 1000; for (let i = 0; i < 80; i++) s.step(k += 16, [4500, 1500]);
    expect(r.position.x).toBeCloseTo(Q / 1000, 6); expect(l.position.x).toBeCloseTo(-Q / 1000, 6);
  });
});

describe('2D', () => {
  test('기호: 고정 유리 두 장 · 문짝 두 장(실선) + 반대 자리(점선) · 가운데에서 갈라지는 화살표 둘 · 부채꼴 없음', () => {
    const at = n => symbolParts('doorAuto', 3600, 40, { door: { open: n, way: 'fix' }, faces: ONE });
    for (const n of [0, 100]) {
      const p = at(n);
      expect(p.some(x => x.t === 'arc')).toBe(false);
      expect(p.filter(x => x.fill === GLASS_FILL)).toHaveLength(2);
      expect(p.filter(x => x.fill === '#ffffff')).toHaveLength(2);
      expect(p.filter(x => x.dash)).toHaveLength(2);
    }
    const xs = n => at(n).filter(x => x.fill === '#ffffff').map(x => x.x).sort((u, v) => u - v);
    expect(xs(0)).toEqual([-(Q + DOOR.LAP), 0]);
    expect(xs(100)).toEqual([-(Q + DOOR.LAP) - Q, Q]);
  });
  test('라이브러리 타일 그림: 앞에서 본 고정 유리 둘 + 문짝 둘', () => {
    expect(autoDoorThumb(ID).match(/fill="#e3f0f5"/g)).toHaveLength(4);
  });
});

describe('조작', () => {
  test('속성 패널: 열기 · 유리 · 글자만 — 방향 · 벽 반대쪽 · 문짝 방식은 없다(가운데에서 갈라지는 문이다)', () => {
    const a = double(), html = doorRowsHtml(a.floor(), a.item());
    for (const n of ['doorOpen', 'doorGlass', 'doorText']) expect(html).toContain(`name="${n}"`);
    for (const n of ['doorWay', 'doorFace', 'doorLeaf']) expect(html).not.toContain(`name="${n}"`);
    const one = doorScene(), h1 = doorRowsHtml(one.floor(), one.item());
    for (const n of ['doorWay', 'doorFace', 'doorLeaf']) expect(h1).toContain(`name="${n}"`);
  });
  test('3D 문 줄: 방향 · 벽 반대쪽 · 문짝 방식이 숨는다 · 외짝 문을 고르면 다시 보인다', () => {
    const a = double(), dom = document.createElement('canvas');
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 });
    const cam = new THREE.PerspectiveCamera(45, 1.25, 0.1, 100); cam.position.set(4.5, 1.6, 7); cam.lookAt(4.5, 1.2, 0); cam.updateMatrixWorld(true);
    const bar = createDoorBar({ renderer: { domElement: dom }, getCamera: () => cam, store: a.store });
    const shown = sel => [...bar.el().querySelectorAll(sel)].every(e => e.style.display !== 'none');
    bar.show(a.item());
    expect(shown('[data-k="open"]')).toBe(true); expect(shown('[data-in="glass"]')).toBe(true);
    for (const sel of ['[data-k="way"]', '[data-k="face"]', '[data-in="way"]']) expect(shown(sel)).toBe(false);
    const one = a.put('door-slide-auto', 1000);
    bar.show(a.item(one));
    for (const sel of ['[data-k="way"]', '[data-k="face"]', '[data-in="way"]']) expect(shown(sel)).toBe(true);
    bar.destroy();
  });
});
