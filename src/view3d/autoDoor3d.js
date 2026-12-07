// 자동 슬라이딩도어의 3D 모양(2026-12-03 · 사용자 사진 2장 — 자리와 치수는 geom/autoDoor.js). 틀(움직이지 않음) + 문짝 묶음 'doorLeaf'(열림만큼 로컬 +x로).
//  - 벽 앞으로 밀리는 문(face): 양 끝 기둥 · 긴 기계함 · 문짝이 겹치는 벽 아래 판 · 바닥 레일 · 기둥의 번호판과 누름 단추
//  - 벽 속으로 들어가는 문(pocket): 벽 양면의 테두리와 기계함 덮개 · 개구부 안쪽 덧댐 · 벽 가운데를 지나는 문짝(열리면 벽 속에 숨는다)
//  - 양개(fix · 2026-12-07 사용자 사진): 구멍 안에 양 끝 기둥 · 위 기계함과 센서 · 뒷줄 고정 유리 둘 · 앞줄 문짝 둘(왼쪽 짝 = 거울 묶음 dir -1) · 유리의 ◀ ▶
// 로컬 원점 = 아이템 가운데(다른 형상과 같다) · 벽면까지 거리(faces — 앞·뒤, 겹친 벽이면 그 바깥 면)를 받아 짓는다. 지오메트리·재질은 같은 문끼리 나눠 쓴다.
import * as THREE from 'three';
import { DOOR, ONE_WALL, doorLayout, opensRight } from '../geom/autoDoor.js';
import { createParts } from './shapes/parts.js';
import { cachedShape } from './shapes/merge.js';
import { shapeMaterial, tintedSteel } from './shapes/materials.js';
import { productById } from '../products/catalog.js';
import { leafX } from './doorMotion.js';

const M = v => v / 1000;
const { POST, DEPTH, HEAD, TOP, LEAF_T, TRIM } = DOOR;
const STILE = 55, RAIL_TOP = 90, RAIL_BOT = 115, KICK = 130, FLOOR_GAP = 12, PAD_Z = [1450, 1150];
// 양개: 틀 깊이 · 벽 가운데에서 문짝 줄(앞)·고정 유리 줄(뒤)까지 · 화살표 높이. 문짝 앞면 = 기계함 앞면(고정 유리 뒷면 = 기계함 뒷면) — 몇 mm 들어가 있으면
// 기계함 아랫면이 화소보다 얇은 띠로 보여 윤곽선이 점선으로 깨진다. 대신 기계함 아래 가장자리에 검은 줄눈을 붙인다.
const TRACK = 30, FIX_D = (TRACK + LEAF_T / 2) * 2, ARROW_Z = 1100;
const MAT = { steel: 'doorSteel', ink: 'doorInk', glass: 'doorGlass', accent: 'accent', dark: 'dark' };
export const doorLeafZ = (way, faces) => (way === 'pocket' ? 0 : way === 'fix' ? (faces.front - faces.back) / 2 + TRACK : faces.front + 75);

