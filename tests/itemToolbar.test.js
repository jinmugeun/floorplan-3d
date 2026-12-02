// @vitest-environment jsdom
// 기구 아래 줄(2026-12-02 다섯째 판): 첫 줄 이동 · 돌리기 · 크기, 둘째 줄은 그 일의 단추와 숫자 칸. 모든 기구가 같다(문·창·개구부 제외).
// stepWallItem(벽걸이 한 칸)은 넷째 판까지의 벽걸이 줄에서 그대로 남은 조작이다('각도 0'이 쓴다).
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createStore } from '../src/state/store.js';
import { createUiState } from '../src/state/uistate.js';
import { createEmptyProject, activeFloor, createItem } from '../src/state/schema.js';
import { addWalls, addItem, setItemFlag } from '../src/state/floorOps.js';
import { rectWalls } from '../src/geom/walls.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, normDeg, WALL_ATTACH_DIST } from '../src/geom/items.js';
import { wallBaseRot } from '../src/geom/wallSwing.js';
import { stepWallItem, resetWallAngles } from '../src/state/wallSwingOps.js';
import { createItemToolbar } from '../src/view3d/itemToolbar.js';
import { createItemHandles } from '../src/view3d/handles/index.js';
import { setupItem } from './helpers/handleItem.js';

function setup(productId = 'hood-wall') {
  const store = createStore(createEmptyProject()), ui = createUiState();
  addWalls(store, rectWalls([0, 0], [6000, 4000], 200));
  const f = activeFloor(store.get()), p = productById(productId);
  const s = nearestWallPlacement(f.walls, [2000, 200], p.size, WALL_ATTACH_DIST, { embed: p.kind === 'door' });
  const id = addItem(store, createItem(p, { pos: s.pos, wallId: s.wallId, t: s.t, side: s.side, rot: s.rot }));
  const item = () => activeFloor(store.get()).items.find(x => x.id === id);
  const wall = () => activeFloor(store.get()).walls.find(w => w.id === item().wallId);
  return { store, ui, id, item, wall };
}

describe('stepWallItem — 누를 때마다 한 칸', () => {
  test('좌우·숙이기·눕히기·높이를 한 칸씩 · 2D 자리는 좌우만 따라 바뀐다 · 한 번 = 되돌리기 한 단계', () => {
    const a = setup(), before = a.item();
    stepWallItem(a.store, a.id, { swing: 15 });
    expect(a.item().swing).toBe(15);
    expect(a.item().rot).toBeCloseTo(normDeg(wallBaseRot(a.wall(), before.side) + 15), 9);
    stepWallItem(a.store, a.id, { tilt: 15 });
    stepWallItem(a.store, a.id, { roll: -5 });
    stepWallItem(a.store, a.id, { z: 50 });
    expect(a.item()).toMatchObject({ swing: 15, tilt: 15, roll: -5, z: before.z + 50 });
    a.store.undo();
    expect(a.item().z).toBe(before.z);
    a.store.undo(); a.store.undo(); a.store.undo();
    expect(a.item()).toEqual(before);
  });
  test('끝값에서 멈추고 더 누르면 아무것도 하지 않는다(빈 단계 없음) · 높이는 0 아래로 안 간다', () => {
    const a = setup();
    for (let k = 0; k < 10; k++) stepWallItem(a.store, a.id, { tilt: 15 });
    expect(a.item().tilt).toBe(85);
    const s = a.store.get();
    stepWallItem(a.store, a.id, { tilt: 15 });
    expect(a.store.get()).toBe(s);
    stepWallItem(a.store, a.id, { z: -99999 });
    expect(a.item().z).toBe(0);
  });
  test('각도 0으로 · 잠금 · 문은 그대로', () => {
    const a = setup(), base = a.item();
    stepWallItem(a.store, a.id, { swing: 30 }); stepWallItem(a.store, a.id, { tilt: 15 }); stepWallItem(a.store, a.id, { roll: 15 });
    resetWallAngles(a.store, a.id);
    expect(a.item()).toMatchObject({ pos: base.pos, rot: base.rot });
    expect([a.item().swing, a.item().tilt, a.item().roll]).toEqual([undefined, undefined, undefined]);
    setItemFlag(a.store, [a.id], 'locked');
    const s = a.store.get();
    stepWallItem(a.store, a.id, { swing: 15 });
    expect(a.store.get()).toBe(s);
    const d = setup('door-swing-900'), s2 = d.store.get();
    stepWallItem(d.store, d.id, { swing: 15 });
    expect(d.store.get()).toBe(s2);
  });
});

