// 사용자가 정한 제품 기본값(2026-12-02). 크기는 구입목록 데이터(purchaseData.js — 엑셀 규격 · 규격 칸에 크기가 없으면 tools/products/purchase-lib.mjs SIZE_FILL)가
// 맡고, 여기에는 그 밖의 기본값만 둔다.
// wallAngles: 벽에 놓을 때(라이브러리에서 새로 놓기 · 구입목록 짝 적용으로 처음 짝지을 때 · 제품 교체) 들어가는 벽걸이 각도(swing · tilt · roll — geom/wallSwing.js).
export const PRODUCT_TUNING = Object.freeze({
  // 74 자동워터릴 — 사용자 "워터릴은 너비 380, 깊이 160, 높이 280(→ SIZE_FILL), 벽에서 돌린 각도 90, 아래로 숙인 각도 0, 옆으로 눕힌 각도 -90을 기본세팅으로 해줘"
  'k-202303206019265': Object.freeze({ wallAngles: Object.freeze({ swing: 90, roll: -90 }) }),
});

export const tuneProduct = p => {
  const t = p && PRODUCT_TUNING[p.id];
  return t ? { ...p, ...(t.wallAngles ? { wallAngles: { ...t.wallAngles } } : {}) } : p;
};
