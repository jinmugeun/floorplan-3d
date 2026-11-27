// @vitest-environment jsdom
// 구입목록 엑셀 자동 배치의 화면·배선(2026-11-27): 검토 창의 '구입목록 엑셀(선택)' 칸 → [가져오기]가 읽은 결과를 넘긴다 · 가져온 뒤 한 단계로 적용 ·
// 더보기 "구입목록 엑셀 적용…"(번호 글자 없으면 다시 가져오라는 안내) · 결과 창 · 라이브러리 '배치된 제품'에 프로젝트 제품.
import { test, expect, vi, beforeEach, afterEach } from 'vitest';
import { openDxfDialog } from '../src/ui/dxfDialog.js';
import { wallOnly } from '../src/ui/dxfLayerList.js';
import { createDxfActions } from '../src/app/dxfActions.js';
import { createPurchaseActions } from '../src/app/purchaseActions.js';
import { purchaseReportHtml, reportSections } from '../src/ui/purchaseDialog.js';
import { PURCHASE_READ, PURCHASE_READ_FAILED, PURCHASE_NO_LABELS, PURCHASE_SUMMARY, DXF_PURCHASE_OPT, issueText } from '../src/ui/purchaseMessages.js';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, createItem } from '../src/state/schema.js';
import { addItem } from '../src/state/floorOps.js';
import { createLibraryPanel } from '../src/ui/libraryPanel.js';
import { productById, setProjectProducts } from '../src/products/catalog.js';

class FakeWorker {
  constructor() { this.posted = []; this.terminated = 0; }
  postMessage(msg) { this.posted.push(msg); }
  terminate() { this.terminated++; }
  emit(data) { this.onmessage?.({ data }); }
}
const ROWS = [{ name: 'WAL', role: 'wall', keyRole: 'wall', segs: 10, arcs: 0, circles: 0, texts: 0, dims: 0, inserts: 0, lenM: 1, medianSeg: 900, color: 3, off: false, frozen: false }];
const SUMMARY = { ver: 'AC1032', codepage: 'ANSI_949', encoding: 'utf-8', insunits: 4, unitScale: 1, unitsGuessed: false, layers: ROWS, checked: [...wallOnly(ROWS)], blocks: 1, blocksUsed: 1, entities: 1,
  segs: 10, arcs: 0, texts: 0, others: [], skipped: [], title: '도면', size: [1000, 1000], manySheets: false, ms: {} };
const EXTRACTED = { type: 'extracted', project: { version: 1, name: '도면', background: null, floors: [{ id: 'f1', walls: [{ a: [0, 0], b: [1000, 0], thickness: 200 }], rooms: [], items: [] }], meta: { purchaseLabels: { floor: 'f1', labels: [{ no: 1, p: [0, 0] }] } } },
  stats: { walls: 1, rooms: 0, areaM2: 0, openEnds: [], thickness: [], unmatchedNames: [], items: 0, size: [1000, 0], guessed: false, guessedLayers: [], hist: [], ms: {} }, trace: null };
const fileOf = name => ({ name, arrayBuffer: async () => new ArrayBuffer(8) });
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const PARSED = { rows: [{ no: 1 }, { no: 2 }], issues: [{ code: 'size', no: '2', name: '자동워터릴', spec: '스텐15m' }], school: '학교', sheet: '전체', fileName: 'p.xlsx' };

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; setProjectProducts(null); });

function openWith(opts) {
  const w = new FakeWorker();
  openDxfDialog({ workerFactory: () => w, ...opts });
  const root = document.getElementById('dxfDialog');
  root.querySelector('[name="preview"]').getContext = () => new Proxy({}, { get: () => () => {} });
  return { w, root, q: n => root.querySelector(`[name="${n}"]`) };
}
const choose = (input, file) => { Object.defineProperty(input, 'files', { value: [file], configurable: true }); input.dispatchEvent(new Event('change')); };

