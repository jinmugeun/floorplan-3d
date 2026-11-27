// 구입목록 엑셀 → 지금 프로젝트(2026-11-27): 제품 기록 · 번호 글자 짝 · 제품 교체(dxfProduct 떼기) · 크기 = 엑셀 규격 · 되돌리기 한 단계 · 번호 글자 없으면 그대로.
import { test, expect, afterEach } from 'vitest';
import { applyPurchase, purchaseRecords } from '../src/purchase/project.js';
import { productById, setProjectProducts } from '../src/products/catalog.js';
import { isDrawnItem, productRows } from '../src/io/estimate.js';
import { createStore } from '../src/state/store.js';
import { normalizeProject } from '../src/state/schema.js';
import { purchaseLabels, nearBox, storedLabels } from '../src/purchase/labels.js';

afterEach(() => setProjectProducts(null));
const row = (no, name, size, extra = {}) => ({ no, dwg: no, name, spec: size.join('×'), size, round: false, qty: 1, price: 1000 * no, contract: 'G2B', kid: '', vendor: '가', loc: '조리실', ...extra });
const drawn = (id, pos, size, name, productId = 'equip-generic') => ({ id, kind: 'product', productId, name, code: 'DRW', pos, z: 0, size, rot: 0, attach: 'floor', color: '#cfd4da', dxfBlock: name, dxfProduct: productId });
function project() {
  return normalizeProject({ name: 't', floors: [{ id: 'f1', walls: [{ id: 'w1', a: [-5000, -1000], b: [5000, -1000], thickness: 200 }], items: [
    drawn('sink', [0, -500], [1500, 750, 850], '세정대 1조 1500-750'),
    drawn('mixer', [3000, -500], [700, 600, 850], '교반기 700'),
    drawn('far', [0, 9000], [600, 600, 850], '무엇'),
  ] }], meta: { purchaseLabels: { floor: 'f1', labels: [{ no: 18, p: [0, -400] }, { no: 3, p: [3000, -400] }, { no: 77, p: [0, 0] }] } } });
}
const PARSED = { fileName: '구입목록.xlsx', school: '어느 중학교', sheet: '전체', issues: [{ code: 'sizeFilled', no: '9', name: 'x', size: [1, 1, 1] }], rows: [
  row(18, '1조 세정대 (STS 배수구)', [900, 750, 850], { kid: '23907340' }),        // 카탈로그 제품 그대로(크기 같음)
  row(3, '전기 교반기', [1500, 1120, 1360], { kid: '99999991' }),                  // 카탈로그 밖 → 프로젝트 제품 k-99999991
  row(20, '1조 세정대 (STS 배수구)', [750, 750, 850], { kid: '23907340' }),        // 행 규격이 다르다 → 변형 k-23907340-n20(번호 글자 없음)
] };

test('purchaseRecords: 카탈로그 밖 행 · 변형만 기록 · 학교 이름을 단다', () => {
  const r = purchaseRecords(PARSED.rows, '어느 중학교');
  expect(r.records.map(x => x.id)).toEqual(['k-99999991', 'k-23907340-n20']);
  expect(r.records[0]).toMatchObject({ kid: '99999991', name: '전기 교반기', size: [1500, 1120, 1360], price: 3000, sub: '상업용믹서기', school: '어느 중학교' });
  expect(r.rows.map(x => [x.no, x.id])).toEqual([[18, 'k-23907340'], [3, 'k-99999991'], [20, 'k-23907340-n20']]);
});

