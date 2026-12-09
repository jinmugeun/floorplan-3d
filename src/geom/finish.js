// 마감재(2026-12-08 3종 + 2026-12-09 퇴식구 상부 유리창 — 맨 아래). 3종(2026-12-08 · 사용자 사진 KakaoTalk_20261123_161932753_01 — 세척실 퇴식구에 "퇴식대 커버 · 스텐바 · 발판소독기 · 40mm 재료분리대" 표시).
// 발판소독기는 구입목록 제품이 이미 있다(600·900·1200 × 530 × 30). 나머지 셋:
//  - 퇴식대 커버: 퇴식대(잔반처리대·세정대) 앞을 바닥부터 윗판 밑까지 막는 스테인리스 판. 접은 판이라 옆·위에 두께만큼 날개가 보인다.
//  - 스텐바: 퇴식구 옆 벽 끝을 싼 스테인리스 기둥(바닥 ~ 위). 벽보다 조금 크게 놓으면 벽 끝을 감싼다.
//  - 재료분리대 40: 세척실 에폭시와 식당 테라조 사이 바닥에 묻힌 폭 40 띠. 사진에서 진회색 띠 + 밝은 모서리 — 스테인리스(사용자 C안 2026-12-08:
//    커버·스텐바와 같은 스테인리스 · 어두운 주변을 비쳐 진회색으로 보인다. 처음 판은 칠한 진회색 #545452였다).
//    트렌치 덮개처럼 바닥과 평평하고(턱 없음) 충돌로 세지 않으며 길이는 20 m까지(방 경계를 한 줄로).
// geom은 카탈로그를 읽지 않는다 — 제품 id로 가린다(트렌치 · 그레이팅과 같다).
export const COVER_ID = 'finish-dish-cover', BAR_ID = 'finish-steel-bar', DIVIDER_ID = 'finish-divider-40';
export const DIVIDER_COLOR = '#d4d7da';   // 스테인리스(판 스테인리스 SHEET_COLOR와 같다)
export const isDivider = item => item?.productId === DIVIDER_ID;

// 퇴식구 상부 유리창(2026-12-09 · 사용자 스크린샷 2026-12-09 111233 — 식당 쪽에서 본 퇴식구 위 체크 표시): 퇴식구 구멍 위를 막은 스테인리스 틀 고정 유리.
// 판 스테인리스 틀(위 · 아래 가로대 · 양옆) + 칸 사이 세로 살 + 가운데 유리. 칸은 너비 PANE마다 하나(사진 2400 = 3칸). 양옆 기둥은 스텐바를 따로 놓는다(사용자 A안).
// 놓는 자리가 모양을 정한다(2026-12-09 둘째 판 · 사용자 스크린샷 115641 — geom/transomSeat.js): 스텐바·기둥 사이 → 그 틈을 꽉 채운 바닥 제품(높이: 아래 SILL · 위 = 스텐바 윗면,
// 그러면 MIN_H보다 낮아지면 H로 윗면만) · 벽 위 → 창처럼 벽 속(kind 'window' · 구멍 · 틀 깊이 = 벽 두께) · 아니면 그 자리에 SILL 높이로 선다.
// 치수는 사진 비율 어림(바닥 ~ 가로대 아래 2100 기준): 유리 단 600 · 위아래 가로대 80 · 옆 틀 50 · 세로 살 40(벽 두께 중 100만).
export const TRANSOM_ID = 'finish-transom-glass';
export const TRANSOM = Object.freeze({ RAIL: 80, POST: 50, MULLION: 40, MULLION_D: 100, GLASS_T: 8, PANE: 800, PANE_MIN: 300, PANE_MAX: 2000, SILL: 2100, H: 600, MIN_H: 300 });
export const isTransom = item => item?.productId === TRANSOM_ID;
// 칸 너비(2026-12-09 사용자 "유리창 너비를 정할 수 있게"): 아이템 pane(mm · 속성 패널) · 없으면 PANE. normalizeItem이 PANE_MIN ~ PANE_MAX로 맞춘다.
export const paneOf = item => (Number.isFinite(item?.pane) ? item.pane : TRANSOM.PANE);
export const normPane = v => { const n = Number(v); return Number.isFinite(n) ? Math.min(TRANSOM.PANE_MAX, Math.max(TRANSOM.PANE_MIN, Math.round(n))) : TRANSOM.PANE; };
// normalizeItem이 부른다: 유리창만 pane을 갖고(없으면 PANE) 다른 아이템의 pane은 버린다
export const normTransomPane = out => { if (isTransom(out)) out.pane = normPane(out.pane); else delete out.pane; return out; };
// 칸 수: 옆 틀 안쪽을 (칸 + 살)로 나눠 반올림(1칸 이상) — 가운데 칸은 칸 너비 그대로 · 남는 폭은 양 끝 두 칸이 나눈다(view3d/transom3d.transomLayout)
export const transomPanes = (w, pane = TRANSOM.PANE) => Math.max(1, Math.round((w - TRANSOM.POST * 2 + TRANSOM.MULLION) / (pane + TRANSOM.MULLION)));
// 칸 너비들(왼쪽부터) — 3D(transom3d) · 속성 패널(칸 줄)이 같은 값을 본다
export function transomWidths(w, pane = TRANSOM.PANE) {
  const n = transomPanes(w, pane), inner = Math.max(20, w - TRANSOM.POST * 2), M = TRANSOM.MULLION;
  const end = n <= 2 ? (inner - M * (n - 1)) / n : (inner - (n - 2) * pane - (n - 1) * M) / 2;
  return Array.from({ length: n }, (_, i) => Math.max(10, i === 0 || i === n - 1 ? end : pane));
}
