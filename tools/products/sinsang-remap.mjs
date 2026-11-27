// 신상중 템플릿 기구 ↔ 구입목록 짝(2026-11-06 · 계획 20 Task 8 · 명세 D9·D10). 템플릿(src/samples/sinsang.json)은 DXF 가져오기 결과라 기구가
// "크기·이름이 비슷한 엑셀 제품"이다 — 실제 구입 제품(구입목록 · purchaseData.js)으로 바꾼다. 도면의 구입 번호 글자(레이어 급식-기구구입 · 급식-재사용)가
// 구입목록 '도면번호'와 같다: 번호 글자 → 가까운 기구(거리 + 크기 차 + 형상 − 이름 낱말 × 맞음 정도)로 짝을 짓는다(명세 D9 ①·② — ②의 실 이름(구입목록 위치
// row.loc)은 쓰지 않는다: 템플릿 아이템에 방 정보가 없다). 자리·이름·dxfBlock은 그대로, 제품을 바꾸고
// dxfProduct를 뗀다(사람이 고른 제품 → 견적 대상 — itemOps.replaceProduct와 같은 규칙). 크기·회전은 fitItem이 맞춘다 — 2026-11-27 사용자 결정
// "엑셀에 적혀있는 규격으로 제품사이즈를 만들어야 한다": 너비·깊이·높이 = 그 짝의 구입목록 행 엑셀 규격(11-09의 "평면 발자국 그대로"를 바꿨다 ·
// 너비·깊이를 ±90° 회전으로 되돌리고 정면은 가까운 벽을 등지는 것은 그대로). 자리는 도면 몸체(짝의 drawn — 급배수·전기 기호를 뺀 것) 기준으로
// 뒷면이 벽에 붙었으면 뒷면, 아니면 가운데 · 커져서 새로 겹치면 조금 민다(nudgeGrown).
// 2026-11-27: 짝짓기·다듬기·크기 맞추기·밀기의 본체는 앱으로 옮겼다(src/purchase/ — match · refine · fit · nudge · apply · labels). 앱의 "구입목록 엑셀을 올리면
// 도면 번호대로 자동 배치"와 이 도구가 한 구현이다. 여기는 템플릿 짝 표(파일)·검사·확인 그림만 남는다. --map은 다듬기 세 규칙(refine.js)까지 돌려
// 사람이 고친 짝 표(43→44 · 약한 짝 10 뺌 · 식탁 33대 늘림)를 그대로 낸다 — 손 자료 drawn·note는 다시 넣어야 한다.
//   node tools/products/sinsang-remap.mjs --map    → DXF(../dxf · corpus sinsang-A)에서 짝을 지어 tools/products/sinsang-map.json + 확인 그림 둘
//                                                    ../신상중/비교그림/계획20-템플릿-짝.png(초록 = 짝 · 주황 = 약한 짝 · 회색 = 그대로 · 빨강 원 = 기구를 못 찾은 번호)
//                                                    ../신상중/비교그림/계획20-템플릿-짝-표.png(구입목록 행마다 수량 · 짝 수 · 약한 짝)
//   node tools/products/sinsang-remap.mjs --figures → 지금 짝 표(손으로 고친 것 포함)로 확인 그림 둘만 다시 그린다(--map은 손 고침을 덮는다)
//   node tools/products/sinsang-remap.mjs --apply  → 짝 표를 src/samples/sinsang.json에 적용(멱등 — 이미 그 제품이고 도면 기구가 아니면 건너뛴다)
//   node tools/products/sinsang-remap.mjs --check  → 적용할 것이 남았으면 종료 1
// 짝 표는 사람이 확인한다(약한 짝 · 빨강 번호 · 수량 차) — 고칠 것은 sinsang-map.json의 pairs를 손으로 고치고 --figures로 다시 본 뒤 --apply.
// pairs[].drawn { pos, size }(손 자료 · 2026-11-27): 도면 그림 바깥 크기에 급배수·전기 기호(레이어 전기 · 급식-전기1 · 급식-급배수2)가 들어간 기구의
// 몸체 사각형(앱 mm · 그 기구 회전 그대로). DXF 블록을 전개해 기호 레이어를 뺀 범위로 쟀다(10 배식대 2655 → 2580 · 13 식기세척기 1417 → 1120 ·
// 70 물끓이기 728 → 630 — 셋 다 엑셀 규격과 같다 · 68 · 86은 문 선이 남아 746 · 772). --map은 이 손 자료를 덮으니 다시 넣어야 한다.
// 템플릿을 다시 뽑으면(scratch/sinsang-sample.mjs → remap-samples.mjs) 이어서 --apply를 돌린다(아이템 id가 같지 않으면 자리·이름으로 찾는다).
// 적용된 기구는 dxfProduct가 없어(이미 그 제품이던 도면 기구도 뗀다) 견적의 '도면 기구'(0원 — estimate.isDrawnItem)가 아니다: 구입목록이 고른 제품이다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import purchase from '../../src/products/purchaseData.js';
import { productById } from '../../src/products/catalog.js';
import { halfExtents } from '../../src/purchase/match.js';
import { matchPurchase } from '../../src/purchase/refine.js';
import { applyPairs } from '../../src/purchase/apply.js';
import { purchaseLabels } from '../../src/purchase/labels.js';

