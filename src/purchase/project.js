// 구입목록 엑셀 → 지금 프로젝트(2026-11-27 · "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). 순수 — 스토어 한 단계(dispatch · 되돌리기 한 번)는 app/purchaseActions.js.
//  1. 행 → 제품 묶음(rows.js groupPurchase — 카탈로그 = 엑셀 카탈로그 KITCHEN_PRODUCTS): 식별번호가 카탈로그에 있으면 그 제품(k-<식별번호>), 없으면 행으로
//     만든 프로젝트 제품 · 행 규격이 제품 크기와 다르면 변형 → 기록을 project.products에 넣는다(같은 id는 새 것 — 펼치기는 products/projectProducts.js).
//  2. 가져오기 때 남긴 구입 번호 글자(meta.purchaseLabels — DXF 워커 · labels.js) → 짝(refine.js matchPurchase — matchLabels + 다듬기 세 규칙).
//  3. 짝 적용(apply.js applyPairs — 제품 교체 · dxfProduct 떼기(견적 대상) · 크기 = 그 행 엑셀 규격 · 회전 · 벽 등지기 · 밀기). 짝 밖 기구는 건드리지 않는다.
// 번호 글자가 없으면(DXF로 가져오지 않았거나 이 기능 전에 가져온 프로젝트) 아무것도 바꾸지 않고 { error: 'no-labels' } — 도면을 다시 가져와야 한다.
import { KITCHEN_PRODUCTS } from '../products/catalogKitchen.js';
import { expandProjectProducts } from '../products/projectProducts.js';
import { productById } from '../products/catalog.js';
import { pruneEquipRefs } from '../state/floorInternal.js';
import { groupPurchase } from './rows.js';
import { matchPurchase } from './refine.js';
import { applyPairs } from './apply.js';
import { storedLabels } from './labels.js';

const KITCHEN = new Map(KITCHEN_PRODUCTS.map(p => [p.id, p]));
const catalogOf = kid => { const p = KITCHEN.get(`k-${kid}`); return p ? { name: p.name, size: p.size, shape: p.shape } : null; };

// 구입목록 행 → { records: 프로젝트 제품 기록, rows: 짝짓기 행(각 행 + 제품 id), issues }. 카탈로그와의 차이(groupPurchase diffs)는 알리지 않는다 —
// 식별번호가 카탈로그에 있으면 카탈로그 제품을 쓴다(신상중 차이 30 가운데 형상 차이 7은 이름 규칙 탓이 6 · 정말 다른 제품 1(25255110)은 엑셀 카탈로그에서
// 이미 빠져 행으로 만든다).
export function purchaseRecords(rows, school) {
  const issues = [], g = groupPurchase(rows, { catalogOf, onIssue: i => issues.push(i) });
  const records = [
    ...g.products.filter(p => !p.inCatalog).map(p => ({ id: p.id, kid: p.kid, no: p.no, name: p.name, size: p.size, round: p.round, price: p.price, contract: p.contract, vendor: p.vendor, sub: p.sub, school })),
    ...g.variants.map(v => ({ id: v.id, of: v.of, no: v.no, size: v.size, round: v.round, school })),
  ];
  return { records, rows: g.rows, issues };
}

// project = 고칠 프로젝트(스토어 dispatch의 사본) · parsed = excel.js readPurchaseExcel 결과 { rows, issues, school, sheet, fileName }.
// 돌려줌(확인 창 · 알림): { matched(짝 목록), rows, pairs, weak, lost, noRow, counts, relabeled, dropped, extended, issues, changed, fitted, nudged, products } | { error }.
export function applyPurchase(project, parsed) {
  const lab = storedLabels(project.meta);
  if (!lab) return { error: 'no-labels' };
  const floor = project.floors.find(f => f.id === lab.floor) ?? project.floors[project.activeFloor ?? 0];
  const { records, rows, issues } = purchaseRecords(parsed.rows, parsed.school);
  const ids = new Set(records.map(r => r.id));
  const list = [...(project.products ?? []).filter(r => !ids.has(r.id)), ...records];
  if (list.length) project.products = list;
  const local = new Map(expandProjectProducts(list).map(p => [p.id, p]));
  const byId = id => local.get(id) ?? productById(id);
  const m = matchPurchase(lab.labels, floor.items, rows, id => byId(id)?.shape);
  const byItem = new Map(floor.items.map(i => [i.id, i]));
  const todo = m.pairs.map(pr => [pr, byItem.get(pr.itemId)]).filter(([, it]) => it);
  const r = applyPairs(floor.items, floor.walls ?? [], todo, { byId, rows, extra: false });
  pruneEquipRefs(floor);                     // 설비가 아니게 된 기구의 덕트·후드 참조(itemOps.replaceProduct와 같은 정리)
  project.meta = { ...project.meta, purchase: { file: parsed.fileName ?? '', school: parsed.school ?? '', sheet: parsed.sheet ?? '', rows: parsed.rows.length, pairs: m.pairs.length } };
  return {
    matched: m.pairs, rows: parsed.rows.length, pairs: m.pairs.length, weak: m.pairs.filter(p => p.weak).length, lost: m.lost, noRow: m.noRow, counts: m.counts,
    relabeled: m.relabeled, dropped: m.dropped, extended: m.extended, issues: [...(parsed.issues ?? []), ...issues],
    changed: r.changed, fitted: r.fitted, nudged: r.nudged, products: records.length, names: Object.fromEntries(rows.map(x => [x.no, x.name])), dwgNames: Object.fromEntries(rows.filter(x => x.dwg).map(x => [x.dwg, x.name])),
  };
}
