// 구입목록 엑셀 읽기(2026-11-27 · 앱 — "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). xlsx(SheetJS · ≈ 1 MB)는 읽을 때만 불러온다(첫 화면 번들에 넣지 않는다).
// 학교마다 양식이 조금씩 달라 열 번호가 아니라 머리글 이름으로 시트·머리글 줄·열을 찾는다(띄어쓰기·줄바꿈·괄호 단위 무시 · 다른 이름 몇 가지).
// 행 고르기 규칙은 도구와 한 구현이다(purchase/rows.js) — 신상중 실파일은 도구(고정 열 COL)와 같은 행이 나온다(tests/purchaseExcel.test.js).
// 규격 칸에 크기가 없는 행(신상중 41 살균수 제조장치 '20L/min' · 74 자동워터릴 '스텐15m')은 카탈로그가 아는 크기를 쓰고 알린다(catalogFill) — 모르면 그 행을 빼고 알린다.
import { purchaseRows } from './rows.js';
import { productById } from '../products/catalog.js';

const norm = v => String(v ?? '').replace(/\([^)]*\)/g, '').replace(/[\s·.:]/g, '');
// 머리글 이름 → 칸(위에서부터 처음 맞는 것 · 칸마다 왼쪽 첫 열). '구분'은 '종류' 칸이 없을 때만 종류다(신상중 구분 = 중기간경쟁제품 등).
const RULES = [
  ['no', /^(번호|순번|연번|NO)$/i], ['dwg', /^(도면번호|도면NO|도번)$/i], ['name', /^(급식기구명|기구명|품명|물품명|품목명?|제품명)$/],
  ['spec', /^규격/], ['qty', /^수량$/], ['price', /^(단가|계약단가)$/], ['contract', /^계약(방법|방식)?$/], ['kid', /^(물품)?식별번호$/],
  ['kind', /^종류$/], ['group', /^구분$/], ['vendor', /^(업체명?|제조사|공급업체|납품업체)$/], ['loc', /위치$/],
];
// 머리글 줄 → 열 번호표 { no, dwg, name, spec, … } | null(품명·규격이 없으면 표가 아니다 · 아는 칸이 넷 미만이어도).
export function headerCols(row) {
  const col = {};
  (row ?? []).forEach((v, i) => { const h = norm(v); if (!h) return; const hit = RULES.find(([k, re]) => !(k in col) && re.test(h)); if (hit) col[hit[0]] = i; });
  if (col.name == null || col.spec == null || Object.keys(col).length < 4) return null;
  if (col.kind == null && col.group != null) col.kind = col.group;
  delete col.group;
  return col;
}
// 시트 행(aoa) → { head: 머리글 줄 번호, col } | null(앞 30줄 안에서).
export function findTable(aoa) {
  for (let i = 0; i < Math.min(30, aoa.length); i++) { const col = headerCols(aoa[i]); if (col) return { head: i, col }; }
  return null;
}
// 학교 이름 = 머리글 위 첫 글자 칸에서 '급식기구 구입목록 …'을 뗀 것('경산 신상중 급식기구 구입목록 (전체)' → '경산 신상중') · 없으면 파일 이름(확장자 뺌).
export function schoolOf(aoa, head, fileName = '') {
  for (const r of aoa.slice(0, head)) for (const v of r ?? []) {
    if (typeof v !== 'string' || !/[가-힣A-Za-z]/.test(v)) continue;
    const s = v.replace(/\s+/g, ' ').replace(/\s*(급식\s*)?(기구\s*)?구입\s*목록.*$/, '').trim();
    if (s) return s;
  }
  return String(fileName).replace(/\.[^.]+$/, '') || '구입목록';
}
const tableError = () => Object.assign(new Error('구입목록 표(품명·규격 머리글)를 찾지 못했다'), { code: 'no-table' });

// 규격 칸에 크기가 없는 행의 크기(앱): 같은 식별번호 제품이 카탈로그에 있으면 그 크기 · 식별번호가 없으면 같은 번호·같은 이름(공백 무시)의
// 학교 구입 제품(ss-<번호> — 신상중 purchaseData)이 있으면 그 크기. 도구의 SIZE_FILL(사람이 근거를 단 값)이 카탈로그에 들어간 것을 다시 쓴다.
const bare = s => String(s ?? '').replace(/\s+/g, '');
export function catalogFill(c) {
  const p = c.kid ? productById(`k-${c.kid}`) : productById(`ss-${Number(c.no)}`);
  return p && (c.kid || bare(p.name) === bare(c.name)) ? p.size : null;
}

// 시트들 [{ name, aoa }] → { rows, issues, school, sheet, fileName }(순수). 표가 있는 시트 가운데 이름에 '전체'가 든 것, 없으면 행이 가장 많은 것.
// issues = 표 문제(noKind 종류 칸 없음 → 모든 행을 기구로 · noDwg 도면번호 칸 없음 → 번호 글자와 짝을 지을 수 없다 · noContract) + 행 문제(rows.js).
export function parsePurchaseSheets(sheets, { fileName = '', fill = catalogFill } = {}) {
  const found = sheets.map(s => ({ s, t: findTable(s.aoa ?? []) })).filter(x => x.t);
  if (!found.length) throw tableError();
  const best = found.find(x => /전체/.test(x.s.name)) ?? found.reduce((a, b) => (b.s.aoa.length - b.t.head > a.s.aoa.length - a.t.head ? b : a));
  const { head, col } = best.t, issues = [];
  if (col.kind == null) issues.push({ code: 'noKind' });
  if (col.dwg == null) issues.push({ code: 'noDwg' });
  if (col.contract == null) issues.push({ code: 'noContract' });
  const rows = purchaseRows(best.s.aoa.slice(head + 1), { col, fill, onIssue: i => issues.push(i), anyKind: col.kind == null });
  return { rows, issues, school: schoolOf(best.s.aoa, head, fileName), sheet: best.s.name, fileName };
}

let xlsx = null;
const loadXlsx = async () => { if (!xlsx) { const m = await import('xlsx'); xlsx = m.read ? m : m.default; } return xlsx; };
// 엑셀 바이트(ArrayBuffer) → parsePurchaseSheets 결과. 읽지 못하면 code 'bad-file', 표가 없으면 'no-table'인 오류를 던진다(부르는 쪽이 문구로 바꾼다).
export async function readPurchaseExcel(buf, opts = {}) {
  const X = await loadXlsx();
  let wb;
  try { wb = X.read(buf, { type: 'array' }); } catch (e) { throw Object.assign(new Error(`엑셀을 읽지 못했다: ${e?.message ?? e}`), { code: 'bad-file' }); }
  const sheets = (wb.SheetNames ?? []).map(name => ({ name, aoa: X.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' }) }));
  return parsePurchaseSheets(sheets, opts);
}
