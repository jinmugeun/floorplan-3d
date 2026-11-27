// 짝 다듬기(2026-11-27 · 앱 안 구입목록 자동 배치): matchLabels 결과에 세 규칙 — 신상중 짝 표의 손 고침(2026-11-06 컨트롤러 검토)을 규칙으로 옮긴 것.
import { test, expect } from 'vitest';
import { matchPurchase, refinePairs, RELABEL_GAP, DROP_SCORE } from '../src/purchase/refine.js';
import { matchLabels, WEAK } from '../src/purchase/match.js';

const item = (id, productId, pos, size, extra = {}) => ({ id, kind: 'product', productId, name: id, code: 'X', pos, size, rot: 0, attach: 'floor', color: '#cfd4da', ...extra });
const shapes = { 'k-rack': 'rack', 'k-work': 'worktable', 'k-sink': 'sink', 'k-mat': 'panel', 'k-table': 'table', 'k-table2': 'table' };
const shapeOf = id => shapes[id];

test('① 번호 고치기: 약한 짝의 기구가 도면에 번호가 없는 행에 형상·이름 낱말·크기로 맞으면 그 행으로(수량까지) — 신상중 43 → 44 축소판', () => {
  const rows = [
    { no: 43, dwg: 43, name: '이동식 작업대', size: [1200, 600, 850], qty: 1, id: 'k-work' },
    { no: 44, dwg: 44, name: '다단식 선반', size: [900, 600, 1900], qty: 2, id: 'k-rack' },
  ];
  const items = [item('r1', 'k-rack', [0, 0], [600, 900, 1800], { name: '다단식선반 900-600' }), item('r2', 'k-rack', [2000, 0], [600, 900, 1800], { name: '다단식선반 900-600' })];
  const labels = [{ no: 43, p: [0, 0] }, { no: 43, p: [2000, 300] }];
  const raw = matchLabels(labels, items, rows, shapeOf);
  expect(raw.pairs.map(p => [p.itemId, p.no, p.weak])).toEqual([['r1', 43, true], ['r2', 43, true]]);
  const m = matchPurchase(labels, items, rows, shapeOf);
  expect(m.pairs.map(p => [p.itemId, p.no, p.productId, p.weak, p.relabeled])).toEqual([['r1', 44, 'k-rack', false, 43], ['r2', 44, 'k-rack', false, 43]]);
  expect(m.relabeled).toHaveLength(2);
  expect(m.counts).toEqual([{ no: 43, name: '이동식 작업대', qty: 1, got: 0 }]);
  // 번호 글자가 있는 행으로는 고치지 않는다 · 수량(1)이 차면 나머지는 그대로(그다음 버리기 규칙이 본다)
  expect(matchPurchase([...labels, { no: 44, p: [90000, 0] }], items, rows, shapeOf).relabeled).toEqual([]);
  const one = rows.map(r => (r.no === 44 ? { ...r, qty: 1 } : r)), m1 = matchPurchase(labels, items, one, shapeOf);
  expect(m1.pairs.map(p => [p.itemId, p.no])).toEqual([['r1', 44]]);
  expect(m1.dropped.map(d => [d.itemId, d.no])).toEqual([['r2', 43]]);            // 남은 43 짝(2.84)은 ② 버리기가 뺀다
  // 크기가 RELABEL_GAP 넘게 다르면 고치지 않는다(신상중 50 이동식작업대 1200 ↔ 102 고정식 작업대 750 — Σ|ln| 0.47)
  expect(RELABEL_GAP).toBeGreaterThan(0.054);
  expect(RELABEL_GAP).toBeLessThan(0.47);
  const far = rows.map(r => (r.no === 44 ? { ...r, size: [1500, 600, 1900] } : r));
  expect(matchPurchase(labels, items, far, shapeOf).relabeled).toEqual([]);
});

test('② 버리기: 점수가 DROP_SCORE를 넘는 짝은 버리고 그 번호는 못 찾은 번호로 · 그 아래 약한 짝은 남긴다', () => {
  const rows = [{ no: 76, dwg: 76, name: '발판소독기', size: [900, 530, 30], qty: 1, id: 'k-mat' }, { no: 18, dwg: 18, name: '1조 세정대', size: [900, 750, 850], qty: 1, id: 'k-sink' }];
  const items = [item('sink', 'k-sink', [0, 0], [500, 370, 850], { name: '손세정대 500-370' }), item('w', 'k-work', [5000, 0], [900, 750, 850])];
  const labels = [{ no: 76, p: [0, 500] }, { no: 18, p: [5000, 0] }];
  const m = matchPurchase(labels, items, rows, shapeOf);
  expect(m.pairs.map(p => [p.itemId, p.no, p.weak])).toEqual([['w', 18, false]]);
  expect(m.dropped).toEqual([expect.objectContaining({ no: 76, itemId: 'sink', at: [0, 500] })]);
  expect(m.dropped[0].score).toBeGreaterThan(DROP_SCORE);
  expect(m.lost).toEqual([{ no: 76, p: [0, 500] }]);
  expect(DROP_SCORE).toBeGreaterThan(2.296);                           // 신상중에서 남긴 가장 약한 짝(3 교반기 ↔ 회전국솥)
  expect(DROP_SCORE).toBeLessThan(2.71);                               // 버린 가장 강한 짝(50 다단식 선반 ↔ 이동식작업대)
  expect(DROP_SCORE).toBeGreaterThan(WEAK);
});

test('③ 수량 늘리기: 짝이 수량보다 적은 행은 짝지은 기구와 같은 블록·이름·크기인 남은 기구를 가까운 차례로 수량까지 더한다(식탁 무리)', () => {
  const rows = [{ no: 72, dwg: 72, name: '식탁(4인용)', size: [1200, 750, 730], qty: 3, id: 'k-table' }];
  const t = (id, x, extra = {}) => item(id, 'k-table', [x, 0], [1200, 750, 730], { name: '식탁4인', dxfBlock: '식탁4인', ...extra });
  const items = [t('a', 0), t('b', 9000), t('c', 3000), t('d', 6000), t('other', 1500, { dxfBlock: '식탁6인' }), t('big', 2000, { size: [1800, 750, 730] }),
    t('door', 2500, { kind: 'door' })];
  const m = matchPurchase([{ no: 72, p: [0, 0] }], items, rows, shapeOf);
  expect(m.pairs.map(p => [p.itemId, p.no])).toEqual([['a', 72], ['c', 72], ['d', 72]]);
  expect(m.pairs.filter(p => p.extended).map(p => p.itemId)).toEqual(['c', 'd']);
  expect(m.extended).toEqual([{ no: 72, n: 2 }]);
  expect(m.counts).toEqual([]);
  // 짝이 하나도 없는 행은 늘리지 않는다(같은 블록이라도 그 번호의 기구인지 모른다)
  expect(matchPurchase([], items, rows, shapeOf).pairs).toEqual([]);
});

test('refinePairs는 입력을 고치지 않는다(matchLabels 결과 그대로 둔다)', () => {
  const rows = [{ no: 1, dwg: 1, name: '고정식 작업대', size: [900, 600, 850], qty: 1, id: 'k-work' }];
  const items = [item('w', 'k-work', [0, 0], [900, 600, 850])];
  const labels = [{ no: 1, p: [0, 0] }];
  const raw = matchLabels(labels, items, rows, shapeOf), before = JSON.stringify(raw);
  const m = refinePairs(raw, { labels, items, rows, shapeOf });
  expect(JSON.stringify(raw)).toBe(before);
  expect(m.pairs).toEqual(raw.pairs);
});
