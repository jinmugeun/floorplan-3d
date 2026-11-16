// @vitest-environment jsdom
// 1인칭 조준 대상 판정(2026-11-16 · 스펙 §3.4): 선·이름표·숨은 메시는 건너뛰고, 부모를 따라 올라가 대상을 찾는다.
import { test, expect } from 'vitest';
import * as THREE from 'three';
import { hitTarget, createFpHud } from '../src/view3d/fpHud.js';

const mesh = (name = '', userData = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)); m.name = name; Object.assign(m.userData, userData); return m; };

test('벽 · 기구(자식 메시) · 덕트 · 바닥 · 천장', () => {
  expect(hitTarget(mesh('wall', { wallId: 'w1' }))).toEqual({ kind: 'wall', id: 'w1' });
  const item = new THREE.Group(); item.userData.itemId = 'i1'; const part = mesh(); item.add(part);
  expect(hitTarget(part)).toEqual({ kind: 'item', id: 'i1' });
  expect(hitTarget(mesh('duct', { ductId: 'd1', segment: 2 }))).toEqual({ kind: 'duct', id: 'd1', segment: 2 });
  expect(hitTarget(mesh('floor', { roomId: 'r1' }))).toEqual({ kind: 'floor', roomId: 'r1' });
  expect(hitTarget(mesh('ceiling', { roomId: 'r1' }))).toEqual({ kind: 'ceiling', roomId: 'r1' });
});
test('선·이름표·숨은 메시·이름 없는 메시는 대상이 아니다', () => {
  const line = new THREE.LineSegments(new THREE.BufferGeometry()); line.userData.wallId = 'w1';
  expect(hitTarget(line)).toBe(null);
  const labels = new THREE.Group(); labels.name = 'labels'; const s = mesh('', { itemId: 'i1' }); labels.add(s);
  expect(hitTarget(s)).toBe(null);
  const hidden = mesh('wall', { wallId: 'w1' }); hidden.visible = false;
  expect(hitTarget(hidden)).toBe(null);
  expect(hitTarget(mesh('ground'))).toBe(null);
});
test('벽에 덧칠한 면(wallFace 5 mm · wallRegion 2 mm 띄움)은 건너뛰어 뒤의 벽 본체를 잰다', () => {
  expect(hitTarget(mesh('wallFace', { wallId: 'w1', roomId: 'r1' }))).toBe(null);
  expect(hitTarget(mesh('wallRegion', { wallId: 'w1' }))).toBe(null);
  expect(hitTarget(mesh('wall', { wallId: 'w1' }))).toEqual({ kind: 'wall', id: 'w1' });
});
test('정보 상자는 컨테이너 위에 얹히고 숨김으로 시작한다', () => {
  const box = document.createElement('div');
  const hud = createFpHud(box, { getCamera: () => null, getGroup: () => null, getContext: () => ({}) });
  const el = box.querySelector('.fp-hud');
  expect(el.hidden).toBe(true);
  hud.update(1000);                     // 숨김이면 카메라를 읽지 않는다
  hud.show(true); expect(el.hidden).toBe(false);
  hud.destroy(); expect(box.querySelector('.fp-hud')).toBe(null);
});
