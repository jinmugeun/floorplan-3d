// 경량 논슬립 트렌치 덮개(2026-12-01 · 사용자 사진 IMG_8203 · 신상중 도면 범례 「경량 논슬립 트렌치」·「경량 텅스텐 논슬립 그레이팅」 — 건축 설비).
// 조리실 바닥 배수로(트렌치) 위에 까는 덮개: 진회색 미끄럼 방지 코팅 + 둥근 물 구멍 엇갈림 + 긴 변 양쪽 노란 안전 띠. 한 장 = 800 × 폭(150·200·250·300 —
// 사용자가 준 규격). 앱에서는 한 아이템 = 트렌치 한 줄이고 길이를 늘이면 덮개가 800마다 되풀이된다(3D 질감 · 2D 이음매).
// 무늬(mm · 덮개 한 장 기준 · u = 길이 방향 0..800, v = 폭 방향 0..폭) — 2026-12-01 사용자 "구멍이 3 2 3 2 … · 하나의 규격 사이즈에서는 사진이랑은
// 같아야"로 사진을 픽셀로 다시 쟀다: 덮개 바깥 비율 2.94 · 구멍 28개 · 줄 6·5·6·5·6(길이 방향으로 보면 3 · 2 · 3 · 2 …) · 구멍이 가로·세로 같은 원(똑바로 위에서 찍음).
// 사진 = **800×250**: 줄 높이·노란 띠 자리가 폭 250 비율과 0.2 % 안으로 맞는다(바깥 폭은 약 272 — 트렌치 폭 250에 걸침 턱이 더해진 것으로 본다).
//   노란 띠 = 긴 변에서 13 안쪽부터 18 굵기 · 구멍 지름 28 · 줄 간격 32 · 칸 간격 140(줄마다 6 · 5개 엇갈림, 반 칸 70).
//   다른 폭은 같은 구멍·간격·띠로 줄 수만 띠 사이(띠에서 8 이상)에 들어가는 만큼이다 — 150 → 2 · 200 → 3 · 250 → 5(사진) · 300 → 7.
export const TRENCH_MODULE = 800;
export const TRENCH_WIDTHS = Object.freeze([150, 200, 250, 300]);
// 트렌치 한 줄의 길이(아이템 size[0]) 상한 — 다른 아이템은 5,000(schema ITEM_RANGE)인데 도면 트렌치는 7.3 m라 말없이 5 m로 잘렸다
// (2026-12-01 사용자 결정 "트렌치만 길게 허용"). 폭·두께는 다른 아이템과 같은 5,000이다.
export const TRENCH_MAX_LEN = 20000;
const STRIP_IN = 13, STRIP_W = 18, HOLE = 28, ROW = 32, COL = 140, MARGIN = 8;

export const trenchId = w => `trench-cover-${w}`;
// 트렌치 덮개 아이템인가(충돌에서 뺀다 — 바닥에 묻힌 설비라 기구가 그 위·옆에 선다). 제품 id로 가린다(geom은 카탈로그를 읽지 않는다).
export const isTrench = item => !!item && typeof item.productId === 'string' && /^trench-cover-\d+$/.test(item.productId);

// 덮개 한 장의 무늬: strips = [[v0, v1] ×2] · hole = 지름 · holes = [[u, v], …](중심). 폭 w mm.
export function trenchPattern(w) {
  const strips = [[STRIP_IN, STRIP_IN + STRIP_W], [w - STRIP_IN - STRIP_W, w - STRIP_IN]];
  const band = w - 2 * (STRIP_IN + STRIP_W + MARGIN);                       // 구멍(가장자리까지)이 들어갈 폭
  const rows = Math.max(1, Math.floor((band - HOLE) / ROW) + 1);
  const holes = [];
  for (let i = 0; i < rows; i++) {
    const v = w / 2 + (i - (rows - 1) / 2) * ROW, n = i % 2 ? 5 : 6;
    for (let j = 0; j < n; j++) holes.push([TRENCH_MODULE / 2 + (j - (n - 1) / 2) * COL, v]);
  }
  return { strips, hole: HOLE, holes };
}