test('applyPurchase: 짝지은 기구 = 구입 제품 · 크기 = 엑셀 규격 · dxfProduct 뗌(견적 대상) · 이름·dxfBlock 그대로 · 짝 밖 기구는 그대로 · 요약', () => {
  const p = project(), farBefore = structuredClone(p.floors[0].items[2]);
  const s = applyPurchase(p, PARSED);
  expect(s).toMatchObject({ rows: 3, pairs: 2, weak: 1, noRow: [77], products: 2, changed: 2 });   // 교반기 도면 상자 700 ↔ 규격 1500 = 약한 짝
  expect(s.issues.map(i => i.code)).toEqual(['sizeFilled']);
  expect(s.counts).toEqual([{ no: 20, name: '1조 세정대 (STS 배수구)', qty: 1, got: 0 }]);
  expect(s.names[3]).toBe('전기 교반기');
  const [sink, mixer, far] = p.floors[0].items;
  expect(sink).toMatchObject({ productId: 'k-23907340', code: 'K-23907340', size: [900, 750, 850], name: '세정대 1조 1500-750', dxfBlock: '세정대 1조 1500-750' });
  expect(mixer).toMatchObject({ productId: 'k-99999991', code: 'K-99999991', size: [1500, 1120, 1360], kind: 'product' });
  expect(isDrawnItem(sink) || isDrawnItem(mixer)).toBe(false);
  expect(far).toEqual(farBefore);
  expect(p.products.map(r => r.id)).toEqual(['k-99999991', 'k-23907340-n20']);
  expect(p.meta.purchase).toMatchObject({ file: '구입목록.xlsx', school: '어느 중학교', rows: 3, pairs: 2 });
  // 견적: 프로젝트 제품은 지금 프로젝트를 이은 productById로 풀린다 — 교반기 3,000원 · 세정대 카탈로그 단가
  setProjectProducts(() => p.products);
  const est = productRows(p.floors[0].items);
  expect(est.find(x => x.productId === 'k-99999991')).toMatchObject({ unitPrice: 3000, qty: 1 });
  expect(est.find(x => x.productId === 'k-23907340').unitPrice).toBe(productById('k-23907340').price);
  // 다시 적용해도 같다(멱등)
  expect(applyPurchase(p, PARSED)).toMatchObject({ pairs: 2, changed: 0 });
});

test('applyPurchase: 번호 글자가 없으면 아무것도 바꾸지 않고 no-labels · 스토어 dispatch 한 번 = 되돌리기 한 단계', () => {
  const bare = project(); delete bare.meta;
  const before = JSON.stringify(bare);
  expect(applyPurchase(bare, PARSED)).toEqual({ error: 'no-labels' });
  expect(JSON.stringify(bare)).toBe(before);
  const store = createStore(project());
  let s = null;
  store.dispatch(d => { s = applyPurchase(d, PARSED); });
  expect(s.pairs).toBe(2);
  expect(store.get().floors[0].items[0].productId).toBe('k-23907340');
  expect(store.undo()).toBe(true);
  expect(store.get().floors[0].items[0].productId).toBe('equip-generic');
  expect(store.get().products).toBeUndefined();
  expect(store.canUndo()).toBe(false);
});

test('labels: 구입·재사용 레이어의 숫자 글자만(미구입 빼고) · 앱 좌표 · 벽 상자 ± 3 m 안 · 저장 꼴 검사', () => {
  const texts = [
    { text: '18', layer: '급식-기구구입', p: [100, 200] }, { text: ' 7 ', layer: '급식-재사용', p: [0, 0] }, { text: '105', layer: '급식-미구입', p: [0, 0] },
    { text: '1A', layer: '급식-기구구입', p: [0, 0] }, { text: '12', layer: 'TEX', p: [0, 0] }, { text: '9', layer: '기구구입', p: [99999, 0] }, { text: '1234', layer: '구입', p: [0, 0] },
  ];
  const toApp = p => [p[0] - 100, -(p[1] - 200)];
  expect(purchaseLabels(texts, toApp, nearBox([1000, 1000]))).toEqual([{ no: 18, p: [0, 0] }, { no: 7, p: [-100, 200] }]);
  expect(storedLabels({ purchaseLabels: { floor: 'f', labels: [{ no: 1, p: [0, 0] }, { no: 'x', p: [0, 0] }, { no: 2, p: [NaN, 0] }] } })).toEqual({ floor: 'f', labels: [{ no: 1, p: [0, 0] }] });
  expect(storedLabels({})).toBe(null);
  expect(storedLabels({ purchaseLabels: { labels: [] } })).toBe(null);
});
