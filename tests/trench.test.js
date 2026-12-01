// 경량 논슬립 트렌치 덮개(2026-12-01 · 사용자 사진 IMG_8203 + "800x150, 800x200, 800x250, 800x300 이 사이즈 모두 만들어야" · A안 = 바닥 위 얇은 판에 무늬).
// 덮개 한 장 = 800 × 폭. 한 아이템 = 트렌치 한 줄(길이를 늘이면 덮개가 800마다 이음매와 함께 되풀이된다). 기구와 겹쳐도 충돌이 아니다(바닥에 묻힌 설비).
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { TRENCH_MODULE, TRENCH_WIDTHS, TRENCH_MAX_LEN, trenchPattern, isTrench, trenchId } from '../src/geom/trench.js';
import { productById, CATEGORIES, PRICES } from '../src/products/catalog.js';
import { createItem, normalizeItem, itemSizeMax, ITEM_RANGE } from '../src/state/schema.js';
import { collidingIds, collidingFor } from '../src/geom/collide.js';
import { symbolParts } from '../src/products/symbols.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { insetGeometry } from '../src/view3d/inset3d.js';
import { drawOrder } from '../src/view2d/items2d.js';

const mk = (id, patch) => createItem(productById(id), patch);

describe('트렌치 덮개 무늬(사진 IMG_8203 — 800 기준 mm)', () => {
  test('덮개 한 장 800 · 폭 4종', () => {
    expect(TRENCH_MODULE).toBe(800);
    expect(TRENCH_WIDTHS).toEqual([150, 200, 250, 300]);
  });

  // 2026-12-01 사용자: "구멍이 3 2 3 2 3 2 3 2 이런식으로 · 하나의 규격 사이즈에서는 사진이랑은 같아야" — 사진을 픽셀로 다시 쟀다(scratchpad measure2.cjs).
  // 덮개 바깥 3203 × 1089 px(비율 2.94) · 구멍 28개(지름 약 120 px — 가로·세로 같아 위에서 똑바로 찍은 사진) · 줄 6·5·6·5·6. 아래 값은 덮개 길이·폭에 대한 비율(u · v).
  const PHOTO = {
    rowsV: [0.243, 0.371, 0.499, 0.627, 0.754],                 // 줄 높이(폭 방향)
    six: [0.060, 0.230, 0.402, 0.575, 0.752, 0.933],             // 6개 줄의 자리(길이 방향 — 오른쪽으로 갈수록 원근으로 약간 넓다)
    five: [0.144, 0.316, 0.488, 0.663, 0.842],
    strips: [[0.053, 0.126], [0.873, 0.948]],                    // 노란 띠(폭 방향)
  };

  test('800×250 = 사진과 같다: 구멍 28개 · 줄 6·5·6·5·6(길이 방향으로 보면 3 · 2 · 3 · 2 …) · 자리·띠가 사진 비율과 1.5 % 안', () => {
    const p = trenchPattern(250), byRow = new Map();
    for (const [u, v] of p.holes) byRow.set(v, [...(byRow.get(v) ?? []), u]);
    expect(p.holes).toHaveLength(28);
    expect([...byRow.values()].map(us => us.length)).toEqual([6, 5, 6, 5, 6]);
    const rows = [...byRow.keys()];
    rows.forEach((v, i) => expect(Math.abs(v / 250 - PHOTO.rowsV[i])).toBeLessThan(0.015));
    byRow.get(rows[0]).forEach((u, i) => expect(Math.abs(u / 800 - PHOTO.six[i])).toBeLessThan(0.015));
    byRow.get(rows[1]).forEach((u, i) => expect(Math.abs(u / 800 - PHOTO.five[i])).toBeLessThan(0.015));
    p.strips.forEach(([a, b], i) => { expect(Math.abs(a / 250 - PHOTO.strips[i][0])).toBeLessThan(0.015); expect(Math.abs(b / 250 - PHOTO.strips[i][1])).toBeLessThan(0.015); });
    const cols = new Map(); for (const [u] of p.holes) cols.set(u, (cols.get(u) ?? 0) + 1);
    expect([...cols.entries()].sort((x, y) => x[0] - y[0]).map(([, n]) => n)).toEqual([3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3]);
  });

  test('다른 폭도 같은 구멍(지름 28)·간격(줄 32 · 칸 140)·띠(13 안쪽 · 18 굵기)로 줄 수만 다르다: 150 → 2 · 200 → 3 · 250 → 5 · 300 → 7 · 가운데 정렬 · 띠에서 8 이상', () => {
    const rows = w => [...new Set(trenchPattern(w).holes.map(h => h[1]))].sort((a, b) => a - b);
    expect(TRENCH_WIDTHS.map(w => rows(w).length)).toEqual([2, 3, 5, 7]);
    for (const w of TRENCH_WIDTHS) {
      const p = trenchPattern(w), r = rows(w);
      expect(p.hole).toBe(28);
      expect(p.strips).toEqual([[13, 31], [w - 31, w - 13]]);
      for (let i = 1; i < r.length; i++) expect(r[i] - r[i - 1]).toBeCloseTo(32);
      expect(r[0] + r.at(-1)).toBeCloseTo(w);
      expect(r[0] - p.hole / 2).toBeGreaterThanOrEqual(31 + 8);
      expect(r.at(-1) + p.hole / 2).toBeLessThanOrEqual(w - 31 - 8);
      const byRow = new Map(); for (const [u, v] of p.holes) byRow.set(v, [...(byRow.get(v) ?? []), u]);
      const [a, b] = [...byRow.values()];
      expect(a).toHaveLength(6);
      for (let i = 1; i < a.length; i++) expect(a[i] - a[i - 1]).toBeCloseTo(140);
      expect(a[0] + a.at(-1)).toBeCloseTo(800);
      if (b) expect(b[0] - a[0]).toBeCloseTo(70);                                // 반 칸 엇갈림
      for (const [u] of p.holes) { expect(u - 14).toBeGreaterThan(20); expect(u + 14).toBeLessThan(780); }
    }
  });

  test('isTrench는 트렌치 덮개 제품 아이템만 참', () => {
    expect(TRENCH_WIDTHS.map(trenchId)).toEqual(['trench-cover-150', 'trench-cover-200', 'trench-cover-250', 'trench-cover-300']);
    expect(isTrench({ productId: 'trench-cover-200' })).toBe(true);
    expect(isTrench({ productId: 'dining-4' })).toBe(false);
    expect(isTrench(null)).toBe(false);
  });
});

