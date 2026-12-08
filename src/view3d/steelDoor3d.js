// 양여닫이 철문 + 방충망문의 3D 모양(2026-12-08 · 사용자 사진 2장 — 자리와 치수는 geom/steelDoor.js).
//  - 문틀(움직이지 않음 · 그림자를 던진다): 구멍 안 양옆 · 위 · 벽 양면의 문선 · 방충망이 달리면 위 레일
//  - 철문 짝 'steelLeaf' 둘(왼쪽 = 오른쪽의 거울 묶음 dir −1): 경첩 = 문짝 뒷면 모서리 · 아이보리 판 · 양면 레버 손잡이(경첩 쪽으로 눕는다) · 경첩 셋
//  - 방충망 'netPair' 둘(같은 거울): 흰 알루미늄 틀 · 가운데 가로대 · 다이아몬드 망(그림 · 비친다) · 안쪽 짝 접는 자리 곁에 검은 손잡이
// 여닫는 것은 그림자를 던지지 않는다(자동문과 같은 까닭 — 여닫는 동안 그림자 맵을 다시 그리지 않게). 각도는 steelMotion.poseSteel이 맞춘다.
// 로컬 원점 = 아이템 가운데(다른 형상과 같다) · +z = 앞(방충망 쪽) · 벽면까지 거리(faces)를 받아 짓는다. 지오메트리 · 재질은 같은 문끼리 나눠 쓴다.
import * as THREE from 'three';
import { ONE_WALL } from '../geom/autoDoor.js';
import { STEEL, steelLayout } from '../geom/steelDoor.js';
import { createParts } from './shapes/parts.js';
import { cachedShape } from './shapes/merge.js';
import { shapeMaterial } from './shapes/materials.js';
import { productById } from '../products/catalog.js';
import { poseSteel, steelPose } from './steelMotion.js';

const M = v => v / 1000;
const { FRAME, CASING, LIP, LEAF_T, FLOOR, STOP, NET_T, TRACK } = STEEL;
const HANDLE_Z = 1000, STILE = 38, RAIL = 38, KICK = 60, MID = 45, CELL = [110, 140];
const MAT = { frame: 'framePaint', paint: 'doorPaint', metal: 'doorSteel', alu: 'netAlu', fabric: 'netFabric', ink: 'doorInk' };

// 부품은 mm로 적는다: box(재질, [x 크기, 높이, 앞뒤], [가운데 x, 바닥에서 높이, 앞뒤 자리]) · 아이템 원점이 구멍 높이의 가운데라 h/2만큼 내린다.
// plane = 앞(+z)을 보는 판(망) — uv는 망 무늬 한 칸(CELL mm)이 1이다.
function parts(h, build) {
  const P = createParts([1, 1, 1]), at = c => [M(c[0]), M(c[1] - h / 2), M(c[2])];
  build({
    box: (mat, s, c) => P.box(mat, s.map(M), at(c)),
    cyl: (mat, r, len, c, axis = 'y') => P.cyl(mat, M(r), M(len), at(c), { axis, seg: 16 }),
    plane: (mat, [pw, ph], c) => {
      const g = new THREE.PlaneGeometry(M(pw), M(ph)), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * pw) / CELL[0], (uv.getY(i) * ph) / CELL[1]);
      g.translate(...at(c)); P.list.push({ geo: g, mat });
    },
  });
  return P.list;
}

