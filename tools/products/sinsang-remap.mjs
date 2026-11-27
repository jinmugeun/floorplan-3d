// 신상중 템플릿 기구 ↔ 구입목록 짝(2026-11-06 · 계획 20 Task 8 · 명세 D9·D10). 템플릿(src/samples/sinsang.json)은 DXF 가져오기 결과라 기구가
// "크기·이름이 비슷한 엑셀 제품"이다 — 실제 구입 제품(구입목록 · purchaseData.js)으로 바꾼다. 도면의 구입 번호 글자(레이어 급식-기구구입 · 급식-재사용)가
// 구입목록 '도면번호'와 같다: 번호 글자 → 가까운 기구(거리 + 크기 차 + 형상 − 이름 낱말 × 맞음 정도)로 짝을 짓는다(명세 D9 ①·② — ②의 실 이름(구입목록 위치
// row.loc)은 쓰지 않는다: 템플릿 아이템에 방 정보가 없다). 자리·이름·dxfBlock은 그대로, 제품을 바꾸고
// dxfProduct를 뗀다(사람이 고른 제품 → 견적 대상 — itemOps.replaceProduct와 같은 규칙). 크기·회전은 fitItem이 맞춘다 — 2026-11-27 사용자 결정
// "엑셀에 적혀있는 규격으로 제품사이즈를 만들어야 한다": 너비·깊이·높이 = 그 짝의 구입목록 행 엑셀 규격(11-09의 "평면 발자국 그대로"를 바꿨다 ·
// 너비·깊이를 ±90° 회전으로 되돌리고 정면은 가까운 벽을 등지는 것은 그대로). 자리는 도면 몸체(짝의 drawn — 급배수·전기 기호를 뺀 것) 기준으로
// 뒷면이 벽에 붙었으면 뒷면, 아니면 가운데 · 커져서 새로 겹치면 조금 민다(nudgeGrown).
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
import { placeOnWall, isEmbed, normDeg, RAD, itemCorners } from '../../src/geom/items.js';
import { reseed } from './remap-samples.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE = resolve(HERE, '../../src/samples/sinsang.json'), MAP = resolve(HERE, 'sinsang-map.json');
const FIG = resolve(HERE, '../../../신상중/비교그림');
export const LABEL_LAYERS = Object.freeze(['급식-기구구입', '급식-재사용']);
export const NEAR_MM = 2500, WEAK = 1.5, NAME_BONUS = 0.6;
const SKIP_KINDS = new Set(['door', 'window', 'opening', 'column']);

// 아이템 바닥 사각형을 회전한 뒤 감싸는 축 정렬 상자의 반폭·반깊이(아무 각도 — 가져온 기구 대부분은 0·90·180·270이지만 330°·85°도 있다).
// 비스듬한 기구는 상자가 사각형보다 커서 모서리 쪽 거리를 조금 적게 잰다(짝 점수에는 충분하다). 확인 그림의 사각형도 이 상자다.
const halfExtents = it => {
  const r = (it.rot ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), [w, d] = it.size;
  return [(c * w + s * d) / 2, (s * w + c * d) / 2];
};
// 점 → 아이템 바닥 상자(halfExtents)까지의 거리(mm). 안이면 0.
export function distToItem(p, it) {
  const [hw, hd] = halfExtents(it);
  return Math.hypot(Math.max(0, Math.abs(p[0] - it.pos[0]) - hw), Math.max(0, Math.abs(p[1] - it.pos[1]) - hd));
}
const fp = s => [Math.max(s[0], s[1]), Math.min(s[0], s[1]), s[2]];
const sizeGap = (a, b) => { const x = fp(a), y = fp(b); return [0, 1, 2].reduce((t, i) => t + Math.abs(Math.log(Math.max(1, x[i]) / Math.max(1, y[i]))), 0); };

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

