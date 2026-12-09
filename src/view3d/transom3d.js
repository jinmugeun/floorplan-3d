// 퇴식구 상부 유리창의 3D 모양(2026-12-09 · 사용자 스크린샷 — 치수 · 칸 수는 geom/finish.js). 벽 구멍 안을 벽 두께만큼 채운 판 스테인리스 틀
// (위 · 아래 가로대 · 양옆) + 칸 사이 세로 살 + 벽 가운데의 유리 칸. 틀은 퇴식대 커버 · 스텐바와 같은 판 스테인리스(C안 — 스테인리스 전용 환경)다.
// 로컬 원점 = 아이템 가운데(구멍 높이의 가운데 · 벽 중심선) · +z = 앞. 벽 속이면 벽면까지 거리(faces — 겹친 벽이면 그 바깥 면)를 받아 짓고,
// 벽 없이 선 것(스텐바 사이 · 빈 곳 — geom/transomSeat.js)은 faces가 없어 제 깊이(size[1])가 틀 깊이다.
// 지오메트리 · 재질은 같은 크기 · 같은 벽끼리 나눠 쓴다. 유리는 그림자를 던지지 않는다(투명 판이 그림자 맵에서는 막힌 판이 된다).
import * as THREE from 'three';
import { TRANSOM, transomPanes } from '../geom/finish.js';
import { createParts } from './shapes/parts.js';
import { cachedShape } from './shapes/merge.js';
import { shapeMaterial, tintedSteel } from './shapes/materials.js';
import { productById, WINDOW_COLOR } from '../products/catalog.js';
import { ITEM_MATERIALS, WINDOW_OPACITY } from './itemShapes.js';

const M = v => v / 1000;
const { RAIL, POST, MULLION, MULLION_D, GLASS_T } = TRANSOM;
// 유리 = 기존 창문(미닫이창 · 고정창 — items3d.simpleMesh)과 같은 값: 창 색 · 불투명도 · 건축 요소 거칠기 · 반사 없음(2026-12-09 사용자 "현재 창문처럼").
// 자동문 유리(거의 투명)는 틀만 보여 "그냥 비어 있는 느낌"이었다. 유리창끼리 한 재질을 나눠 쓴다(처음 쓸 때 만든다).
let glassMat = null;
const windowGlass = () => (glassMat ??= new THREE.MeshStandardMaterial({ color: WINDOW_COLOR, roughness: ITEM_MATERIALS['건축 요소'].roughness, metalness: ITEM_MATERIALS['건축 요소'].metalness, transparent: true, opacity: WINDOW_OPACITY }));

// 부품은 mm로 적는다: box(재질, [x 크기, 높이, 앞뒤], [가운데 x, 구멍 바닥에서 높이, 앞뒤 자리]) — 원점이 구멍 높이 가운데라 h/2만큼 내린다.
function parts(h, build) {
  const P = createParts([1, 1, 1]);
  build((mat, s, c) => P.box(mat, s.map(M), [M(c[0]), M(c[1] - h / 2), M(c[2])]));
  return P.list;
}

// 유리 칸 자리(로컬 x 가운데 · 너비) — 옆 틀 안쪽을 세로 살 사이로 똑같이 나눈다.
export function transomLayout(w, h) {
  const n = transomPanes(w), inner = Math.max(20, w - POST * 2), gw = Math.max(10, (inner - MULLION * (n - 1)) / n), gh = Math.max(10, h - RAIL * 2);
  const panes = Array.from({ length: n }, (_, i) => -inner / 2 + i * (gw + MULLION) + gw / 2);
  const mullions = panes.slice(1).map(x => x - gw / 2 - MULLION / 2);
  return { n, inner, gw, gh, panes, mullions };
}

// 틀: 위 · 아래 가로대는 구멍 너비 그대로 · 옆 틀은 그 사이(한 면으로 맞물린다 — 몇 mm 턱은 비스듬히 보면 윤곽선이 점선이 된다).
export const frameParts = (w, h, { front, back }) => parts(h, box => {
  const D = front + back, mid = (front - back) / 2, L = transomLayout(w, h), md = Math.min(MULLION_D, D);
  box('sheet', [w, RAIL, D], [0, h - RAIL / 2, mid]);
  box('sheet', [w, RAIL, D], [0, RAIL / 2, mid]);
  for (const s of [-1, 1]) box('sheet', [POST, L.gh, D], [s * (w - POST) / 2, h / 2, mid]);
  for (const x of L.mullions) box('sheet', [MULLION, L.gh, md], [x, h / 2, mid]);
});
export const glassParts = (w, h, { front, back }) => parts(h, box => {
  const mid = (front - back) / 2, L = transomLayout(w, h);
  for (const x of L.panes) box('glass', [L.gw, L.gh, GLASS_T], [x, h / 2, mid]);
});

const meshes = (geos, tint, casts) => [...geos].map(([mat, geo]) => {
  const m = new THREE.Mesh(geo, mat === 'glass' ? windowGlass() : tint ? tintedSteel(tint, 'sheet') : shapeMaterial('sheet'));
  m.name = `transom-${mat}`; m.userData.shared = true; m.castShadow = casts; m.receiveShadow = true;
  return m;
});

export function buildTransom(item, { faces } = {}) {
  const [w, d, h] = item.size, f = faces ?? { front: d / 2, back: d / 2 }, F = { front: Math.max(20, f.front), back: Math.max(20, f.back) }, key = `${w}x${h}|${F.front}|${F.back}`;
  const base = String(productById(item.productId)?.color ?? '').toLowerCase(), color = String(item.color ?? '').toLowerCase(), tint = color && color !== base ? color : null;
  const g = new THREE.Group();
  g.add(...meshes(cachedShape(`transomFrame|${key}`, () => frameParts(w, h, F)), tint, true));
  g.add(...meshes(cachedShape(`transomGlass|${key}`, () => glassParts(w, h, F)), null, false));
  // 겹침 표시(빨간 상자 선 — items3d.paintItem)는 벽 두께만큼의 틀 전체를 두른다
  g.userData.assetSize = [w, F.front + F.back, h];
  g.userData.assetOffset = [0, 0, M((F.front - F.back) / 2)];
  return g;
}