const frameParts = (w, h, { front, back }, screen) => parts(h, ({ box }) => {
  const hw = w / 2, c = hw - FRAME, D = front + back, mid = (front - back) / 2, top = h - FRAME;
  for (const s of [-1, 1]) box('frame', [FRAME, h, D], [s * (hw - FRAME / 2), h / 2, mid]);   // 문틀 옆
  box('frame', [2 * c, FRAME, D], [0, h - FRAME / 2, mid]);                                      // 문틀 위
  for (const z of [front + LIP / 2, -back - LIP / 2]) {                                          // 문선: 문틀 안쪽 면부터 벽면 40 mm까지(안쪽 면과 한 면 — 몇 mm 턱은 점선이 된다)
    for (const s of [-1, 1]) box('frame', [FRAME + CASING, top, LIP], [s * (c + (FRAME + CASING) / 2), top / 2, z]);
    box('frame', [w + CASING * 2, FRAME + CASING, LIP], [0, top + (FRAME + CASING) / 2, z]);
  }
  // 멈춤턱은 두지 않는다: 문틀 안쪽 면의 20 mm 턱은 비스듬히 보면 화소보다 얇아져 윤곽선이 점선으로 깨졌다(2026-12-08 렌더).
  // 방충망 위 레일은 문선 앞면까지 나온다 — 벽면에서 멈추면 그 아래 문선 밑면 10 mm 띠가 같은 까닭으로 점선이 된다.
  if (screen) box('alu', [2 * c, TRACK, NET_T + 8 + LIP], [0, top - TRACK / 2, front + LIP - (NET_T + 8 + LIP) / 2]);
});
// 철문 한 짝(오른쪽 짝 · 경첩 축 = 원점): x [−lw, 0] · 앞뒤 [0, LEAF_T](뒷면이 경첩 쪽)
const leafParts = (w, h) => parts(h, ({ box, cyl }) => {
  const { lw } = steelLayout(w), lh = h - FRAME - 2 - FLOOR, hz = Math.min(HANDLE_Z, lh * 0.48), hx = -lw + 65;
  box('paint', [lw, lh, LEAF_T], [-lw / 2, FLOOR + lh / 2, LEAF_T / 2]);
  // 두 짝 사이 틈을 메운다(4 mm 틈으로 뒤가 보이면 윤곽선이 점선으로 깨진다): 앞뒤 면 1 mm만 검게(가운데 줄) · 열면 보이는 끝면은 문짝 색
  const gx = -lw - STEEL.GAP / 4, gy = FLOOR + lh / 2;
  box('paint', [STEEL.GAP / 2, lh, LEAF_T - 2], [gx, gy, LEAF_T / 2]); for (const z of [0.5, LEAF_T - 0.5]) box('ink', [STEEL.GAP / 2, lh, 1], [gx, gy, z]);
  for (const s of [-1, 1]) {   // 레버 손잡이(양면): 둥근 장식판 · 목 · 경첩 쪽으로 누운 레버(사진)
    const face = s > 0 ? LEAF_T : 0;
    cyl('metal', 28, 10, [hx, hz, face + s * 5], 'z'); cyl('metal', 9, 45, [hx, hz, face + s * 32], 'z');
    box('metal', [125, 18, 18], [hx + 52, hz, face + s * 55]);
  }
  for (const k of [0.1, 0.5, 0.88]) cyl('metal', 9, 100, [0, FLOOR + lh * k, -1]);   // 경첩
});
// 방충망 한 짝(경첩 축 = 원점 · 앞면 = 벽면): x [−p, 0] · 앞뒤 [−NET_T, 0]. handle = 안쪽 짝(접는 자리 곁 손잡이)
// 짝 사이에 틈을 두지 않는다(몇 mm 틈은 윤곽선이 점선으로 깨진다) — 대신 끝 세로대 바깥 3 mm의 앞면 1 mm만 검은 줄눈으로 칠해 짝이 나뉘어 보인다(앞면과 같은 면 — 들이면 그 턱이 점선이 된다 · 접으면 끝면은 흰 틀).
const netParts = (w, h, handle) => parts(h, ({ box, plane }) => {
  const { p } = steelLayout(w), SEAM = 3, x0 = -p + SEAM, cx = x0 / 2, top = h - FRAME - TRACK - 3, hf = top - FLOOR, z = -NET_T / 2, inner = p - SEAM - STILE * 2, mz = (top + FLOOR) / 2;
  box('alu', [SEAM, hf, NET_T - 1], [-p + SEAM / 2, FLOOR + hf / 2, z - 0.5]); box('ink', [SEAM, hf, 1], [-p + SEAM / 2, FLOOR + hf / 2, -0.5]);
  for (const x of [x0 + STILE / 2, -STILE / 2]) box('alu', [STILE, hf, NET_T], [x, FLOOR + hf / 2, z]);
  box('alu', [inner, RAIL, NET_T], [cx, top - RAIL / 2, z]); box('alu', [inner, KICK, NET_T], [cx, FLOOR + KICK / 2, z]); box('alu', [inner, MID, NET_T], [cx, mz, z]);
  for (const [y0, y1] of [[FLOOR + KICK, mz - MID / 2], [mz + MID / 2, top - RAIL]]) {
    plane('grille', [inner, y1 - y0], [cx, (y0 + y1) / 2, z + 2]); plane('fabric', [inner, y1 - y0], [cx, (y0 + y1) / 2, z - 2]);
  }
  if (handle) box('ink', [14, 110, 16], [-30, mz + 140, 8]);
});

