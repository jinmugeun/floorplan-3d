// 스텐 그레이팅(2026-12-01 · 사용자 사진 IMG_8204 + "국솥 앞 그레이팅은 550*500, 그리고 등등 사이즈를 다양하게 만들어라 트렌치처럼").
// 국솥 앞 집수 구덩이 등에 까는 스테인리스 살 덮개: 바깥 틀 + 짧은 변을 따라 선 납작한 살 + 살을 꿰는 가로대. 살 사이로 밑이 보인다.
// 사진 실측(550×500 — 틀 바깥 비율 1.07 ≈ 1.1): 틀 10 · 살 23개(위 두께 약 5 · 간격 530/24 ≈ 22 · 틈 약 17) · 가로대 2개(살 길이를 셋으로).
// 다른 크기는 같은 규칙으로 늘인다: 살 간격 약 22.3이 되도록 개수를 정하고(틈 고르게) · 가로대는 살 길이 약 170마다 하나 더(최소 1).
// 살 윗면의 미끄럼 방지 오목 점(지름 약 5)은 서서 보는 거리에서 보이지 않아 그리지 않는다.
// 크기 6종 = 사진 550×500 · 신상중 도면 블록 「그레이팅 600x600」·「그레이팅600x1200」 · 정사각 300 · 400 · 500(시중 규격표는 못 찾았다 — 아이템 크기는 자유롭게 바꾼다).
import { isTrench } from './trench.js';
import { isDivider } from './finish.js';

export const GRATING_SIZES = Object.freeze([[300, 300], [400, 400], [500, 500], [550, 500], [600, 600], [600, 1200]].map(s => Object.freeze(s)));
const FRAME = 10, BAR = 5, PITCH = 22.3, ROD_EVERY = 170;

export const gratingId = ([w, d]) => `grating-${w}-${d}`;
export const isGrating = item => !!item && typeof item.productId === 'string' && /^grating-\d+-\d+$/.test(item.productId);
// 바닥에 묻힌 것(트렌치 덮개 · 그레이팅 · 재료분리대 2026-12-08): 기구와 충돌로 세지 않고 2D에서 맨 밑에 그린다.
export const isFloorInset = item => isTrench(item) || isGrating(item) || isDivider(item);

// 살 배열(mm · 아이템 중심 원점). along = 살이 뻗는 축('d' 깊이 · 'w' 너비 — 짧은 변, 정사각은 'd').
// bars = 살 중심의 자리(살과 수직인 축 위) · rods = 가로대 중심의 자리(살이 뻗는 축 위).
export function gratingPattern(w, d) {
  const along = d <= w ? 'd' : 'w';
  const span = (along === 'd' ? w : d) - 2 * FRAME, len = (along === 'd' ? d : w) - 2 * FRAME;
  const gaps = Math.max(2, Math.round(span / PITCH)), pitch = span / gaps;
  const bars = Array.from({ length: gaps - 1 }, (_, k) => -span / 2 + pitch * (k + 1));
  const m = Math.max(1, Math.round(len / ROD_EVERY) - 1);
  const rods = Array.from({ length: m }, (_, j) => Math.round((-len / 2 + (len * (j + 1)) / (m + 1)) * 1000) / 1000);
  return { frame: FRAME, bar: BAR, along, bars, rods };
}
