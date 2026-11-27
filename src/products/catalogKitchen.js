// 엑셀 급식기구 카탈로그(계획 17 Task 3). 원자료(kitchenData.js — tools/products/excel-to-catalog.mjs가 만든다)를 규칙(kitchenRules.js)으로
// 펼쳐 제품이 된다. 앱 시작 때 한 번(495행 · 수 ms). 카탈로그(catalog.js)가 [남는 기존 제품 · 이것 · 숨김 단종]으로 합친다.
// 기존 제품 → 엑셀 제품 대응(LEGACY_TO_KITCHEN · kitchenFor)도 여기 있다: 템플릿·샘플·DXF 어휘가 "옛 id 대신 어느 엑셀 제품인가"를 묻는다.
// 대응 규칙(이름 없는 kitchenFor · LEGACY_TO_KITCHEN): 후보 = 세부품명이 맞고(이름 정규식이 있으면 이름도) → 크기가 가장 가까운 것. 도면 이름이 있으면 아래 kitchenFor 주석.
// 거리 = Σ|ln(a/b)|(정렬한 긴 변·짧은 변·높이) — 비율이라 큰 기구와 작은 기구에 공평하고, 회전된 아이템 크기에도 같다.
// 같은 거리면 원자료 순서(엑셀 행 순서)의 앞이 이긴다 — 결과가 실행마다 같다.
// DXF 기구(계획 17 Task 8 Fix 1~4)는 kitchenFor(어휘의 기존 id, 크기, 도면 이름)로 고른다 — 이름이 있으면 정규식 대신 이름 낱말(열원·시리즈·선택 수·제품 낱말),
// 제품 낱말 거르기가 쓰이지 않았으면 대표 제품 형상, 같은 거리면 표의 정규식에 맞는 후보(kitchenFor 주석).
import data from './kitchenData.js';
import purchase from './purchaseData.js';
import kitchenAssets from './kitchenAssets.js';
import { expandRow, KITCHEN_CHIPS } from './kitchenRules.js';
import { purchaseProducts } from './purchaseProducts.js';
import { LEGACY_PRODUCTS } from './catalogLegacy.js';

// 계획 20(2026-11-06): 학교 구입목록 제품(purchaseProducts — 카탈로그에 없는 것 · 덮어쓴 것)은 PURCHASE_PRODUCTS다. 엑셀 제품(KITCHEN_PRODUCTS)에서는
// 덮어쓴 id를 빼고, 도면 기구 짝(kitchenFor · LEGACY_TO_KITCHEN)은 KITCHEN_PRODUCTS만 본다 — 구입목록을 더해도 다른 도면의 가져오기 결과가 그대로다.
// 생성 3D 모델(kitchenAssets.js — link-picks.mjs가 만든다)은 두 목록 모두에 asset으로 붙는다(계획 17 D4 개정 · 명세 §1).
const withAsset = p => (kitchenAssets[p.id] ? { ...p, asset: kitchenAssets[p.id] } : p);
const OVERRIDDEN = new Set(purchase.overrides.map(k => `k-${k}`));
export const KITCHEN_PRODUCTS = data.rows.map(rec => expandRow(rec, data)).filter(p => !OVERRIDDEN.has(p.id)).map(withAsset);
const PURCHASE_BASE = purchaseProducts(purchase).map(withAsset);
// 변형 제품(2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로 제품사이즈를"): 구입목록 행 규격이 제품 크기와 다른 행(purchase.variants — 20 세정대 750 ·
// 10 배식대 깊이 650 · 57 곡물받침대 600 …)은 크기만 행 규격이고 이름·코드·단가·형상·3D 모델(asset)은 원 제품이다. 라이브러리·검색에는 숨긴다(학교 한 곳의
// 행 규격 — 모든 사용자의 목록에 같은 제품 타일이 둘 생기지 않게) · 템플릿 기구가 productById로 푼다. 모델은 같은 파일을 행 규격으로 축마다 맞춘다(itemAssets).
const purchaseBase = new Map([...KITCHEN_PRODUCTS, ...PURCHASE_BASE].map(p => [p.id, p]));
export const PURCHASE_VARIANTS = (purchase.variants ?? []).map(v => {
  const base = purchaseBase.get(v.of);
  if (!base) throw new Error(`구입목록 변형 ${v.id}: 원 제품 ${v.of}이 카탈로그에 없다`);
  // 코드는 제품마다 하나(DXF 기구 왕복 EQ- 블록의 열쇠 · catalog.test) → <원 코드>-<구입목록 번호>
  return { ...base, id: v.id, code: `${base.code}-${v.no}`, size: [...v.size], hidden: true, extra: { ...base.extra, variantOf: base.id, purchaseNo: v.no, school: purchase.school } };
});
export const PURCHASE_PRODUCTS = [...PURCHASE_BASE, ...PURCHASE_VARIANTS];
const ALL = [...KITCHEN_PRODUCTS, ...PURCHASE_PRODUCTS];
export const KITCHEN_PRICES = Object.fromEntries(ALL.map(p => [p.id, p.price]));

