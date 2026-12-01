// 스텐 그레이팅(2026-12-01 · 사용자 사진 IMG_8204 + "국솥 앞 그레이팅은 550*500, 그리고 등등 사이즈를 다양하게 만들어라 트렌치처럼").
// 사진(550×500): 스테인리스 바깥 틀 + 짧은 변을 따라 선 살 23개(간격 약 22) + 살을 꿰는 가로대 2개 · 살 사이로 밑(집수 구덩이)이 보인다.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { GRATING_SIZES, gratingId, gratingPattern, isGrating, isFloorInset } from '../src/geom/grating.js';
import { productById, CATEGORIES } from '../src/products/catalog.js';
import { createItem } from '../src/state/schema.js';
import { collidingIds } from '../src/geom/collide.js';
import { symbolParts } from '../src/products/symbols.js';
import { drawOrder } from '../src/view2d/items2d.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { fitSpec, shapeParts } from '../src/view3d/shapes/index.js';

const mk = (id, patch) => createItem(productById(id), patch);

describe('그레이팅 살 배열(사진 IMG_8204 — mm · 중심 원점)', () => {
  test('크기 6종: 사진 550×500 · 도면 블록 600×600 · 600×1200 · 정사각 300 · 400 · 500', () => {
    expect(GRATING_SIZES).toEqual([[300, 300], [400, 400], [500, 500], [550, 500], [600, 600], [600, 1200]]);
    expect(gratingId([550, 500])).toBe('grating-550-500');
  });

  test('550×500 = 사진: 틀 10 · 살 23개(두께 5)가 깊이(짧은 변) 방향으로 서고 너비 방향으로 고르게(간격 530/24) · 가로대 2개(살 길이를 셋으로)', () => {
    const p = gratingPattern(550, 500);
    expect(p).toMatchObject({ frame: 10, bar: 5, along: 'd' });
    expect(p.bars).toHaveLength(23);
    expect(p.bars[1] - p.bars[0]).toBeCloseTo(530 / 24);
    expect(p.bars[0] + p.bars.at(-1)).toBeCloseTo(0);
    expect(p.rods).toEqual([-80, 80]);
  });

  test('살은 늘 짧은 변을 따라 선다(600×1200 → 너비 방향 · 길이 1200에 52개) · 정사각은 깊이 방향', () => {
    const long = gratingPattern(600, 1200);
    expect(long.along).toBe('w');
    expect(long.bars).toHaveLength(52);
    expect(long.rods).toHaveLength(2);
    expect(gratingPattern(400, 400).along).toBe('d');
    for (const [w, d] of GRATING_SIZES) {
      const p = gratingPattern(w, d), span = (p.along === 'd' ? w : d) / 2 - p.frame;
      for (const b of p.bars) { expect(Math.abs(b) + p.bar / 2).toBeLessThan(span); }
      const g = (p.bars[1] - p.bars[0]) - p.bar;
      expect(g).toBeGreaterThan(14); expect(g).toBeLessThan(20);   // 살 사이 틈 약 17
    }
  });

  test('isGrating · isFloorInset(트렌치 덮개 + 그레이팅 — 바닥에 묻힌 것)', () => {
    expect(isGrating({ productId: 'grating-550-500' })).toBe(true);
    expect(isGrating({ productId: 'trench-cover-200' })).toBe(false);
    expect(isFloorInset({ productId: 'trench-cover-200' })).toBe(true);
    expect(isFloorInset({ productId: 'grating-600-600' })).toBe(true);
    expect(isFloorInset({ productId: 'dining-4' })).toBe(false);
  });
});

describe('그레이팅 제품 6종', () => {
  test('건축 요소 › 그레이팅 · 크기 × 10 · 바닥에 깔리는 제품 · 기호·형상 grating · 단가 미정(0) · 라이브러리에 보인다', () => {
    for (const [w, d] of GRATING_SIZES) {
      const p = productById(gratingId([w, d]));
      expect(p).toMatchObject({ name: `스텐 그레이팅 ${w}×${d}`, code: `GR-${w}-${d}`, category: '건축 요소', sub: '그레이팅', size: [w, d, 10], attach: 'floorLay', symbol: 'grating', shape: 'grating', price: 0 });
      expect(p.hidden).toBeFalsy();
    }
    expect(CATEGORIES.find(c => c.name === '건축 요소').subs).toEqual(['문', '창문', '기둥', '개구부', '트렌치', '그레이팅']);
  });

  test('기구와 겹쳐도 충돌이 아니다 · 2D에서 트렌치처럼 맨 밑에 그린다', () => {
    const g = mk('grating-550-500', { pos: [0, 0] }), a = mk('dining-4', { pos: [0, 0] });
    expect([...collidingIds([g, a])]).toEqual([]);
    expect(drawOrder([a, g]).map(i => i.id)).toEqual([g.id, a.id]);
  });
});

describe('그레이팅 2D 기호', () => {
  test('스테인리스 몸통 + 틀 안쪽 선 + 살마다 선(짧은 변 방향) + 가로대 선', () => {
    const parts = symbolParts('grating', 550, 500);
    expect(parts[0]).toMatchObject({ t: 'rect', x: -275, y: -250, w: 550, h: 500, fill: '#c9ced3' });
    expect(parts[1]).toMatchObject({ t: 'rect', x: -265, y: -240, w: 530, h: 480 });
    const lines = parts.filter(p => p.t === 'line');
    expect(lines.filter(l => l.x1 === l.x2)).toHaveLength(23);   // 살 = 세로선(깊이 방향)
    expect(lines.filter(l => l.y1 === l.y2)).toHaveLength(2);    // 가로대
  });
});

describe('그레이팅 3D 형상', () => {
  test('얇아도(높이 10) 판·작업대로 바꾸지 않는다 · 부품은 크기 상자 안 · 살(steel)과 밑판(dark)이 있다', () => {
    expect(fitSpec({ shape: 'grating', opts: {} }, [550, 500, 10])).toEqual({ shape: 'grating', opts: {} });
    const parts = shapeParts('grating', {}, [550, 500, 10]);
    expect(new Set(parts.map(p => p.mat))).toEqual(new Set(['steel', 'dark']));
    const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
    const s = box.getSize(new THREE.Vector3());
    expect([s.x, s.y, s.z].map(v => +v.toFixed(4))).toEqual([0.55, 0.01, 0.5]);
    expect(parts.filter(p => p.mat === 'steel').length).toBe(4 + 23 + 2);   // 틀 4 · 살 23 · 가로대 2
  });

  test('itemMesh: 바닥 위 z..z+10 · 형상 grating', () => {
    const m = itemMesh(mk('grating-600-600', { pos: [1000, 1000] }));
    expect(m.userData.shape).toBe('grating');
    expect(m.position.y).toBeCloseTo(0.005, 5);
  });
});
