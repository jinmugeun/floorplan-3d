// 구입 번호 글자 → 기구 짝(2026-11-06 · 계획 20 Task 8 · 명세 D9 — 2026-11-27 tools/products/sinsang-remap.mjs에서 앱으로 옮겼다: 도구와 앱이 한 구현).
// 도면의 구입 번호 글자(레이어 급식-기구구입 · 급식-재사용 — purchase/labels.js)가 구입목록 '도면번호'와 같다: 번호 글자 → 가까운 기구
// (거리 + 크기 차 + 형상 − 이름 낱말 × 맞음 정도)로 짝을 짓는다. 실 이름(row.loc)은 쓰지 않는다 — 아이템에 방 정보가 없다. 다듬기 세 규칙은 purchase/refine.js.
export const NEAR_MM = 2500, WEAK = 1.5, NAME_BONUS = 0.6;
export const SKIP_KINDS = new Set(['door', 'window', 'opening', 'column']);

// 아이템 바닥 사각형을 회전한 뒤 감싸는 축 정렬 상자의 반폭·반깊이(아무 각도 — 가져온 기구 대부분은 0·90·180·270이지만 330°·85°도 있다).
// 비스듬한 기구는 상자가 사각형보다 커서 모서리 쪽 거리를 조금 적게 잰다(짝 점수에는 충분하다). 확인 그림의 사각형도 이 상자다.
export const halfExtents = it => {
  const r = (it.rot ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), [w, d] = it.size;
  return [(c * w + s * d) / 2, (s * w + c * d) / 2];
};
// 점 → 아이템 바닥 상자(halfExtents)까지의 거리(mm). 안이면 0.
export function distToItem(p, it) {
  const [hw, hd] = halfExtents(it);
  return Math.hypot(Math.max(0, Math.abs(p[0] - it.pos[0]) - hw), Math.max(0, Math.abs(p[1] - it.pos[1]) - hd));
}
const fp = s => [Math.max(s[0], s[1]), Math.min(s[0], s[1]), s[2]];
// 크기 차 = 정렬한 발자국(긴 변 · 짧은 변 · 높이) 축별 Σ|ln|.
export const sizeGap = (a, b) => { const x = fp(a), y = fp(b); return [0, 1, 2].reduce((t, i) => t + Math.abs(Math.log(Math.max(1, x[i]) / Math.max(1, y[i]))), 0); };

// 이름 낱말(명세 D9 ②): 한글·영문 덩어리(숫자·규격·단위·문장부호에서 가른다 · 영문은 대문자) 가운데 2자 이상이고 흔한 낱말이 아닌 것.
// 흔한 낱말 = 열원(전기·가스) · 재질·부속(STS·배수구·도어) · 개수 단위(조·구·단·인용) · 무게·길이 단위 · 익명 도면 기구의 자리표 이름('도면 기구').
const GENERIC = new Set(['전기', '가스', 'STS', '배수구', '조', '구', '단', '도어', '인용', 'KG', 'MM', 'CM', '도면', '기구']);
export const nameWords = name => (String(name ?? '').match(/[가-힣]+|[A-Za-z]+/g) ?? []).map(w => w.toUpperCase()).filter(w => w.length >= 2 && !GENERIC.has(w));
// 같은 낱말 = 한쪽이 다른 쪽을 품는다('취반기' ⊂ '인덕션취반기' · '작업대' ⊂ '고정식작업대' — 도면 이름은 낱말을 붙여 쓴다).
// 맞음 정도 = 그런 낱말 쌍마다 짧은 길이 ÷ 긴 길이 가운데 가장 큰 값(없으면 0): 온전히 같으면 1 · '담금' ⊂ '수류담금세척기'는 2/7.
const matchRatio = (A, B) => A.reduce((m, x) => B.reduce((n, y) => (x.includes(y) || y.includes(x) ? Math.max(n, Math.min(x.length, y.length) / Math.max(x.length, y.length)) : n), m), 0);
export const sharesWord = (a, b) => matchRatio(nameWords(a), nameWords(b)) > 0;
// 이름 보너스 = NAME_BONUS × 맞음 정도(2026-11-06 컨트롤러 결정): 부분 낱말이 온전한 낱말의 기구를 뺏지 않게 — 신상중 15 '담금 세정대'가
// 이진 보너스로 '수류담금세척기 TR1500S'를 가져가고 14 수류담금세척기가 도면 기구로 밀렸다.
export const nameBonus = (rowName, itemName) => NAME_BONUS * matchRatio(nameWords(rowName), nameWords(itemName));
// 짝 점수(0 아래로 내려간 값 그대로): 거리(m) + 크기 차 + 형상(같음 0 · 다름 1.5 · 기구 쪽 형상 없음(도면 기구) 0.5) − 이름 보너스.
export const pairScore = (d, it, row, have, want) => d / 1000 + sizeGap(it.size, row.size) + (have ? (have === want ? 0 : 1.5) : 0.5) - nameBonus(row.name, it.name);
// 짝 후보가 되는 아이템: 문·창·개구부·기둥·천장 부착이 아닌 것.
export const isCandidate = it => !SKIP_KINDS.has(it.kind) && it.attach !== 'ceiling';

