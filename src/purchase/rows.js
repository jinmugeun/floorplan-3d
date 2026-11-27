// 학교 구입목록 행 → 제품이 될 행 → 제품 묶음(계획 20 Task 3 · 명세 D6·D7·D8 — 2026-11-27 앱 안으로: "구입목록 엑셀을 올리면 도면 번호대로 자동 배치").
// 순수 — 엑셀 읽기는 purchase/excel.js(앱 · 머리글 이름으로 열을 찾는다)와 tools/products/purchase-to-catalog.mjs(신상중 고정 열)다. 한 구현을 둘이 쓴다.
// 문제(규격에 크기 없음 · 모르는 이름 · 모르는 계약 · 미구입 · 숫자 아닌 식별번호)는 onIssue({ code, no, name … })로 알린다 — 도구(purchase-lib.mjs)는 던지고
// (사람이 SIZE_FILL·NAME_SUB을 더한다), 앱은 경고로 모아 사용자에게 보인다: 크기 없음·미구입은 그 행을 빼고, 모르는 이름은 세부품명 ''(기타),
// 모르는 계약은 단가 그대로 남긴다 · 숫자 아닌 식별번호는 식별번호 없이. 앱이 멈추지 않는다.
import { parseSpec, normSub, SUB_CHIP } from '../products/kitchenRules.js';
import { shapeByName } from '../products/shapeNames.js';

// 카탈로그에 없는 제품의 세부품명(형상·칩 규칙의 열쇠 — kitchenRules.SUB_CHIP·SUB_SHAPE). 위에서부터 처음 맞는 것이다.
// 튀김기 → 부침기: 엑셀에 튀김기 세부품명이 없고, 풍량 집계에서 가장 가까운 열 기구가 부침기(griddle)다.
// 김치 냉장고는 냉장고보다, 세탁건조기는 세탁기보다 먼저다.
export const NAME_SUB = Object.freeze([
  [/취반기/, '취반기'], [/교반기/, '상업용믹서기'], [/튀김기/, '부침기'], [/트롤리/, '다단식운반차'],
  [/식기소독기|미니 소독기/, '주방기구소독기'], [/손세정대/, '세면기'], [/워터릴/, '호스릴'], [/김치 ?냉장고/, '김치냉장고'], [/냉장고/, '냉장고'],
  [/상담용 테이블/, '회의용탁자'], [/캐비닛/, '캐비닛'], [/보조배식대/, '배식대'], [/운반카/, '카트'],
  [/잔반처리대/, '음식쓰레기처리대'], [/세정대|싱크대/, '상업용싱크대'], [/탈수기/, '자동야채세척기'], [/검수대|작업대/, '상업용조리대'],
  [/세탁건조기/, '세탁건조기'], [/세탁기/, '가정용세탁기'], [/식기자동투입장치/, ''],
  [/세미기/, '세미기'], [/믹서기/, '상업용믹서기'], [/절단기/, '식료품절단기'], [/살균수/, '살균수제조장치'], [/손소독기/, '손소독기'],
]);
export const FREE_CONTRACTS = Object.freeze(['수의', '재사용']);   // 단가 0원(D8 · 사용자 결정 2026-11-06 — 조달 공개 가격이 아니다)
export const CONTRACTS = Object.freeze(['S2B', 'G2B', ...FREE_CONTRACTS]);   // 아는 계약방법 — 이 밖이면 알린다(D8 단가 규칙이 모르는 값을 지나치지 않게)

const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const num = v => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
const bare = s => String(s ?? '').replace(/[\s()·,]/g, '');
const isNo = s => /^\d+$/.test(s);   // 번호·도면번호 칸이 숫자인가('예비번호' · '외1' · 빈칸은 아니다)

// 이름 → 세부품명. 모르는 이름이면 onIssue({ code: 'sub', name }) 뒤 ''(기타 — SUB_CHIP '' = 위생·기타 · 형상은 이름 규칙 또는 machine).
export function subOf(name, onIssue = () => {}) {
  const hit = NAME_SUB.find(([re]) => re.test(name));
  if (!hit) { onIssue({ code: 'sub', name }); return ''; }
  if (!(normSub(hit[1]) in SUB_CHIP)) { onIssue({ code: 'subTable', name, sub: hit[1] }); return ''; }
  return hit[1];
}

