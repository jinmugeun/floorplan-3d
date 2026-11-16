// @vitest-environment jsdom
// 오른쪽 클릭 = 메뉴, 오른쪽 끌기 = 화면 이동(메뉴 없음) — 2026-11-16 사용자 "오른쪽 클릭 꾹 누르고 움직이면 화면이 이동하는데 설정(메뉴)이 뜬다".
// 브라우저마다 contextmenu가 오는 때가 다르다: Windows는 놓은 뒤, macOS·Linux는 누를 때. 두 순서 모두 같은 결과여야 한다.
import { test, expect } from 'vitest';
import { attachRightClickMenu, MENU_DRAG_PX } from '../src/ui/rightClick.js';

function setup() {
  const dom = document.createElement('div'); document.body.appendChild(dom);
  const opened = [];
  const off = attachRightClickMenu(dom, ev => opened.push([ev.clientX, ev.clientY]));
  const fire = (type, x = 0, y = 0, extra = {}) => { const ev = new MouseEvent(type, { button: 2, clientX: x, clientY: y, cancelable: true, bubbles: true }); for (const [k, v] of Object.entries(extra)) Object.defineProperty(ev, k, { value: v }); dom.dispatchEvent(ev); return ev; };
  return { dom, opened, off, fire };
}

test('Windows 순서 · 제자리 클릭(누름 → 놓음 → contextmenu)이면 메뉴가 한 번 뜨고 브라우저 메뉴는 막는다', () => {
  const { opened, fire } = setup();
  fire('pointerdown', 100, 100); fire('pointerup', 101, 100);
  const ev = fire('contextmenu', 101, 100);
  expect(opened).toEqual([[101, 100]]);
  expect(ev.defaultPrevented).toBe(true);
});
test('Windows 순서 · 오른쪽 끌기(화면 이동)는 메뉴를 열지 않는다', () => {
  const { opened, fire } = setup();
  fire('pointerdown', 100, 100); fire('pointermove', 160, 130); fire('pointerup', 220, 160);
  const ev = fire('contextmenu', 220, 160);
  expect(opened).toEqual([]);
  expect(ev.defaultPrevented).toBe(true);
  fire('pointerdown', 50, 50); fire('pointerup', 50, 50); fire('contextmenu', 50, 50);   // 다음 제자리 클릭은 다시 열린다
  expect(opened).toEqual([[50, 50]]);
});
test(`${MENU_DRAG_PX} px 이하의 손떨림은 클릭이다`, () => {
  const { opened, fire } = setup();
  fire('pointerdown', 100, 100); fire('pointermove', 100 + MENU_DRAG_PX, 100); fire('pointerup', 100 + MENU_DRAG_PX, 100); fire('contextmenu', 100 + MENU_DRAG_PX, 100);
  expect(opened.length).toBe(1);
});
test('macOS·Linux 순서 · contextmenu가 누를 때 오면 놓을 때까지 미뤄, 제자리면 열고 끌었으면 버린다', () => {
  const a = setup();
  a.fire('pointerdown', 10, 10); a.fire('contextmenu', 10, 10);
  expect(a.opened).toEqual([]);                  // 아직 모른다
  a.fire('pointerup', 10, 10);
  expect(a.opened).toEqual([[10, 10]]);          // 누른 자리에서 연다
  const b = setup();
  b.fire('pointerdown', 10, 10); b.fire('contextmenu', 10, 10); b.fire('pointermove', 90, 40); b.fire('pointerup', 90, 40);
  expect(b.opened).toEqual([]);
  b.fire('contextmenu', 5, 5);                    // 끈 뒤의 키보드 메뉴 키는 그대로 열린다
  expect(b.opened).toEqual([[5, 5]]);
});
test('키보드 메뉴 키(누름 없이 contextmenu)와 터치 길게 누르기는 바로 연다', () => {
  const { opened, fire } = setup();
  fire('contextmenu', 7, 7);
  fire('pointerdown', 20, 20); fire('contextmenu', 20, 20, { pointerType: 'touch' });
  expect(opened).toEqual([[7, 7], [20, 20]]);
});
test('왼쪽·가운데 버튼은 끌기 판정에 끼지 않고, 떼어 내면 더 듣지 않는다', () => {
  const { opened, fire, dom, off } = setup();
  dom.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 0, clientY: 0 }));
  dom.dispatchEvent(new MouseEvent('pointermove', { button: 0, clientX: 300, clientY: 0 }));
  fire('contextmenu', 300, 0);
  expect(opened).toEqual([[300, 0]]);
  off(); fire('contextmenu', 1, 1);
  expect(opened.length).toBe(1);
});