// 다이아몬드 망(사진의 물결진 마름모 살): 흰 살만 그린 투명 그림 한 장을 모든 방충망이 나눠 쓴다. DOM이 없으면(테스트 밖 node) 없다 — 회색 망만 선다.
let grille;
function grilleMaterial() {
  if (grille !== undefined) return grille;
  grille = null;
  const c = globalThis.document?.createElement?.('canvas'), g = c?.getContext?.('2d');
  if (!g) return null;
  const k = 2, W = CELL[0] * k, H = CELL[1] * k;
  c.width = W; c.height = H;
  g.strokeStyle = '#ffffff'; g.lineWidth = 12 * k; g.lineCap = g.lineJoin = 'round';
  const pts = [[0, H / 2], [W / 2, 0], [W, H / 2], [W / 2, H], [0, H / 2]];
  g.beginPath(); g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) {   // 변마다 S자로 살짝 휜다
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = (-dy / l) * 9 * k, ny = (dx / l) * 9 * k;
    g.bezierCurveTo(ax + dx / 3 + nx, ay + dy / 3 + ny, ax + (2 * dx) / 3 - nx, ay + (2 * dy) / 3 - ny, bx, by);
  }
  g.stroke();
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  grille = new THREE.MeshStandardMaterial({ map, color: '#ffffff', metalness: 0, roughness: 0.6, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  return grille;
}

const meshes = (geos, casts, tint = null) => [...geos].flatMap(([mat, geo]) => {
  const m = mat === 'grille' ? grilleMaterial() : mat === 'paint' && tint ? tint : shapeMaterial(MAT[mat]);
  if (!m) return [];
  const o = new THREE.Mesh(geo, m);
  o.name = `door-${mat}`; o.userData.shared = true; o.castShadow = casts; o.receiveShadow = true;
  return [o];
});
// 사용자가 색을 바꾼 철문: 문짝 도장만 그 색(아이템 전용 재질 — disposeGroup이 지운다)
function tintOf(item) {
  const base = String(productById(item.productId)?.color ?? '').toLowerCase(), color = String(item.color ?? '').toLowerCase();
  if (!color || color === base) return null;
  const m = shapeMaterial('doorPaint').clone();
  m.color.set(color); m.userData = { perMesh: true };
  return m;
}

export function buildSteelDoor(item, { faces = ONE_WALL } = {}) {
  const [w, , h] = item.size, F = { front: Math.max(30, faces.front), back: Math.max(30, faces.back) }, screen = !!item.door?.screen, { c, p } = steelLayout(w), key = `${w}x${h}`;
  const g = new THREE.Group(), tint = tintOf(item);
  g.add(...meshes(cachedShape(`steelFrame|${key}|${F.front}|${F.back}|${screen ? 1 : 0}`, () => frameParts(w, h, F, screen)), true));
  const leaf = cachedShape(`steelLeaf|${key}`, () => leafParts(w, h));
  for (const dir of [1, -1]) {
    const o = new THREE.Group(), swing = new THREE.Group();
    o.name = 'steelLeaf'; o.userData.dir = dir; o.scale.x = dir; o.position.set(M(dir * c), 0, M(-F.back + STOP));
    swing.name = 'steelSwing'; swing.add(...meshes(leaf, false, tint));
    o.add(swing); g.add(o);
  }
  if (screen) {
    const outer = cachedShape(`steelNet|${key}|0`, () => netParts(w, h, false)), lead = cachedShape(`steelNet|${key}|1`, () => netParts(w, h, true));
    for (const dir of [1, -1]) {
      const o = new THREE.Group(), hinge = new THREE.Group(), inner = new THREE.Group();
      o.name = 'netPair'; o.userData.dir = dir; o.scale.x = dir; o.position.set(M(dir * c), 0, M(F.front));
      hinge.name = 'netOuter'; hinge.add(...meshes(outer, false));
      inner.name = 'netInner'; inner.position.set(M(-p), 0, M(-NET_T));   // 바깥 짝 끝의 뒷면 모서리가 접는 축
      for (const m of meshes(lead, false)) { m.position.z = M(NET_T); inner.add(m); }
      hinge.add(inner); o.add(hinge); g.add(o);
    }
  }
  poseSteel(g, steelPose(item.door));
  // 겹침 표시(빨간 상자 선 — items3d.paintItem)는 문틀 + 문선을 두른다(geom/steelDoor.steelBox와 같은 상자)
  g.userData.assetSize = [w + CASING * 2, F.front + F.back + LIP * 2, h + CASING];
  g.userData.assetOffset = [0, M(CASING / 2), M((F.front - F.back) / 2)];
  return g;
}