test('검토 창: 구입목록 엑셀 칸 — 고르면 곧바로 읽어 행·경고를 적고 [가져오기]가 읽은 결과를 onImported로 넘긴다', async () => {
  const onImported = vi.fn(async () => true), readPurchase = vi.fn(async () => PARSED);
  const { w, root, q } = openWith({ file: fileOf('a.dxf'), onImported, readPurchase });
  expect(root.textContent).toContain(DXF_PURCHASE_OPT);
  expect(q('purchase').accept).toContain('.xlsx');
  choose(q('purchase'), fileOf('구입목록.xlsx'));
  await flush();
  expect(readPurchase).toHaveBeenCalledWith(expect.objectContaining({ name: '구입목록.xlsx' }));
  expect(q('purchaseInfo').hidden).toBe(false);
  expect(q('purchaseInfo').textContent).toBe(PURCHASE_READ(PARSED));
  w.emit({ type: 'parsed', summary: SUMMARY }); await flush();
  w.emit(EXTRACTED); await flush();
  q('import').click(); await flush();
  expect(onImported).toHaveBeenCalledTimes(1);
  expect(onImported.mock.calls[0][0].purchase).toBe(PARSED);
  expect(document.getElementById('dxfDialog')).toBe(null);
});

test('검토 창: 엑셀을 못 읽으면 칸 아래에 이유를 적고 엑셀 없이 가져온다(purchase null) · 고르지 않아도 null', async () => {
  const onImported = vi.fn(async () => true);
  const { w, q } = openWith({ file: fileOf('a.dxf'), onImported, readPurchase: async () => { throw Object.assign(new Error('x'), { code: 'no-table' }); } });
  choose(q('purchase'), fileOf('엉뚱한.xlsx'));
  await flush();
  expect(q('purchaseInfo').textContent).toBe(PURCHASE_READ_FAILED({ code: 'no-table' }));
  expect(q('purchaseInfo').classList.contains('warn')).toBe(true);
  w.emit({ type: 'parsed', summary: SUMMARY }); await flush(); w.emit(EXTRACTED); await flush();
  q('import').click(); await flush();
  expect(onImported.mock.calls[0][0].purchase).toBe(null);
});

test('가져오기 배선: 엑셀을 함께 골랐으면 교체(swap) 뒤에 따로 적용한다 — 가져온 도면이 먼저 스토어에 있다', async () => {
  const store = createStore(createEmptyProject()), seen = [];
  const applyPurchase = vi.fn(async p => { seen.push(store.get().name); return p; });
  let w;
  const dxf = createDxfActions({ store, ui: createUiState(), view: { fit: vi.fn() }, applyPurchase,
    openDialog: o => openDxfDialog({ ...o, workerFactory: () => (w = new FakeWorker()), readPurchase: async () => PARSED }) });
  dxf.open(fileOf('a.dxf'));
  const root = document.getElementById('dxfDialog');
  root.querySelector('[name="preview"]').getContext = () => new Proxy({}, { get: () => () => {} });
  choose(root.querySelector('[name="purchase"]'), fileOf('p.xlsx'));
  await flush(); w.emit({ type: 'parsed', summary: SUMMARY }); await flush(); w.emit(EXTRACTED); await flush();
  root.querySelector('[name="import"]').click(); await flush();
  expect(applyPurchase).toHaveBeenCalledWith(PARSED);
  expect(seen).toEqual(['도면']);
});

