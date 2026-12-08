// 바닥에 묻힌 덮개의 3D — 트렌치 덮개(2026-12-01 · A안: 판에 구멍·노란 띠·거친 코팅을 그림으로) · 스텐 그레이팅(살·틈·가로대·틀을 그림으로) ·
// 재료분리대(2026-12-08 · 스테인리스 띠 — 색 = 아이템 색).
// 사용자 2026-12-01: "트렌치가 바닥이랑 완전 평평하게 있어야하는데 턱이 생기면 안됨. 바닥내부에 공사를 하는거라서" — 윗면 한 장만 아이템 바닥 높이(item.z,
// 보통 바닥 면)에 그리고 옆면은 그리지 않는다(바닥 밑이다). 같은 높이의 바닥 면과 깜빡이지(z-파이팅) 않게 재질에 polygonOffset을 준다(늘 바닥보다 앞).
// 3D 클릭은 아이템 묶음만 맞히므로(pick3d) 바닥과 같은 높이여도 덮개가 잡힌다.
// 렌더 비교(신상중/비교그림/트렌치-3D-비교.png): 바닥에 구멍을 내고 물길을 만든 B안은 서서 보는 거리에서 A안과 같았다.
// 재질은 종류·크기마다 한 번 만들어 모든 아이템이 나눠 쓴다(dispose하지 않는다 · 지오메트리만 아이템마다 — disposeGroup이 버린다).
// 질감은 색(map) + 요철(bumpMap)이다(사용자 지시: 마감재는 색만이 아니라 거침이 읽히게).
import * as THREE from 'three';
import { TRENCH_MODULE, trenchPattern, isTrench } from '../geom/trench.js';
import { gratingPattern } from '../geom/grating.js';
import { isDivider, DIVIDER_COLOR } from '../geom/finish.js';
import { envMapNow } from './itemAssets.js';
import { steelEnvNow, onSteelEnv } from './envMap.js';
import { TRENCH_BODY, GRATING_BODY } from '../products/symbols.js';

const M = v => v / 1000;
const OFFSET = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };

// 길이 L · 폭 W(mm) 윗면 한 장 — 로컬 y = −H/2(아이템 바닥 = itemMesh가 z + H/2에 세운 상자의 밑면). uv u = 0..uRepeat(너비 방향) · v = 0..1(깊이 방향).
export function insetGeometry(L, W, H, uRepeat = 1) {
  const x = M(L) / 2, z = M(W) / 2, y = -M(H) / 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-x, y, -z, x, y, -z, x, y, z, -x, y, z], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, uRepeat, 0, uRepeat, 1, 0, 1], 2));
  g.setIndex([0, 3, 2, 0, 2, 1]);
  return g;
}

let seed = 0;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
// 캔버스 둘(색 · 요철)에 draw(색 ctx, 요철 ctx, k = px/mm, 고른 잡음)로 그린다 — 캔버스가 없으면(노드 테스트) null. 씨앗이 고정이라 늘 같은 그림이다.
function canvases(wMm, hMm, k, draw) {
  if (typeof document === 'undefined') return null;
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(wMm * k)); c.height = Math.max(2, Math.round(hMm * k)); return [c, c.getContext('2d')]; };
  const [cc, cx] = mk(), [bc, bx] = mk();
  if (!cx || !bx) return null;
  seed = 12345;
  draw(cx, bx, k);
  return { color: cc, bump: bc };
}
// 칸마다 잡음 색: base(rgb)에 ±amp, sparkle 비율만큼 밝은 점. 요철도 같은 잡음.
function noise(ctx, bctx, x0, y0, w, h, base, amp, sparkle = 0, bumpBase = 110, bumpAmp = 90) {
  if (w < 1 || h < 1) return;
  const img = ctx.createImageData(w, h), bimg = bctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = rnd(), sp = sparkle && rnd() < sparkle, d = (n - 0.5) * amp + (sp ? 40 : 0), k = i * 4;
    img.data[k] = base[0] + d; img.data[k + 1] = base[1] + d; img.data[k + 2] = base[2] + d; img.data[k + 3] = 255;
    bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = Math.min(255, bumpBase + n * bumpAmp + (sp ? 40 : 0)); bimg.data[k + 3] = 255;
  }
  ctx.putImageData(img, x0, y0); bctx.putImageData(bimg, x0, y0);
}

// 트렌치 덮개 한 장(800 × 폭) — 진회색 알갱이 코팅 · 노란 띠 · 구멍(가장자리 그늘) · 양 끝 이음매.
function trenchCanvases(w) {
  return canvases(TRENCH_MODULE, w, 1.5, (cx, bx, k) => {
    const cw = cx.canvas.width, ch = cx.canvas.height, { strips, hole, holes } = trenchPattern(w);
    noise(cx, bx, 0, 0, cw, ch, [92, 95, 99], 34, 0.025);
    for (const [a, b] of strips) noise(cx, bx, 0, Math.round(a * k), cw, Math.round((b - a) * k), [238, 178, 18], 14, 0, 150, 20);
    const r = (hole / 2) * k;
    for (const [u, v] of holes) {
      const X = u * k, Y = v * k, g = cx.createRadialGradient(X - r * 0.25, Y - r * 0.25, 0, X, Y, r);
      g.addColorStop(0, '#08090a'); g.addColorStop(0.75, '#141618'); g.addColorStop(1, '#2a2d30');
      cx.fillStyle = g; cx.beginPath(); cx.arc(X, Y, r, 0, Math.PI * 2); cx.fill();
      bx.fillStyle = '#000'; bx.beginPath(); bx.arc(X, Y, r, 0, Math.PI * 2); bx.fill();
    }
    const seam = Math.max(1, Math.round(k));   // 장 사이 이음매: 양 끝 1 mm씩(되풀이되면 2 mm)
    cx.fillStyle = '#2b2d30'; cx.fillRect(0, 0, seam, ch); cx.fillRect(cw - seam, 0, seam, ch);
    bx.fillStyle = '#000'; bx.fillRect(0, 0, seam, ch); bx.fillRect(cw - seam, 0, seam, ch);
  });
}

