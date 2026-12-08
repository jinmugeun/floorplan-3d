// 마감재 3종(2026-12-08 · 사용자 사진 KakaoTalk_20261123_161932753_01 — 세척실 퇴식구 · "이것도 만들어야함"):
// 퇴식대 커버(퇴식대 앞을 바닥부터 막는 스테인리스 판) · 스텐바(벽 끝을 싼 스테인리스 기둥) · 40 mm 재료분리대(에폭시와 테라조 사이 바닥 띠).
// 발판소독기는 구입목록 제품(600·900·1200)이 이미 있다.
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { COVER_ID, BAR_ID, DIVIDER_ID, DIVIDER_COLOR, isDivider } from '../src/geom/finish.js';
import { isFloorInset } from '../src/geom/grating.js';
import { TRENCH_MAX_LEN } from '../src/geom/trench.js';
import { productById, productsIn, CATEGORIES, isListed } from '../src/products/catalog.js';
import { createItem, normalizeItem, itemSizeMax, ITEM_RANGE } from '../src/state/schema.js';
import { collidingIds } from '../src/geom/collide.js';
import { symbolParts } from '../src/products/symbols.js';
import { drawOrder } from '../src/view2d/items2d.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { shapeMaterial } from '../src/view3d/shapes/materials.js';

const mk = (id, patch) => createItem(productById(id), patch);
const sizeOf = obj => { obj.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); return [s.x, s.z, s.y].map(v => Math.round(v * 1000)); };

describe('마감재 제품 3종 — 건축 요소 › 마감', () => {
  test('퇴식대 커버 · 스텐바 · 재료분리대 40이 라이브러리에 보이고 단가는 미정(0)', () => {
    expect(CATEGORIES.find(c => c.name === '건축 요소').subs.at(-1)).toBe('마감');
    expect(productsIn('건축 요소', '마감').map(p => p.name)).toEqual(['퇴식대 커버', '스텐바', '재료분리대 40']);
    for (const id of [COVER_ID, BAR_ID, DIVIDER_ID]) {
      expect(isListed(productById(id)), id).toBe(true);
      expect(productById(id).price, id).toBe(0);
    }
  });

  test('퇴식대 커버 = 바닥에 서는 스테인리스 판(1800 × 30 × 760 — 높이 800 작업대의 윗판 밑까지)', () => {
    expect(productById(COVER_ID)).toMatchObject({ category: '건축 요소', sub: '마감', size: [1800, 30, 760], attach: 'floor', shape: 'sheet', kind: 'product' });
  });

  test('스텐바 = 바닥에서 올라가는 스테인리스 기둥(200 × 200 × 2400)', () => {
    expect(productById(BAR_ID)).toMatchObject({ category: '건축 요소', sub: '마감', size: [200, 200, 2400], attach: 'floor', shape: 'sheet', kind: 'product' });
  });

  test('재료분리대 40 = 바닥에 깔리는 폭 40 띠(길이 1000 · 사진의 진회색) · 기호 divider', () => {
    expect(productById(DIVIDER_ID)).toMatchObject({ category: '건축 요소', sub: '마감', size: [1000, 40, 10], attach: 'floorLay', symbol: 'divider', color: DIVIDER_COLOR });
    expect(productById(DIVIDER_ID).shape).toBeUndefined();
  });
});