describe('트렌치 덮개 제품 4종', () => {
  test('건축 요소 › 트렌치 · 800 × 폭 × 10(아이템 크기 하한) · 바닥에 깔리는 제품 · 기호 trench · 단가 미정(0) · 라이브러리에 보인다', () => {
    for (const w of TRENCH_WIDTHS) {
      const p = productById(trenchId(w));
      expect(p).toMatchObject({ name: `경량 논슬립 트렌치 덮개 800×${w}`, code: `TR-800-${w}`, category: '건축 요소', sub: '트렌치', size: [800, w, 10], attach: 'floorLay', symbol: 'trench', kind: 'product', price: 0 });
      expect(p.hidden).toBeFalsy();
      expect(p.tags).toMatch(/트렌치/);
      expect(PRICES[p.id]).toBe(0);
    }
    expect(CATEGORIES.find(c => c.name === '건축 요소').subs).toContain('트렌치');
  });
});

// 2026-12-01 사용자 결정 "트렌치만 길게 허용": 아이템 크기 상한 5,000이 도면 트렌치 7.3 m를 말없이 5 m로 잘랐다 — 트렌치 길이(size[0])만 20 m까지.
describe('트렌치만 길이 20 m까지', () => {
  test('저장·불러오기(normalizeItem): 트렌치 길이 7,300은 그대로 · 25,000은 20,000 · 폭·두께와 다른 제품은 5,000 그대로', () => {
    expect(TRENCH_MAX_LEN).toBe(20000);
    expect(mk('trench-cover-200', { size: [7300, 200, 10] }).size).toEqual([7300, 200, 10]);
    expect(normalizeItem({ productId: 'trench-cover-200', size: [25000, 7300, 7300] }).size).toEqual([20000, 5000, 5000]);
    expect(mk('dining-4', { size: [7300, 800, 730] }).size).toEqual([5000, 800, 730]);
    expect([0, 1, 2].map(i => itemSizeMax({ productId: 'trench-cover-300' }, i))).toEqual([20000, 5000, 5000]);
    expect([0, 1, 2].map(i => itemSizeMax({ productId: 'dining-4' }, i))).toEqual([5000, 5000, 5000]);
    expect(ITEM_RANGE.size).toEqual([10, 5000]);
  });
});

