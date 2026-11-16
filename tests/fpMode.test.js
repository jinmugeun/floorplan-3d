// @vitest-environment jsdom
// 1인칭 진입(2026-11-16 · 1인칭 실제 규격): 찍은 자리의 방 바닥 + 눈높이에 서서 북쪽을 본다.
// 자리는 늘 2D에서 찍는다([1인칭] → 도면 클릭) — 3D에서 "보던 곳에 바로 서기"는 자리를 고를 수 없어 되돌렸다(사용자 지적 2026-11-16).
import { test, expect } from 'vitest';
import * as THREE from 'three';
import { createFpMode } from '../src/view3d/fpMode.js';
import { createStore } from '../src/state/store.js';
import { createEmptyProject } from '../src/state/schema.js';
import { rectWalls } from '../src/geom/walls.js';
import { detectRooms } from '../src/geom/rooms.js';

function setup({ floorOffset = 0 } = {}) {
  const p = createEmptyProject(), f = p.floors[0];
  f.walls = rectWalls([0, 0], [4000, 4000], 200, 2400); f.rooms = detectRooms(f.walls); f.rooms[0].floorOffset = floorOffset;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
  const fm = createFpMode({ container: document.createElement('div'), store: createStore(p), getCamera: () => camera, getGroup: () => null, isActive: () => false, requestRender() {} });
  return { fm, camera };
}

test('enter(at)는 방 바닥 + 눈높이 1600에 서서 북쪽을 보고, 1인칭 화각(기본 45°)을 쓴다', () => {
  const { fm, camera } = setup();
  fm.enter([2000, 2000]);
  expect(camera.position.toArray().map(v => +v.toFixed(3))).toEqual([2, 1.6, 2]);
  expect(camera.getWorldDirection(new THREE.Vector3()).z).toBeCloseTo(-1, 6);
  expect(camera.fov).toBe(45);
});
test('바닥이 올라간 방(floorOffset 300)에서는 눈이 1900이다', () => {
  const { fm, camera } = setup({ floorOffset: 300 });
  fm.enter([2000, 2000]);
  expect(+camera.position.y.toFixed(3)).toBe(1.9);
});
