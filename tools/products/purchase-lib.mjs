// 학교 구입목록 엑셀 → 구입 제품 원자료(계획 20 Task 3 · 명세 D6·D7·D8). 엑셀 읽기·파일 쓰기는 purchase-to-catalog.mjs.
// 구입목록이 그 학교 기구의 정본이다(사용자 2026-11-06: "구입목록에 S2B·G2B 정보가 들어 있으니 참고"). 카탈로그(식별번호 엑셀)와 다르면 구입목록을 따르되,
// 덮어쓰기는 OVERRIDES에 적은 것만이다(차이 표를 사람이 보고 더한다 — 이름 표기 차이 · 크기 변형은 덮어쓰지 않는다).
// 규칙 본체(행 고르기 · 묶음 · 세부품명)는 앱과 한 구현이다(src/purchase/rows.js — 2026-11-27 앱 안 구입목록 자동 배치). 여기는 신상중만의 값(고정 열 COL ·
// SIZE_FILL · OVERRIDES)과 "문제면 던진다"(사람이 표를 더한다 — 앱은 같은 문제를 경고로 모은다)만 둔다.
import { shapeOf } from '../../src/products/kitchenRules.js';
import { purchaseRows as rowsOf, groupPurchase as groupOf, subOf as subFor, diffOf as diffFor, NAME_SUB, FREE_CONTRACTS, CONTRACTS } from '../../src/purchase/rows.js';

export { NAME_SUB, FREE_CONTRACTS, CONTRACTS };
export const SCHOOL = '경산 신상중';
export const SHEET = '기구구입목록(전체)';
export const HEAD_ROWS = 4;   // 1~4행 = 제목 · 빈 줄 · 날짜 · 머리글
// 열(0부터): 번호 · 도면번호 · 급식기구명 · 규격 · 비고 · 수량 · 단위 · 단가 · 조달수수료 · 금액 · 계약방법 · 물품식별번호 · 구분 · 종류 · 업체 · 기구 배치 위치
export const COL = Object.freeze({ no: 0, dwg: 1, name: 2, spec: 3, qty: 5, price: 7, contract: 10, kid: 11, kind: 13, vendor: 14, loc: 15 });
// 카탈로그와 달라도 구입목록 값을 따를 식별번호(D7).
export const OVERRIDES = Object.freeze(['25255110']);   // 구입목록·S2B 사진 = 고정식 작업대 1500×750×850 · 카탈로그 = 다단식 선반 900×500×1900
// 규격 칸에 크기가 없는 행의 크기(mm [w, d, h])와 근거. 열쇠 = 물품식별번호, 식별번호가 없는 행(수의·재사용)은 'no:<번호>'.
export const SIZE_FILL = Object.freeze({
  202303206019265: Object.freeze({ size: Object.freeze([380, 160, 280]), why: '자동워터릴(코릴 TWA-1315W · 15 m) — 사용자 지정 2026-12-02 "워터릴은 너비 380, 깊이 160, 높이 280"(옛 추정 460×220×480은 S2B 사진 비율 추정이었다)' }),
  'no:41': Object.freeze({ size: Object.freeze([450, 255, 600]), why: '살균수 제조장치(재사용) — 규격 칸은 20L/min뿐 · 도면 블록 이름 "살균수제조 450-255"(W×D) · 높이 600은 도면 기구 상자 높이' }),
});

// 문제 → 던질 문장(사람이 이 파일의 표를 고친다).
function raise(i) {
  if (i.code === 'size') throw new Error(`구입목록 ${i.no}번 ${i.name}: 규격에 크기가 없다(${i.spec}) — purchase-lib.mjs SIZE_FILL에 근거와 함께 더한다(열쇠 = 식별번호${i.kid ? ` ${i.kid}` : ''} · 식별번호가 없으면 'no:${i.no}')`);
  if (i.code === 'contract' || i.code === 'unbought') throw new Error(`구입목록 ${i.no}번 ${i.name}: 계약방법 '${i.contract}'을 모른다(${CONTRACTS.join(' · ')}만) — 단가 규칙(D8)을 정하고 purchase-lib.mjs CONTRACTS에 더한다`);
  if (i.code === 'sub') throw new Error(`구입목록 제품 '${i.name}'의 세부품명을 모른다 — purchase-lib.mjs NAME_SUB에 더한다`);
  if (i.code === 'subTable') throw new Error(`NAME_SUB의 세부품명이 표(kitchenRules.SUB_CHIP)에 없다: ${i.sub}`);
  throw new Error(`구입목록 ${i.no}번 ${i.name}: ${i.code} — ${JSON.stringify(i)}`);
}

// 이름 → 세부품명. 모르는 이름이면 던진다(조용히 '기타'로 가지 않게).
export const subOf = name => subFor(name, raise);

// 엑셀 행 배열(머리 뒤 · 고정 열 COL) → 제품이 될 행. 규격에 크기가 없으면 SIZE_FILL, 거기도 없으면 던진다 · 계약방법이 CONTRACTS 밖이면 던진다.
export const purchaseRows = (rows, fill = SIZE_FILL) => rowsOf(rows, { col: COL, fill, onIssue: raise });

// 구입목록 행 ↔ 카탈로그 행(kitchenData.rows의 한 행) 차이 — 본체는 src/purchase/rows.js diffOf(카탈로그 제품 꼴 { name, size, shape }).
const catalogItem = (c, subs) => { const size = [c[3], c[4], c[5]]; return { name: c[1], size, shape: shapeOf(subs[c[2]] ?? '', c[1], size) }; };
export const diffOf = (r, c, subs) => diffFor(r, catalogItem(c, subs));

// 행 → 제품 묶음. catalog = kitchenData({ rows, subs }). 돌려줌 { products, variants, rows(각 행 + 제품 id), diffs } — 규칙은 src/purchase/rows.js groupPurchase.
export function groupPurchase(rows, catalog, overrides = OVERRIDES) {
  const cat = new Map(catalog.rows.map(r => [r[0], r]));
  return groupOf(rows, { catalogOf: kid => (cat.has(kid) ? catalogItem(cat.get(kid), catalog.subs) : null), overrides, onIssue: raise });
}