export { NEAR_MM, WEAK, NAME_BONUS, distToItem, nameWords, sharesWord, nameBonus, matchLabels } from '../../src/purchase/match.js';
export { SWAP_MARGIN, FACE_MM, OPEN_MARGIN, ANCHOR_MM, ANCHOR_IN, frontDir, wallRay, fitItem } from '../../src/purchase/fit.js';
export { overlapArea } from '../../src/purchase/nudge.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE = resolve(HERE, '../../src/samples/sinsang.json'), MAP = resolve(HERE, 'sinsang-map.json');
const FIG = resolve(HERE, '../../../신상중/비교그림');

// 짝 표 → 템플릿(순수 · 복사본). 아이템은 id로, 없으면 자리·이름으로 찾는다. 바꾸는 규칙은 src/purchase/apply.js applyPairs(제품 · dxfProduct 떼기 ·
// 엑셀 규격 크기 · 회전 · 밀기 · 짝 표 밖 모델 기구 extra). changed = 무엇이든 바뀐 기구 수 · fitted = 그 가운데 크기·회전이 바뀐 수.
// 짝 표는 손으로 고치므로 먼저 전부 검사하고 아이템을 찾은 뒤에야 고친다: pos·name 없는 짝 · 같은 itemId 두 번 · 템플릿에 없는 아이템 ·
// 두 짝이 같은 아이템(자리·이름으로 찾은 것 포함) · 카탈로그에 없는 제품 · 틀린 drawn이면 아무것도 바꾸지 않고 오류.
// 목표 크기 = 짝 번호(pr.no)의 구입목록 행 엑셀 규격(rows = purchaseData.rows) — 행이 없거나 크기 없으면 제품 크기.
export function applyMap(spec, map, byId = productById, rows = purchase.rows) {
  const out = structuredClone(spec), items = out.floors[0].items;
  const ids = new Set(), hit = new Set();
  const todo = map.pairs.map(pr => {
    if (!Array.isArray(pr.pos) || pr.pos.length < 2 || typeof pr.name !== 'string') throw new Error(`sinsang-remap: pos·name이 없는 짝 — ${pr.itemId}`);
    if (ids.has(pr.itemId)) throw new Error(`sinsang-remap: 짝 표에 같은 아이템이 두 번 — ${pr.itemId}`);
    ids.add(pr.itemId);
    const it = items.find(i => i.id === pr.itemId) ?? items.find(i => i.pos[0] === pr.pos[0] && i.pos[1] === pr.pos[1] && i.name === pr.name);
    if (!it) throw new Error(`sinsang-remap: 템플릿에 없는 아이템 — ${pr.itemId} ${pr.name}`);
    if (hit.has(it)) throw new Error(`sinsang-remap: 짝 표의 두 짝이 같은 아이템 — ${it.id}`);
    hit.add(it);
    if (!byId(pr.productId)) throw new Error(`sinsang-remap: 카탈로그에 없는 제품 — ${pr.productId}`);
    const okPair = v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);
    if (pr.drawn && !(okPair(pr.drawn.pos) && okPair(pr.drawn.size) && pr.drawn.size.every(v => v > 0))) throw new Error(`sinsang-remap: drawn은 { pos: [x, y], size: [w, d] } — ${pr.itemId}`);
    return [pr, it];
  });
  return { spec: out, ...applyPairs(items, out.floors[0].walls ?? [], todo, { byId, rows, extra: true }) };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const txt = (x, y, s, size, fill) => `<text x="${x}" y="${y}" font-family="Malgun Gothic, Segoe UI, sans-serif" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="middle" dominant-baseline="middle" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(s)}</text>`;

