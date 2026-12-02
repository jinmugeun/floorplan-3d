// 짝 적용(순수 · 아이템을 제자리에서 고친다 — 2026-11-27 tools/products/sinsang-remap.mjs applyMap의 본체를 앱으로 옮겼다: 도구와 앱이 한 구현).
// 도구 applyMap(짝 표 검사 · 복사본 · 템플릿)과 앱 applyPurchase(purchase/project.js · 스토어 한 단계)가 이것을 부른다.
// 바꾸는 것: productId · code · kind · (기존 제품 색 그대로면) color · 설비 씨앗(reseed) · dxfProduct 떼기 — 구입목록 짝은 사람이 고른 제품이다
// (itemOps.replaceProduct와 같은 규칙: 같은 제품이어도 뗀다. 남기면 estimate.isDrawnItem이 0원으로 센다). 자리·이름·dxfBlock은 그대로.
// 이어서 짝지은 기구마다 fitItem(purchase/fit.js — 크기 = 그 짝 번호의 구입목록 행 엑셀 규격 · 회전 · 벽 등지기)을 돌리고, 커져서 새로 겹치면 민다(nudge.js).
import { fitItem, goodSize } from './fit.js';
import { neighbors, nudgeGrown } from './nudge.js';

// 설비 씨앗: 설비가 되면 새 씨앗을 달고, 이미 설비면 기존 씨앗 값 그대로인 칸(또는 빈 칸)만 새 값으로. 설비가 아니게 되면 뗀다.
// 기존 제품이 없으면(카탈로그에서 빠진 id) 빈 칸만 채운다. tools/products/remap-samples.mjs도 쓴다.
export function reseed(it, old, np) {
  if (!np.equip) { delete it.props; return; }
  if (!it.props) { it.props = { ...np.equip }; return; }
  for (const [k, v] of Object.entries(np.equip)) if (it.props[k] === undefined || it.props[k] === old?.equip?.[k]) it.props[k] = v;
}

// todo = [[짝 { no, productId, drawn? }, 아이템]] · byId(제품 id) → 제품 · rows = 구입목록 행(목표 크기 = 짝 번호 행의 엑셀 규격 — 같은 식별번호라도
// 행마다 다르다: 57 곡물받침대 900×600 · 58은 900×700 · 행이 없거나 크기 없으면 제품 크기).
// extra: 짝 밖에서 모델(제품 asset)이 서는 기구도 같은 크기·회전 규칙으로 맞추나(도구 템플릿 = 참 · 앱 = 거짓 — 구입목록이 짝짓지 않은 기구는 건드리지 않는다).
// 돌려줌 { changed: 무엇이든 바뀐 기구 수, fitted: 그 가운데 크기·회전이 바뀐 수, extra: 짝 밖 모델 기구 수, nudged: 민 수 }.
// 건너뛰는 것 = 이미 그 제품이고 도면 기구가 아니며 크기·회전도 맞는 것 — 다시 돌리면 0(멱등).
export function applyPairs(items, walls, todo, { byId, rows = [], extra = true } = {}) {
  const rowSize = new Map(rows.filter(r => goodSize(r.size)).map(r => [r.no, r.size]));
  const hit = new Set(todo.map(([, it]) => it));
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
    if (it.code !== p.code || it.kind !== p.kind) { it.code = p.code; it.kind = p.kind; c = true; }
    // 벽걸이 기본 각도(productTuning.js · 2026-12-02 워터릴 "기본세팅"): 각도 값이 하나도 없는 짝에만(DXF 가져오기는 처음부터 그 제품으로 들어온다) — 사람이 돌린 각도는 그대로 둔다
    if (p.wallAngles && it.attach === 'wall' && it.wallId && !['swing', 'tilt', 'roll'].some(k => k in it)) { Object.assign(it, p.wallAngles); c = true; }   // 제품 코드가 바뀐 뒤(변형 코드 2026-11-27)에도 맞춘다
    if (fitItem(it, p, walls, { want: rowSize.get(pr.no) ?? p.size, others: neighbors(items, it), drawn: pr.drawn })) { fitted++; c = true; }
    if (c) changed++;
  }
  const more = extra ? items.filter(it => !hit.has(it) && byId(it.productId)?.asset) : [];
  for (const it of more) if (fitItem(it, byId(it.productId), walls)) { fitted++; changed++; }
  return { changed, fitted, extra: more.length, nudged: nudgeGrown(items, walls, orig) };
}
