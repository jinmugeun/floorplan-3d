// 검토 창의 '구입목록 엑셀(선택)' 칸(2026-11-27 · "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). 고르면 곧바로 읽어(xlsx는 그때 불러온다) 몇 행 ·
// 경고 몇인지 그 아래 줄에 적는다. [가져오기]는 result()를 기다려 읽은 결과(못 읽었으면 null — 엑셀 없이 가져온다)를 onImported로 넘긴다.
// 마지막에 고른 파일만 이긴다(읽는 동안 다른 파일을 고르면 앞의 결과는 버린다).
import { PURCHASE_READING, PURCHASE_READ, PURCHASE_READ_FAILED } from './purchaseMessages.js';

const readExcel = async f => { const { readPurchaseExcel } = await import('../purchase/excel.js'); return readPurchaseExcel(await f.arrayBuffer(), { fileName: f.name ?? '' }); };

export function purchaseField(input, info, { read = readExcel } = {}) {
  let job = null;
  const show = (text, bad = false) => { info.textContent = text ?? ''; info.hidden = !text; info.classList.toggle('warn', bad); };
  function load(file) {
    if (!file) { job = null; show(''); return; }
    show(PURCHASE_READING);
    const p = job = Promise.resolve().then(() => read(file)).then(
      r => { if (job === p) show(PURCHASE_READ(r)); return job === p ? r : null; },
      e => { console.warn('purchase read:', e?.message ?? e); if (job === p) show(PURCHASE_READ_FAILED(e), true); return null; });
  }
  input.addEventListener('change', () => load(input.files?.[0] ?? null));
  return { load, result: () => job ?? Promise.resolve(null) };
}
