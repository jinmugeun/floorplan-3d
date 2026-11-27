// 구입목록 행 · 묶음의 앱 공용 구현(2026-11-27 · 구입목록 엑셀 자동 배치): 도구(purchase-lib.mjs)는 문제에서 던지고, 앱은 경고로 모아 그 행을 빼거나 기타로 만든다.
import { test, expect } from 'vitest';
import { purchaseRows, groupPurchase, subOf, diffOf, NAME_SUB, CONTRACTS, FREE_CONTRACTS } from '../src/purchase/rows.js';

const COL = { no: 0, dwg: 1, name: 2, spec: 3, qty: 4, price: 5, contract: 6, kid: 7, kind: 8, vendor: 9, loc: 10 };
const row = o => { const r = Array(11).fill(''); for (const [k, i] of Object.entries(COL)) if (o[k] !== undefined) r[i] = o[k]; return r; };
const collect = () => { const list = []; return { list, onIssue: i => list.push(i) }; };

test('purchaseRows(앱): 규격에 크기가 없는 행은 빼고 알린다 · 모르는 계약은 단가 그대로 남기고 알린다 · 미구입은 빼고 알린다 · 숫자 아닌 식별번호는 식별번호 없이', () => {
  const { list, onIssue } = collect();
  const rows = purchaseRows([
    row({ no: 1, dwg: 1, name: '전기 인덕션 취반기', spec: '150인용 \n(572×800×1500)', qty: 2, price: 7000000, contract: 'S2B', kid: 202606158754353, kind: '기구' }),
    row({ no: 2, dwg: 2, name: '자동워터릴', spec: '스텐15m', qty: 1, price: 440000, contract: 'S2B', kid: 202303206019265, kind: '기구' }),
    row({ no: 3, dwg: 3, name: '전기 부침기', spec: '1200×750×850', qty: 1, price: 900000, contract: '수의계약(입찰)', kid: 24819816, kind: '기구' }),
    row({ no: 4, dwg: 4, name: '배기후드', spec: '1500×1300×600', contract: '미구입', kind: '기구' }),
    row({ no: 5, dwg: 5, name: '고정식 작업대', spec: '900×600×850', price: 1000, contract: 'G2B', kid: 'A-12', kind: '기구' }),
  ], { col: COL, onIssue });
  expect(rows.map(r => [r.no, r.kid, r.size, r.price, r.contract])).toEqual([
    [1, '202606158754353', [572, 800, 1500], 7000000, 'S2B'], [3, '24819816', [1200, 750, 850], 900000, '수의계약(입찰)'], [5, '', [900, 600, 850], 1000, 'G2B']]);
  expect(list.map(i => [i.code, i.no])).toEqual([['size', '2'], ['contract', '3'], ['unbought', '4'], ['kid', '5']]);
  expect(list[0]).toMatchObject({ name: '자동워터릴', spec: '스텐15m', kid: '202303206019265' });
});

test('purchaseRows: 크기 채우기(fill)는 식별번호 · no:<번호> 열쇠 · 종류 칸이 없으면(anyKind) 이름·규격이 있는 행을 모두 기구로', () => {
  const fill = { 'no:41': { size: [450, 255, 600] } };
  expect(purchaseRows([row({ no: 41, dwg: 41, name: '살균수 제조장치', spec: '20L/min', contract: '재사용' })], { col: COL, fill })[0].size).toEqual([450, 255, 600]);
  const { list, onIssue } = collect();
  const noKind = { ...COL, kind: null };
  const rows = purchaseRows([row({ no: 1, name: '고정식 작업대', spec: '1200×750×850', contract: 'G2B', kind: '가구가 아닌 글자' }), row({ name: '조리실', spec: '' }), row({ no: 2, name: '', spec: '10×10×10' })],
    { col: noKind, anyKind: true, onIssue });
  expect(rows.map(r => r.name)).toEqual(['고정식 작업대']);
  expect(list).toEqual([]);
});

test('subOf(앱): 모르는 이름은 알리고 \'\'(기타) · 아는 이름은 세부품명', () => {
  const { list, onIssue } = collect();
  expect(subOf('무엇인지 모름', onIssue)).toBe('');
  expect(subOf('멀티 손세정대', onIssue)).toBe('세면기');
  expect(list).toEqual([{ code: 'sub', name: '무엇인지 모름' }]);
  expect(NAME_SUB.length).toBeGreaterThan(20);
  expect(CONTRACTS).toEqual(['S2B', 'G2B', ...FREE_CONTRACTS]);
});

test('groupPurchase(앱): 카탈로그 조회는 함수(catalogOf) — 카탈로그 제품은 참조만 · 행 규격이 다르면 변형 · 카탈로그 밖은 행 값 · 모르는 이름은 기타 세부품명', () => {
  const cat = { 23907340: { name: '세정대 1조', size: [900, 750, 850], shape: 'sink' } };
  const base = { round: false, contract: 'G2B', vendor: '에이치케이', loc: '' };
  const { list, onIssue } = collect();
  const g = groupPurchase([
    { ...base, no: 18, dwg: 18, name: '1조 세정대 (STS 배수구)', size: [900, 750, 850], qty: 1, price: 610000, kid: '23907340' },
    { ...base, no: 20, dwg: 20, name: '1조 세정대 (STS 배수구)', size: [750, 750, 850], qty: 2, price: 610000, kid: '23907340' },
    { ...base, no: 30, dwg: 30, name: '알 수 없는 기계', size: [500, 500, 500], qty: 1, price: 5, kid: '' },
  ], { catalogOf: kid => cat[kid] ?? null, onIssue });
  expect(g.rows.map(r => r.id)).toEqual(['k-23907340', 'k-23907340-n20', 'ss-30']);
  expect(g.products.find(p => p.id === 'k-23907340')).toEqual({ id: 'k-23907340', kid: '23907340', no: 18, nos: [18], name: '1조 세정대 (STS 배수구)', qty: 1, inCatalog: true, override: false });
  expect(g.products.find(p => p.id === 'ss-30')).toMatchObject({ sub: '', size: [500, 500, 500], price: 5, inCatalog: false });
  expect(g.variants).toEqual([{ id: 'k-23907340-n20', of: 'k-23907340', no: 20, nos: [20], qty: 2, size: [750, 750, 850], round: false }]);
  expect(list).toEqual([{ code: 'sub', name: '알 수 없는 기계', no: 30 }]);
});

test('diffOf: 이름(띄어쓰기·괄호 무시) · 크기 · 형상(이름 규칙이 카탈로그 형상과 다를 때)', () => {
  const r = { name: '고정식 작업대', size: [1500, 750, 850] };
  expect(diffOf(r, { name: '고정식작업대', size: [1500, 750, 850], shape: 'worktable' })).toEqual([]);
  expect(diffOf(r, { name: '다단식 선반', size: [900, 500, 1900], shape: 'rack' })).toEqual(['이름', '크기 1500×750×850 ↔ 900×500×1900', '형상 worktable ↔ rack']);
});