describe('아래 줄(DOM)', () => {
  const made = [];
  afterEach(() => { for (const m of made) m.destroy(); made.length = 0; });
  function bar(a, opts = {}) {
    const domElement = document.createElement('canvas'); document.body.appendChild(domElement);
    domElement.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100), it = a.item();
    camera.position.set(it.pos[0] / 1000 + 1, 3, it.pos[1] / 1000 + 5); camera.lookAt(it.pos[0] / 1000, 1, it.pos[1] / 1000); camera.updateMatrixWorld();
    let keep = false;
    const handles = createItemHandles({ renderer: { domElement }, getCamera: () => camera, scene: new THREE.Scene(), store: a.store, getGroup: () => null, keepRatio: () => keep });
    const tb = createItemToolbar({ renderer: { domElement }, getCamera: () => camera, store: a.store, handles, getKeep: () => keep, setKeep: v => { keep = v; }, ...opts });
    made.push(tb, handles);
    const show = () => { handles.show(a.item()); tb.show(a.item()); };
    show();
    return { tb, handles, show, el: tb.el(), keep: () => keep };
  }
  const visible = e => { for (let x = e; x && x.style; x = x.parentElement) if (x.hidden || x.style.display === 'none') return false; return true; };
  const labels = b => [...b.el.querySelectorAll('button[data-k]')].filter(visible).map(x => x.textContent.trim());
  const fields = b => [...b.el.querySelectorAll('[data-in]')].filter(visible).map(x => x.dataset.in);
  const click = (b, label, ev = {}) => [...b.el.querySelectorAll('button')].filter(visible).find(x => x.textContent.trim() === label).dispatchEvent(new MouseEvent('click', { bubbles: true, ...ev }));
  const type = (b, k, v) => { const inp = b.el.querySelector(`[data-in="${k}"]`); inp.value = v; inp.dispatchEvent(new Event('change')); return inp.value; };
  const tab = (b, t) => click(b, { move: '✥ 이동', turn: '⟳ 돌리기', size: '⤢ 크기' }[t]);

  test('처음은 이동: 좌우 ◀ ▶ · 높이 ▼ 칸 ▲ · 벽 앞에서 보기 — 50 mm(Shift 10) · 한 번 = 한 단계', () => {
    const a = setupItem(), b = bar(a), before = a.item();
    expect([...b.el.querySelectorAll('[data-tab]')].map(t => [t.textContent.trim(), t.getAttribute('aria-pressed')])).toEqual([['✥ 이동', 'true'], ['⟳ 돌리기', 'false'], ['⤢ 크기', 'false']]);
    expect([labels(b), fields(b)]).toEqual([['◀', '▶', '▼', '▲', '벽 앞에서 보기'], ['z']]);
    click(b, '▲'); click(b, '▼', { shiftKey: true });
    expect(a.item().z).toBe(before.z + 40);
    expect(b.el.querySelector('[data-in="z"]').value).toBe(String(before.z + 40));
    click(b, '▶'); click(b, '◀', { shiftKey: true });
    expect(Math.abs((a.item().t - before.t) * 6000)).toBeCloseTo(40, 0);
    for (let k = 0; k < 4; k++) a.store.undo();
    expect(a.item()).toEqual(before);
    expect(type(b, 'z', '1500')).toBe('1500');
    expect(a.item().z).toBe(1500);
    type(b, 'z', '-30');
    expect(a.item().z).toBe(0);
  });
  test('돌리기: 좌우 45°(Shift 15°) · 숙이기·눕히기 칸 · 각도 0 — ↻ = 위에서 보아 시계(swing +) · 끝값에서 멈춘다', () => {
    const a = setupItem(), b = bar(a);
    tab(b, 'turn');
    expect(b.handles.mode()).toBe('turn');
    expect([labels(b), fields(b)]).toEqual([['↺ 45°', '↻ 45°', '각도 0'], ['turn', 'tilt', 'roll']]);
    click(b, '↻ 45°'); click(b, '↺ 45°', { shiftKey: true });
    expect(a.item().swing).toBe(30);
    click(b, '↻ 45°'); click(b, '↻ 45°');
    expect(a.item().swing).toBe(90);
    type(b, 'turn', '-37'); type(b, 'tilt', '20'); type(b, 'roll', '-400');
    expect(a.item()).toMatchObject({ swing: -37, tilt: 20, roll: -90 });
    expect(type(b, 'turn', '')).toBe('-37');              // 빈칸·글자는 넣지 않고 되돌려 보여 준다
    expect(type(b, 'tilt', '가')).toBe('20');
    click(b, '각도 0');
    expect([a.item().swing, a.item().tilt, a.item().roll]).toEqual([undefined, undefined, undefined]);
  });
  test('크기: 너비 · 깊이 · 높이 칸 · 비율 유지 · 처음 크기', () => {
    const a = setupItem(), b = bar(a), o = [...a.item().size];
    tab(b, 'size');
    expect([labels(b), fields(b)]).toEqual([['처음 크기'], ['w', 'd', 'h']]);
    type(b, 'w', String(o[0] + 123));
    expect(a.item().size).toEqual([o[0] + 123, o[1], o[2]]);
    click(b, '처음 크기');
    expect(a.item().size).toEqual(o);
    const c = b.el.querySelector('[data-keep]'); c.checked = true; c.dispatchEvent(new Event('change'));
    expect(b.keep()).toBe(true);
    type(b, 'h', String(o[2] * 2));
    expect(a.item().size).toEqual(o.map(v => v * 2));
    b.handles.show(null); b.tb.hide();
    const other = setupItem();                            // 다른 기구를 고르면 비율 유지는 꺼진다
    b.tb.show(other.item());
    expect(b.keep()).toBe(false);
  });
  test('ft·in 단위에서도 길이 칸을 읽고 쓴다 · 고치지 않은 칸은 쓰지 않는다', () => {
    const a = setupItem(), b = bar(a);
    a.store.dispatch(d => { d.units = 'ftin'; }, { record: false }); b.tb.sync();
    const z = b.el.querySelector('[data-in="z"]'), s0 = a.store.get();
    expect(z.value).toContain("'");
    z.dispatchEvent(new Event('change'));
    expect(a.store.get()).toBe(s0);
    type(b, 'z', "5'");
    expect(a.item().z).toBe(1524);
  });
  test('바닥 기구: 자리 ◀ ▲ ▼ ▶(보이는 방향) · 좌우 돌리기는 rot(한 바퀴) · 숙이기·눕히기·벽 앞에서 보기는 없다', () => {
    const a = setupItem('sofa-3'), b = bar(a);
    expect([labels(b), fields(b)]).toEqual([['◀', '▲', '▼', '▶', '▼', '▲'], ['z']]);
    [...b.el.querySelectorAll('[data-k="h"][data-s="1"]')].filter(visible)[0].click();
    expect(a.item().pos).toEqual([2550, 2000]);
    [...b.el.querySelectorAll('[data-k="v"][data-s="1"]')].filter(visible)[0].click();
    expect(a.item().pos).toEqual([2550, 1950]);           // ▲ = 화면 위 = 북쪽
    tab(b, 'turn');
    expect([labels(b), fields(b)]).toEqual([['↺ 45°', '↻ 45°', '각도 0'], ['turn']]);
    click(b, '↺ 45°');
    expect(a.item().rot).toBe(315);
    type(b, 'turn', '370');
    expect(a.item().rot).toBe(10);
    click(b, '각도 0');
    expect(a.item().rot).toBe(0);
  });
  test('벽 앞에서 보기는 그 기구로 부르고, 평면(위에서 보기)에서는 숨는다', () => {
    const a = setupItem(), seen = [], flags = { front: true }, b = bar(a, { onFront: it => seen.push(it.id), canFront: () => flags.front });
    click(b, '벽 앞에서 보기');
    expect(seen).toEqual([a.id]);
    flags.front = false; b.tb.sync();
    expect(labels(b)).not.toContain('벽 앞에서 보기');
  });
  test('손잡이를 가리지 않는 자리(아래 · 자리가 없으면 위) · 일을 바꿔도 줄이 움직이지 않는다 · 끄는 동안·기구가 지워지면 숨는다', () => {
    const a = setupItem(), b = bar(a), at = () => [b.el.style.left, b.el.style.top], p0 = at();
    expect(parseFloat(p0[0])).toBeGreaterThanOrEqual(0); expect(parseFloat(p0[1])).toBeGreaterThan(0);
    for (const t of ['turn', 'size', 'move']) { tab(b, t); expect(at()).toEqual(p0); }
    Object.defineProperty(b.el, 'offsetHeight', { value: 400, configurable: true }); b.tb.sync();
    expect(parseFloat(b.el.style.top)).toBeLessThanOrEqual(600 - 400);     // 화면 안
    b.tb.setBusy(true); b.tb.sync();
    expect(b.el.style.visibility).toBe('hidden');
    b.tb.setBusy(false); b.tb.sync();
    expect(b.el.style.visibility).toBe('visible');
    b.tb.hide();
    expect(b.el.hidden).toBe(true);
    b.show();
    a.store.dispatch(d => { activeFloor(d).items = []; });
    b.tb.sync();
    expect(b.el.hidden).toBe(true);
  });
  test('칸 안의 키는 앱 단축키로 새지 않고 Esc는 되돌린다', () => {
    const a = setupItem(), b = bar(a), z = b.el.querySelector('[data-in="z"]');
    let seen = 0; const on = () => seen++; window.addEventListener('keydown', on);
    z.focus(); z.value = '99';
    z.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    window.removeEventListener('keydown', on);
    expect([seen, z.value, a.item().z]).toEqual([0, '1200', 1200]);
  });
});