// 칩(카테고리) 순서는 KITCHEN_CHIPS, 칩 안의 하위(세부품명)는 처음 나온 순서(엑셀 원자료 → 구입목록 제품). 숨긴 제품(식별번호 없는 구입목록
// 제품 — purchaseProducts.js)만 있는 하위는 뺀다(2026-11-09: 빈 하위 칩 "운반·보관 / 카트"가 생겼다).
export const KITCHEN_CATEGORIES = KITCHEN_CHIPS.map(name => ({ name, subs: [...new Set(ALL.filter(p => p.category === name && !p.hidden).map(p => p.sub))] }));

// 기존 id → [엑셀 세부품명 후보, 이름 정규식 | null]. 이름 정규식으로 거른 후보가 없으면 세부품명 후보 전부로 물러선다.
export const LEGACY_SUBS = {
  'sink-double': [['상업용싱크대'], /2조/], 'sink-single': [['상업용싱크대'], /1조/], washbasin: [['세면기'], /손세정대/],
  'range-gas-6': [['상업용가스레인지', '상업용전기레인지'], null], 'range-gas-3': [['상업용가스레인지', '상업용전기레인지'], null],
  'range-gas-high': [['상업용가스레인지'], /높은/], 'range-induction': [['상업용전기레인지'], null],
  'fridge-2door': [['냉장고'], /2도어/], 'fridge-kimchi': [['김치냉장고'], null], 'warmer-cabinet': [['상업용식품온장고'], null],
  dishwasher: [['상업용식기세척기'], /도어형/], 'dishwasher-conveyor': [['상업용식기세척기'], /컨베이어/],
  'ricecooker-gas': [['취반기'], /가스/], 'soup-kettle': [['국솥'], /회전/], 'wok-kettle': [['국솥'], /만능/],
  'griddle-electric': [['부침기'], /전기/], 'steamer-combi': [['상업용오븐'], /전기/], 'oven-built': [['상업용오븐'], null],
  'hood-box': [['상업용주방후드'], /^배기후드/], 'hood-box-filter': [['상업용주방후드'], /이중/], 'hood-wall': [['상업용주방후드'], null],
  'worktable-1800': [['상업용조리대'], /작업대/], 'serve-counter': [['배식대'], /반찬|배식대/], 'shelf-steel-4': [['식기건조대'], /선반/],
  'locker-12': [['사물함', '캐비닛'], null], 'cabinet-lower': [['캐비닛'], /낮은/], 'cabinet-upper': [['캐비닛'], null], bookshelf: [['캐비닛'], null],
  'dining-6': [['이동식스툴테이블'], /6인/], 'dining-4': [['이동식스툴테이블'], /4인/], 'desk-1400': [['책상'], null], 'meeting-table-2400': [['회의용탁자'], null],
  'chair-office': [['작업용의자', '접이식의자'], null], 'chair-dining': [['접이식의자'], null],
  'washer-drum': [['세탁건조기', '가정용세탁기'], /드럼/], dryer: [['세탁건조기'], /건조기/],
};

