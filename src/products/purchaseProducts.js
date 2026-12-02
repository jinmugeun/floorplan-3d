// 구입목록 제품 펼치기(계획 20 Task 4 · 명세 D6·D7). purchaseData.js(학교 구입목록에서 생성)의 '카탈로그에 없음'·'덮어쓰기' 제품을
// 엑셀 제품과 같은 규칙(kitchenRules.expandRow — 형상·칩·심벌·설비 씨앗)으로 제품으로 만든다. 순수 — 합치기는 catalogKitchen.js.
// 식별번호가 있으면 id = k-<식별번호>(expandRow 그대로), 없으면(수의·재사용) id = ss-<구입목록 번호> · 코드 SS-<번호>.
// extra.school · extra.purchaseNo로 "이 학교 구입목록에서 왔다"를 남긴다(표시·추적용). 도면 기구 짝(kitchenFor) 후보에서 빠지는 것은 이 표지가 아니라
// catalogKitchen이 구입목록 제품을 따로 PURCHASE_PRODUCTS로 두고 kitchenFor는 KITCHEN_PRODUCTS만 보기 때문이다.
// 식별번호 없는 제품(수의·재사용 · 0원 · 이름에 실 이름이 든 것도 있다)은 hidden: true — 모든 사용자의 라이브러리·검색에는 나오지 않고
// productById로는 풀려 신상중 템플릿이 그대로 보인다(2026-11-09 계획 20 최종 리뷰 · 사용자 결정: 라이브러리에는 식별번호 제품만).
// 제품 하나·변형 하나 펼치기(purchaseProduct · purchaseVariant)는 앱이 엑셀에서 만든 프로젝트 제품(projectProducts.js · 2026-11-27)과 한 구현이다.
import { expandRow } from './kitchenRules.js';
import { tuneProduct } from './productTuning.js';   // 사용자가 정한 기본값(벽걸이 각도 — 2026-12-02) — 카탈로그·엑셀에서 만든 프로젝트 제품이 함께 받는다

// 구입목록 제품 하나 p = { id, kid, no, name, size, round, price, contract, vendor, sub } → 제품. school = 학교 이름(extra · 검색 낱말).
export function purchaseProduct(p, school) {
  const rec = [p.kid ?? `ss${p.no}`, p.name, 0, ...p.size, p.round ? 1 : 0, p.price, 0, '', p.contract];
  const e = expandRow(rec, { vendors: [p.vendor], subs: [p.sub] });
  const from = { school, purchaseNo: p.no }, tags = `${e.tags} ${school}`;
  return tuneProduct(p.kid ? { ...e, tags, extra: { ...e.extra, ...from } }
    : { ...e, id: p.id, code: `SS-${p.no}`, tags, hidden: true, extra: { ...e.extra, kid: null, ...from } });
}

export const purchaseProducts = data => data.products.filter(p => !p.inCatalog || p.override).map(p => purchaseProduct(p, data.school));

// 변형 제품(2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로 제품사이즈를"): 구입목록 행 규격이 제품 크기와 다른 행 v = { id, of, no, size }는 크기만 행 규격이고
// 이름·단가·형상·3D 모델(asset)은 원 제품 base다. 라이브러리·검색에는 숨긴다(학교 한 곳의 행 규격 — 모든 사용자의 목록에 같은 제품 타일이 둘 생기지 않게).
// 코드는 제품마다 하나(DXF 기구 왕복 EQ- 블록의 열쇠 · catalog.test) → <원 코드>-<구입목록 번호>.
export const purchaseVariant = (v, base, school) =>
  ({ ...base, id: v.id, code: `${base.code}-${v.no}`, size: [...v.size], hidden: true, extra: { ...base.extra, variantOf: base.id, purchaseNo: v.no, school } });