test('구입목록 적용(더보기): 번호 글자가 없으면 파일을 고르기 전에 "도면을 다시 가져와야" 안내 · 있으면 읽고 한 단계로 적용 · 결과 창', async () => {
  const notice = vi.fn(), pick = vi.fn(async () => fileOf('p.xlsx')), report = vi.fn(), toast = vi.fn();
  const summary = { pairs: 3 };
  const store = createStore(createEmptyProject());
  const a = createPurchaseActions({ store, toast, notice, pick, report, read: async () => PARSED, load: async () => (d, parsed) => { d.name = `적용 ${parsed.rows.length}`; return summary; } });
  expect(await a.chooseAndApply()).toBe(null);
  expect(notice).toHaveBeenCalledWith(PURCHASE_NO_LABELS);
  expect(pick).not.toHaveBeenCalled();
  expect(PURCHASE_NO_LABELS).toMatch(/다시 가져와/);
  store.swap({ ...createEmptyProject(), meta: { purchaseLabels: { floor: 'x', labels: [{ no: 1, p: [0, 0] }] } } });
  expect(await a.chooseAndApply()).toBe(summary);
  expect(store.get().name).toBe('적용 2');
  expect(report).toHaveBeenCalledWith(summary);
  expect(toast).toHaveBeenCalled();
  expect(store.undo()).toBe(true);                               // 되돌리기 한 단계
  expect(store.canUndo()).toBe(false);
  // 읽기 실패는 알림만(스토어 그대로)
  const b = createPurchaseActions({ store, toast, notice, pick, report, read: async () => { throw new Error('bad'); } });
  const before = store.get();
  expect(await b.chooseAndApply()).toBe(null);
  expect(store.get()).toBe(before);
});

test('결과 창: 요약 한 줄 + 갈래(번호 고침 · 늘림 · 버린 짝 · 못 찾은 번호 · 경고) · 빈 갈래는 없다', () => {
  const s = { rows: 101, pairs: 145, weak: 9, lost: [{ no: 11, p: [0, 0] }, { no: 90, p: [1, 1] }, { no: 90, p: [2, 2] }], noRow: [61], counts: [],
    relabeled: [{ itemId: 'a', name: '다단식선반', from: 43, to: 44 }, { itemId: 'b', name: '다단식선반', from: 43, to: 44 }], dropped: [], extended: [{ no: 72, n: 6 }],
    issues: [{ code: 'sizeFilled', no: '41', name: '살균수 제조장치', spec: '20L/min', size: [450, 255, 600] }], names: { 44: '다단식 선반', 72: '식탁(4인용)' }, dwgNames: { 11: '보조배식대', 90: '의자(작업자용)' } };
  expect(PURCHASE_SUMMARY(s)).toBe('구입목록 101행 · 짝 145대 · 약한 짝 9 · 못 찾은 번호 3 · 경고 1');
  const sec = Object.fromEntries(reportSections(s));
  expect(Object.keys(sec)).toEqual(['relabeled', 'extended', 'lost', 'noRow', 'issues']);
  expect(sec.relabeled).toEqual(['43 → 44 다단식 선반 × 2']);
  expect(sec.lost).toEqual(['11 보조배식대', '90 의자(작업자용) × 2']);
  expect(sec.issues).toEqual([issueText(s.issues[0])]);
  expect(issueText(s.issues[0])).toBe('41번 살균수 제조장치: 규격에 크기가 없어(20L/min) 카탈로그 크기 450×255×600를 썼습니다');
  const el = document.createElement('div'); el.innerHTML = purchaseReportHtml(s);
  expect(el.querySelector('[name="summary"]').textContent).toBe(PURCHASE_SUMMARY(s));
  expect(el.querySelectorAll('section')).toHaveLength(5);
});

test('라이브러리 배치된 제품: 구입목록 엑셀에서 만든 프로젝트 제품도 타일로 나온다(카탈로그 목록 밖)', () => {
  const store = createStore({ ...createEmptyProject(), products: [{ id: 'k-99999991', kid: '99999991', no: 3, name: '전기 교반기', size: [1500, 1120, 1360], round: false, price: 3000, contract: 'G2B', vendor: '가', sub: '상업용믹서기', school: '학교' }] });
  setProjectProducts(() => store.get().products);
  addItem(store, createItem(productById('k-99999991'), { pos: [0, 0] }));
  const el = document.createElement('div'); document.body.appendChild(el);
  const picked = [];
  createLibraryPanel(el, { store, ui: createUiState(), onPick: p => picked.push(p.id) });
  el.querySelector('[data-tab="placed"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const tile = el.querySelector('.tile[data-id="k-99999991"]');
  expect(tile?.textContent).toContain('전기 교반기');
  tile.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(picked).toEqual(['k-99999991']);
});
