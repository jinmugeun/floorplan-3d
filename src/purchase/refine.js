// 짝 다듬기(2026-11-27 · 앱 안 구입목록 자동 배치). matchLabels(purchase/match.js)의 짝에 세 규칙을 차례로 — 신상중 짝 표(tools/products/sinsang-map.json)를
// 사람이 고친 것(2026-11-06 컨트롤러 검토: "43→44 두 대 · 틀린 짝 9 + 애매 1(50) 뺌 · 식탁 33대 늘림")을 다른 학교 도면에도 쓰는 규칙으로 옮겼다.
// 세 규칙을 지나면 신상중 원 DXF 가져오기의 짝이 커밋된 짝 표 145와 같다(tests/purchaseSinsang.test.js).
//  ① 번호 고치기: 약한 짝(점수 > WEAK)의 기구가 '도면 어디에도 번호 글자가 없는 행'에 형상(같음) · 이름 낱말(나눔) · 크기(Σ|ln| ≤ RELABEL_GAP)로 맞고
//     그 점수가 약하지 않으면 그 행으로 바꾼다(그 행 수량까지 · 점수가 낮은 차례). 신상중: 번호 글자 43(이동식 작업대 1대) 둘이 다단식선반 900-600 두 대 곁에 있고
//     44 다단식 선반(2대)은 번호 글자가 없다 — 크기 차 0.054. RELABEL_GAP 0.25 = 그 값과 가장 가까운 헛짝(50 이동식작업대 ↔ 102 고정식 작업대 0.47) 사이.
//  ② 버리기: 점수 > DROP_SCORE인 짝은 버린다 — 그 번호의 기구가 그려지지 않았고 곁의 다른 기구를 잡은 것이다(발판소독기 ↔ 손세정대 · 세탁건조기 ↔ 배전함).
//     신상중: 버린 10 = 2.71~7.9 · 남긴 가장 약한 짝 2.296(3 교반기 ↔ 같은 블록으로 그린 회전국솥) → 2.5. 버린 번호는 못 찾은 번호(lost)다.
//  ③ 수량 늘리기: 짝이 있으나 수량보다 적은 행은, 짝지은 기구와 같은 블록(dxfBlock)·이름·크기인 남은 기구를 가장 가까운 짝 기구에서 가까운 차례로 수량까지
//     더한다 — 번호 글자는 무리마다 하나다(신상중 식탁 72 4인용 7대 · 73 6인용 28대에 글자 하나씩 → +6 · +27).
import { matchLabels, countsOf, sizeGap, nameBonus, isCandidate, WEAK } from './match.js';

export const RELABEL_GAP = 0.25, DROP_SCORE = 2.5;

// 짝 다듬기(순수 · 입력은 그대로). res = matchLabels 결과. 돌려줌 = matchLabels 꼴 + relabeled · dropped · extended(확인 창이 보인다).
export function refinePairs(res, { labels, items, rows, shapeOf }) {
  const byItem = new Map(items.map(i => [i.id, i]));
  let pairs = res.pairs.map(p => ({ ...p }));
  // ① 번호 고치기
  const written = new Set(labels.map(l => l.no));
  const unwritten = rows.filter(r => r.dwg && !written.has(r.dwg));
  const room = new Map(unwritten.map(r => [r.no, r.qty]));
  const cands = [];
  for (const p of pairs) {
    const it = byItem.get(p.itemId), have = it && shapeOf(it.productId);
    if (!(p.score > WEAK) || !have) continue;
    for (const row of unwritten) {
      const gap = sizeGap(it.size, row.size), bonus = nameBonus(row.name, it.name);
      if (shapeOf(row.id) !== have || !(bonus > 0) || gap > RELABEL_GAP) continue;
      const score = Math.max(0, p.dist / 1000 + gap - bonus);
      if (score <= WEAK) cands.push({ p, row, score });
    }
  }
  cands.sort((a, b) => a.score - b.score || a.row.no - b.row.no);
  const relabeled = [], moved = new Set();
  for (const c of cands) {
    if (moved.has(c.p) || !(room.get(c.row.no) > 0)) continue;
    room.set(c.row.no, room.get(c.row.no) - 1); moved.add(c.p);
    relabeled.push({ itemId: c.p.itemId, name: c.p.name, from: c.p.no, to: c.row.no });
    Object.assign(c.p, { relabeled: c.p.no, no: c.row.no, productId: c.row.id, score: +c.score.toFixed(3), weak: false });
  }
  // ② 버리기
  const dropped = pairs.filter(p => p.score > DROP_SCORE).map(p => ({ no: p.no, at: p.at, itemId: p.itemId, name: p.name, score: p.score }));
  pairs = pairs.filter(p => !(p.score > DROP_SCORE));
  // ③ 수량 늘리기
  const used = new Set(pairs.map(p => p.itemId)), extended = [];
  const got = new Map(); for (const p of pairs) got.set(p.no, (got.get(p.no) ?? 0) + 1);
  for (const row of rows.filter(r => r.dwg)) {
    const n = got.get(row.no) ?? 0;
    if (!n || n >= row.qty) continue;
    const mine = pairs.filter(p => p.no === row.no).map(p => byItem.get(p.itemId)).filter(Boolean);
    const same = i => mine.some(m => m.dxfBlock && m.dxfBlock === i.dxfBlock && m.name === i.name && sizeGap(m.size, i.size) < 1e-3);
    const near = i => Math.min(...mine.map(m => Math.hypot(m.pos[0] - i.pos[0], m.pos[1] - i.pos[1])));
    const add = items.filter(i => !used.has(i.id) && isCandidate(i) && same(i)).map(i => [i, near(i)]).sort((a, b) => a[1] - b[1]).slice(0, row.qty - n);
    for (const [i] of add) {
      used.add(i.id);
      pairs.push({ itemId: i.id, pos: i.pos, name: i.name, from: i.productId, no: row.no, productId: row.id, dist: null, score: null, weak: false, extended: true });
    }
    if (add.length) extended.push({ no: row.no, n: add.length });
  }
  pairs.sort((a, b) => a.no - b.no || (a.itemId < b.itemId ? -1 : 1));
  const lost = [...res.lost, ...dropped.map(d => ({ no: d.no, p: d.at }))];
  return { pairs, lost, noRow: res.noRow, counts: countsOf(pairs, rows), relabeled, dropped, extended };
}

// 번호 글자 → 짝(matchLabels + 다듬기). 앱(purchase/project.js)과 도구(sinsang-remap --map)가 쓴다.
export const matchPurchase = (labels, items, rows, shapeOf) => refinePairs(matchLabels(labels, items, rows, shapeOf), { labels, items, rows, shapeOf });
