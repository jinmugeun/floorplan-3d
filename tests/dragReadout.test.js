// @vitest-environment jsdom
// 끄는 동안 숫자(2026-12-02 · 업계 조사: 하우즈·아키스케치는 끄는 동안 거리 숫자를 보여 준다).
import { describe, test, expect } from 'vitest';
import { infoText, createReadout } from '../src/view3d/dragReadout.js';

describe('dragReadout', () => {
  const base = { pos: [1000, 2000], z: 1200, size: [400, 300, 600] };
  test('이동: 높이와 바뀐 만큼(단위 설정) · 옮긴 거리 · 화면 왼쪽·오른쪽 벽까지 · 바닥 위 자유 이동', () => {
    expect(infoText({ move: 'y' }, base, { z: 1450 })).toBe('바닥에서 1450 mm (+250)');
    expect(infoText({ move: 'y' }, base, { z: 1000 })).toBe('바닥에서 1000 mm (−200)');
    expect(infoText({ move: 'y' }, base, { z: 1200 })).toBe('바닥에서 1200 mm');
    expect(infoText({ move: 'y' }, base, { z: 1219.2 }, { units: 'ftin' })).toBe('바닥에서 4\' 0" (+0.8")');
    expect(infoText({ move: 'x' }, base, { pos: [1350, 2000] }, { gaps: [1040, 2580.4] })).toBe('350 mm 옮김 · 벽까지 ◀ 1040 · 2580 ▶');
    expect(infoText({ move: 'x' }, base, { pos: [1350, 2000] }, { gaps: [null, null] })).toBe('350 mm 옮김');
    expect(infoText({ move: 'wall' }, base, { z: 1300, pos: [1100, 2000] }, { gaps: [null, 500] })).toBe('바닥에서 1300 mm (+100) · 벽까지 ◀ – · 500 ▶');
    expect(infoText({ move: 'floor' }, base, { pos: [1320, 1880] })).toBe('도면 가로 +320 · 세로 −120 mm');
  });
  test('크기: 한 축이면 그 축과 바뀐 만큼 · 여럿이면 셋과 배율 — 돌리기: 이름과 각도', () => {
    expect(infoText({ size: 'w' }, base, { size: [470, 300, 600] })).toBe('너비 470 mm (+70)');
    expect(infoText({ size: 'h' }, base, { size: [400, 300, 450] })).toBe('높이 450 mm (−150)');
    expect(infoText({ size: 'w' }, base, { size: [800, 600, 1200] })).toBe('너비 800 × 깊이 600 × 높이 1200 mm (200%)');
    expect(infoText({ size: 'all' }, base, { size: [200, 150, 300] })).toBe('너비 200 × 깊이 150 × 높이 300 mm (50%)');
    expect([['swing', -15], ['rot', 30], ['tilt', 20], ['roll', -10]].map(([turn, value]) => infoText({ turn, value }, base, {}))).toEqual(['벽에서 -15°', '회전 30°', '숙임 20°', '눕힘 -10°']);
  });
  test('커서 오른쪽 아래에 뜨고, 숨기면 사라지며, 클릭을 가로채지 않는다', () => {
    const r = createReadout();
    r.show('바닥에서 1200 mm', 300, 200);
    const el = r.el();
    expect(el.textContent).toBe('바닥에서 1200 mm');
    expect([el.style.left, el.style.top, el.style.pointerEvents, el.hidden]).toEqual(['316px', '216px', 'none', false]);
    r.hide();
    expect(el.hidden).toBe(true);
    r.destroy();
    expect(document.body.contains(el)).toBe(false);
  });
});