// 번호 글자 → 아이템 짝(순수). labels [{ no, p: [x, y](앱 mm) }] · items = 템플릿 아이템 · rows = purchaseData.rows · shapeOf(제품 id) → 형상 | undefined.
// 후보 = 문·창·개구부·기둥·천장 부착이 아니고 글자에서 NEAR_MM 안인 기구. 점수 = 거리(m) + 크기 차(정렬한 발자국 Σ|ln|) + 형상(같음 0 · 다름 1.5 ·
// 기구 쪽 형상 없음(도면 기구) 0.5) − 이름(nameBonus: 구입목록 이름과 아이템 이름이 낱말을 나누면 NAME_BONUS × 맞음 정도 — 많아야 거리 0.6 m 몫이라
// 거리가 여전히 앞선다 · 부분 낱말은 그만큼 작다).
// 점수가 낮은 짝부터 정한다(0 아래로 내려간 값 그대로 줄 세우고 짝 표에는 0으로 자른 값을 적는다) — 아이템과 글자는 한 번씩. 점수 > WEAK면 약한 짝(확인 그림 주황).
// 실 이름(row.loc)은 쓰지 않는다 — 템플릿 아이템에 방 정보가 없다.
export function matchLabels(labels, items, rows, shapeOf) {
  const byDwg = new Map(rows.filter(r => r.dwg).map(r => [r.dwg, r]));
  const cands = items.filter(it => !SKIP_KINDS.has(it.kind) && it.attach !== 'ceiling');
  const itemWords = new Map(cands.map(it => [it.id, nameWords(it.name)]));
  const all = [], noRow = new Set();
  labels.forEach((l, li) => {
    const row = byDwg.get(l.no);
    if (!row) { noRow.add(l.no); return; }
    const want = shapeOf(row.id), rowWords = nameWords(row.name);
    for (const it of cands) {
      const d = distToItem(l.p, it); if (d > NEAR_MM) continue;
      const have = shapeOf(it.productId);
      const raw = d / 1000 + sizeGap(it.size, row.size) + (have ? (have === want ? 0 : 1.5) : 0.5) - NAME_BONUS * matchRatio(rowWords, itemWords.get(it.id));
      all.push({ li, it, row, d, raw, score: Math.max(0, raw) });
    }
  });
  all.sort((a, b) => a.raw - b.raw || a.li - b.li);
  const usedL = new Set(), usedI = new Set(), pairs = [];
  for (const c of all) {
    if (usedL.has(c.li) || usedI.has(c.it.id)) continue;
    usedL.add(c.li); usedI.add(c.it.id);
    pairs.push({ itemId: c.it.id, pos: c.it.pos, name: c.it.name, from: c.it.productId, no: c.row.no, productId: c.row.id, dist: Math.round(c.d), score: +c.score.toFixed(3), weak: c.score > WEAK });
  }
  pairs.sort((a, b) => a.no - b.no || (a.itemId < b.itemId ? -1 : 1));
  const lost = labels.filter((l, li) => !usedL.has(li) && byDwg.has(l.no)).map(l => ({ no: l.no, p: l.p }));
  const got = new Map(); for (const x of pairs) got.set(x.no, (got.get(x.no) ?? 0) + 1);
  const counts = rows.filter(r => r.dwg).map(r => ({ no: r.no, name: r.name, qty: r.qty, got: got.get(r.no) ?? 0 })).filter(c => c.got !== c.qty);
  return { pairs, lost, noRow: [...noRow].sort((a, b) => a - b), counts };
}

