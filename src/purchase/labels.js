// 구입 번호 글자(2026-11-27 · 구입목록 엑셀 자동 배치): 도면의 숫자 글자 가운데 레이어 이름에 '구입'(미구입 빼고)·'재사용'이 든 것 = 구입목록 '도면번호'
// (신상중 급식-기구구입 · 급식-재사용 · 미구입 레이어는 사지 않은 후드다). DXF 워커가 가져오기 때 앱 좌표로 모아 project.meta.purchaseLabels에 넣고
// (엑셀을 나중에 적용해도 된다), 도구(tools/products/sinsang-remap.mjs --map)도 같은 규칙을 쓴다. 이 파일은 워커 사슬이다(DOM 없음).
export const LABEL_LAYER = /(?<!미)구입|재사용/, LABEL_TEXT = /^\d{1,3}$/, LABEL_MARGIN = 3000;
const clean = t => String(t?.text ?? '').replace(/\s+/g, ' ').trim();
export const isLabelText = t => LABEL_LAYER.test(String(t?.layer ?? '')) && LABEL_TEXT.test(clean(t));

// texts = 전개 글자 [{ text, layer, p }] · toApp = 도면 좌표 → 앱 좌표 · inside(앱 점) = 도면 안인가. 돌려줌 [{ no, p: [x, y](앱 mm 정수) }].
export function purchaseLabels(texts, toApp, inside = () => true) {
  return (texts ?? []).filter(isLabelText).map(t => ({ no: Number(clean(t)), p: toApp(t.p).map(v => Math.round(v) || 0) })).filter(l => inside(l.p));
}
// 벽 상자(앱 원점이 가운데 · size = [가로, 세로] mm) ± LABEL_MARGIN 안 — tools/dxf-corpus/lib.mjs runDrawing의 near와 같은 식(도면 상자 밖 3 m까지의 번호 글자).
export const nearBox = (size, margin = LABEL_MARGIN) => p => Math.abs(p[0]) <= size[0] / 2 + margin && Math.abs(p[1]) <= size[1] / 2 + margin;
// 저장된 번호 글자(meta.purchaseLabels = { floor: 층 id, labels }) → 쓸 수 있는 것만(불러온 파일은 사람이 고쳤을 수 있다). 없으면 null.
export function storedLabels(meta) {
  const v = meta?.purchaseLabels, list = Array.isArray(v?.labels) ? v.labels : [];
  const labels = list.filter(l => Number.isInteger(l?.no) && Array.isArray(l.p) && l.p.length === 2 && l.p.every(Number.isFinite)).map(l => ({ no: l.no, p: [l.p[0], l.p[1]] }));
  return labels.length ? { floor: typeof v.floor === 'string' ? v.floor : null, labels } : null;
}