// 확인 그림 둘(평면 · 표). sharp는 그림을 만들 때만 읽는다(테스트가 네이티브 모듈을 싣지 않게).
async function reviewImages(spec, map) {
  const { default: sharp } = await import('sharp');
  const f = spec.floors[0], xs = f.walls.flatMap(w => [w.a[0], w.b[0]]), ys = f.walls.flatMap(w => [w.a[1], w.b[1]]);
  const x0 = Math.min(...xs) - 800, y0 = Math.min(...ys) - 800, W = Math.max(...xs) + 800 - x0, H = Math.max(...ys) + 800 - y0, s = 5000 / W;
  const px = v => ((v - x0) * s).toFixed(1), py = v => ((v - y0) * s).toFixed(1), byItem = new Map(map.pairs.map(p => [p.itemId, p])), parts = [];
  for (const w of f.walls) parts.push(`<line x1="${px(w.a[0])}" y1="${py(w.a[1])}" x2="${px(w.b[0])}" y2="${py(w.b[1])}" stroke="#334155" stroke-width="${Math.max(1, w.thickness * s).toFixed(1)}"/>`);
  for (const it of f.items) {
    if (['door', 'window', 'opening'].includes(it.kind) || it.attach === 'ceiling') continue;
    const [hw, hd] = halfExtents(it), w = 2 * hw, d = 2 * hd;          // distToItem과 같은 상자
    const pr = byItem.get(it.id), fill = it.kind === 'column' ? '#94a3b8' : !pr ? '#e5e7eb' : pr.weak ? '#fdba74' : '#86efac';
    parts.push(`<rect x="${px(it.pos[0] - w / 2)}" y="${py(it.pos[1] - d / 2)}" width="${(w * s).toFixed(1)}" height="${(d * s).toFixed(1)}" fill="${fill}" stroke="#475569" stroke-width="1"/>`);
    if (pr) parts.push(txt(px(it.pos[0]), py(it.pos[1]), pr.no, 15, '#111'));
  }
  for (const l of map.lost) parts.push(`<circle cx="${px(l.p[0])}" cy="${py(l.p[1])}" r="14" fill="none" stroke="#dc2626" stroke-width="3"/>${txt(px(l.p[0]), py(l.p[1]), l.no, 13, '#dc2626')}`);
  const legend = `<text x="12" y="${Math.ceil(H * s) + 30}" font-family="Malgun Gothic" font-size="20" font-weight="700">초록 = 구입목록 짝(숫자 = 구입목록 번호) · 주황 = 약한 짝(확인 필요) · 회색 = 지금 제품 그대로 · 빨강 원 = 기구를 못 찾은 번호 · 짝 ${map.pairs.length} · 약한 짝 ${map.pairs.filter(p => p.weak).length}</text>`;
  const plan = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W * s)}" height="${Math.ceil(H * s) + 50}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}${legend}</svg>`;
  await sharp(Buffer.from(plan)).png().toFile(resolve(FIG, '계획20-템플릿-짝.png'));
  const got = new Map(), weak = new Map(); for (const p of map.pairs) { got.set(p.no, (got.get(p.no) ?? 0) + 1); if (p.weak) weak.set(p.no, (weak.get(p.no) ?? 0) + 1); }
  const lines = purchase.rows.filter(r => r.dwg).map(r => ({ r, g: got.get(r.no) ?? 0, k: weak.get(r.no) ?? 0 }));
  const LH = 24, TW = 1100, table = `<svg xmlns="http://www.w3.org/2000/svg" width="${TW}" height="${(lines.length + 1) * LH + 10}"><rect width="100%" height="100%" fill="#fff"/>`
    + `<text x="8" y="18" font-family="Malgun Gothic" font-size="15" font-weight="700">번호 · 구입목록 이름 · 위치 · 수량 → 짝 수 (약한 짝)</text>`
    + lines.map(({ r, g, k }, i) => `<text x="8" y="${(i + 2) * LH - 6}" font-family="Malgun Gothic" font-size="14" fill="${g === r.qty && !k ? '#111' : '#b45309'}">${esc(`${r.no} · ${r.name} · ${r.loc} · ${r.qty} → ${g}${k ? ` (약한 ${k})` : ''}`)}</text>`).join('') + '</svg>';
  await sharp(Buffer.from(table)).png().toFile(resolve(FIG, '계획20-템플릿-짝-표.png'));
}

async function makeMap() {
  const { corpus, runDrawing, loadRoles, explodeRaw, fileOf, APP } = await import('../dxf-corpus/lib.mjs');
  const { repairHead } = await import('./sinsang-background.mjs');
  const entry = corpus().find(d => d.id === 'sinsang-A'), path = entry && fileOf(entry);
  if (!path) throw new Error('DXF가 없다 — ../dxf(DXF_DIR)에 신상중 급식기구 배치도 · tools/dxf-corpus/corpus.json에 sinsang-A');
  const raw = repairHead(readFileSync(path));   // 첫 줄이 깨진 원 DXF(2026-11-09 저장 때 3바이트 빠짐)는 메모리에서만 고친다
  const r = await runDrawing(entry, { roles: await loadRoles(resolve(APP, 'tools/dxf-corpus/roles'), 'sinsang-A'), dividers: false, equipment: true, raw });
  if (!r || r.error) throw new Error(`가져오기 실패: ${JSON.stringify(r?.error ?? r)}`);
  // DXF 좌표 → 앱 좌표 · 도면 상자 안 판정: lib.runDrawing이 치수·면적 적합에 쓰는 toApp · near 그대로(같은 식을 두 곳에 두지 않는다 · 글자 규칙 = 앱 labels.js).
  const labels = purchaseLabels((await explodeRaw(raw)).texts, r.toApp, r.near);
  const spec = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  const res = matchPurchase(labels, spec.floors[0].items, purchase.rows, id => productById(id)?.shape);
  const map = { source: path.split(/[\\/]/).pop(), generatedAt: new Date().toISOString().slice(0, 10), labels: labels.length, ...res };
  writeFileSync(MAP, JSON.stringify(map, null, 1) + '\n');
  await reviewImages(spec, map);
  console.log(`번호 글자 ${labels.length} · 짝 ${res.pairs.length}(약한 ${res.pairs.filter(p => p.weak).length} · 번호 고침 ${res.relabeled.length} · 늘림 ${res.extended.reduce((s, e) => s + e.n, 0)} · 버림 ${res.dropped.length}) · 기구 못 찾음 ${res.lost.length} · 행 없는 번호 ${res.noRow.join(',') || '없음'} · 수량 차 ${res.counts.length}`);
  for (const c of res.counts) console.log(`  수량 차 ${c.no} ${c.name}: 구입 ${c.qty} · 짝 ${c.got}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode === '--map') await makeMap();
  else if (mode === '--figures') await reviewImages(JSON.parse(readFileSync(SAMPLE, 'utf8')), JSON.parse(readFileSync(MAP, 'utf8')));
  else if (mode === '--apply' || mode === '--check') {
    const r = applyMap(JSON.parse(readFileSync(SAMPLE, 'utf8')), JSON.parse(readFileSync(MAP, 'utf8')));
    console.log(`신상중 템플릿: 바꿀 기구 ${r.changed}개(크기·회전 ${r.fitted} · 민 것 ${r.nudged}) · 짝 표 밖 모델 기구 ${r.extra}개`);
    if (mode === '--check') process.exit(r.changed ? 1 : 0);
    writeFileSync(SAMPLE, JSON.stringify(r.spec));          // 원본처럼 한 줄 · 끝 줄바꿈 없음(remap-samples.mjs와 같다)
  } else { console.error('사용법: node tools/products/sinsang-remap.mjs --map | --figures | --apply | --check'); process.exit(1); }
}