// ── 크기·회전 맞추기(2026-11-09 · 계획 20 최종 리뷰 · 사용자 결정 — 앞의 "크기·회전 그대로" 규칙을 일부러 푼다) ──────────────────────────────
// 왜: 템플릿의 모델 44대 가운데 20대가 축 하나로 2배 넘게 늘어나 보였다. 까닭 둘 — ① DXF 가져오기가 블록 안에서 돌려 그린 기구를 rot 0 · 너비·깊이
// 바뀐 크기로 넣었다('세정대 2조 1500-750' → [750, 1500] rot 0) ② 높이는 DXF에 없어 remap-samples가 고른 엑셀 제품 높이가 남았다.
// 앱 정면 규약: 제품 정면 = 아이템 로컬 +y(3D +Z — itemAssets.js 규약 · items3d rotation.y = −rot · 2D ctx.rotate(rot) · geom placeOnWall
// "로컬 −y가 뒷면") → 평면(y = 남쪽 · 화면 아래)에서 rot 0은 정면이 +y, rot 90은 −x(roomTemplates "0 = 북쪽 벽에 등"). flipV는 로컬 깊이를 뒤집어 정면도 뒤집힌다.
// SWAP_MARGIN 0.1 → 0.05(2026-11-27): 엑셀 규격으로 깊이를 늘리자 취반기 두 대(그림 600×570 · 규격 572×800 · 차 0.096)가 앞뒤로 230 겹쳤다 —
// 가운데 570 간격이라 너비 축으로 나란히 선 것이다. 신상중 짝 가운데 0.05~0.1에 드는 것은 이 두 대뿐이다.
export const SWAP_MARGIN = 0.05, FACE_MM = 1500;
export const frontDir = (rot, flipV = false) => { const s = flipV ? -1 : 1; return [-Math.sin(RAD(rot)) * s, Math.cos(RAD(rot)) * s]; };
const planGap = (a, b) => Math.abs(Math.log(a[0] / b[0])) + Math.abs(Math.log(a[1] / b[1]));   // 정렬하지 않은 축별 Σ|ln|(너비↔너비 · 깊이↔깊이)
const goodSize = s => Array.isArray(s) && s.length >= 3 && s.slice(0, 3).every(v => Number.isFinite(v) && v > 0);
// 점 p에서 방향 u(단위)로 처음 만나는 벽 면까지의 거리(mm · 가상 벽 빼고 · 없으면 Infinity). 벽 중심선과의 교차 거리에서 두께 반을 비스듬함만큼 뺀다.
export function wallRay(walls, p, u) {
  let best = Infinity;
  for (const w of walls) {
    if (w.virtual) continue;
    const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = w.a[0] - p[0], qy = w.a[1] - p[1], t = (qx * ey - qy * ex) / den, s = (qx * u[1] - qy * u[0]) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t - w.thickness / 2 / (Math.abs(den) / Math.hypot(ex, ey)));
  }
  return best;
}
// 정면이 가까운 벽을 등지는 회전: rot과 rot + 180 가운데 뒤쪽(깊이 축 −정면) 벽이 더 가까운 것. "가까운 벽"은 깊이 축 위에서 잰다 — 짧은 끝(너비 축)
// 쪽 벽은 앞뒤를 가르지 못한다. 둘 다 아이템 면에서 FACE_MM 밖이면(섬 기구) null. 같으면 rot 그대로(다시 돌려도 뒤집지 않는다).
function awayFromWall(walls, it, rot, depth) {
  const f = frontDir(rot, it.flipV), ahead = wallRay(walls, it.pos, f) - depth / 2, behind = wallRay(walls, it.pos, [-f[0], -f[1]]) - depth / 2;
  if (Math.min(ahead, behind) > FACE_MM) return null;
  return ahead < behind ? normDeg(rot + 180) : rot;
}
const signedAbs = r => Math.abs(normDeg(r) > 180 ? normDeg(r) - 360 : normDeg(r));
// 점 p에서 방향 u로 처음 만나는 볼록 다각형(기구 바닥 네모) 변까지의 거리(없으면 Infinity · p가 안이면 나가는 변).
function polyRay(P, p, u) {
  let best = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = u[0] * ey - u[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = a[0] - p[0], qy = a[1] - p[1], t = (qx * ey - qy * ex) / den, s = (qx * u[1] - qy * u[0]) / den;
    if (t > 0 && s >= 0 && s <= 1) best = Math.min(best, t);
  }
  return best;
}
// 섬 기구를 돌려 되돌릴 때(2026-11-27) 두 회전 a·b 가운데 앞이 더 트인 쪽(벽·이웃 기구 네모까지 · OPEN_MARGIN 넘게 차이 날 때만 · 아니면 null).
// 신상중 취반기 두 대: 뒤(−x)는 그리들 줄 등판까지 384 · 앞(+x)은 배식대까지 통로 1.6 m — '회전 값이 0에 가까운 쪽'은 등판을 보았다.
export const OPEN_MARGIN = 100;
function moreOpen(walls, others, it, a, b, depth) {
  const free = r => { const f = frontDir(r, it.flipV); return Math.min(wallRay(walls, it.pos, f), ...others.map(P => polyRay(P, it.pos, f))) - depth / 2; };
  const fa = free(a), fb = free(b);
  return Math.abs(fa - fb) > OPEN_MARGIN && Number.isFinite(Math.min(fa, fb)) ? (fa > fb ? a : b) : null;
}