// 엑셀 행 배열(머리 뒤) → 제품이 될 행 [{ no, dwg, name, spec, size, round, qty, price, contract, kid, vendor, loc }].
// col = 열 번호표 { no, dwg, name, spec, qty, price, contract, kid, kind, vendor, loc }(없는 칸은 빼거나 null — 빈 값).
// 기구·가구만, 부품·옵션('옵션추가' 등) 제외. 규격에 크기가 없으면 fill — 표(식별번호 · 'no:<번호>' 열쇠 — 도구의 SIZE_FILL · 알리지 않는다) 또는
// 함수(행 칸 → [w, d, h] | null — 앱의 카탈로그 크기 · 쓰면 'sizeFilled'로 알린다), 거기도 없으면 알리고 뺀다.
// 종류 칸이 빈 행도 계약이 수의·재사용이고 번호·도면번호가 숫자면 남긴다 — 다시 쓰거나 수의로 들이는 도면 기구(세미기 · 김치 냉장고 · 손소독기 …)다
// (사용자 결정 2026-11-06). 종류 빈칸이어도 미구입(후드 105~108)·예비번호(도면번호 칸이 글자)는 빠진다.
// anyKind = 종류 칸이 없는 표(앱 — excel.js가 알린다): 이름·규격이 있는 행을 모두 기구로 본다. 계약방법 칸이 없는 표(col.contract 없음)는 행마다 알리지 않는다.
const FIELDS = ['no', 'dwg', 'name', 'spec', 'qty', 'price', 'contract', 'kid', 'kind', 'vendor', 'loc'];
export function purchaseRows(rows, { col, fill = {}, onIssue = () => {}, anyKind = false } = {}) {
  const out = [], hasContract = col.contract != null;
  for (const r of rows) {
    const c = Object.fromEntries(FIELDS.map(k => [k, col[k] == null ? '' : clean(r[col[k]])]));
    const drawn = !c.kind && FREE_CONTRACTS.includes(c.contract) && isNo(c.no) && isNo(c.dwg);
    if (anyKind ? !(c.name && c.spec) : !['기구', '가구'].includes(c.kind) && !drawn) continue;
    if (/\(부품\)|부품\)|옵션추가|액세서리/.test(c.name)) continue;
    const at = { no: c.no, name: c.name };
    let ps = parseSpec(c.spec);
    if (!ps && typeof fill === 'function') { const size = fill(c); if (size) { ps = { size: [...size], round: false }; onIssue({ code: 'sizeFilled', ...at, spec: c.spec, size: ps.size }); } }
    else if (!ps) { const f = fill[c.kid] ?? fill[`no:${c.no}`]; if (f) ps = { size: [...f.size], round: false }; }
    if (!ps) { onIssue({ code: 'size', ...at, spec: c.spec, kid: c.kid }); continue; }
    if (/미구입/.test(c.contract)) { onIssue({ code: 'unbought', ...at, contract: c.contract }); continue; }
    if (hasContract && !CONTRACTS.includes(c.contract)) onIssue({ code: 'contract', ...at, contract: c.contract });
    let kid = c.kid;
    if (kid && !isNo(kid)) { onIssue({ code: 'kid', ...at, kid }); kid = ''; }
    out.push({ no: num(c.no), dwg: num(c.dwg), name: c.name, spec: c.spec, size: ps.size, round: ps.round, qty: num(c.qty) || 1, price: Math.round(num(c.price)),
      contract: c.contract, kid, vendor: c.vendor, loc: c.loc });
  }
  return out;
}

// 구입목록 행 ↔ 카탈로그 제품 c = { name, size, shape } 차이: 이름(띄어쓰기·괄호 무시) · 크기 · 형상(이름 규칙이 카탈로그 형상과 다를 때 — 정말 다른 제품의 신호).
export function diffOf(r, c) {
  const what = [];
  if (bare(r.name) !== bare(c.name)) what.push('이름');
  if (r.size.join('×') !== c.size.join('×')) what.push(`크기 ${r.size.join('×')} ↔ ${c.size.join('×')}`);
  const mine = shapeByName(r.name);
  if (mine && mine !== c.shape) what.push(`형상 ${mine} ↔ ${c.shape}`);
  return what;
}

