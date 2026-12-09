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
import { steelScene, setSteelEnv, steelEnvNow } from '../src/view3d/envMap.js';
import { sheetNormalPixels } from '../src/view3d/shapes/sheetNormal.js';
import { TRANSOM_ID, TRANSOM, isTransom, transomPanes } from '../src/geom/finish.js';
import { wantsFaces, isModelDoor, doorFaces } from '../src/geom/autoDoor.js';
import { openingsOnWall } from '../src/geom/openings.js';
import { drawnByWall } from '../src/view2d/items2d.js';
import { buildItems } from '../src/view3d/items3d.js';
import { transomLayout } from '../src/view3d/transom3d.js';
import { placeGhost } from '../src/state/placement.js';
import { seatTransom } from '../src/geom/transomSeat.js';
import { addItem } from '../src/state/floorOps.js';
import { doorScene } from './helpers/autoDoorScene.js';

const mk = (id, patch) => createItem(productById(id), patch);
const sizeOf = obj => { obj.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); return [s.x, s.z, s.y].map(v => Math.round(v * 1000)); };

describe('마감재 제품 3종 — 건축 요소 › 마감', () => {
  test('퇴식대 커버 · 스텐바 · 재료분리대 40이 라이브러리에 보이고 단가는 미정(0)', () => {
    expect(CATEGORIES.find(c => c.name === '건축 요소').subs.at(-1)).toBe('마감');
    expect(productsIn('건축 요소', '마감').map(p => p.name)).toEqual(['퇴식대 커버', '스텐바', '재료분리대 40', '퇴식구 상부 유리창 (스텐 틀)']);   // 상부 유리창은 2026-12-09(맨 아래)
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

  test('재료분리대 40 = 바닥에 깔리는 폭 40 스테인리스 띠(길이 1000) · 기호 divider', () => {
    expect(productById(DIVIDER_ID)).toMatchObject({ category: '건축 요소', sub: '마감', size: [1000, 40, 10], attach: 'floorLay', symbol: 'divider', color: DIVIDER_COLOR });
    expect(productById(DIVIDER_ID).shape).toBeUndefined();
    expect(DIVIDER_COLOR).toBe('#d4d7da');   // 2026-12-08 사용자 C안: 커버·스텐바와 같은 스테인리스(어두운 주변을 비쳐 사진처럼 진회색 띠로 보인다)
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

  test('3D = 바닥 높이의 윗면 한 장(턱 없음) · 아이템 색의 금속 · 바닥보다 앞에 그린다 · 같은 색은 재질 공유', () => {
    const m = itemMesh(mk(DIVIDER_ID, { pos: [1000, 1000] }));
    expect(m.userData.inset).toBe('divider');
    m.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m);
    expect(box.max.y).toBeCloseTo(0, 6);
    expect(sizeOf(m)).toEqual([1000, 40, 0]);
    const mesh = m.getObjectByName('divider');
    expect(mesh.material.polygonOffset).toBe(true);
    expect('#' + mesh.material.color.getHexString()).toBe(DIVIDER_COLOR);
    expect(mesh.material.metalness).toBe(1);
    expect(mesh.material.roughness).toBeLessThanOrEqual(0.25);
    expect(itemMesh(mk(DIVIDER_ID, { pos: [0, 0] })).getObjectByName('divider').material).toBe(mesh.material);
    const red = itemMesh(mk(DIVIDER_ID, { pos: [0, 0], color: '#aa3322' })).getObjectByName('divider').material;
    expect('#' + red.color.getHexString()).toBe('#aa3322');   // 속성 패널 색(황동 띠도 색으로)
  });

  test('스테인리스 전용 환경을 비춘다 — 나중에 구워져도(뷰를 다시 만들 때) 따라 바뀐다', () => {
    const mat = itemMesh(mk(DIVIDER_ID, { pos: [0, 0] })).getObjectByName('divider').material, env = new THREE.Texture();
    setSteelEnv(env);
    expect(mat.envMap).toBe(env);
    expect(itemMesh(mk(DIVIDER_ID, { pos: [0, 0], color: '#c0a060' })).getObjectByName('divider').material.envMap).toBe(env);
    setSteelEnv(null);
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

  // 첫 렌더(2026-12-08): 기구 스테인리스의 색 질감은 2.6 m 넓은 판에서 구름 같은 얼룩. 사용자 "조금 더 스텐 느낌" → 후보 A~D 렌더 비교에서 C안:
  // 색 질감 없는 금속(거칠기 0.16) + 가는 결 + 아주 약한 물결(법선) + 스테인리스 전용 환경(밝은 세로 띠가 비친다).
  test('판 스테인리스 = 기구 스테인리스와 다른 재질 · 윤이 나는 금속 · 색 질감 없음', () => {
    const m = shapeMaterial('sheet');
    expect(m).not.toBe(shapeMaterial('steel'));
    expect(m.metalness).toBe(1);
    expect(m.roughness).toBeLessThanOrEqual(0.2);
    expect(m.map).toBeNull();
  });

  test('판 스테인리스만 스테인리스 전용 환경을 비춘다(기구 스테인리스는 그대로 방 환경)', () => {
    const env = new THREE.Texture();
    setSteelEnv(env);
    expect(steelEnvNow()).toBe(env);
    expect(shapeMaterial('sheet').envMap).toBe(env);
    expect(shapeMaterial('steel').envMap).not.toBe(env);
    setSteelEnv(null);
  });

  test('속성 패널 색을 바꾸면 그 아이템만 칠한다(공유 재질은 그대로)', () => {
    const g = itemMesh(mk(BAR_ID, { pos: [0, 0], color: '#f2f2ee' })), m = g.getObjectByName('shape-sheet').material;
    expect(m).not.toBe(shapeMaterial('sheet'));
    expect('#' + m.color.getHexString()).toBe('#f2f2ee');
    expect(m.userData.perMesh).toBe(true);
  });

  test('스테인리스 전용 환경 = 어두운 회색 방 + 밝은 바닥 + 사방의 밝은 세로 띠 8개(빛 세기 > 1)', () => {
    const s = steelScene(), meshes = s.children.filter(o => o.isMesh);
    expect(meshes).toHaveLength(10);
    const bars = meshes.filter(o => o.material.color.r > 1);
    expect(bars).toHaveLength(8);
    for (const b of bars) expect(b.geometry.parameters.height).toBeGreaterThan(Math.max(b.geometry.parameters.width, b.geometry.parameters.depth));   // 세로 띠
  });

  test('결·물결 법선: 물결은 가로로 천천히 바뀌는 세로 띠 · 결은 줄마다 다른 가로 줄 · 한 장이 이어 붙는다', () => {
    const w = 256, h = 128, px = sheetNormalPixels(w, h), at = (x, y, c) => px[(y * w + x) * 4 + c];
    const avg = f => { let s = 0, n = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { s += f(x, y); n++; } return s / n; };
    expect(avg((x, y) => Math.abs(at(x + 1, y, 0) - at(x, y, 0)))).toBeLessThan(2);         // 물결(빨강 = 가로 기울기)은 옆 칸과 거의 같다
    expect(avg((x, y) => Math.abs(at(x, y + 1, 1) - at(x, y, 1)))).toBeGreaterThan(1.5);       // 결(초록 = 세로 기울기)은 줄마다 다르다
    let reds = 0; for (let x = 0; x < w; x++) reds = Math.max(reds, Math.abs(at(x, 0, 0) - 128));
    expect(reds).toBeGreaterThan(10);                                                         // 물결이 있다
    expect(Math.abs(at(0, 5, 0) - at(w - 1, 5, 0))).toBeLessThan(4);                          // 왼끝·오른끝이 이어진다(되풀이 이음매 없음)
    for (let i = 2; i < px.length; i += 4 * 97) expect(px[i]).toBeGreaterThan(200);           // 파랑(바깥 방향)이 주인 법선
  });

  test('낮게 줄여도(높이 200 — 걸레받이 같은 커버) 작업대 꼴로 바뀌지 않는다', () => {
    const g = itemMesh(mk(COVER_ID, { pos: [0, 0], size: [1200, 30, 200] }));
    expect(g.userData.shape).toBe('sheet');
    expect(sizeOf(g)).toEqual([1200, 30, 200]);
  });
});

// 퇴식구 상부 유리창(2026-12-09 · 사용자 스크린샷 2026-12-09 111233 — 식당 쪽에서 본 퇴식구 위의 체크 · "퇴식대 커버 · 스텐바 · 재료분리대를 만든 그 부분에 하나 더"):
// 퇴식구 구멍 위를 막은 스테인리스 틀 고정 유리 3칸. 사용자 A안 — 유리창만 한 아이템(아래 트인 곳은 개구부 · 양옆 기둥은 스텐바).
describe('퇴식구 상부 유리창 — 스텐 틀 고정 유리(벽 속 · 스텐바 사이 · 홀로 섬)', () => {
  const ONE = { front: 100, back: 100 };
  const named = (g, name) => g.getObjectByName(name);
  // 벽 속 유리창: 9 × 6 m 방(벽 두께 200 · 높이 2700)의 아래 벽(y = 0) 가운데를 가리켜 앉힌다(놓을 때와 같은 길 — geom/transomSeat.js)
  const scene = (patch = {}) => {
    const a = doorScene({ id: 'opening-pass', x: 800 }), s = seatTransom(a.floor(), mk(TRANSOM_ID, patch), [4500, 0]);
    const id = addItem(a.store, s.item);
    return { ...a, item: () => a.floor().items.find(i => i.id === id) };
  };

  test('마감 칸 넷째 · 2100 높이에 뜨는 바닥 제품(2400 × 200 × 600 · 벽 없이도 놓인다) · 단가 미정 · 라이브러리 설명', () => {
    expect(productById(TRANSOM_ID)).toMatchObject({ category: '건축 요소', sub: '마감', size: [2400, 200, 600], attach: 'floor', symbol: 'window', kind: 'product',
      zDefault: 2100, price: 0, attachLabel: '스텐바·기둥 사이에 맞춤 · 벽에 대면 벽 속' });
    expect(isListed(productById(TRANSOM_ID))).toBe(true);
    expect(isTransom(mk(TRANSOM_ID))).toBe(true);
    expect(isTransom(mk('window-slide-1800'))).toBe(false);
  });

  test('칸 수 = 옆 틀 안쪽을 800으로 나눠 반올림(사진 2400 = 3칸 · 1칸 이상)', () => {
    expect([600, 1200, 1800, 2400, 3200, 4000].map(transomPanes)).toEqual([1, 1, 2, 3, 4, 5]);
  });

  test('칸 자리: 세로 살 40 사이로 똑같이 나눈다(2400 × 600 → 유리 740 × 440 셋 · 살 ±390)', () => {
    const L = transomLayout(2400, 600);
    expect(L).toMatchObject({ n: 3, inner: 2400 - TRANSOM.POST * 2, gw: 740, gh: 600 - TRANSOM.RAIL * 2 });
    expect(L.panes).toEqual([-780, 0, 780]);   // −1150 + 740 / 2 · 가운데 · 그 거울
    expect(L.mullions).toEqual([-390, 390]);
    expect(transomLayout(1800, 600)).toMatchObject({ n: 2, mullions: [0] });
  });

  test('벽 위에 앉히면 창(벽 속)이 되어 2100 ~ 2700에 구멍이 뚫린다 · 2D는 벽이 창 두 줄로 그린다 · 벽면까지 거리를 받는다(문 줄은 없다)', () => {
    const a = scene(), it = a.item();
    expect(it).toMatchObject({ kind: 'window', attach: 'wall', wallId: a.wall.id, z: 2100 });
    const [hole] = openingsOnWall(a.floor().items.filter(isTransom), a.wall);
    expect([hole.z0, hole.z1, Math.round(hole.u1 - hole.u0)]).toEqual([2100, 2700, 2400]);
    expect(drawnByWall(it, a.floor().walls)).toBe(true);
    expect(wantsFaces(it)).toBe(true);
    expect(isModelDoor(it)).toBe(false);
    expect(doorFaces(it, a.floor().walls)).toEqual(ONE);
  });

  test('놓을 때 벽을 가리키면 고스트도 벽 속 · 벽면까지 거리를 안다(틀이 벽 두께를 채운다)', () => {
    const a = scene(), f = { ...a.floor(), items: [] }, g = placeGhost(f, productById(TRANSOM_ID), [4500, 120]);
    expect(g.item).toMatchObject({ wallId: a.wall.id, kind: 'window', z: 2100 });
    expect(g.faces).toEqual(ONE);
  });

  test('3D(벽 속) = 벽 두께를 채운 판 스테인리스 틀(그림자) + 유리(그림자 없음) · 크기 = 구멍 × 벽 두께 · 구멍 높이에 선다', () => {
    const a = scene(), it = a.item(), g = itemMesh(it, { faces: ONE });
    expect(sizeOf(g)).toEqual([2400, 200, 600]);
    const box = new THREE.Box3().setFromObject(g);
    expect([box.min.y, box.max.y].map(v => Math.round(v * 1000))).toEqual([2100, 2700]);
    const frame = named(g, 'transom-sheet'), glass = named(g, 'transom-glass');
    expect(frame.material).toBe(shapeMaterial('sheet'));   // 퇴식대 커버 · 스텐바와 같은 판 스테인리스(C안)
    expect(frame.castShadow).toBe(true);
    expect(glass.material).toBe(shapeMaterial('transomGlass'));   // 푸른 기 도는 유리(아래 · 사용자 C안)
    expect(glass.castShadow).toBe(false);
    glass.geometry.computeBoundingBox();
    const gs = glass.geometry.boundingBox.getSize(new THREE.Vector3());
    expect([gs.x, gs.y, gs.z].map(v => Math.round(v * 1000))).toEqual([2300, 440, TRANSOM.GLASS_T]);   // 유리 = 옆 틀 안쪽 × 가로대 사이 · 가운데
  });

  test('벽 속이면 벽 두께를 따라 틀 깊이가 바뀐다(도면의 벽 200 · 두꺼운 벽 300)', () => {
    const a = scene(), it = a.item();
    const built = buildItems(a.floor()).children.find(o => o.userData.itemId === it.id);
    expect(sizeOf(built)).toEqual([2400, 200, 600]);
    expect(sizeOf(itemMesh(it, { faces: { front: 150, back: 150 } }))).toEqual([2400, 300, 600]);
  });

  test('벽 없이 선 것(스텐바 사이 · 빈 곳)은 제 깊이가 틀 깊이 · 층을 지어도 같다', () => {
    const free = mk(TRANSOM_ID, { pos: [2000, 2000], size: [1800, 300, 600] });
    expect(sizeOf(itemMesh(free))).toEqual([1800, 300, 600]);
    const built = buildItems({ walls: [], items: [free] }).children.find(o => o.userData.itemId === free.id);
    expect(sizeOf(built)).toEqual([1800, 300, 600]);
    const box = new THREE.Box3().setFromObject(built);
    expect([box.min.y, box.max.y].map(v => Math.round(v * 1000))).toEqual([2100, 2700]);
  });

  // 둘째 판 유리(2026-12-09 · 사용자 "창문 같은 느낌 없이 그냥 비어 있는 느낌" → 같은 장면 후보 A~D 렌더 비교(비교/상부유리창-유리후보.png)에서 C안):
  // 자동문 유리(불투명도 0.1)는 틀만 보였다 → 푸른 기 도는 반투명 유리 + 반사 층(검은 유전체를 더하기로 얹어 비친 빛만 — 스테인리스 전용 환경의 밝은 띠).
  test('유리 = 푸른 기 반투명(0.38) + 같은 판에 얹은 반사 층(더하기 · 스테인리스 전용 환경) · 둘 다 그림자 없음 · 자동문 유리는 그대로', () => {
    const g = itemMesh(mk(TRANSOM_ID, { pos: [0, 0] })), glass = named(g, 'transom-glass'), refl = named(g, 'transom-glass-refl');
    expect(glass.material).toBe(shapeMaterial('transomGlass'));
    expect(glass.material).toMatchObject({ transparent: true, opacity: 0.38, metalness: 0, depthWrite: false });
    expect(glass.material.color.getHexString()).toBe('8fbcc4');
    expect(refl.material).toBe(shapeMaterial('transomGlassRefl'));
    expect(refl.material).toMatchObject({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, metalness: 0 });
    expect(refl.material.color.getHexString()).toBe('000000');   // 바탕색 없이 비친 빛만 더한다
    expect(refl.geometry).toBe(glass.geometry);
    expect([glass.castShadow, refl.castShadow]).toEqual([false, false]);
    expect(refl.userData.shared).toBe(true);
    expect(shapeMaterial('doorGlass').opacity).toBe(0.1);
    const env = new THREE.Texture();
    setSteelEnv(env);
    expect(shapeMaterial('transomGlassRefl').envMap).toBe(env);
    expect(shapeMaterial('transomGlass').envMap).not.toBe(env);   // 유리 바탕은 방 환경
    setSteelEnv(null);
  });

  test('틀 색을 바꾸면 그 아이템만 칠한다(공유 재질 · 유리는 그대로)', () => {
    const a = scene({ color: '#a08060' }), g = itemMesh(a.item(), { faces: ONE });
    const frame = named(g, 'transom-sheet');
    expect(frame.material).not.toBe(shapeMaterial('sheet'));
    expect(frame.material.userData.perMesh).toBe(true);
    expect('#' + frame.material.color.getHexString()).toBe('#a08060');
    expect(named(g, 'transom-glass').material).toBe(shapeMaterial('transomGlass'));
  });
});
