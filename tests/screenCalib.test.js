// @vitest-environment jsdom
// 모니터 맞추기(2026-11-16 · 스펙 §3.2): 카드 가로에 맞춘 사각형 → 화소 간격 저장.
import { test, expect, beforeEach } from 'vitest';
import { openScreenCalib } from '../src/ui/screenCalib.js';
import { screenPitch } from '../src/ui/prefs.js';

beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; });

test('처음에는 CSS 기준 324 px, 309 px로 맞춰 저장하면 0.277 mm를 저장하고 알린다', () => {
  let saved = 0;
  openScreenCalib({ onSave: () => { saved++; }, dpr: () => 1 });
  const w = document.querySelector('[name="w"]');
  expect(w.value).toBe('324');
  w.value = '309'; w.dispatchEvent(new Event('input'));
  expect(document.querySelector('[name="rect"]').style.width).toBe('309px');
  document.querySelector('[name="save"]').click();
  expect(screenPitch()).toBeCloseTo(0.277, 3);
  expect(saved).toBe(1);
  expect(document.querySelector('.modal')).toBe(null);
});
test('취소하면 저장하지 않고, 다시 열면 저장된 값으로 시작한다', () => {
  openScreenCalib({ dpr: () => 1 });
  document.querySelector('[name="cancel"]').click();
  expect(screenPitch()).toBe(null);
  localStorage.setItem('kvp.screenPitch', String(85.6 / 400));
  openScreenCalib({ dpr: () => 1 });
  expect(document.querySelector('[name="w"]').value).toBe('400');
});
