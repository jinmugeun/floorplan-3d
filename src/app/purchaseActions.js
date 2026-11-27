// 구입목록 엑셀 적용의 배선(2026-11-27 · "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). 두 길이 같은 apply를 쓴다:
//  ① DXF 가져오기 창에서 엑셀을 함께 고른 때 — dxfActions.onImported가 가져온 프로젝트로 바꾼(swap) 바로 뒤에 부른다.
//  ② 더보기 메뉴 "구입목록 엑셀 적용…" — 지금 프로젝트(가져올 때 남긴 구입 번호 글자 meta.purchaseLabels)에 엑셀을 적용한다.
// 적용은 스토어 dispatch 한 번 = 되돌리기 한 단계다(①이면 Ctrl+Z가 엑셀 적용만 되돌리고 가져온 도면은 남는다). 결과 창은 열린 모달(검토 창)이 닫힌 뒤 뜬다.
// 무거운 짝짓기 코드(purchase/project.js)와 엑셀 읽기(purchase/excel.js · xlsx)는 쓸 때 불러온다(첫 화면 번들에 넣지 않는다).
import { whenNoModal } from '../ui/dialogBase.js';
import { purchaseReport, purchaseNotice, pickPurchaseFile } from '../ui/purchaseDialog.js';
import { PURCHASE_NO_LABELS, PURCHASE_FAILED, PURCHASE_READ_FAILED, PURCHASE_APPLIED } from '../ui/purchaseMessages.js';
import { storedLabels } from '../purchase/labels.js';

const readFile = async f => { const { readPurchaseExcel } = await import('../purchase/excel.js'); return readPurchaseExcel(await f.arrayBuffer(), { fileName: f.name ?? '' }); };
const loadApply = async () => (await import('../purchase/project.js')).applyPurchase;

export function createPurchaseActions({ store, toast = () => {}, report = purchaseReport, notice = purchaseNotice, pick = pickPurchaseFile, read = readFile, load = loadApply } = {}) {
  const hasLabels = () => !!storedLabels(store.get().meta);
  // parsed = excel.js readPurchaseExcel 결과 → 결과 요약 | null(적용하지 않음).
  async function apply(parsed) {
    if (!parsed) return null;
    if (!hasLabels()) { whenNoModal(() => notice(PURCHASE_NO_LABELS)); return null; }
    let s = null;
    try {
      const applyPurchase = await load();
      store.dispatch(d => { s = applyPurchase(d, parsed); });
    } catch (e) { console.warn('purchase:', e?.message ?? e); toast(PURCHASE_FAILED); return null; }
    toast(PURCHASE_APPLIED(s));
    whenNoModal(() => report(s));
    return s;
  }
  // 더보기 메뉴: 번호 글자가 없으면 파일을 고르기 전에 알린다(도면을 다시 가져와야 한다).
  async function chooseAndApply() {
    if (!hasLabels()) { notice(PURCHASE_NO_LABELS); return null; }
    const f = await pick();
    if (!f) return null;
    let parsed;
    try { parsed = await read(f); } catch (e) { console.warn('purchase read:', e?.message ?? e); toast(PURCHASE_READ_FAILED(e)); return null; }
    return apply(parsed);
  }
  return { apply, chooseAndApply };
}
