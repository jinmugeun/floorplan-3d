// 퇴식구 상부 유리창의 속성 줄(2026-12-09 사용자 "유리창 너비를 정할 수 있게"): 유리 칸 너비(가운데 칸) · 실제 칸 너비들.
// 가운데 칸은 정한 너비 그대로 · 남는 폭은 양 끝 두 칸이 똑같이 나눈다(geom/finish.transomWidths — 3D와 같은 값). 바꾸면 propsApply의 일반 길로
// updateItem({ pane }) → normalizeItem이 PANE_MIN ~ PANE_MAX로 맞춘다.
import { isTransom, paneOf, transomWidths, TRANSOM } from '../geom/finish.js';
import { field, lenField, withUnit } from './fieldUtils.js';
import { fmtLen } from '../util/units.js';

export function transomPaneText(it, units = 'mm') {
  const w = transomWidths(it.size[0], paneOf(it)), n = w.length;
  return n <= 2 ? `${fmtLen(w[0], units)} × ${n} (똑같이)` : `양 끝 ${fmtLen(w[0], units)} · 가운데 ${fmtLen(paneOf(it), units)} × ${n - 2}`;
}

export function transomRowsHtml(it, { units = 'mm', showUnit = false } = {}) {
  if (!isTransom(it)) return '';
  return lenField(withUnit('유리 칸 너비', units, showUnit), 'pane', paneOf(it), TRANSOM.PANE_MIN, TRANSOM.PANE_MAX, false, units)
    + field('칸', `<output data-transom-panes>${transomPaneText(it, units)}</output>`);
}