// 바닥 발자국은 방향과 무관하게 잰다: DXF·샘플 아이템은 회전된 채 [750, 1500, 850]처럼 크기를 든다(Task 8·9 계약 — 정렬한 [긴 변, 짧은 변, 높이]끼리).
const footprint = s => [Math.max(s[0], s[1]), Math.min(s[0], s[1]), s[2]];
const sizeGap = (a, b) => { const x = footprint(a), y = footprint(b); return [0, 1, 2].reduce((s, i) => s + Math.abs(Math.log(Math.max(1, x[i]) / Math.max(1, y[i]))), 0); };
// 후보 중 크기 최근접(같으면 앞). 후보가 없으면 null.
function nearest(list, sizeMm) {
  let best = null, gap = Infinity;
  for (const p of list) { const g = sizeGap(p.size, sizeMm); if (g < gap) { best = p; gap = g; } }
  return best;
}

const byId = new Map(KITCHEN_PRODUCTS.map(p => [p.id, p]));
const legacyById = new Map(LEGACY_PRODUCTS.map(p => [p.id, p]));

// 크기로 쓸 수 있는가: 유한한 양수 세 개([w, d, h] mm).
const validSize = s => Array.isArray(s) && s.length === 3 && s.every(v => Number.isFinite(v) && v > 0);

// 이름의 선택 수 — N조·N구·N도어·N단·N찬. 숫자는 앞에 숫자가 없는 한 자리 1~9('12조' · '1500 조리대'는 아니다), 단위와 사이는 띄어쓰기 한 칸까지('2 조'도 '2조'),
// 단위 뒤에 한글 음절이 붙으면 다른 낱말이라 아니다('조리대' · '구이' · '단열' · '찬장'). 도면 이름과 후보 이름에 같은 규칙을 쓰고 낱말 집합으로 비교한다.
const OPTION_RE = /(?<!\d)([1-9]) ?(조|구|도어|단|찬)(?![가-힣])/g;
const optionTokens = name => new Set([...String(name ?? '').matchAll(OPTION_RE)].map(m => `${m[1]}${m[2]}`));
const optionsById = new Map(KITCHEN_PRODUCTS.map(p => [p.id, optionTokens(p.name)]));

// 도면 이름의 낱말(2026-10-20 · 계획 17 Task 8 Fix 2). 열원: 전기·인덕션 → electric, 가스 → gas(둘 다 있으면 모른다 — null).
// 시리즈: 이름에 있으면 후보 이름에도 있어야 한다. 제품 낱말: 이름에 있는 것을 **모두** 가진 후보만(세탁기 건조기 → '세탁기/건조기 직렬설치').
const heatWord = name => { const e = /전기|인덕션/.test(name), g = /가스/.test(name); return e === g ? null : e ? 'electric' : 'gas'; };
const SERIES = ['고정식', '이동식'];
const PRODUCT_WORDS = ['담금', '컵', '건조기', '세탁기', '작업대', '배식대', '선반', '손세정'];

