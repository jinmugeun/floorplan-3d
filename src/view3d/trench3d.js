// 3D 트렌치 덮개(2026-12-01 · 사용자 결정 A안 — 바닥 위 얇은 판에 구멍·노란 띠·거친 코팅을 그림으로).
// 렌더 비교(신상중/비교그림/트렌치-3D-비교.png): 바닥과 땅 판에 구멍을 내고 물길을 만든 B안은 서서 보는 거리에서 A안과 같고, 아주 가까이서는
// 그림 구멍(가장자리 그늘)이 오히려 깊어 보였다 — 지름 28 mm 구멍으로 드는 빛을 지금 그림자(512)가 그리지 못한다.
// 판 하나 = 윗면(무늬 재질 · 그룹 0) + 옆면 넷(그룹 1). 윗면 uv는 u = 길이 mm / 800(덮개 장 수만큼 되풀이 — RepeatWrapping) · v = 0..1(폭).
// 무늬 질감은 폭마다 한 번 캔버스로 그려 재질째 모든 아이템이 나눠 쓴다(지오메트리만 아이템마다 — disposeGroup이 버린다).
// 질감은 색(map) + 요철(bumpMap — 미끄럼 방지 알갱이·구멍 가장자리)이다(사용자 지시: 마감재는 색만이 아니라 거침이 읽히게).
import * as THREE from 'three';
import { TRENCH_MODULE, trenchPattern } from '../geom/trench.js';
import { TRENCH_BODY } from '../products/symbols.js';

const M = v => v / 1000;
const PX = 1.5;   // 질감 px/mm — 800 × 300 덮개가 1200 × 450(폭 4종을 다 써도 색·요철 합해 약 13 MB)

// 길이 L · 폭 W · 두께 H(mm) 판 — 중심 원점(itemMesh가 z + H/2에 세운다).
export function trenchGeometry(L, W, H) {
  const x = M(L) / 2, y = M(H) / 2, z = M(W) / 2;
  const pos = [], nor = [], uv = [], idx = [];
  const quad = (pts, n, uvs = [[0, 0], [0, 0], [0, 0], [0, 0]]) => {
    const b = pos.length / 3;
    pts.forEach((p, i) => { pos.push(...p); nor.push(...n); uv.push(...uvs[i]); });
    idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  };
  const u = L / TRENCH_MODULE;
  quad([[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], [0, 1, 0], [[0, 0], [u, 0], [u, 1], [0, 1]]);
  quad([[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z]], [0, 0, -1]);
  quad([[x, -y, z], [-x, -y, z], [-x, y, z], [x, y, z]], [0, 0, 1]);
  quad([[-x, -y, z], [-x, -y, -z], [-x, y, -z], [-x, y, z]], [-1, 0, 0]);
  quad([[x, -y, -z], [x, -y, z], [x, y, z], [x, y, -z]], [1, 0, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.addGroup(0, 6, 0);
  g.addGroup(6, 24, 1);
  return g;
}

// 덮개 한 장 무늬를 캔버스 둘(색 · 요철)로 — 캔버스가 없으면(노드 테스트) null. 씨앗이 고정이라 늘 같은 그림이다.
function patternCanvases(w) {
  if (typeof document === 'undefined') return null;
  const cw = Math.round(TRENCH_MODULE * PX), ch = Math.max(2, Math.round(w * PX));
  const mk = () => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; return [c, c.getContext('2d')]; };
  const [cc, cx] = mk(), [bc, bx] = mk();
  if (!cx || !bx) return null;
  const { strips, hole, holes } = trenchPattern(w);
  const inStrip = v => strips.some(([a, b]) => v >= a && v <= b);
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const img = cx.createImageData(cw, ch), bimg = bx.createImageData(cw, ch);
  for (let y = 0; y < ch; y++) {
    const strip = inStrip(y / PX);
    for (let x = 0; x < cw; x++) {
      const k = (y * cw + x) * 4, n = rnd(), sp = rnd() < 0.025;
      if (strip) { const d = (n - 0.5) * 14; img.data[k] = 238 + d; img.data[k + 1] = 178 + d; img.data[k + 2] = 18 + d / 2; }
      else { const d = (n - 0.5) * 34 + (sp ? 40 : 0); img.data[k] = 92 + d; img.data[k + 1] = 95 + d; img.data[k + 2] = 99 + d; }
      img.data[k + 3] = 255;
      const bv = Math.min(255, strip ? 150 + n * 20 : 110 + n * 90 + (sp ? 40 : 0));
      bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = bv; bimg.data[k + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0); bx.putImageData(bimg, 0, 0);
  const r = (hole / 2) * PX;
  for (const [u, v] of holes) {
    const X = u * PX, Y = v * PX, g = cx.createRadialGradient(X - r * 0.25, Y - r * 0.25, 0, X, Y, r);
    g.addColorStop(0, '#08090a'); g.addColorStop(0.75, '#141618'); g.addColorStop(1, '#2a2d30');
    cx.fillStyle = g; cx.beginPath(); cx.arc(X, Y, r, 0, Math.PI * 2); cx.fill();
    bx.fillStyle = '#000'; bx.beginPath(); bx.arc(X, Y, r, 0, Math.PI * 2); bx.fill();
  }
  const seam = Math.max(1, Math.round(PX));   // 장 사이 이음매: 양 끝 1 mm씩(되풀이되면 2 mm)
  cx.fillStyle = '#2b2d30'; cx.fillRect(0, 0, seam, ch); cx.fillRect(cw - seam, 0, seam, ch); cx.fillRect(0, 0, cw, 1); cx.fillRect(0, ch - 1, cw, 1);
  bx.fillStyle = '#000'; bx.fillRect(0, 0, seam, ch); bx.fillRect(cw - seam, 0, seam, ch);
  return { color: cc, bump: bc };
}

const texture = (canvas, srgb) => {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const SIDE = new THREE.MeshStandardMaterial({ color: 0x3d4044, roughness: 0.6, metalness: 0.2 });
const MATS = new Map();
// 폭 w의 [윗면, 옆면] 재질 — 폭마다 한 번 만들어 모든 아이템이 나눠 쓴다(dispose하지 않는다).
export function trenchMaterials(w) {
  const key = Math.round(w);
  if (!MATS.has(key)) {
    const c = patternCanvases(key);
    const top = new THREE.MeshStandardMaterial(c
      ? { map: texture(c.color, true), bumpMap: texture(c.bump, false), bumpScale: 1.2, roughness: 0.88, metalness: 0.1 }
      : { color: TRENCH_BODY, roughness: 0.88, metalness: 0.1 });
    MATS.set(key, [top, SIDE]);
  }
  return MATS.get(key);
}

// 트렌치 덮개 아이템 → Group(메시 'trench' 하나). 크기는 아이템 크기 그대로(길이 size[0] · 폭 size[1] · 두께 size[2]).
export function trenchMesh(item) {
  const [L, W, H] = item.size;
  const mesh = new THREE.Mesh(trenchGeometry(L, W, H), trenchMaterials(W));
  mesh.name = 'trench'; mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.trench = Math.round(W);
  return g;
}
