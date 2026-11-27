// 구입목록 자동 배치 결과 창 · 안내 창 · 엑셀 고르기(2026-11-27). 결과 창은 요약 한 줄(구입목록 N행 · 짝 M대 · 약한 짝 W · 못 찾은 번호 K · 경고 수)과
// 그 아래 갈래별 목록(번호 고침 · 늘림 · 버린 약한 짝 · 못 찾은 번호 · 구입목록에 없는 번호 · 수량 차 · 경고)을 보인다 — 경고는 사용자가 엑셀을 고칠 단서다.
// 모달 하나 규칙·키 캡처·포커스 트랩은 dialogBase.openModal이 맡는다. [Esc]·[Enter]·[확인]이 닫는다.
import { esc } from '../util/html.js';
import { openModal } from './dialogBase.js';
import { PURCHASE_TITLE, PURCHASE_SUMMARY, PURCHASE_SECTIONS, PURCHASE_MORE, PURCHASE_OK, issueText } from './purchaseMessages.js';

const SHOW = 40;   // 갈래마다 이만큼만 적는다(나머지는 '외 N건')
const list = items => `<ul class="purchase-list">${items.slice(0, SHOW).map(t => `<li>${esc(t)}</li>`).join('')}${items.length > SHOW ? `<li class="muted">${esc(PURCHASE_MORE(items.length - SHOW))}</li>` : ''}</ul>`;

// 결과 s(purchase/project.js applyPurchase) → 갈래 [이름, 줄들](빈 갈래는 뺀다).
export function reportSections(s) {
  const name = no => s.names?.[no] ?? s.dwgNames?.[no] ?? '';
  const dwg = no => s.dwgNames?.[no] ?? '';
  const groups = (arr, key) => { const m = new Map(); for (const x of arr) m.set(key(x), (m.get(key(x)) ?? 0) + 1); return [...m]; };
  const out = [
    ['relabeled', groups(s.relabeled ?? [], x => `${x.from} → ${x.to} ${name(x.to)}`).map(([k, n]) => `${k}${n > 1 ? ` × ${n}` : ''}`)],
    ['extended', (s.extended ?? []).map(x => `${x.no} ${name(x.no)} +${x.n}`)],
    ['dropped', groups(s.dropped ?? [], x => `${x.no} ${name(x.no)} ↔ ${x.name}`).map(([k, n]) => `${k}${n > 1 ? ` × ${n}` : ''}`)],
    ['lost', groups(s.lost ?? [], x => `${x.no} ${dwg(x.no)}`).map(([k, n]) => `${k}${n > 1 ? ` × ${n}` : ''}`)],
    ['noRow', (s.noRow ?? []).map(String)],
    ['counts', (s.counts ?? []).map(c => `${c.no} ${c.name}: 구입 ${c.qty} · 짝 ${c.got}`)],
    ['issues', (s.issues ?? []).map(issueText)],
  ];
  return out.filter(([, lines]) => lines.length);
}

export function purchaseReportHtml(s) {
  return `<div class="modal-card purchase" role="dialog" aria-modal="true" aria-label="${esc(PURCHASE_TITLE)}">
    <header><h2>${esc(PURCHASE_TITLE)}</h2></header>
    <p class="modal-body purchase-sum" name="summary">${esc(PURCHASE_SUMMARY(s))}</p>
    <div class="purchase-body">${reportSections(s).map(([k, lines]) => `<section name="${k}"><h3>${esc(PURCHASE_SECTIONS[k])} · ${lines.length}</h3>${list(lines)}</section>`).join('')}</div>
    <div class="toolbar"><button type="button" name="ok" class="primary">${esc(PURCHASE_OK)}</button></div>
  </div>`;
}

const closeKeys = { onKey(ev, { close }) { if (ev.key === 'Escape' || ev.key === 'Enter') { ev.preventDefault(); close(true); } }, onClick(ev, { close }) { if (ev.target?.name === 'ok') close(true); } };
export const purchaseReport = s => openModal('purchase', { className: 'modal purchase', html: purchaseReportHtml(s), focus: '[name="ok"]', ...closeKeys });
// 안내 한 줄(번호 글자 없음 등).
export const purchaseNotice = message => openModal('purchase', { className: 'modal confirm', focus: '[name="ok"]', ...closeKeys,
  html: `<div class="modal-card narrow" role="dialog" aria-modal="true" aria-label="${esc(PURCHASE_TITLE)}"><header><h2>${esc(PURCHASE_TITLE)}</h2></header>
    <p class="modal-body">${esc(message)}</p><div class="toolbar"><button type="button" name="ok" class="primary">${esc(PURCHASE_OK)}</button></div></div>` });

// 엑셀 파일 하나 고르기 → File | null(취소).
export function pickPurchaseFile() {
  return new Promise(resolve => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.xlsx,.xls,.xlsm';
    i.addEventListener('change', () => resolve(i.files?.[0] ?? null));
    i.addEventListener('cancel', () => resolve(null));
    i.click();
  });
}
