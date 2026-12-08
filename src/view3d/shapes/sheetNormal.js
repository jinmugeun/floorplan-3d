// 판 스테인리스(퇴식대 커버 · 스텐바)의 결 · 물결 법선(2026-12-08 · 사용자 "조금 더 스텐 느낌" → 후보 A~D 렌더 비교에서 C안 — scratch/finish/fn-cand2.mjs).
// 한 장 = 2.4 m × 1.2 m(uv는 merge.boxProjectUv의 미터라 repeat = 1/2.4 · 1/1.2 — 판 크기와 무관하게 결 굵기가 같다).
//  - 물결(빨강 = 가로 기울기): 가로로 천천히 바뀌고 위아래로 조금씩 휜다 — 철판이 아주 약하게 울렁여 사진처럼 세로 물결 띠가 비친다.
//  - 결(초록 = 세로 기울기): 줄마다 다르고 가로로 길게 이어진다 — 헤어라인(가로 결).
// 왼끝·오른끝(위·아래)이 이어지도록 물결은 한 장에 정수 번 돈다. 씨앗이 고정이라 늘 같은 그림이다.
import * as THREE from 'three';

export const SHEET_TILE = [2.4, 1.2];
const WAVES = [[1, 0.3, 0.45], [2, 1.7, 0.3], [3, 0.9, 0.18], [5, 2.2, 0.07]];   // [가로 횟수, 위상, 무게]
const WAVE = 0.18, HAIR = 0.09, SIZE = 1024;

// RGBA 법선 화소(순수 — 테스트 대상). w × h.
export function sheetNormalPixels(w, h) {
  const px = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const row = Array.from({ length: h }, () => rnd() - 0.5), seg = Array.from({ length: h }, () => rnd() * Math.PI * 2);
  for (let y = 0; y < h; y++) {
    const s = (2 * Math.PI * y) / h, ph = WAVES.map(([k, p]) => p + 0.9 * Math.sin(s + k));
    for (let x = 0; x < w; x++) {
      const t = (2 * Math.PI * x) / w;
      let nx = 0;
      WAVES.forEach(([k, , wt], i) => { nx += wt * Math.cos(k * t + ph[i]); });
      nx *= WAVE;
      const ny = HAIR * row[y] * (0.55 + 0.45 * Math.sin(7 * t + seg[y])), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), i = (y * w + x) * 4;
      px[i] = (nx * 0.5 + 0.5) * 255; px[i + 1] = (ny * 0.5 + 0.5) * 255; px[i + 2] = (nz * 0.5 + 0.5) * 255; px[i + 3] = 255;
    }
  }
  return px;
}

// 법선 질감(DOM이 있을 때만 — node 테스트는 null). 처음 판 스테인리스를 쓸 때 한 번 만든다(materials.shapeMaterial).
export function sheetNormalTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(SIZE, SIZE);
  img.data.set(sheetNormalPixels(SIZE, SIZE));
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / SHEET_TILE[0], 1 / SHEET_TILE[1]); tex.anisotropy = 8;
  return tex;
}
