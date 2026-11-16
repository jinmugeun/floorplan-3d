// 1인칭 정보 상자·조준점 글자(2026-11-16 · 스펙 §3.3–3.4). 넓이는 2D 라벨과 글자까지 같아야 한다.
import { test, expect } from 'vitest';
import { roomInfoLines, aimText, rectSides } from '../src/view3d/fpHudText.js';
import { rectWalls } from '../src/geom/walls.js';
import { detectRooms } from '../src/geom/rooms.js';
import { collectLabels } from '../src/view2d/labels2d.js';

const square = () => { const walls = rectWalls([0, 0], [4000, 4000], 200, 2400); return { walls, rooms: detectRooms(walls), items: [], ducts: [] }; };
const OPTS = { units: 'mm', camZ: 1600, fovDeg: 45, fovStep: 'natural' };

test('4,000 방(벽 200) 안: 이름 · 넓이 · 안쪽 3800 × 3800 · 천장 · 눈높이', () => {
  expect(roomInfoLines(square(), [2000, 2000], OPTS)).toEqual([
    '이름 없는 공간', '넓이 14.4 m² (실면적)', '안쪽 3800 mm × 3800 mm', '천장 높이 2300 mm', '눈높이 1600 mm · 화각 45° 자연스럽게',
  ]);
});
test('넓이 글자는 2D 도면 라벨과 같다(실면적 · 도면 기준 · 평)', () => {
  const f = square(), v = { camera: { scale: 1 }, toScreen: p => p, COLORS: { text: '#000', dim: '#000' } };
  for (const [areaMode, pyeong, basis] of [['net', false, '실면적'], ['center', false, '도면 기준'], ['net', true, '실면적']]) {
    const label = collectLabels(v, f, { flags: { roomArea: true }, areaMode, pyeong }).find(c => c.kind === 'roomArea').text;
    expect(roomInfoLines(f, [2000, 2000], { ...OPTS, areaMode, pyeong })[1]).toBe(`넓이 ${label} (${basis})`);
  }
});
test('방 밖은 두 줄, 천장 숨김은 "천장 없음", 눈높이는 방 바닥에서, 실제 크기 미보정 표시', () => {
  const f = square();
  expect(roomInfoLines(f, [9000, 9000], { ...OPTS, fovDeg: 16.6, fovStep: 'true' })).toEqual(['방 밖', '눈높이 1600 mm · 화각 17° 실제 크기 · 모니터 미보정']);
  f.rooms[0].hideCeiling = true; f.rooms[0].name = '조리실'; f.rooms[0].floorOffset = 300;
  const lines = roomInfoLines(f, [2000, 2000], { ...OPTS, camZ: 1900, fovStep: 'true', fovDeg: 17, calibrated: true });
  expect(lines[0]).toBe('조리실'); expect(lines).toContain('천장 없음'); expect(lines.at(-1)).toBe('눈높이 1600 mm · 화각 17° 실제 크기');
});
test('직사각형만 안쪽 치수를 낸다(ㄱ자·사다리꼴은 null)', () => {
  expect(rectSides([[0, 0], [5000, 0], [5000, 3000], [0, 3000]])).toEqual([5000, 3000]);
  expect(rectSides([[0, 0], [0, 3000], [5000, 3000], [5000, 0]])).toEqual([5000, 3000]);
  expect(rectSides([[0, 0], [4000, 0], [4000, 2000], [2000, 2000], [2000, 4000], [0, 4000]])).toBe(null);
  expect(rectSides([[0, 0], [4000, 0], [5000, 3000], [0, 3000]])).toBe(null);
});
test('조준 문구: 벽 · 기구 · 설비 · 덕트 · 바닥 · 천장, 거리는 수평', () => {
  const f = square();
  f.items = [
    { id: 'i1', productId: 'sink-double', kind: 'product', name: '세정대 2조 1500-750', size: [1500, 750, 850] },
    { id: 'h1', productId: 'hood-box', kind: 'equipment', name: '후드', size: [1700, 1500, 600], props: { type: 'hood', no: 3 } },
  ];
  f.ducts = [{ id: 'd1', kind: 'exhaust', points: [[0, 0], [1000, 0]], segments: [{ w: 400, h: 300, z: 2100 }] }];
  const ctx = { floor: f, eyeXY: [2000, 2000], units: 'mm' };
  expect(aimText({ kind: 'wall', id: f.walls[0].id, point: [100, 2000, 1600] }, ctx)).toBe('벽 두께 200 mm · 1900 mm');
  expect(aimText({ kind: 'item', id: 'i1', point: [2000, 3000, 850] }, ctx)).toBe('세정대 2조 1500-750 · 1500×750×850 · 1000 mm');
  expect(aimText({ kind: 'item', id: 'h1', point: [2000, 2300, 1900] }, ctx)).toBe('후드 ③ · 1700×1500×600 · 300 mm');
  expect(aimText({ kind: 'duct', id: 'd1', segment: 0, point: [2000, 2400, 2100] }, ctx)).toBe('배기 덕트 400×300 · 400 mm');
  expect(aimText({ kind: 'floor', roomId: f.rooms[0].id, point: [2000, 3200, 0] }, ctx)).toBe('바닥 · 1200 mm');
  expect(aimText({ kind: 'ceiling', roomId: f.rooms[0].id, point: [2000, 2500, 2300] }, ctx)).toBe('천장 · 높이 2300 mm');
  expect(aimText(null, ctx)).toBe('');
});
