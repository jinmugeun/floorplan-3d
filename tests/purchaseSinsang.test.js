// 회귀(2026-11-27 · 구입목록 엑셀 자동 배치): 신상중 원 DXF(첫 줄 깨짐 — 메모리에서만 고친다)를 앱과 같은 파이프라인으로 가져오고 신상중 구입목록 엑셀을 앱 경로로
// 적용하면 커밋된 짝 표(tools/products/sinsang-map.json — 사람이 고친 145쌍)와 같은 짝이 나오고, 짝지은 기구의 크기는 모두 그 엑셀 행 규격이다.
// 실파일(../dxf · ../신상중)이 없으면 건너뛴다. 자리는 템플릿(src/samples/sinsang.json — 같은 짝 + 손 자료 drawn 7대)과 맞대어 다른 것을 적는다.
import { test, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { corpus, runDrawing, loadRoles, fileOf, explodeRaw, APP } from '../tools/dxf-corpus/lib.mjs';
import { repairHead } from '../tools/products/sinsang-background.mjs';
import { readPurchaseExcel } from '../src/purchase/excel.js';
import { applyPurchase } from '../src/purchase/project.js';
import { purchaseLabels } from '../src/purchase/labels.js';
import { isDrawnItem } from '../src/io/estimate.js';
import purchase from '../src/products/purchaseData.js';

const XLSX_PATH = fileURLToPath(new URL('../../신상중/02.기구구입목록_경산 신상중(261021).xlsx', import.meta.url));
const entry = corpus().find(d => d.id === 'sinsang-A'), DXF = entry && fileOf(entry);
const have = !!DXF && existsSync(XLSX_PATH);
const json = rel => JSON.parse(readFileSync(resolve(APP, rel), 'utf8'));

async function run({ roles = true } = {}) {
  const raw = repairHead(readFileSync(DXF));
  const r = await runDrawing(entry, { roles: roles ? await loadRoles(resolve(APP, 'tools/dxf-corpus/roles'), 'sinsang-A') : null, dividers: false, equipment: true, raw });
  const buf = readFileSync(XLSX_PATH);
  const parsed = await readPurchaseExcel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), { fileName: XLSX_PATH.split(/[\\/]/).pop() });
  const project = structuredClone(r.project), before = structuredClone(r.project);
  return { r, raw, parsed, project, before, summary: applyPurchase(project, parsed) };
}
// 커밋된 짝(템플릿 아이템 id · 짝 지을 때의 자리·이름) → 가져온 아이템 id(자리·이름이 같은 것)
const keyOf = (pos, name) => `${pos[0]},${pos[1]}|${name}`;

test.skipIf(!have)('신상중 DXF + 구입목록 엑셀 → 커밋된 짝 145(아이템 → 구입목록 번호 · 제품) 그대로 · 짝지은 기구 크기 = 엑셀 행 규격 · 견적 대상', async () => {
  const { r, raw, parsed, project, before, summary } = await run();
  // 워커가 남긴 번호 글자 = 도구(--map)가 원 DXF에서 뽑은 글자(131개)
  const offline = purchaseLabels((await explodeRaw(raw)).texts, r.toApp, r.near);
  expect(offline).toHaveLength(json('tools/products/sinsang-map.json').labels);
  expect(r.project.meta.purchaseLabels).toEqual({ floor: r.project.floors[0].id, labels: offline });
  expect(parsed.rows).toHaveLength(purchase.rows.length);
  const map = json('tools/products/sinsang-map.json'), items = project.floors[0].items;
  const byKey = new Map(before.floors[0].items.map(i => [keyOf(i.pos, i.name), i.id]));
  const want = new Map(map.pairs.map(p => [byKey.get(keyOf(p.pos, p.name)), p]));
  expect(want.size).toBe(145);
  expect([...want.keys()].every(Boolean)).toBe(true);
  const got = new Map(summary.matched.map(p => [p.itemId, p]));
  expect(summary.pairs).toBe(145);
  expect([...got].map(([id, p]) => [id, p.no]).sort()).toEqual([...want].map(([id, p]) => [id, p.no]).sort());
  expect(summary.relabeled.map(x => [x.from, x.to])).toEqual([[43, 44], [43, 44]]);
  expect(summary.extended).toEqual([{ no: 72, n: 6 }, { no: 73, n: 27 }]);
  expect(summary.dropped.map(d => d.no)).toEqual([50, 75, 76, 76, 76, 76, 76, 77, 83, 84]);
  const rowSize = new Map(purchase.rows.map(x => [x.no, x.size]));
  const byId = new Map(items.map(i => [i.id, i]));
  for (const [id, p] of want) {
    const it = byId.get(id);
    expect(it.productId, `${p.no} ${p.name}`).toBe(p.productId);
    expect(isDrawnItem(it), id).toBe(false);
    if (it.attach !== 'ceiling') expect(it.size, `${p.no} ${it.name}`).toEqual(rowSize.get(p.no));
  }
  // 짝 밖 기구는 그대로(엑셀이 짝짓지 않은 기구는 건드리지 않는다 — 민 것도 짝지은 기구뿐)
  const old = new Map(before.floors[0].items.map(i => [i.id, i]));
  for (const it of items) if (!want.has(it.id)) expect(it, it.id).toEqual(old.get(it.id));
  expect(summary.issues.map(i => [i.code, i.no])).toEqual([['sizeFilled', '41'], ['sizeFilled', '74']]);
}, 60000);