// 부품은 mm로 적는다: box(재질, [크기 x, 높이, 앞뒤], [가운데 x, 바닥에서 높이, 앞뒤 자리]). 아이템 원점이 개구부 높이의 가운데라 hh만큼 내린다.
function parts(h, build) {
  const P = createParts([1, 1, 1]), hh = h / 2;
  build((mat, s, c) => P.box(mat, s.map(M), [M(c[0]), M(c[1] - hh), M(c[2])]));
  return P.list;
}
function pads(box, x, z, h) {   // 번호판(점 10개) · 누름 단추
  const k = Math.min(1, h / 2100), [a, b] = PAD_Z.map(v => v * k);
  box('ink', [42, 150, 14], [x, a, z + 7]);
  for (let r = 0; r < 5; r++) for (const c of [-9, 9]) box('accent', [5, 5, 1], [x + c, a - 50 + r * 23, z + 14.6]);
  box('steel', [46, 165, 8], [x, b, z + 4]); box('ink', [36, 150, 12], [x, b, z + 6]);
}
export const frameParts = (w, h, way, { front, back }) => parts(h, box => {
  const L = doorLayout(w, way), top = h + TOP, all = top + HEAD;
  box('dark', [w, 5, front + back], [0, 2.5, (front - back) / 2]);   // 문지방(사진처럼 짙은 돌): 방 바닥은 벽 안쪽까지만 깔려 문길이 비어 보인다
  if (way === 'fix') {   // 양개: 모두 구멍 안 — 양 끝 기둥 · 위 기계함 · 기계함 가운데 센서(앞뒤) · 바닥 레일. 고정 유리는 fixParts(그림자를 던지지 않는다)
    const mid = (front - back) / 2, d = Math.min(FIX_D, front + back), inner = w - POST * 2;
    for (const s of [-1, 1]) box('steel', [POST, h, d], [(s * (w - POST)) / 2, h / 2, mid]);
    box('steel', [inner, HEAD, d], [0, h - HEAD / 2, mid]);
    for (const s of [-1, 1]) { box('ink', [240, 40, 20], [0, h - HEAD / 2, mid + s * (d / 2 + 10)]); box('ink', [inner, 5, 2], [0, h - HEAD + 2.5, mid + s * (d / 2 + 1)]); }
    box('steel', [inner, 6, 50], [0, 3, mid + TRACK]);
    return;
  }
  if (way === 'pocket') {
    for (const s of [-1, 1]) {
      const y = s > 0 ? front + TRIM / 2 : -back - TRIM / 2;
      for (const x of [L.x0 + POST / 2, L.x1 - POST / 2]) box('steel', [POST, all, TRIM], [x, all / 2, y]);
      box('steel', [w, all - h, TRIM], [0, (all + h) / 2, y]);
    }
    // 개구부 안쪽 덧댐은 테두리 앞면까지 나온다(몇 mm 단차는 멀리서 끊긴 윤곽선이 된다) · 열리는 쪽은 문짝이 지나갈 틈을 남긴다
    const f0 = front + TRIM, b0 = back + TRIM, gap = LEAF_T / 2 + 10, F = f0 + b0, mid = (f0 - b0) / 2;
    box('steel', [4, h, F], [-w / 2 + 2, h / 2, mid]); box('steel', [w, 4, F], [0, h - 2, mid]);
    box('steel', [4, h, f0 - gap], [w / 2 - 2, h / 2, (f0 + gap) / 2]); box('steel', [4, h, b0 - gap], [w / 2 - 2, h / 2, -(b0 + gap) / 2]);
    pads(box, L.x0 + POST / 2, f0, h);
    return;
  }
  const f = front, inner = L.x1 - L.x0 - POST * 2, cx = (L.x0 + L.x1) / 2, d = DEPTH - 20;
  box('steel', [inner, HEAD, d], [cx, top + HEAD / 2, f + d / 2]);
  for (const x of [L.x0 + POST / 2, L.x1 - POST / 2]) box('steel', [POST, all, DEPTH], [x, all / 2, f + DEPTH / 2]);
  box('steel', [L.travel, KICK, 20], [L.l1 + L.travel / 2, KICK / 2, f + 10]);        // 문짝이 겹치는 벽 아래 판
  box('steel', [inner, 6, 50], [cx, 3, f + 75]);                                      // 바닥 레일
  pads(box, L.x0 + POST / 2, f + DEPTH, h);
});
// 문짝(닫힌 자리 · 앞뒤는 0에 짓고 묶음을 옮긴다): 세로대 둘 · 위아래 가로대 · 유리 · 유리 둘레 검은 고무. 양개 문짝은 기계함 아랫면까지(파고들면 그 선이 윤곽선에서 점선으로 깨진다).
export function leafSize(w, h, way) {
  const L = doorLayout(w, way), lw = L.l1 - L.l0, top = way === 'pocket' ? h + 10 : way === 'fix' ? h - HEAD : h + TOP;
  return { lw, cx: (L.l0 + L.l1) / 2, top, gw: Math.max(20, lw - STILE * 2), gh: Math.max(20, top - FLOOR_GAP - RAIL_TOP - RAIL_BOT), gy: FLOOR_GAP + RAIL_BOT + Math.max(20, top - FLOOR_GAP - RAIL_TOP - RAIL_BOT) / 2 };
}
function panel(box, cx, lw, top, z) {   // 유리 한 장(문짝 · 고정 유리 같은 생김새)
  const gw = Math.max(20, lw - STILE * 2), hh = top - FLOOR_GAP, gh = Math.max(20, hh - RAIL_TOP - RAIL_BOT), gy = FLOOR_GAP + RAIL_BOT + gh / 2;
  for (const s of [-1, 1]) box('steel', [STILE, hh, LEAF_T], [cx + (s * (lw - STILE)) / 2, FLOOR_GAP + hh / 2, z]);
  box('steel', [gw, RAIL_TOP, LEAF_T], [cx, top - RAIL_TOP / 2, z]); box('steel', [gw, RAIL_BOT, LEAF_T], [cx, FLOOR_GAP + RAIL_BOT / 2, z]);
  box('glass', [gw, gh, 8], [cx, gy, z]);
  for (const s of [-1, 1]) { box('ink', [gw, 12, 24], [cx, gy + s * (gh / 2 - 6), z]); box('ink', [12, gh, 24], [cx + s * (gw / 2 - 6), gy, z]); }
}
export const leafParts = (w, h, way) => parts(h, box => { const { lw, cx, top } = leafSize(w, h, way); panel(box, cx, lw, top, 0); });
// 양개의 고정 유리 둘(문짝 뒷줄 · [q, 2q]와 그 거울)
export const fixParts = (w, h, { front, back }) => parts(h, box => {
  const q = doorLayout(w, 'fix').fix, z = (front - back) / 2 - TRACK;
  for (const s of [-1, 1]) panel(box, s * 1.5 * q, q, h - HEAD, z);
});

