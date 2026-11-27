// 프로젝트 제품(2026-11-27 · 구입목록 엑셀 자동 배치): 카탈로그에 없는 구입목록 행은 프로젝트에 든다(project.products) — 펼치기는 purchaseProducts·expandRow와
// 같은 규칙 · productById가 지금 프로젝트의 것도 푼다 · 저장·자동 저장·normalizeProject를 지난다.
import { test, expect, afterEach } from 'vitest';
import purchase from '../src/products/purchaseData.js';
import { PURCHASE_PRODUCTS, KITCHEN_PRODUCTS } from '../src/products/catalogKitchen.js';
import { expandProjectProducts } from '../src/products/projectProducts.js';
import { productById, setProjectProducts } from '../src/products/catalog.js';
import { normalizeProjectProducts } from '../src/state/schemaProducts.js';
import { normalizeProject, createEmptyProject } from '../src/state/schema.js';

afterEach(() => setProjectProducts(null));
const SCHOOL = purchase.school;
// 신상중 purchaseData → 프로젝트 제품 기록(앱이 엑셀에서 만드는 꼴): 카탈로그 밖·덮어쓰기 제품 + 변형
const records = () => [
  ...purchase.products.filter(p => !p.inCatalog || p.override).map(p => ({ id: p.id, kid: p.kid, no: p.no, name: p.name, size: p.size, round: p.round, price: p.price, contract: p.contract, vendor: p.vendor, sub: p.sub, school: SCHOOL })),
  ...purchase.variants.map(v => ({ id: v.id, of: v.of, no: v.no, size: v.size, round: v.round, school: SCHOOL })),
];

test('펼치기는 카탈로그의 구입목록 제품(purchaseProducts · 변형)과 같다 — 신상중 31 + 변형 11', () => {
  const list = expandProjectProducts(records());
  expect(list).toHaveLength(PURCHASE_PRODUCTS.length);
  const global = new Map(PURCHASE_PRODUCTS.map(p => [p.id, p]));
  for (const p of list) expect(p, p.id).toEqual(global.get(p.id));
});

test('3D 모델(asset): 식별번호 제품은 id로 · 식별번호 없는 ss-는 같은 id의 신상중 제품과 이름이 같을 때만(다른 학교의 ss-41에 신상중 모델이 서지 않게)', () => {
  const ss = purchase.products.find(p => !p.kid && PURCHASE_PRODUCTS.find(q => q.id === p.id)?.asset);
  expect(ss).toBeTruthy();
  const mine = { id: ss.id, kid: null, no: ss.no, name: ss.name, size: ss.size, round: false, price: 0, contract: '재사용', vendor: '', sub: ss.sub, school: '다른 학교' };
  expect(expandProjectProducts([mine])[0].asset).toBe(PURCHASE_PRODUCTS.find(q => q.id === ss.id).asset);
  expect(expandProjectProducts([{ ...mine, name: '전혀 다른 기구' }])[0].asset).toBeUndefined();
  const k = KITCHEN_PRODUCTS.find(p => p.asset);
  expect(expandProjectProducts([{ id: 'k-1', of: k.id, no: 5, size: [1, 2, 3], round: false, school: 'x' }].map(v => ({ ...v, id: `${k.id}-n5` })))[0]).toMatchObject({ asset: k.asset, size: [1, 2, 3], hidden: true });
});

test('productById: 카탈로그(학교 구입 제품 빼고) → 지금 프로젝트 → 학교 구입 제품 차례 · 프로젝트를 바꾸면 따라간다', () => {
  const kitchen = KITCHEN_PRODUCTS[0];
  let project = { products: [
    { id: 'ss-41', kid: null, no: 41, name: '다른 학교 살균기', size: [500, 300, 600], round: false, price: 0, contract: '수의', vendor: '', sub: '', school: '다른 학교' },
    { id: 'k-99999999', kid: '99999999', no: 3, name: '새 작업대', size: [1200, 600, 850], round: false, price: 123, contract: 'G2B', vendor: '가', sub: '상업용조리대', school: '다른 학교' },
    { id: `${kitchen.id}-n7`, of: kitchen.id, no: 7, size: [111, 222, 333], round: false, school: '다른 학교' },
  ] };
  expect(productById('ss-41').name).toBe('살균수 제조장치');                       // 잇기 전 = 신상중 제품
  setProjectProducts(() => project.products);
  expect(productById('ss-41')).toMatchObject({ name: '다른 학교 살균기', hidden: true, extra: { school: '다른 학교', purchaseNo: 41 } });
  expect(productById('k-99999999')).toMatchObject({ name: '새 작업대', shape: 'worktable', price: 123, code: 'K-99999999' });
  expect(productById(`${kitchen.id}-n7`)).toMatchObject({ name: kitchen.name, size: [111, 222, 333], hidden: true, extra: { variantOf: kitchen.id, purchaseNo: 7 } });
  expect(productById(kitchen.id)).toBe(KITCHEN_PRODUCTS[0]);
  expect(productById('door-swing-900').id).toBe('door-swing-900');
  project = { products: undefined };
  expect(productById('k-99999999')).toBe(null);
  expect(productById('ss-41').name).toBe('살균수 제조장치');
});

test('normalizeProjectProducts: 꼴이 맞는 기록만 · id 중복은 앞의 것 · 비었으면 undefined · normalizeProject가 지난다', () => {
  const good = records();
  expect(normalizeProjectProducts(good)).toEqual(good);
  expect(normalizeProjectProducts(undefined)).toBeUndefined();
  expect(normalizeProjectProducts([])).toBeUndefined();
  expect(normalizeProjectProducts('x')).toBeUndefined();
  const bad = [
    { ...good[0], id: 'door-swing-900' }, { ...good[0], size: [0, 1, 2] }, { ...good[0], name: '' }, { ...good[0], id: 'k-1', kid: '2' },
    { id: 'k-5-n3', of: 'k-5', no: 4, size: [1, 1, 1], round: false, school: '' }, null, 7, { ...good[0], price: -1 },
  ];
  expect(normalizeProjectProducts([...bad, good[0], good[0]])).toEqual([good[0]]);
  const p = normalizeProject({ ...createEmptyProject(), products: good });
  expect(p.products).toEqual(good);
  expect(normalizeProject(JSON.parse(JSON.stringify(p))).products).toEqual(good);   // 저장·불러오기 왕복
  expect('products' in normalizeProject(createEmptyProject()) && normalizeProject(createEmptyProject()).products !== undefined).toBe(false);
});
