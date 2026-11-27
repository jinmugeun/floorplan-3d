// 프로젝트 제품 펼치기(2026-11-27 · "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). 학교 구입목록 엑셀의 행 가운데 카탈로그(KITCHEN_PRODUCTS)에 없는 것과
// 행 규격이 제품 크기와 다른 것(변형)은 그 프로젝트 안에 기록으로 든다(project.products — 저장·자동 저장 · 꼴 검사는 state/schemaProducts.js). 기록 둘:
//   제품 { id: k-<식별번호> | ss-<번호>, kid, no, name, size, round, price, contract, vendor, sub, school } · 변형 { id: <원 제품 id>-n<번호>, of, no, size, round, school }.
// 펼치기는 카탈로그의 학교 구입 제품(purchaseProducts.js — 신상중 purchaseData)과 같은 함수다: 같은 기록이면 같은 제품이 나온다(tests/projectProducts.test.js).
// 3D 모델(kitchenAssets — 제품 id 열쇠): 식별번호 제품은 id로 붙인다(식별번호가 같으면 같은 물건). 식별번호 없는 ss-<번호>는 학교마다 다른 물건이라, 같은 id의
// 신상중 제품과 이름(공백 무시)이 같을 때만 붙인다 — 다른 학교의 ss-41에 신상중 살균수 제조장치 모델이 서지 않게.
// 조회(productById)는 catalog.js가 한다(setProjectProducts로 지금 프로젝트를 잇는다). 이 파일은 catalog.js를 import하지 않는다(순환 없음).
import kitchenAssets from './kitchenAssets.js';
import { KITCHEN_PRODUCTS, PURCHASE_PRODUCTS } from './catalogKitchen.js';
import { purchaseProduct, purchaseVariant } from './purchaseProducts.js';

const KITCHEN = new Map(KITCHEN_PRODUCTS.map(p => [p.id, p]));
const SCHOOL_BUILT = new Map(PURCHASE_PRODUCTS.map(p => [p.id, p]));
const bare = s => String(s ?? '').replace(/\s+/g, '');
const assetOf = r => {
  const a = kitchenAssets[r.id];
  if (!a || r.kid) return a ?? null;
  const g = SCHOOL_BUILT.get(r.id);
  return g && bare(g.name) === bare(r.name) ? a : null;
};

// 기록 목록 → 제품 목록(순수). 변형의 원 제품 = 같은 목록의 제품 → 엑셀 카탈로그 → 학교 구입 제품 차례(못 찾으면 그 변형은 뺀다).
export function expandProjectProducts(list) {
  if (!Array.isArray(list) || !list.length) return [];
  const bases = new Map();
  for (const r of list) {
    if (r.of) continue;
    const p = purchaseProduct(r, r.school), a = assetOf(r);
    bases.set(p.id, a ? { ...p, asset: a } : p);
  }
  const out = [...bases.values()];
  for (const v of list) {
    if (!v.of) continue;
    const base = bases.get(v.of) ?? KITCHEN.get(v.of) ?? SCHOOL_BUILT.get(v.of);
    if (base) out.push(purchaseVariant(v, base, v.school));
  }
  return out;
}