// 유리 시트지(원 무늬 · 글자): 투명 바탕 그림 한 장. 같은 무늬·글자·크기는 한 번만 그린다. DOM이 없으면(테스트) 없다.
const SHEET_MAX = 24, sheets = new Map(), PLANE = new THREE.PlaneGeometry(1, 1);
// arrow(양개): { side: 'r' 그림 왼쪽 끝에서 오른쪽으로 | 'l' 오른쪽 끝에서 왼쪽으로, y: 유리 윗변에서 mm } — 맞닿는 가장자리에서 바깥을 가리킨다(사진의 ◀ ▶).
function sheetMaterial(gw, gh, glass, text, arrow = null) {
  if (typeof globalThis.document?.createElement !== 'function' || (glass !== 'circle' && !text && !arrow)) return null;
  const key = `${Math.round(gw)}|${Math.round(gh)}|${glass}|${text}|${arrow ? arrow.side + Math.round(arrow.y) : ''}`;
  if (sheets.has(key)) return sheets.get(key);
  const c = document.createElement('canvas'), k = Math.min(0.8, 2048 / Math.max(gw, gh)), g = c.getContext?.('2d');
  if (!g) return null;
  c.width = Math.round(gw * k); c.height = Math.round(gh * k);
  g.strokeStyle = g.fillStyle = '#20262b'; g.lineWidth = Math.max(1.5, 4 * k);
  const circle = glass === 'circle', cx = c.width / 2, cy = c.height / 2;
  if (circle) for (const i of [-1, 0, 1]) for (const r of [0.275, 0.495]) { g.beginPath(); g.arc(cx, cy + i * c.height * 0.365, r * c.width, 0, Math.PI * 2); g.stroke(); }
  if (text) {   // 원 무늬에는 사진처럼 가운데에서 오른쪽으로, 맑은 유리에는 가운데에. 긴 글자는 유리 폭에 맞춰 줄인다.
    const room = c.width * (circle ? 0.4 : 0.86);
    let px = c.width * (circle ? 0.075 : 0.12);
    const font = () => { g.font = `500 ${Math.round(px)}px Arial, "Malgun Gothic", sans-serif`; };
    font(); const tw = g.measureText(text).width; if (tw > room) { px *= room / tw; font(); }
    g.textBaseline = 'middle'; g.textAlign = circle ? 'left' : 'center'; g.fillText(text, circle ? cx + c.width * 0.06 : cx, cy);
  }
  if (arrow) {
    const a = 70 * k, d = arrow.side === 'r' ? 1 : -1, x = d > 0 ? a * 1.1 : c.width - a * 1.1, y = Math.max(a, Math.min(c.height - a, arrow.y * k));
    g.beginPath(); g.moveTo(x + (d * a) / 2, y); g.lineTo(x - (d * a) / 2, y - a / 2); g.lineTo(x - (d * a) / 2, y + a / 2); g.closePath(); g.fill();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  sheets.set(key, m);
  if (sheets.size > SHEET_MAX) { const [old, gone] = sheets.entries().next().value; sheets.delete(old); gone.map.dispose(); gone.dispose(); }
  return m;
}

// 문짝은 그림자를 던지지 않는다: 얇은 틀과 유리라 티가 안 나는데, 던지면 여닫는 동안 프레임마다 그림자 맵 전체를 다시 그린다(outlinePass — 신상중에서 끊겼다).
const meshes = (geos, tint, casts) => [...geos].map(([mat, geo]) => {
  const m = new THREE.Mesh(geo, mat === 'steel' && tint ? tintedSteel(tint) : shapeMaterial(MAT[mat]));
  m.name = `door-${mat}`; m.userData.shared = true; m.castShadow = casts; m.receiveShadow = true;
  return m;
});

export function buildAutoDoor(item, { faces = ONE_WALL } = {}) {
  const [w, , h] = item.size, { way, glass, text } = item.door, F = { front: Math.max(30, faces.front), back: Math.max(30, faces.back) }, key = `${w}x${h}|${way}`;
  const base = String(productById(item.productId)?.color ?? '').toLowerCase(), color = String(item.color ?? '').toLowerCase(), tint = color && color !== base ? color : null;
  const fix = way === 'fix', g = new THREE.Group();
  g.add(...meshes(cachedShape(`autoDoorFrame|${key}|${F.front}|${F.back}`, () => frameParts(w, h, way, F)), tint, true));
  if (fix) g.add(...meshes(cachedShape(`autoDoorFix|${key}|${F.front}|${F.back}`, () => fixParts(w, h, F)), tint, false));
  const s = leafSize(w, h, way), right = opensRight(item), geos = cachedShape(`autoDoorLeaf|${key}`, () => leafParts(w, h, way));
  for (const dir of fix ? [1, -1] : [1]) {   // 양개의 왼쪽 짝 = 오른쪽 짝의 거울(같은 지오메트리)
    const leaf = new THREE.Group();
    leaf.name = 'doorLeaf'; leaf.userData.dir = dir; leaf.scale.x = dir; leaf.position.set(dir * leafX(item), 0, M(doorLeafZ(way, F)));
    leaf.add(...meshes(geos, tint, false));
    const mat = sheetMaterial(s.gw, s.gh, glass, text, fix ? { side: (dir > 0) === right ? 'r' : 'l', y: s.gy + s.gh / 2 - ARROW_Z } : null);
    if (mat) {
      const sheet = new THREE.Mesh(PLANE, mat);
      sheet.position.set(M(s.cx), M(s.gy - h / 2), M(6));
      sheet.scale.set(M(s.gw) * (right ? 1 : -1) * dir, M(s.gh), 1);   // 왼쪽으로 열리는 문은 아이템을 거울로 뒤집어 세운다 — 글자는 문 앞에서 바로 읽혀야 한다(거울 짝도)
      sheet.name = 'doorSheet'; sheet.userData.shared = true;
      leaf.add(sheet);
    }
    g.add(leaf);
  }
  // 겹침 표시(빨간 상자 선 — items3d.paintItem)는 개구부가 아니라 틀 전체를 두른다(geom/autoDoor.doorBox와 같은 상자)
  const L = doorLayout(w, way), inWall = way !== 'face', d = inWall ? F.front + F.back + TRIM * 2 : DEPTH, full = h + (fix ? 0 : TOP + HEAD);
  g.userData.assetSize = [L.x1 - L.x0, d, full];
  g.userData.assetOffset = [M((L.x0 + L.x1) / 2), M((full - h) / 2), M(inWall ? (F.front - F.back) / 2 : F.front + d / 2)];
  return g;
}