// 기존 id + 크기(+ 도면 이름) → 엑셀 제품 id | null(대응 표에 없는 id — 침대·소파·조명 등). 표에 있는 id는 언제나 풀린다:
// 크기가 잘못됐으면(null · 길이 2 · NaN · 0) 기존 제품 자기 크기로 고른다. 후보는 표의 세부품명이고, 크기가 가장 가까운 것(같으면 원자료 순서의 앞)이 이긴다.
//  - 이름이 없으면(익명 블록 · 대표 대응) 표의 이름 정규식으로 거른다(맞는 후보가 없으면 물러섬) — 예전 그대로라 LEGACY_TO_KITCHEN이 바뀌지 않는다
//    (tests/catalogKitchen.test.js가 예전 규칙과 맞댄다).
//  - 이름이 있으면(DXF 블록 이름) 정규식을 쓰지 않는다: 표의 정규식 상당수(/1조/ · /2조/ · /2도어/ · /도어형/)는 갈래가 아니라 크기 대표라
//    양문 1260 냉장고가 2도어 640으로, 담금세척기가 2조 세정대로, 컵자동세척기가 도어형 세척기로 섰다(Fix 1 실측). 대신 이름의 낱말로 열원 →
//    고정식/이동식 → 선택 수 → 제품 낱말 차례로 거른다. 각 거르기는 후보가 하나라도 남을 때만 쓴다(취반기(전기) → 전기 취반기 · 9조 → 무시).
//    제품 낱말 거르기가 쓰이지 않았으면(이름에 낱말이 없거나, 있어도 그 낱말을 가진 후보가 없으면 — Fix 4: '개수대 작업대') 대표 제품(LEGACY_TO_KITCHEN)과
//    같은 형상만 남긴다 — 배식대·싱크대 세부품명 안의 운반차(cart)가 배분대·개수대를 이기지 않게(Fix 3). 낱말 거르기가 쓰였으면 건너뛴다(세탁기 삶기 →
//    삶기용 세탁기는 형상 machine). 같은 거리면 표의 정규식에 맞는 후보가 이긴다(같은 1500×1300의 이중급배기후드보다 배기후드 — 원자료 순서상 이중이
//    앞이다), 그다음 원자료 순서.
export function kitchenFor(legacyId, sizeMm, name = '') {
  const rule = LEGACY_SUBS[legacyId];
  if (!rule) return null;
  const [subs, re] = rule, text = String(name ?? '').trim();
  let list = KITCHEN_PRODUCTS.filter(p => subs.includes(p.sub));
  const keep = ok => { const n = list.filter(ok); if (n.length) list = n; return n.length > 0; };   // 쓰였는가(후보가 남았는가)
  if (!text) { if (re) keep(p => re.test(p.name)); }
  else {
    const heat = heatWord(text), want = [...optionTokens(text)], words = PRODUCT_WORDS.filter(w => text.includes(w));
    if (heat) keep(p => p.equip?.heat === heat);
    for (const w of SERIES) if (text.includes(w)) keep(p => p.name.includes(w));
    if (want.length) keep(p => want.every(t => optionsById.get(p.id).has(t)));
    const hit = words.length > 0 && keep(p => words.every(w => p.name.includes(w)));
    if (!hit) { const shape = byId.get(LEGACY_TO_KITCHEN[legacyId])?.shape; if (shape) keep(p => p.shape === shape); }   // 이름 경로만 — 모듈 읽기 뒤에 불린다
  }
  const own = legacyById.get(legacyId)?.size;
  const size = validSize(sizeMm) ? sizeMm : validSize(own) ? own : [900, 600, 850];
  if (!text || !re) return nearest(list, size)?.id ?? null;
  let best = null, gap = Infinity;   // 이름 경로: 같은 거리(1e-9 안)면 표의 정규식에 맞는 후보, 그다음 원자료 순서
  for (const p of list) {
    const g = sizeGap(p.size, size);
    if (g < gap - 1e-9 || (g <= gap + 1e-9 && re.test(p.name) && !re.test(best.name))) { best = p; gap = Math.min(g, gap); }
  }
  return best?.id ?? null;
}

// 대표 대응(기존 제품 자기 크기 기준) — DXF 어휘·방 템플릿이 쓴다. 표의 모든 id가 풀려야 한다(tests/catalogKitchen.test.js).
export const LEGACY_TO_KITCHEN = Object.fromEntries(Object.keys(LEGACY_SUBS).map(id => [id, kitchenFor(id, legacyById.get(id)?.size)]).filter(([, v]) => v));
