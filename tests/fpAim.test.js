// @vitest-environment jsdom
// 1인칭 조준 정보 끄고 켜기(2026-12-09 사용자 스크린샷 151131 "1인칭 모드일 때 나오는 것 — 옵션으로 끄고 켤 수 있나?" → "조준 정보"만):
// 화면 가운데에 가리킨 물체의 이름 · 크기 · 거리. 보기 옵션 '1인칭' 칸의 체크 상자 · 눈높이 · 화각처럼 브라우저 설정(kvp.fpAim · 기본 켜짐).
import { describe, test, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { FP_AIM_KEY, fpAim, setFpAim } from '../src/ui/prefs.js';
import { fpSectionHtml } from '../src/ui/viewOptions.js';
import { createFpHud } from '../src/view3d/fpHud.js';

beforeEach(() => localStorage.clear());

describe('설정', () => {
  test('기본 켜짐 · 끄면 kvp에 0 · 다시 켜면 1', () => {
    expect(fpAim()).toBe(true);
    setFpAim(false); expect(localStorage.getItem(FP_AIM_KEY)).toBe('0'); expect(fpAim()).toBe(false);
    setFpAim(true); expect(fpAim()).toBe(true);
  });
  test('보기 옵션 1인칭 칸에 체크 상자(켜짐 · 꺼짐 그대로)', () => {
    const on = fpSectionHtml({ eye: 1600, fov: 'natural', dist: 600, calibrated: false, aim: true });
    expect(on).toMatch(/<input type="checkbox" data-pref="fpAim" checked>[^<]*조준 정보/);
    expect(fpSectionHtml({ eye: 1600, fov: 'natural', dist: 600, calibrated: false, aim: false })).not.toMatch(/data-pref="fpAim" checked/);
  });
});

describe('1인칭 화면', () => {
  // 카메라 앞 3 m에 이름 있는 기구 하나
  function rig(aim) {
    const box = document.createElement('div'); document.body.appendChild(box);
    const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 100); cam.position.set(0, 1.6, 3); cam.lookAt(0, 1.6, 0); cam.updateMatrixWorld();
    const g = new THREE.Group(), item = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    item.userData.itemId = 'i1'; m.position.set(0, 1.6, 0); item.add(m); g.add(item); g.updateMatrixWorld(true);
    const floor = { rooms: [], walls: [], items: [{ id: 'i1', name: '사각 기둥', size: [400, 500, 3500], pos: [0, 0], z: 0, rot: 0 }] };
    const ctx = { floor, units: 'mm', aim };
    const hud = createFpHud(box, { getCamera: () => cam, getGroup: () => g, getContext: () => ctx });
    hud.show(true);
    return { hud, ctx, aimEl: box.querySelector('.fp-aim'), info: box.querySelector('.fp-info') };
  }
  test('켜져 있으면 가리킨 물체의 이름 · 크기 · 거리', () => {
    const a = rig(true);
    a.hud.update(1000, { force: true });
    expect(a.aimEl.textContent).toContain('사각 기둥 · 400×500×3500');
  });
  test('끄면 조준 정보만 비고(CSS :empty로 숨음) 방 정보 상자와 조준점은 그대로 · 다시 켜면 바로 나온다', () => {
    const a = rig(false);
    a.hud.update(1000, { force: true });
    expect(a.aimEl.textContent).toBe('');
    expect(a.info.textContent).not.toBe('');
    a.ctx.aim = true; a.hud.update(1001, { force: true });
    expect(a.aimEl.textContent).toContain('사각 기둥');
  });
});

