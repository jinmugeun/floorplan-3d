// view3d.js는 WebGL 때문에 어느 테스트도 import하지 못한다(rebuildGate.test.js와 같은 방식으로 소스를 읽어 고정한다).
// 2026-11-16 사용자 선택: 휠 확대는 커서가 가리키는 곳으로 · Esc로 락이 풀려도 1인칭을 나가지 않는다(firstPerson.js가 커서만 푼다).
import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const v3 = readFileSync(new URL('../src/view3d/view3d.js', import.meta.url), 'utf8');

test('궤도 조작은 커서 쪽으로 확대하고 오른쪽 끌기는 화면 이동이다', () => {
  expect(v3).toMatch(/controls\.zoomToCursor = true;/);
  expect(v3).toMatch(/RIGHT: THREE\.MOUSE\.PAN/);
});
test("포인터 락의 'unlock'이 1인칭을 끝내지 않는다(Esc 두 번째가 나가기 — main.js fpEscape)", () => {
  expect(v3).not.toMatch(/addEventListener\('unlock'/);
  expect(v3).toMatch(/fpEscapeConsumed: \(\) => fpCtl\.escapeConsumed\(\)/);
  expect(v3).not.toMatch(/fpSpot/);   // 3D에서 "보던 곳에 바로 서기"는 되돌렸다 — [1인칭]은 늘 2D에서 자리를 찍는다(사용자 지적 2026-11-16)
  expect(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')).toMatch(/fpEscape: \(\) => \{ if \(!view3d\.fpEscapeConsumed\(\)\) setMode\('iso'\); \}/);
});
