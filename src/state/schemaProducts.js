// 프로젝트 제품 기록의 꼴 검사(2026-11-27 · 구입목록 엑셀 자동 배치 — 펼치기는 products/projectProducts.js). normalizeProject가 부른다: 불러온·복원한 파일의
// project.products에서 꼴이 맞는 기록만 남긴다(사람이 고친 파일 · 옛 형식). id 꼴이 학교 구입 제품 꼴(k-<식별번호> · ss-<번호> · 변형 <그것>-n<번호>)이
// 아니면 버린다 — 프로젝트 기록이 문·창·엑셀 카탈로그 id를 흉내 내지 못한다(조회 차례도 카탈로그가 먼저다 — catalog.js).
import { SUB_CHIP, normSub } from '../products/kitchenRules.js';

const BASE_ID = /^(k-\d+|ss-\d+)$/;
const text = (v, max = 200) => (typeof v === 'string' && v.length <= max ? v : null);
const size3 = v => (Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= 1 && x <= 100000) ? [...v] : null);
const posInt = v => (Number.isInteger(v) && v > 0 ? v : null);

function record(r) {
  if (!r || typeof r !== 'object') return null;
  const no = posInt(r.no), size = size3(r.size), school = text(r.school) ?? '';
  if (no == null || !size || typeof r.id !== 'string') return null;
  if (r.of !== undefined) {
    if (typeof r.of !== 'string' || !BASE_ID.test(r.of) || r.id !== `${r.of}-n${no}`) return null;
    return { id: r.id, of: r.of, no, size, round: !!r.round, school };
  }
  const kid = r.kid == null || r.kid === '' ? null : (typeof r.kid === 'string' && /^\d+$/.test(r.kid) ? r.kid : undefined);
  const name = text(r.name);
  if (kid === undefined || !name || !name.trim() || r.id !== (kid ? `k-${kid}` : `ss-${no}`)) return null;
  if (!(Number.isFinite(r.price) && r.price >= 0)) return null;
  const sub = typeof r.sub === 'string' && normSub(r.sub) in SUB_CHIP ? r.sub : '';
  return { id: r.id, kid, no, name, size, round: !!r.round, price: r.price, contract: text(r.contract) ?? '', vendor: text(r.vendor) ?? '', sub, school };
}

// 값 → 기록 목록(같은 id는 앞의 것) | undefined(배열이 아니거나 남은 것이 없으면 — 키 없이 저장된다).
export function normalizeProjectProducts(v) {
  if (!Array.isArray(v)) return undefined;
  const out = [], ids = new Set();
  for (const r of v) { const x = record(r); if (x && !ids.has(x.id)) { ids.add(x.id); out.push(x); } }
  return out.length ? out : undefined;
}