describe('트렌치 덮개는 충돌로 세지 않는다', () => {
  test('기구 밑을 지나도 둘 다 충돌이 아니다 · 기구끼리 겹침은 그대로 잡는다', () => {
    const t = mk('trench-cover-200', { pos: [0, 0], size: [4000, 200, 5] });
    const a = mk('dining-4', { pos: [0, 0] }), b = mk('dining-4', { pos: [500, 0] });
    expect([...collidingIds([t, a])]).toEqual([]);
    expect(collidingIds([t, a, b])).toEqual(new Set([a.id, b.id]));
    expect([...collidingFor([t, a], [t.id])]).toEqual([]);
    expect([...collidingFor([t, a], [a.id])]).toEqual([]);
  });
});

describe('2D 기호 trench', () => {
  test('회색 몸통 + 노란 띠 두 줄 + 800마다 이음매', () => {
    const parts = symbolParts('trench', 2000, 200);
    expect(parts[0]).toMatchObject({ t: 'rect', x: -1000, y: -100, w: 2000, h: 200, fill: '#5f6266' });
    const strips = parts.filter(p => p.t === 'rect' && p.fill === '#f2b705');
    expect(strips.map(s => [s.y, s.h])).toEqual([[-87, 18], [69, 18]]);
    expect(parts.filter(p => p.t === 'line').map(l => l.x1)).toEqual([-200, 600]);
  });
});

describe('2D 그리는 차례', () => {
  test('트렌치는 바닥 기구보다 먼저 그린다(밑에 깔린다 · 클릭은 위의 기구가 먼저 가져간다) · 나머지 차례는 그대로', () => {
    const a = mk('dining-4', { pos: [0, 0] }), t = mk('trench-cover-200', { pos: [0, 0] }), h = mk('diffuser-650', { pos: [0, 0] }), b = mk('dining-4', { pos: [9, 0] });
    expect(drawOrder([a, t, h, b]).map(i => i.id)).toEqual([t.id, a.id, b.id, h.id]);
  });
});

// 2026-12-01 사용자: "트렌치가 바닥이랑 완전 평평하게 있어야하는데 턱이 생기면 안됨" — 바닥 속에 묻는 공사다. 윗면 한 장만 바닥 높이(item.z)에 그리고
// 같은 높이의 바닥 면에 깜빡이지 않게 재질에 polygonOffset(앞으로 당김)을 준다. 옆면은 바닥 밑이라 그리지 않는다.
describe('3D 트렌치 덮개 — 바닥과 평평(턱 없음)', () => {
  test('insetGeometry: 윗면 한 장 · 아이템 바닥 높이(로컬 y = −H/2) · uv u = 0..되풀이 수 · v = 0..1', () => {
    const g = insetGeometry(2000, 200, 10, 2.5);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    expect([max.x - min.x, max.y - min.y, max.z - min.z].map(v => +v.toFixed(4))).toEqual([2, 0, 0.2]);
    expect(min.y).toBeCloseTo(-0.005);
    const uv = g.attributes.uv, us = [], vs = [];
    for (let i = 0; i < uv.count; i++) { us.push(uv.getX(i)); vs.push(uv.getY(i)); }
    expect([Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]).toEqual([0, 2.5, 0, 1]);
    expect([...g.attributes.normal.array].filter((_, i) => i % 3 === 1).every(y => y === 1)).toBe(true);
  });

  test('itemMesh: 윗면이 바닥(z)과 같은 높이 — 위로 솟은 것이 없다 · 바닥보다 앞에 그린다(polygonOffset) · 같은 폭은 재질을 함께 쓴다', () => {
    const a = itemMesh(mk('trench-cover-250', { pos: [1000, 2000], size: [3200, 250, 10] }));
    const b = itemMesh(mk('trench-cover-250', { pos: [0, 0], size: [800, 250, 10] }));
    expect(a.name).toBe('item');
    expect(a.userData.inset).toBe('trench');
    const ma = a.getObjectByName('trench'), mb = b.getObjectByName('trench');
    expect(ma.material).toBe(mb.material);
    expect(ma.material.polygonOffset).toBe(true);
    expect(ma.material.polygonOffsetFactor).toBeLessThan(0);
    a.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(a), s = box.getSize(new THREE.Vector3());
    expect(box.max.y).toBeCloseTo(0, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect([s.x, s.z].map(v => +v.toFixed(4))).toEqual([3.2, 0.25]);
    expect(ma.geometry.attributes.uv.array.reduce((m, v, i) => (i % 2 ? m : Math.max(m, v)), 0)).toBeCloseTo(4);   // 3,200 / 800
  });

  test('들어 올린 트렌치(z 100)는 그 높이에 판이 있다', () => {
    const a = itemMesh(mk('trench-cover-200', { pos: [0, 0], z: 100 }));
    a.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(a).max.y).toBeCloseTo(0.1, 6);
  });
});