// 아이템 하나를 목표 크기 want(엑셀 규격 [w, d, h] — 짝이면 그 구입목록 행 · 아니면 제품 크기)에 맞춘다(제자리 · 바꿨으면 참).
// 문·창·개구부·기둥·천장 부착·크기 모르는 것은 건드리지 않는다. 이름·dxfBlock·z는 그대로.
// 2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로 제품사이즈를 만들어야 한다": 너비·깊이·높이 모두 엑셀 규격이다 — 11-09의 "평면 발자국 그대로"를 바꾼다.
// 도면 그림 바깥 크기는 문 여는 호·급배수 기호까지 잡히거나(보냉고 깊이 850 → 1279) 도면이 다른 크기 제품으로 그려져(세정대 1500 · 산 것 900) 규격과 다르다.
//  · 바닥 기구: 먼저 방향 — 너비·깊이를 [d, w]로 바꾼 쪽이 축별 Σ|ln|로 SWAP_MARGIN 넘게 맞으면 바꾸고 rot ± 90 — 부호는 정면이 가까운 벽을
//    등지는 쪽, 벽이 FACE_MM 안에 없으면 앞이 더 트인 쪽(이웃 기구 네모 others까지 · moreOpen), 그래도 못 가르면 회전 값이 0에 가까운 쪽(같으면
//    rot + 90). 바꾸지 않으면 정면이 벽을 보고 있을 때만 180° 돌린다(섬 기구는 그대로 — 11-09에 보신 방향).
//    시작 발자국 = drawn(짝 표에 적은 도면 몸체 — 급배수·전기 기호를 뺀 것 · 같은 회전)이 있으면 그것, 없으면 지금 발자국.
//    그다음 크기 = want, 자리 = 뒷면이 벽에 붙어 있으면(뒤 벽 면까지 −ANCHOR_IN ~ ANCHOR_MM · 도면이 벽에 조금 묻힌 것도) 뒷면 자리를 지키고(문 여는 선처럼 앞에 붙은 선이 빠지면
//    앞쪽이 물러난다 · 규격이 더 깊으면 앞으로 나온다) 아니면(떨어져 섰거나 벽이 기구를 지나간다 — 앞뒤양문 보냉고) 가운데 자리를 지킨다 · 너비는
//    가운데 그대로. 다시 돌리면 크기가 같아 되바꾸지 않고 정면은 이미 벽을 등지며 깊이 차가 0이라 자리도 그대로(멱등 · drawn은 매번 같은 시작).
//  · 벽 부착 기구: 방향은 벽이 정한다(뒷면이 벽 — placeOnWall · reattach가 rot·pos를 다시 만든다) → 돌리지 않고 너비·깊이·높이를 want로 해
//    벽 위 자리 t 그대로 placeOnWall로 다시 앉힌다(pos는 (wallId, t)의 결과 — 앱 불변식). 벽을 못 찾으면 높이만.
export const ANCHOR_MM = 150, ANCHOR_IN = 50;
export function fitItem(it, p, walls = [], { want = p?.size, others = [], drawn = null } = {}) {
  if (SKIP_KINDS.has(it.kind) || it.attach === 'ceiling' || !goodSize(want) || !goodSize(it.size)) return false;
  const before = JSON.stringify([it.size, it.rot, it.pos]);
  let size = [...it.size];
  if (drawn && it.attach !== 'wall') { it.pos = [...drawn.pos]; size[0] = drawn.size[0]; size[1] = drawn.size[1]; }
  if (it.attach === 'wall') {
    const w = it.wallId && walls.find(x => x.id === it.wallId);
    if (w) {
      size = want.slice(0, 3);
      const r = placeOnWall(w, it.t, it.side, size, { embed: isEmbed(it) });
      it.pos = [Math.round(r.pos[0]), Math.round(r.pos[1])]; it.rot = r.rot;
    } else size[2] = want[2];
  } else {
    const rot = it.rot ?? 0;
    if (planGap(size, want) - planGap([size[1], size[0]], want) > SWAP_MARGIN) {
      [size[0], size[1]] = [size[1], size[0]];
      const a = normDeg(rot + 90), b = normDeg(rot - 90);
      it.rot = awayFromWall(walls, it, a, size[1]) ?? moreOpen(walls, others, it, a, b, size[1]) ?? (signedAbs(b) < signedAbs(a) ? b : a);
    } else it.rot = awayFromWall(walls, it, rot, size[1]) ?? rot;
    const f = frontDir(it.rot, it.flipV), behind = wallRay(walls, it.pos, [-f[0], -f[1]]) - size[1] / 2;
    if (behind >= -ANCHOR_IN && behind <= ANCHOR_MM) {
      const k = (want[1] - size[1]) / 2;                         // 뒷면 = pos − f·d/2 그대로 → 새 가운데 = pos + f·(d새 − d옛)/2
      if (k) it.pos = [Math.round(it.pos[0] + f[0] * k) || 0, Math.round(it.pos[1] + f[1] * k) || 0];   // || 0: −0 없이
    }
    size = want.slice(0, 3);
  }
  it.size = size;
  return JSON.stringify([it.size, it.rot, it.pos]) !== before;
}