// 템플릿은 두 번 적용됐다(11-09 제품 크기 · 섬 기구는 회전 값이 0에 가까운 쪽 → 11-27 엑셀 규격 · 앞이 트인 쪽 규칙 moreOpen은 그때 새로 돌린 취반기 둘에만 쓰였다).
// 앱은 원 가져오기에 한 번 적용하므로 돌려 그린 섬 기구는 지금 규칙(앞이 트인 쪽)으로 선다 — 자리·크기는 같고 정면만 180° 다르다(아래 목록 · 20 세정대는
// 규격이 정사각형이라 돌리지 않아 90°). 손 자료 drawn 7대는 도면 몸체 대신 그림 바깥 크기에서 시작해 자리가 조금 다르다(≤ 300 mm).
test.skipIf(!have)('자리·회전: 템플릿과 맞대기 — 자리는 drawn 7대 말고 같다 · 다른 회전은 정해진 섬 기구뿐 · 역할표 없는 가져오기(앱 검토 창)도 짝이 같다', async () => {
  const { summary, project, before } = await run();
  const map = json('tools/products/sinsang-map.json'), tpl = new Map(json('src/samples/sinsang.json').floors[0].items.map(i => [i.id, i]));
  const byKey = new Map(before.floors[0].items.map(i => [keyOf(i.pos, i.name), i.id])), byId = new Map(project.floors[0].items.map(i => [i.id, i]));
  const diffs = [];
  for (const p of map.pairs) {
    const a = byId.get(byKey.get(keyOf(p.pos, p.name))), t = tpl.get(p.itemId);
    const d = Math.hypot(a.pos[0] - t.pos[0], a.pos[1] - t.pos[1]);
    if (d > 0 || a.rot !== t.rot || a.size.join() !== t.size.join()) diffs.push({ no: p.no, name: p.name, drawn: !!p.drawn, d: Math.round(d), app: [a.pos, a.rot], tpl: [t.pos, t.rot] });
  }
  console.log(`템플릿과 자리·회전이 다른 짝 ${diffs.length}:\n${diffs.map(x => `  ${x.no} ${x.name}${x.drawn ? ' (손 자료 drawn)' : ''}: ${x.d} mm · 앱 ${JSON.stringify(x.app)} · 템플릿 ${JSON.stringify(x.tpl)}`).join('\n')}`);
  const plainDiffs = diffs.filter(x => !x.drawn);
  expect(plainDiffs.filter(x => x.d > 0)).toEqual([]);                                   // 자리는 같다 — 다른 것은 회전뿐
  expect(plainDiffs.map(x => x.no)).toEqual([6, 9, 14, 20, 30, 55, 58, 72, 73, 73, 73, 73, 73, 73]);
  expect(plainDiffs.filter(x => x.no !== 20).every(x => Math.abs(((x.app[1] - x.tpl[1]) % 360 + 360) % 360 - 180) < 1e-6)).toBe(true);
  expect(diffs.filter(x => x.drawn).map(x => x.no)).toEqual([10, 13, 68, 70, 86, 86, 86]);
  expect(diffs.filter(x => x.drawn).every(x => x.d <= 300)).toBe(true);
  expect(summary.nudged).toBeGreaterThanOrEqual(0);
  const plain = await run({ roles: false });
  expect(plain.summary.matched.map(p => [plain.before.floors[0].items.find(i => i.id === p.itemId).name, p.no]).sort())
    .toEqual(summary.matched.map(p => [before.floors[0].items.find(i => i.id === p.itemId).name, p.no]).sort());
}, 60000);
