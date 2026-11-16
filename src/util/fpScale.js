// 1인칭 눈높이·화각 계산(2026-11-16 · 스펙 docs/superpowers/specs/2026-11-16-fp-true-scale-design.md §3.1–3.2).
// three·DOM·localStorage를 모른다 — 값은 모두 인자로 받는다. util/에 두는 이유: ui/(prefs·보기 팝오버·모니터 맞추기)와
// view3d/가 함께 쓰는데 ui/는 view3d/를 import하지 못한다(tests/architecture.test.js).
export const EYE_DEFAULT = 1600, EYE_RANGE = [1000, 2000];
export const VIEW_DIST_DEFAULT = 600, VIEW_DIST_RANGE = [300, 1200];
export const FOV_STEPS = ['wide', 'natural', 'true'];
export const FOV_DEFAULT = 'natural';
export const FOV_DEG = { wide: 60, natural: 45 };
export const FOV_LABEL = { wide: '넓게', natural: '자연스럽게', true: '실제 크기' };
export const FOV_TRUE_RANGE = [10, 60];
export const CSS_MM_PER_PX = 25.4 / 96;   // 모니터를 맞추기 전: CSS 기준 화소(1 in = 96 px)
export const CARD_MM = [85.6, 53.98];      // ISO/IEC 7810 ID-1(신용카드·신분증·교통카드)
export const PITCH_RANGE = [0.05, 2];      // 화소 간격(mm/물리 화소) — 휴대폰 ~0.05 · 큰 TV ~0.6

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d) => { if (v === null || v === undefined || v === '') return d; const n = Number(v); return Number.isFinite(n) ? n : d; };
export const clampEye = mm => clamp(num(mm, EYE_DEFAULT), EYE_RANGE[0], EYE_RANGE[1]);
export const clampViewDist = mm => clamp(num(mm, VIEW_DIST_DEFAULT), VIEW_DIST_RANGE[0], VIEW_DIST_RANGE[1]);
export const validPitch = p => { const n = num(p, NaN); return n >= PITCH_RANGE[0] && n <= PITCH_RANGE[1] ? n : null; };
export const nextFovStep = s => FOV_STEPS[(FOV_STEPS.indexOf(s) + 1) % FOV_STEPS.length];

// CSS 화소 하나의 실제 길이(mm). 브라우저 확대·Windows 배율은 devicePixelRatio에 들어 있다.
export const mmPerCssPx = ({ pitch = null, dpr = 1 } = {}) => (validPitch(pitch) ? validPitch(pitch) * (Number(dpr) || 1) : CSS_MM_PER_PX);

// 세로 화각(°). 'true' = 캔버스를 창으로 보고, 그 너머 물체가 실물과 같은 시각(視角)으로 보이는 값.
export function fovFor(step, { canvasH = 0, dpr = 1, pitch = null, dist = VIEW_DIST_DEFAULT } = {}) {
  if (step !== 'true') return FOV_DEG[step] ?? FOV_DEG[FOV_DEFAULT];
  const h = (Number(canvasH) || 0) * mmPerCssPx({ pitch, dpr });
  if (!(h > 0)) return FOV_DEG[FOV_DEFAULT];
  return clamp((2 * Math.atan(h / 2 / clampViewDist(dist)) * 180) / Math.PI, FOV_TRUE_RANGE[0], FOV_TRUE_RANGE[1]);
}
// 카드 맞추기: 화면 사각형의 CSS 가로(px)가 카드 가로(85.6 mm)와 같을 때의 화소 간격.
export const pitchFromCard = (cssWidth, dpr = 1) => (Number(cssWidth) > 0 ? validPitch(CARD_MM[0] / (Number(cssWidth) * (Number(dpr) || 1))) : null);
// 그 화소 간격에서 카드 가로가 되는 CSS 화소 수(맞추기 창의 첫 크기).
export const cardCssWidth = (pitch, dpr = 1) => Math.round(CARD_MM[0] / mmPerCssPx({ pitch, dpr }));
// 눈의 절대 높이(mm) = 그 자리 방의 바닥 높이 + 눈높이. 방 밖이면 0 위.
export const eyeZ = (room, eye) => (Number(room?.floorOffset) || 0) + clampEye(eye);
export const horizontalDist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
