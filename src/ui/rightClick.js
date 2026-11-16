// 오른쪽 클릭 = 메뉴, 오른쪽 끌기 = 화면 이동(메뉴 없음). 2D 캔버스·3D 면 피커·3D 아이템 피커가 같은 규칙을 쓴다
// (2026-11-16 · 사용자 "오른쪽 클릭을 꾹 누르고 움직이면 화면이 이동하는데 설정(메뉴)이 뜬다" — SketchUp·Blender·Figma 계열과 같은 관례).
// contextmenu가 오는 때가 브라우저·OS마다 다르다:
//   Windows        누름 → 놓음 → contextmenu   : 그때까지 움직였는지 보고 바로 정한다.
//   macOS·Linux    누름 → contextmenu → 놓음   : 움직임을 아직 모르므로 놓을 때까지 미룬다.
//   키보드 메뉴 키 · 터치 길게 누르기              : 끌기가 아니므로 바로 연다.
// 브라우저 기본 메뉴(뒤로·새로고침…)는 캔버스에서 쓸 일이 없어 언제나 막는다.
export const MENU_DRAG_PX = 4;   // 왼쪽 클릭의 "궤도 회전은 선택이 아니다" 판정(facePick·pick3d)과 같은 값

export function attachRightClickMenu(dom, onMenu, { threshold = MENU_DRAG_PX } = {}) {
  let start = null, moved = false, pending = null;
  const down = ev => { if (ev.button !== 2) return; start = [ev.clientX, ev.clientY]; moved = false; pending = null; };
  const move = ev => { if (start && !moved && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > threshold) moved = true; };
  const up = ev => {
    if (ev.button !== 2 || !start) return;
    start = null;
    if (!pending) return;                          // Windows: 판정은 곧 올 contextmenu가 한다(moved를 남겨 둔다)
    const p = pending; pending = null;
    const wasMoved = moved; moved = false;
    if (!wasMoved) onMenu(p);
  };
  const cancel = () => { start = null; pending = null; moved = false; };
  const menu = ev => {
    ev.preventDefault();
    if (ev.pointerType === 'touch' || ev.pointerType === 'pen') { onMenu(ev); return; }   // 길게 누르기
    if (start) { pending = ev; return; }           // macOS·Linux: 놓을 때 정한다
    const wasMoved = moved; moved = false;
    if (!wasMoved) onMenu(ev);
  };
  const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['contextmenu', menu]];
  for (const [t, f] of on) dom.addEventListener(t, f);
  return () => { for (const [t, f] of on) dom.removeEventListener(t, f); };
}