// 짝 표 → 템플릿(순수 · 복사본). 아이템은 id로, 없으면 자리·이름으로 찾는다. 바꾸는 것: productId · code · kind · (기존 제품 색 그대로면) color · 설비 씨앗(reseed)
// · dxfProduct 떼기 — 구입목록 짝은 사람이 고른 제품이다(itemOps.replaceProduct와 같은 규칙: 같은 제품이어도 뗀다. 남기면 estimate.isDrawnItem이 0원으로 센다).
// remap-samples가 바꾼 엑셀 제품이 마침 구입 제품과 같은 도면 기구(세정대·옷장 등)는 제품은 그대로 두고 dxfProduct만 뗀다. 이어서 짝지은 기구마다
// fitItem(크기·회전 · 위)을 돌리고, 짝 표 밖에서 모델이 서는 기구(extra)에도 돌린다. 건너뛰는 것 = 이미 그 제품이고 도면 기구가 아니며 크기·회전도
// 맞는 것 — 다시 돌리면 0(멱등). changed = 무엇이든 바뀐 기구 수 · fitted = 그 가운데 크기·회전이 바뀐 수.
// 짝 표는 손으로 고치므로 먼저 전부 검사하고 아이템을 찾은 뒤에야 고친다: pos·name 없는 짝 · 같은 itemId 두 번 · 템플릿에 없는 아이템 ·
// 두 짝이 같은 아이템(자리·이름으로 찾은 것 포함) · 카탈로그에 없는 제품이면 아무것도 바꾸지 않고 오류.
// 목표 크기(fitItem want) = 짝 번호(pr.no)의 구입목록 행 엑셀 규격(rows = purchaseData.rows) — 같은 식별번호라도 행마다 규격이 다르다(57 곡물받침대
// 900×600 · 58은 900×700 · 52 작업대 900×600 · 102는 750×750). 행이 없거나 크기 없으면 제품 크기.
export function applyMap(spec, map, byId = productById, rows = purchase.rows) {
  const rowSize = new Map(rows.filter(r => goodSize(r.size)).map(r => [r.no, r.size]));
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
  const walls = out.floors[0].walls ?? [];
  const orig = new Map(items.map(it => [it, { pos: [...it.pos], size: [...it.size], rot: it.rot ?? 0 }]));   // 밀기(nudgeGrown)가 볼 옛 발자국
  let changed = 0, fitted = 0;
  for (const [pr, it] of todo) {
    let c = false;
    if (it.productId !== pr.productId) {
      const old = byId(it.productId), np = byId(pr.productId);
      if (old && it.color === old.color) it.color = np.color;
      it.productId = np.id; it.code = np.code; it.kind = np.kind;
      delete it.dxfProduct;
      reseed(it, old, np);
      c = true;
    } else if (it.dxfProduct === it.productId) { delete it.dxfProduct; c = true; }
    const p = byId(it.productId);
    if (it.code !== p.code || it.kind !== p.kind) { it.code = p.code; it.kind = p.kind; c = true; }   // 제품 코드가 바뀐 뒤(변형 코드 2026-11-27)에도 맞춘다
    if (fitItem(it, p, walls, { want: rowSize.get(pr.no) ?? p.size, others: neighbors(items, it), drawn: pr.drawn })) { fitted++; c = true; }
    if (c) changed++;
  }
  // 짝 표 밖에서 모델(제품 asset)이 서는 기구도 같은 크기·회전 규칙(2026-11-09: 신상중 템플릿에는 없다 — extra 0 · 테스트가 지킨다).
  const extra = items.filter(it => !hit.has(it) && byId(it.productId)?.asset);
  for (const it of extra) if (fitItem(it, byId(it.productId), walls)) { fitted++; changed++; }
  return { spec: out, changed, fitted, extra: extra.length, nudged: nudgeGrown(items, walls, orig) };
}