// 행 → 제품 묶음. catalogOf(식별번호) → 카탈로그 제품 { name, size, shape } | null(도구 = 엑셀 원자료 행 · 앱 = KITCHEN_PRODUCTS).
// 돌려줌 { products, variants, rows(각 행 + 제품 id), diffs }.
//  - 같은 식별번호 여러 행은 한 제품이고 수량을 더한다. 제품의 크기는 카탈로그 크기(카탈로그 밖·덮어쓰기면 첫 행)다.
//  - 행 규격이 그 제품 크기와 다르면(2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로 제품사이즈를") 변형 제품 <제품 id>-n<첫 번호>다 — 같은 규격
//    행끼리 묶고(수량 합) 크기 = 행 규격, 나머지(이름·단가·형상·3D 모델)는 원 제품이다(catalogKitchen · projectProducts가 펼친다 · 라이브러리에는 숨김).
//    신상중: 20 세정대 750(18은 900) · 57 곡물받침대 600 · 10 배식대 깊이 650(카탈로그 780) · 52·102 작업대 · 43 이동식 작업대 · 95 책상 높이 720 · 66 청소용 세정대.
//  - 식별번호 없는 행(수의·재사용)은 같은 이름(공백 무시)끼리 묶어 ss-<첫 번호>다.
//  - 카탈로그에 있고 덮어쓰기(overrides — 도구의 신상중 OVERRIDES · 앱은 없음)가 아니면 참조만(크기·단가 없음) — 카탈로그 제품 그대로 쓴다.
const sameSize = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.5);
export function groupPurchase(rows, { catalogOf = () => null, overrides = [], onIssue = () => {} } = {}) {
  const firstNo = new Map(), products = new Map(), baseSize = new Map(), variants = [], outRows = [], diffs = [];
  const take = (r, id) => outRows.push({ no: r.no, dwg: r.dwg, name: r.name, size: r.size, qty: r.qty, loc: r.loc, id });
  for (const r of rows) {
    const key = r.name.replace(/\s+/g, '');
    if (!r.kid && !firstNo.has(key)) firstNo.set(key, r.no);
    const pid = r.kid ? `k-${r.kid}` : `ss-${firstNo.get(key)}`;
    const prev = products.get(pid);
    if (prev) {
      if (sameSize(r.size, baseSize.get(pid))) { prev.qty += r.qty; prev.nos.push(r.no); take(r, pid); continue; }
    } else {
      const c = r.kid ? catalogOf(r.kid) : null, override = !!c && overrides.includes(r.kid);
      const p = { id: pid, kid: r.kid || null, no: r.no, nos: [], name: r.name, qty: 0, inCatalog: !!c, override };
      if (!c || override) Object.assign(p, { size: r.size, round: r.round, price: FREE_CONTRACTS.includes(r.contract) ? 0 : r.price, contract: r.contract, vendor: r.vendor, sub: subOf(r.name, i => onIssue({ ...i, no: r.no })) });
      if (c) { const what = diffOf(r, c); if (what.length) diffs.push({ kid: r.kid, no: r.no, name: r.name, catalog: c.name, what, override }); }
      products.set(pid, p);
      baseSize.set(pid, c && !override ? [...c.size] : r.size);
      if (sameSize(r.size, baseSize.get(pid))) { p.qty += r.qty; p.nos.push(r.no); take(r, pid); continue; }
    }
    let v = variants.find(x => x.of === pid && sameSize(x.size, r.size));
    if (v) { v.qty += r.qty; v.nos.push(r.no); }
    else variants.push(v = { id: `${pid}-n${r.no}`, of: pid, no: r.no, nos: [r.no], qty: r.qty, size: r.size, round: r.round });
    take(r, v.id);
  }
  for (const k of overrides) if (!diffs.some(d => d.kid === k && d.override)) diffs.push({ kid: k, warn: '덮어쓰기 목록에 있지만 구입목록에 없거나 카탈로그와 차이가 없다' });
  return { products: [...products.values()], variants, rows: outRows, diffs };
}
