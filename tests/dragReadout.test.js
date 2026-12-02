// @vitest-environment jsdom
// 끄는 동안 숫자(2026-12-02 · 업계 조사: 하우즈·아키스케치는 끄는 동안 거리 숫자를 보여 준다).
import { describe, test, expect } from 'vitest';
import { readoutText, createReadout } from '../src/view3d/dragReadout.js';

describe('dragReadout', () => {
  test('글자: 높이(단위 설정) · 벽에서 돌린 각도', () => {
    expect(readoutText({ z: 1200 })).toBe('바닥에서 1200 mm');
    expect(readoutText({ swing: 30 })).toBe('벽에서 30°');
    expect(readoutText({ swing: -15 })).toBe('벽에서 -15°');
    expect(readoutText({ z: 1219.2 }, { units: 'ftin' })).toBe(`바닥에서 4' 0"`);
    expect(readoutText({})).toBe('');
  });
  test('커서 오른쪽 아래에 뜨고, 숨기면 사라지며, 클릭을 가로채지 않는다', () => {
    const r = createReadout();
    r.show('바닥에서 1200 mm', 300, 200);
    const el = r.el();
    expect(el.textContent).toBe('바닥에서 1200 mm');
    expect([el.style.left, el.style.top, el.style.pointerEvents, el.hidden]).toEqual(['314px', '214px', 'none', false]);
    r.hide();
    expect(el.hidden).toBe(true);
    r.destroy();
    expect(document.body.contains(el)).toBe(false);
  });
});