// ── 밀기(2026-11-27 · 엑셀 규격) ─────────────────────────────────────────────────────────────────────────────────────────────────
// 규격이 도면 그림보다 커진 바닥 기구가 벽·이웃(바닥 기구·기둥)과 새로 겹치면 겹친 깊이가 가장 작은 가까운 자리로 민다(1 mm 걸음).
// 겹친 깊이 = 겹친 다각형을 미는 기구의 로컬 두 축에 비춘 길이 가운데 짧은 것(빠져나오려면 움직일 거리). 고르는 차례 = COLLIDE_TOL 넘는 깊이의 합 →
// 그런 이웃 수(남는 겹침을 양쪽에 나눠 둘 다 붉게 하지 않게) → 맞춘 자리에서 가까운 쪽. 넓이로 재면 겹친 길이를 줄이려 다른 축으로 미끄러진다
// (취반기 두 대의 2 mm를 줄이려 한 대를 깊이 쪽으로 100 밀었다). COLLIDE_TOL = 앱 충돌 판정(geom/collide.js obbOverlap tol 1 mm)과 같다 — 취반기
// 두 대(도면 570 간격 · 규격 너비 572)는 2 mm 겹쳐 앱이 붉은 충돌 상자를 띄웠다 → 1 mm 민다. 미는 범위 = 커진 축마다 새 발자국이 옛 발자국을 덮는 범위(옛 가운데 ± 커진 만큼의
// 반) — 도면이 비워 둔 자리를 벗어나 멀리 가지 않는다 · 줄었거나 같은 축은 맞춘 자리(뒷면 맞춤) 그대로. 전부터(도면에서) 겹쳐 있던 이웃·벽은 셈하지
// 않는다(도면 아래 기구 등). 벽 부착·천장·문·창·개구부는 밀지도 막지도 않는다. 다시 돌리면 커진 것이 없어 0(멱등).
// 신상중(2026-11-27): 민 것 둘 — 22 세미기 600 → 756(벽·세정대에서 떨어짐) · 53 고정식 작업대 1200 → 1500(선반과 튀김 운반차 사이가 1465뿐이라
// 선반과 겹친 채 남는다 — 사람이 옮길 자리) · 취반기 1 mm.
const NUDGE_EPS = 1, COLLIDE_TOL = 1;   // mm² · mm
const polyArea = P => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
const ccw = P => (polyArea(P) < 0 ? [...P].reverse() : P);
// 볼록 다각형 둘이 겹친 넓이(mm²).
export const overlapArea = (P, Q) => { const X = overlapPoly(P, Q); return X.length >= 3 ? Math.abs(polyArea(X)) : 0; };
// 볼록 다각형 둘이 겹친 다각형(Sutherland–Hodgman 자르기 · 없으면 점 3개 미만).
function overlapPoly(P, Q) {
  let out = ccw(P); const C = ccw(Q);
  for (let i = 0; i < C.length && out.length; i++) {
    const a = C[i], b = C[(i + 1) % C.length], inp = out, side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    out = [];
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
  }
  return out;
}
// 겹친 깊이(mm): 겹친 다각형을 축 ex·ey에 비춘 길이 가운데 짧은 것 · 넓이가 NUDGE_EPS 이하면 0.
function overlapDepth(P, Q, ex, ey) {
  const X = overlapPoly(P, Q);
  if (X.length < 3 || Math.abs(polyArea(X)) <= NUDGE_EPS) return 0;
  const len = e => { const t = X.map(p => p[0] * e[0] + p[1] * e[1]); return Math.max(...t) - Math.min(...t); };
  return Math.min(len(ex), len(ey));
}
const wallPoly = w => {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w.thickness / 2, ny = dx / L * w.thickness / 2;
  return [[w.a[0] + nx, w.a[1] + ny], [w.b[0] + nx, w.b[1] + ny], [w.b[0] - nx, w.b[1] - ny], [w.a[0] - nx, w.a[1] - ny]];
};
const boxOf = P => [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
const boxHit = (a, b, m = 0) => a[0] - m < b[2] && b[0] - m < a[2] && a[1] - m < b[3] && b[1] - m < a[3];
const isSolid = it => it.attach !== 'wall' && it.attach !== 'ceiling' && !['door', 'window', 'opening'].includes(it.kind) && goodSize(it.size);
// 이웃 기구 바닥 네모(fitItem others · 앞이 트인 쪽 재기): 바닥 기구·기둥 가운데 이 기구와 지금 겹치지 않는 것(도면 아래 기구 등은 뺀다).
function neighbors(items, it) {
  const me = itemCorners(it);
  return items.filter(x => x !== it && isSolid(x)).map(itemCorners).filter(P => overlapArea(me, P) <= NUDGE_EPS);
}
function nudgeGrown(items, walls, orig) {
  const solid = items.filter(isSolid);
  const wallPs = walls.filter(w => !w.virtual).map(wallPoly);
  let n = 0;
  for (const it of solid) {
    const o = orig.get(it); if (!o || it.kind === 'column') continue;
    const r = RAD(it.rot ?? 0), ex = [Math.cos(r), Math.sin(r)], ey = [-Math.sin(r), Math.cos(r)];   // 로컬 x·y 축(itemCorners와 같은 회전)
    const oc = itemCorners(o), half = e => Math.max(...oc.map(p => Math.abs((p[0] - o.pos[0]) * e[0] + (p[1] - o.pos[1]) * e[1])));
    const gw = it.size[0] - 2 * half(ex), gd = it.size[1] - 2 * half(ey);
    if (gw <= 0.5 && gd <= 0.5) continue;
    const reach = Math.max(gw, gd, 0), me = boxOf(itemCorners(it)), oc0 = oc;
    const others = solid.filter(x => x !== it && boxHit(me, boxOf(itemCorners(x)), reach) && overlapArea(oc0, itemCorners(orig.get(x) ?? x)) <= NUDGE_EPS).map(itemCorners);
    const obst = [...others, ...wallPs.filter(P => boxHit(me, boxOf(P), reach) && overlapArea(oc0, P) <= NUDGE_EPS)];
    const at = (u, v) => [o.pos[0] + u * ex[0] + v * ey[0], o.pos[1] + u * ex[1] + v * ey[1]];
    const cost = (u, v) => {   // [COLLIDE_TOL 넘는 깊이 합, 그런 이웃 수]
      const C = itemCorners({ ...it, pos: at(u, v) }), ds = obst.map(P => overlapDepth(C, P, ex, ey) - COLLIDE_TOL).filter(x => x > 1e-6);
      return [ds.reduce((s, x) => s + x, 0), ds.length];
    };
    const d = [it.pos[0] - o.pos[0], it.pos[1] - o.pos[1]], u0 = d[0] * ex[0] + d[1] * ex[1], v0 = d[0] * ey[0] + d[1] * ey[1];
    const c0 = cost(u0, v0);
    if (c0[0] <= 0) continue;
    // 범위 끝은 1e-6 여유(돌린 기구는 cos·sin 부동소수로 커진 만큼이 1.9999…가 돼 ±1이 0으로 잘렸다 — 취반기 rot 270)
    const span = (g, c) => (g > 0.5 ? [Math.ceil(-g / 2 - 1e-6), Math.floor(g / 2 + 1e-6)] : [c, c]), [ua, ub] = span(gw, u0), [va, vb] = span(gd, v0);
    let best = [...c0, 0, u0, v0];
    for (let u = ua; u <= ub; u += gw > 0.5 ? 1 : Infinity) for (let v = va; v <= vb; v += gd > 0.5 ? 1 : Infinity) {
      const [a, b] = cost(u, v), dist = Math.hypot(u - u0, v - v0);
      if (a < best[0] - 1e-6 || (a <= best[0] + 1e-6 && (b < best[1] - 1e-6 || (b <= best[1] + 1e-6 && dist < best[2])))) best = [a, b, dist, u, v];
    }
    const p = at(best[3], best[4]).map(x => Math.round(x) || 0);
    if (p[0] !== it.pos[0] || p[1] !== it.pos[1]) { it.pos = p; n++; }
  }
  return n;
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
  const entry = corpus().find(d => d.id === 'sinsang-A'), path = entry && fileOf(entry);
  if (!path) throw new Error('DXF가 없다 — ../dxf(DXF_DIR)에 신상중 급식기구 배치도 · tools/dxf-corpus/corpus.json에 sinsang-A');
  const r = await runDrawing(entry, { roles: await loadRoles(resolve(APP, 'tools/dxf-corpus/roles'), 'sinsang-A'), dividers: false, equipment: true });
  if (!r || r.error) throw new Error(`가져오기 실패: ${JSON.stringify(r?.error ?? r)}`);
  // DXF 좌표 → 앱 좌표 · 도면 상자 안 판정: lib.runDrawing이 치수·면적 적합에 쓰는 toApp · near 그대로(같은 식을 두 곳에 두지 않는다).
  const clean = t => String(t.text ?? '').replace(/\s+/g, ' ').trim();
  const labels = (await explodeRaw(readFileSync(path))).texts.filter(t => LABEL_LAYERS.includes(t.layer) && /^\d{1,3}$/.test(clean(t)))
    .map(t => ({ no: Number(clean(t)), p: r.toApp(t.p).map(Math.round) })).filter(l => r.near(l.p));
  const spec = JSON.parse(readFileSync(SAMPLE, 'utf8'));
  const res = matchLabels(labels, spec.floors[0].items, purchase.rows, id => productById(id)?.shape);
  const map = { source: path.split(/[\\/]/).pop(), generatedAt: new Date().toISOString().slice(0, 10), labels: labels.length, ...res };
  writeFileSync(MAP, JSON.stringify(map, null, 1) + '\n');
  await reviewImages(spec, map);
  console.log(`번호 글자 ${labels.length} · 짝 ${res.pairs.length}(약한 ${res.pairs.filter(p => p.weak).length}) · 기구 못 찾음 ${res.lost.length} · 행 없는 번호 ${res.noRow.join(',') || '없음'} · 수량 차 ${res.counts.length}`);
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