describe('재료분리대 — 바닥에 묻힌 띠(트렌치 덮개와 같은 규칙)', () => {
  test('isDivider · isFloorInset', () => {
    expect(isDivider({ productId: DIVIDER_ID })).toBe(true);
    expect(isDivider({ productId: COVER_ID })).toBe(false);
    expect(isFloorInset({ productId: DIVIDER_ID })).toBe(true);
    expect(isFloorInset({ productId: COVER_ID })).toBe(false);
  });

  test('위에 커버·스텐바가 서도 충돌이 아니다 · 2D에서 맨 밑에 그린다', () => {
    const dv = mk(DIVIDER_ID, { pos: [0, 0] }), cv = mk(COVER_ID, { pos: [0, 0] });
    expect([...collidingIds([dv, cv])]).toEqual([]);
    expect(drawOrder([cv, dv]).map(i => i.id)).toEqual([dv.id, cv.id]);
  });

  test('길이는 트렌치처럼 20 m까지(방 경계를 한 줄로) · 폭·두께와 다른 아이템은 그대로 5 m', () => {
    const dv = mk(DIVIDER_ID, { pos: [0, 0] });
    expect(itemSizeMax(dv, 0)).toBe(TRENCH_MAX_LEN);
    expect(itemSizeMax(dv, 1)).toBe(ITEM_RANGE.size[1]);
    expect(normalizeItem({ ...dv, size: [12000, 40, 10] }).size).toEqual([12000, 40, 10]);
    expect(itemSizeMax(mk(COVER_ID, { pos: [0, 0] }), 0)).toBe(ITEM_RANGE.size[1]);
  });

  test('2D 기호 = 아이템 색으로 채운 띠 하나', () => {
    expect(symbolParts('divider', 1000, 40)).toEqual([{ t: 'rect', x: -500, y: -20, w: 1000, h: 40, fill: 'solid' }]);
  });

  test('3D = 바닥 높이의 윗면 한 장(턱 없음) · 아이템 색 · 바닥보다 앞에 그린다 · 같은 색은 재질 공유', () => {
    const m = itemMesh(mk(DIVIDER_ID, { pos: [1000, 1000] }));
    expect(m.userData.inset).toBe('divider');
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m);
    expect(box.max.y).toBeCloseTo(0, 6);
    expect(sizeOf(m)).toEqual([1000, 40, 0]);
    const mesh = m.getObjectByName('divider');
    expect(mesh.material.polygonOffset).toBe(true);
    expect('#' + mesh.material.color.getHexString()).toBe(DIVIDER_COLOR);
    expect(itemMesh(mk(DIVIDER_ID, { pos: [0, 0] })).getObjectByName('divider').material).toBe(mesh.material);
    const red = itemMesh(mk(DIVIDER_ID, { pos: [0, 0], color: '#aa3322' })).getObjectByName('divider').material;
    expect('#' + red.color.getHexString()).toBe('#aa3322');   // 속성 패널 색(스테인리스·황동 띠도 색으로)
  });
});

describe('퇴식대 커버 · 스텐바 3D — 스테인리스 판으로 싼 상자', () => {
  test('얇아도(깊이 30) 판(칸막이)으로 바뀌지 않고 아이템 크기 그대로 판 스테인리스 한 덩이', () => {
    for (const [id, size] of [[COVER_ID, [1800, 30, 760]], [BAR_ID, [200, 200, 2400]]]) {
      const g = itemMesh(mk(id, { pos: [0, 0] }));
      expect(g.userData.shape, id).toBe('sheet');
      expect(sizeOf(g), id).toEqual(size);
      const mats = new Set(); g.traverse(o => { if (o.isMesh) mats.add(o.name); });
      expect([...mats], id).toEqual(['shape-sheet']);
      expect(g.getObjectByName('shape-sheet').material, id).toBe(shapeMaterial('sheet'));
    }
  });

  // 첫 렌더(2026-12-08): 기구 스테인리스의 색 질감은 2.6 m 넓은 판에서 구름 같은 얼룩 → 사진은 매끈한 헤어라인. 색 질감 없이 결(법선)·거칠기만 쓴다.
  test('판 스테인리스 = 기구 스테인리스와 다른 재질 · 윤이 나는 금속 · 색 질감 없음', () => {
    const m = shapeMaterial('sheet');
    expect(m).not.toBe(shapeMaterial('steel'));
    expect(m.metalness).toBeGreaterThanOrEqual(0.8);
    expect(m.roughness).toBeLessThan(0.45);
    expect(m.map).toBeNull();
  });

  test('속성 패널 색을 바꾸면 그 아이템만 칠한다(공유 재질은 그대로)', () => {
    const g = itemMesh(mk(BAR_ID, { pos: [0, 0], color: '#f2f2ee' })), m = g.getObjectByName('shape-sheet').material;
    expect(m).not.toBe(shapeMaterial('sheet'));
    expect('#' + m.color.getHexString()).toBe('#f2f2ee');
    expect(m.userData.perMesh).toBe(true);
  });

  test('낮게 줄여도(높이 200 — 걸레받이 같은 커버) 작업대 꼴로 바뀌지 않는다', () => {
    const g = itemMesh(mk(COVER_ID, { pos: [0, 0], size: [1200, 30, 200] }));
    expect(g.userData.shape).toBe('sheet');
    expect(sizeOf(g)).toEqual([1200, 30, 200]);
  });
});
