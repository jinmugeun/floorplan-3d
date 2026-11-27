// 구입목록 엑셀 자동 배치 문구(2026-11-27 · "구입목록 엑셀을 올리면 도면 번호대로 자동 배치"). 검토 창 칸 · 더보기 메뉴 · 알림 · 결과 창.
// 문제 코드(purchase/rows.js · excel.js가 낸다) → 사람이 읽는 한 줄은 issueText 한 곳이다.
export const DXF_PURCHASE_OPT = '구입목록 엑셀(선택)';
export const PURCHASE_READING = '구입목록을 읽는 중…';
export const PURCHASE_READ = r => `구입목록 ${r.rows.length}행${r.issues.length ? ` · 경고 ${r.issues.length}` : ''} — 가져오면 도면 번호대로 구입 제품으로 바꿉니다`;
export const PURCHASE_READ_FAILED = e => (e?.code === 'no-table' ? '구입목록 표(품명·규격 머리글)를 찾지 못했습니다' : '엑셀 파일을 읽지 못했습니다');
export const PURCHASE_MENU = '구입목록 엑셀 적용…';
export const PURCHASE_TITLE = '구입목록 자동 배치';
export const PURCHASE_NO_LABELS = '이 프로젝트에는 도면의 구입 번호 글자가 없어 구입목록을 적용할 수 없습니다. 구입 번호가 적힌 DXF 도면을 다시 가져와 주세요'
  + '(가져오기 창에서 구입목록 엑셀을 함께 고르거나, 가져온 뒤 이 메뉴로 적용합니다).';
export const PURCHASE_APPLIED = s => `구입목록 적용 — 짝 ${s.pairs}대 · 되돌리기(Ctrl+Z)로 한 번에 되돌립니다`;
export const PURCHASE_FAILED = '구입목록을 적용하지 못했습니다';
export const PURCHASE_SUMMARY = s => `구입목록 ${s.rows}행 · 짝 ${s.pairs}대 · 약한 짝 ${s.weak} · 못 찾은 번호 ${s.lost.length} · 경고 ${s.issues.length}`;
export const PURCHASE_SECTIONS = {
  relabeled: '번호 고침(번호 글자가 없는 행의 기구)', extended: '수량만큼 늘림(같은 블록의 남은 기구)', dropped: '버린 약한 짝(그 번호의 기구가 그려지지 않았다)',
  lost: '못 찾은 번호(곁에 짝지을 기구가 없다)', noRow: '구입목록에 없는 번호', counts: '수량과 짝 수가 다른 행', issues: '경고',
};
export const PURCHASE_MORE = n => `외 ${n}건`;
export const PURCHASE_OK = '확인';

// 문제 하나 → 한 줄.
export function issueText(i) {
  const at = i.no ? `${i.no}번 ${i.name ?? ''}`.trim() : (i.name ?? '');
  switch (i.code) {
    case 'size': return `${at}: 규격에 크기가 없어 뺐습니다(${i.spec || '빈칸'})`;
    case 'sizeFilled': return `${at}: 규격에 크기가 없어(${i.spec || '빈칸'}) 카탈로그 크기 ${i.size.join('×')}를 썼습니다`;
    case 'unbought': return `${at}: 미구입이라 뺐습니다`;
    case 'contract': return `${at}: 계약방법 '${i.contract || '빈칸'}'을 몰라 단가를 그대로 썼습니다`;
    case 'kid': return `${at}: 식별번호 '${i.kid}'가 숫자가 아니어서 식별번호 없이 만들었습니다`;
    case 'sub': case 'subTable': return `${at}: 어떤 기구인지 몰라 '기타'로 만들었습니다`;
    case 'noKind': return '종류(기구·가구) 칸이 없어 품명·규격이 있는 행을 모두 기구로 읽었습니다';
    case 'noDwg': return '도면번호 칸이 없어 도면의 번호 글자와 짝을 지을 수 없습니다';
    case 'noContract': return '계약방법 칸이 없어 단가를 그대로 썼습니다';
    default: return `${at}: ${i.code}`;
  }
}
