// 1인칭 실제 규격(2026-11-16 · 스펙 §3.1–3.2): 눈높이·화각·화소 간격 계산.
import { test, expect } from 'vitest';
import { fovFor, FOV_STEPS, nextFovStep, mmPerCssPx, CSS_MM_PER_PX, pitchFromCard, cardCssWidth, eyeZ, clampEye, clampViewDist, horizontalDist } from '../src/util/fpScale.js';

test('단계 화각은 60·45, 모르는 단계는 45', () => {
  expect(fovFor('wide')).toBe(60); expect(fovFor('natural')).toBe(45); expect(fovFor('zzz')).toBe(45);
});
test('실제 크기: 24인치 FHD(0.2768 mm)·창 631 px·60 cm → 약 16.6°', () => {
  expect(fovFor('true', { canvasH: 631, dpr: 1, pitch: 0.2768, dist: 600 })).toBeCloseTo(16.57, 1);
});
test('실제 크기는 10~60°로 자르고 캔버스가 없으면 45', () => {
  expect(fovFor('true', { canvasH: 40, pitch: 0.2768, dist: 1200 })).toBe(10);
  expect(fovFor('true', { canvasH: 4000, pitch: 0.5, dist: 300 })).toBe(60);
  expect(fovFor('true', { canvasH: 0 })).toBe(45);
});
test('맞추기 전에는 CSS 기준 화소, 맞춘 뒤에는 화소 간격 × dpr', () => {
  expect(mmPerCssPx({})).toBeCloseTo(CSS_MM_PER_PX, 6);
  expect(mmPerCssPx({ pitch: 0.2768, dpr: 1.25 })).toBeCloseTo(0.346, 3);
  expect(mmPerCssPx({ pitch: 99, dpr: 1 })).toBeCloseTo(CSS_MM_PER_PX, 6);   // 범위 밖 = 미보정
});
test('카드 맞추기: 309 CSS px·dpr 1 → 0.277 mm, 되돌리면 같은 폭', () => {
  const p = pitchFromCard(309, 1);
  expect(p).toBeCloseTo(0.277, 3);
  expect(cardCssWidth(p, 1)).toBe(309);
  expect(pitchFromCard(0)).toBe(null);
  expect(cardCssWidth(null)).toBe(324);   // 85.6 / 0.26458
});
test('화각 단계는 넓게 → 자연스럽게 → 실제 크기 → 넓게', () => {
  expect(FOV_STEPS).toEqual(['wide', 'natural', 'true']);
  expect(nextFovStep('wide')).toBe('natural'); expect(nextFovStep('natural')).toBe('true'); expect(nextFovStep('true')).toBe('wide');
});
test('눈 높이 = 방 바닥 + 눈높이(1000~2000), 방 밖은 0 위', () => {
  expect(eyeZ({ floorOffset: 300 }, 1600)).toBe(1900);
  expect(eyeZ(null, 1600)).toBe(1600);
  expect(eyeZ(null, 5000)).toBe(2000);
  expect(clampEye(null)).toBe(1600); expect(clampEye('abc')).toBe(1600); expect(clampEye(500)).toBe(1000);
  expect(clampViewDist(undefined)).toBe(600); expect(clampViewDist(5000)).toBe(1200);
  expect(horizontalDist([0, 0], [300, 400])).toBe(500);
});