// 번호 글자 → 아이템 짝(순수). labels [{ no, p: [x, y](앱 mm) }] · items = 층 아이템 · rows = 구입목록 행(no · dwg · name · size · qty · id) ·
// shapeOf(제품 id) → 형상 | undefined. 후보 = isCandidate이고 글자에서 NEAR_MM 안인 기구. 점수 = pairScore(이름 보너스는 많아야 거리 0.6 m 몫이라
// 거리가 여전히 앞선다 · 부분 낱말은 그만큼 작다). 점수가 낮은 짝부터 정한다(0 아래로 내려간 값 그대로 줄 세우고 짝 표에는 0으로 자른 값을 적는다) —
// 아이템과 글자는 한 번씩. 점수 > WEAK면 약한 짝(확인 그림 주황). 짝의 at = 그 번호 글자 자리.
export function matchLabels(labels, items, rows, shapeOf) {
  const byDwg = new Map(rows.filter(r => r.dwg).map(r => [r.dwg, r]));
  const cands = items.filter(isCandidate);
  const all = [], noRow = new Set();
  labels.forEach((l, li) => {
    const row = byDwg.get(l.no);
    if (!row) { noRow.add(l.no); return; }
    const want = shapeOf(row.id);
    for (const it of cands) {
      const d = distToItem(l.p, it); if (d > NEAR_MM) continue;
      const raw = pairScore(d, it, row, shapeOf(it.productId), want);
      all.push({ li, it, row, d, raw, score: Math.max(0, raw) });
    }
  });
  all.sort((a, b) => a.raw - b.raw || a.li - b.li);
  const usedL = new Set(), usedI = new Set(), pairs = [];
  for (const c of all) {
    if (usedL.has(c.li) || usedI.has(c.it.id)) continue;
    usedL.add(c.li); usedI.add(c.it.id);
    pairs.push({ itemId: c.it.id, pos: c.it.pos, name: c.it.name, from: c.it.productId, no: c.row.no, productId: c.row.id, dist: Math.round(c.d), score: +c.score.toFixed(3), weak: c.score > WEAK, at: labels[c.li].p });
  }
  pairs.sort((a, b) => a.no - b.no || (a.itemId < b.itemId ? -1 : 1));
  const lost = labels.filter((l, li) => !usedL.has(li) && byDwg.has(l.no)).map(l => ({ no: l.no, p: l.p }));
  return { pairs, lost, noRow: [...noRow].sort((a, b) => a - b), counts: countsOf(pairs, rows) };
}

// 구입목록 행마다 수량 ↔ 짝 수가 다른 것(도면번호가 있는 행만).
export function countsOf(pairs, rows) {
  const got = new Map(); for (const x of pairs) got.set(x.no, (got.get(x.no) ?? 0) + 1);
  return rows.filter(r => r.dwg).map(r => ({ no: r.no, name: r.name, qty: r.qty, got: got.get(r.no) ?? 0 })).filter(c => c.got !== c.qty);
}
