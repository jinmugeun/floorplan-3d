// @vitest-environment jsdom
// 퇴식구 상부 유리창 칸 너비(2026-12-09 사용자 "유리창 너비를 정할 수 있게") · 끄는 동안 3D가 늘어나 보이지 않게(다시 짓기).
import { describe, test, expect } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addItem } from '../src/state/floorOps.js';
import { productById } from '../src/products/catalog.js';
import { TRANSOM_ID, BAR_ID } from '../src/geom/finish.js';
import { createPropsPanel } from '../src/ui/propsPanel.js';
import { itemMesh } from '../src/view3d/items3d.js';
import { previewItemMesh } from '../src/view3d/pick3d.js';

const sizeOf = obj => { obj.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3()); return [s.x, s.z, s.y].map(v => Math.round(v * 1000)); };
const panesOf = obj => obj.getObjectByName('transom-glass').geometry.attributes.position.count / 24;

describe('속성 패널 — 유리 칸 너비', () => {
  function setup(id = TRANSOM_ID, patch = {}) {
    const store = createStore(createEmptyProject()), ui = createUiState(), el = document.createElement('div');
    document.body.appendChild(el); createPropsPanel(el, store, ui);
    const itemId = addItem(store, createItem(productById(id), { pos: [2000, 2000], ...patch }));
    ui.set({ selection: { type: 'item', id: itemId } });
    return { store, el, item: () => activeFloor(store.get()).items.find(i => i.id === itemId) };
  }

  test('유리창을 고르면 칸 너비(기본 800)와 실제 칸 너비들이 보이고 · 바꾸면 그 너비로(되돌리기 한 단계)', () => {
    const a = setup(TRANSOM_ID, { size: [3600, 200, 600] });
    const input = a.el.querySelector('input[name="pane"]');
    expect(Number(input.value)).toBe(800);
    expect(a.el.querySelector('[data-transom-panes]').textContent).toBe('양 끝 890 · 가운데 800 × 2');
    input.value = '1000'; input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(a.item().pane).toBe(1000);
    expect(a.el.querySelector('[data-transom-panes]').textContent).toBe('양 끝 1210 · 가운데 1000 × 1');
    a.store.undo();
    expect(a.item().pane).toBe(800);
  });

  test('두 칸 이하면 "똑같이 n칸" · 다른 제품에는 칸 너비 칸이 없다', () => {
    const a = setup(TRANSOM_ID, { size: [1800, 200, 600] });
    expect(a.el.querySelector('[data-transom-panes]').textContent).toBe('830 × 2 (똑같이)');
    const b = setup(BAR_ID);
    expect(b.el.querySelector('input[name="pane"]')).toBeNull();
  });
});

describe('끄는 동안 3D 미리보기', () => {
  test('크기를 바꾸면 늘이지 않고 새 너비로 다시 짓는다(틀 두께 · 살 그대로 · 칸이 더해진다) · 취소하면 처음 모양', () => {
    const it = createItem(productById(TRANSOM_ID), { pos: [0, 0] }), obj = itemMesh(it);
    obj.userData.itemId = it.id;
    expect(panesOf(obj)).toBe(3);
    previewItemMesh(obj, it, { size: [3600, 200, 600] });
    expect(obj.scale.x).toBe(1);
    expect(sizeOf(obj)).toEqual([3600, 200, 600]);
    expect(panesOf(obj)).toBe(4);
    obj.traverse(o => expect(o.userData.itemId).toBe(it.id));   // 고르기 · 끌기가 새 메시에서도 아이템을 안다
    previewItemMesh(obj, it, { pos: [0, 0], rot: 0 });
    expect(sizeOf(obj)).toEqual([2400, 200, 600]);
    expect(panesOf(obj)).toBe(3);
  });

  test('다른 아이템은 예전처럼 늘여 보인다', () => {
    const it = createItem(productById(BAR_ID), { pos: [0, 0] }), obj = itemMesh(it);
    previewItemMesh(obj, it, { size: [400, 200, 2400] });
    expect(obj.scale.x).toBe(2);
  });
});