// 그레이팅 한 장(w × d) — 틈(어두운 구덩이) 위에 스테인리스 틀·살(헤어라인)·가로대. 살 방향·개수는 geom/grating.js.
function gratingCanvases(w, d) {
  const k = Math.min(1.5, 2048 / Math.max(w, d));
  return canvases(w, d, k, (cx, bx, k) => {
    const cw = cx.canvas.width, ch = cx.canvas.height, p = gratingPattern(w, d), f = p.frame * k, b = p.bar * k;
    const pit = cx.createLinearGradient(0, 0, 0, ch); pit.addColorStop(0, '#16191c'); pit.addColorStop(1, '#0e1012');
    cx.fillStyle = pit; cx.fillRect(0, 0, cw, ch); bx.fillStyle = '#000'; bx.fillRect(0, 0, cw, ch);
    const steel = (x, y, sw, sh) => noise(cx, bx, Math.round(x), Math.round(y), Math.max(1, Math.round(sw)), Math.max(1, Math.round(sh)), [178, 184, 190], 26, 0, 200, 40);
    const X = mm => (mm + w / 2) * k, Y = mm => (mm + d / 2) * k;
    for (const r of p.rods) {           // 가로대는 살 밑으로 지나간다 — 먼저 칠하고 조금 어둡게
      if (p.along === 'd') { steel(f, Y(r) - 1.5 * k, cw - 2 * f, 3 * k); } else { steel(X(r) - 1.5 * k, f, 3 * k, ch - 2 * f); }
    }
    cx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const r of p.rods) { if (p.along === 'd') cx.fillRect(f, Y(r) - 1.5 * k, cw - 2 * f, 3 * k); else cx.fillRect(X(r) - 1.5 * k, f, 3 * k, ch - 2 * f); }
    for (const c of p.bars) { if (p.along === 'd') steel(X(c) - b / 2, f, b, ch - 2 * f); else steel(f, Y(c) - b / 2, cw - 2 * f, b); }
    steel(0, 0, cw, f); steel(0, ch - f, cw, f); steel(0, f, f, ch - 2 * f); steel(cw - f, f, f, ch - 2 * f);
  });
}

const texture = (canvas, srgb, repeat) => {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const material = (c, repeat, fallback, look) => new THREE.MeshStandardMaterial({
  ...OFFSET, ...look,
  ...(c ? { map: texture(c.color, true, repeat), bumpMap: texture(c.bump, false, repeat), bumpScale: 1.2 } : { color: fallback }),
});

const MATS = new Map();
const cached = (key, make) => { if (!MATS.has(key)) MATS.set(key, make()); return MATS.get(key); };
export const trenchMaterial = w => cached(`t${Math.round(w)}`, () => material(trenchCanvases(Math.round(w)), true, TRENCH_BODY, { roughness: 0.88, metalness: 0.1 }));
// 재료분리대: 스테인리스 띠(2026-12-08 사용자 C안 — 커버·스텐바와 같은 스테인리스 전용 환경을 비춘다. 바닥에 누운 띠는 어두운 주변을 비쳐 사진처럼
// 진회색 띠로 보이고 보는 각에 따라 밝게 번쩍인다). 색마다 한 번 · 환경을 다시 구우면(뷰를 다시 만들 때) 따라 바꾼다.
const DIVIDERS = new Set();
export const dividerMaterial = color => cached(`d${color}`, () => {
  const m = new THREE.MeshStandardMaterial({ ...OFFSET, color, metalness: 1, roughness: 0.22, envMap: steelEnvNow() ?? envMapNow() ?? null });
  DIVIDERS.add(m);
  return m;
});
onSteelEnv(tex => { for (const m of DIVIDERS) { m.envMap = tex ?? envMapNow() ?? null; m.needsUpdate = true; } });
export const gratingMaterial = (w, d) => cached(`g${Math.round(w)}x${Math.round(d)}`, () => material(gratingCanvases(Math.round(w), Math.round(d)), false, GRATING_BODY, { roughness: 0.5, metalness: 0.35 }));

// 바닥에 묻힌 덮개 아이템 → Group(메시 'trench' · 'grating' · 'divider' 하나 · 바닥 높이의 윗면). 트렌치는 길이 방향으로 덮개 800마다 되풀이한다.
export function insetMesh(item) {
  const [L, W, H] = item.size, trench = isTrench(item), divider = isDivider(item);
  const mat = trench ? trenchMaterial(W) : divider ? dividerMaterial(String(item.color || DIVIDER_COLOR).toLowerCase()) : gratingMaterial(L, W);
  const mesh = new THREE.Mesh(insetGeometry(L, W, H, trench ? L / TRENCH_MODULE : 1), mat);
  mesh.name = trench ? 'trench' : divider ? 'divider' : 'grating'; mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  g.userData.inset = mesh.name;
  return g;
}
