// @vitest-environment jsdom
// 자동 슬라이딩도어의 3D(2026-12-03): 모양 · 문짝 자리 · 거울로 세워도 바로 읽히는 글자 · 빨간 표시 · 장면을 다시 짓지 않는 여닫기 · 1인칭 자동 열림 · 몸체 끌기 · 아래 줄 · 속성 패널 칸.
import { describe, test, expect, afterEach, beforeEach } from 'vitest';
import * as THREE from 'three';
import { createUiState } from '../src/state/uistate.js';
import { activeFloor } from '../src/state/schema.js';
import { updateItem, updateWallProps, setItemFlag } from '../src/state/floorOps.js';
import { setDoor, setDoorWay } from '../src/state/doorOps.js';
import { doorLayout, opensRight, DOOR } from '../src/geom/autoDoor.js';
import { buildItems, itemMesh, COLLIDE_COLOR } from '../src/view3d/items3d.js';
import { buildPlaceGhost } from '../src/view3d/place3d.js';
import { createDoorSensor, leafOf, leafX, slideLeaf, SLIDE_MS } from '../src/view3d/doorMotion.js';
import { doorOpenChange, createPoseFastPath, poseOnlyChange } from '../src/view3d/poseFast.js';
import { createBodyDrag, SLIDE_LIFT } from '../src/view3d/bodyDrag.js';
import { doorRowsHtml, applyDoorField, doorRowsClick } from '../src/ui/doorRows.js';
import { DOOR_CLASH_ITEMS, DOOR_CLASH_WALL } from '../src/ui/messages.js';
import { doorScene, putFloor } from './helpers/autoDoorScene.js';

const boxOf = obj => { let top = obj; while (top.parent) top = top.parent; top.updateMatrixWorld(true); return new THREE.Box3().setFromObject(obj); };
const ONE = { front: 100, back: 100 };
const mm = v => Math.round(v * 1000);
const frame = g => boxOf(g.children.find(o => o.name === 'door-steel'));   // 틀(문지방 빼고)
// jsdom에는 2D 캔버스가 없다 — 시트지 그림의 대역
const real = HTMLCanvasElement.prototype.getContext;
let drawn = [];
beforeEach(() => { drawn = []; HTMLCanvasElement.prototype.getContext = () => ({ beginPath() {}, arc() { drawn.push('arc'); }, stroke() {}, fillText(t) { drawn.push(t); }, measureText: t => ({ width: t.length * 20 }) }); });
afterEach(() => { HTMLCanvasElement.prototype.getContext = real; document.body.innerHTML = ''; });

describe('모양', () => {
  test('벽 앞 방식: 벽면에서 160까지만 나오고 개구부 위 200까지 · 폭은 문짝이 멈추는 자리까지', () => {
    const a = doorScene(), g = itemMesh(a.item(), { faces: ONE }), b = frame(g), L = doorLayout(1000);
    expect([mm(b.min.y), mm(b.max.y)]).toEqual([0, 2100 + DOOR.TOP + DOOR.HEAD]);
    expect(mm(b.min.z)).toBe(100); expect(mm(b.max.z)).toBeLessThanOrEqual(100 + DOOR.DEPTH + 15);
    expect(mm(b.max.x) - mm(b.min.x)).toBe(L.x1 - L.x0);
    const sill = boxOf(g.children.find(o => o.name === 'door-dark'));   // 문지방은 문길 바닥을 벽 두께만큼 메운다
    expect([sill.min.x, sill.max.x, sill.min.z, sill.max.z].map(mm)).toEqual([3500, 4500, -100, 100]);
  });
  test('벽 두께를 따라 틀이 벽면에 선다 · 벽 속 방식은 벽 양면 테두리뿐이고 문짝은 벽 가운데', () => {
    const a = doorScene();
    expect(mm(frame(itemMesh(a.item(), { faces: { front: 175, back: 175 } })).min.z)).toBe(175);
    setDoor(a.store, a.door, { way: 'pocket' });
    const g = itemMesh(a.item(), { faces: ONE }), b = boxOf(g);
    expect(mm(b.min.z)).toBe(-115); expect(leafOf(g).position.z).toBe(0);
    expect(mm(b.max.x) - mm(b.min.x)).toBe(1000 + DOOR.POST * 2);
  });
  test('buildItems가 그 문이 앉은 벽의 두께로 짓는다', () => {
    const a = doorScene();
    updateWallProps(a.store, a.wall.id, { thickness: 300 });
    const g = buildItems(a.floor()).children.find(o => o.userData.itemId === a.door);
    expect(mm(frame(g).min.z)).toBe(150);
  });
  test('열림만큼 문짝이 열리는 쪽으로 · 좌우 반전이면 반대로 간다', () => {
    const a = doorScene(), T = doorLayout(1000).travel, centre = it => { const g = itemMesh(it, { faces: ONE }); return mm(boxOf(leafOf(g)).getCenter(new THREE.Vector3()).x); };
    const it = a.item(), open = n => ({ ...it, door: { ...it.door, open: n } }), d = centre(open(100)) - centre(open(0));
    expect(Math.abs(d)).toBe(T);
    expect(Math.abs(centre(open(50)) - centre(open(0)))).toBe(T / 2);
    const m = { ...open(100), flipH: true }, m0 = { ...open(0), flipH: true };
    expect(centre(m) - centre(m0)).toBe(-d);
  });
  test('유리 글자는 방향·앞면을 어떻게 바꿔도 문 앞에서 바로 읽힌다 · 맑은 유리에 글자가 없으면 시트지도 없다', () => {
    const a = doorScene(), it = { ...a.item(), door: { ...a.item().door, text: '조리실' } };
    for (const flipH of [false, true]) for (const flipV of [false, true]) {
      const g = itemMesh({ ...it, flipH, flipV }, { faces: ONE }); g.updateMatrixWorld(true);
      const s = g.getObjectByName('doorSheet'), p = x => s.localToWorld(new THREE.Vector3(x, 0, 0)), right = p(0.5).sub(p(-0.5));
      const front = p(0).z > a.item().pos[1] / 1000 ? 1 : -1;   // 문 앞에 선 사람은 −front를 본다 → 오른손 쪽이 +x·front
      expect(right.x * front, `${flipH}${flipV}`).toBeGreaterThan(0);
    }
    expect(drawn).toContain('조리실');
    expect(itemMesh(a.item(), { faces: ONE }).getObjectByName('doorSheet')).toBeUndefined();
  });
  test('같은 문끼리 지오메트리·재질을 나눠 쓴다 · 고른 색은 그 문의 스테인리스만 바꾼다', () => {
    const a = doorScene(), m = it => itemMesh(it, { faces: ONE }).children.find(o => o.name === 'door-steel'), x = m(a.item()), y = m({ ...a.item(), id: 'other' });
    expect(x.geometry).toBe(y.geometry); expect(x.material).toBe(y.material); expect(x.userData.shared).toBe(true);
    const c = m({ ...a.item(), color: '#336699' });
    expect(c.material).not.toBe(x.material); expect(c.material.userData.perMesh).toBe(true); expect(c.geometry).toBe(x.geometry);
  });
  test('걸리면 빨간 상자가 개구부가 아니라 틀을 두른다 — 나눠 쓰는 재질은 물들지 않는다', () => {
    const a = doorScene();
    for (const x of [2900, 5100]) putFloor(a.store, 'equip-generic', [x, 420], [600, 600, 850]);
    const g = buildItems(a.floor()).children.find(o => o.userData.itemId === a.door), line = g.getObjectByName('collideBox'), steel = g.children.find(o => o.name === 'door-steel');
    expect(`#${line.material.color.getHexString()}`).toBe(COLLIDE_COLOR);
    const b = boxOf(line), L = doorLayout(1000);
    expect([mm(b.min.z), mm(b.max.z), mm(b.min.y), mm(b.max.y), mm(b.max.x) - mm(b.min.x)]).toEqual([100, 260, 0, 2300, L.x1 - L.x0]);
    expect(`#${steel.material.color.getHexString()}`).not.toBe(COLLIDE_COLOR);
  });
  test('3D 놓기 고스트도 문 모양 그대로(벽 두께)', () => {
    const a = doorScene();
    expect(mm(frame(buildPlaceGhost(a.item(), { faces: { front: 130, back: 130 } })).min.z)).toBe(130);
  });
});

describe('여닫기는 장면을 다시 짓지 않는다', () => {
  const clock = () => { let t = 0; const q = []; return { q, now: () => t, raf: f => q.push(f), run(ms) { t += ms; for (const f of q.splice(0)) f(); } }; };
  test('열림만 바뀌면 그 문 · 글자나 방향이 바뀌거나 둘이 바뀌면 다시 짓는다 · 되돌리기도 빠른 길', () => {
    const a = doorScene(), step = fn => { const p = a.store.get(); fn(); return doorOpenChange(p, a.store.get())?.id ?? null; };
    expect(step(() => setDoor(a.store, a.door, { open: 100 }))).toBe(a.door);
    expect(step(() => a.store.undo())).toBe(a.door);
    expect(step(() => setDoor(a.store, a.door, { open: 50, text: 'x' }))).toBeNull();
    expect(step(() => setDoorWay(a.store, a.door, !opensRight(a.item())))).toBeNull();
    expect(step(() => updateWallProps(a.store, a.wall.id, { thickness: 250 }))).toBeNull();
    const p = a.store.get(); setDoor(a.store, a.door, { open: 0 });
    expect(poseOnlyChange(p, a.store.get())).toBeNull();
  });
  test('빠른 길이 문짝을 민다(그룹은 그대로) — 미끄러져 새 자리에 선다', () => {
    const a = doorScene(), g = new THREE.Group(); g.add(buildItems(a.floor()));
    const obj = g.children[0].children.find(o => o.userData.itemId === a.door), fast = createPoseFastPath({ store: a.store, getGroup: () => g, isVisible: () => true });
    setDoor(a.store, a.door, { open: 100 });
    expect(fast.tryApply()).toBe(true);
    expect(g.children[0].children).toContain(obj);
  });
  test('slideLeaf: 조금씩 가서 끝 자리에 정확히 · 움직이는 중에 다시 누르면 그 자리에서 되돌아간다', () => {
    const a = doorScene(), obj = itemMesh(a.item(), { faces: ONE }), leaf = leafOf(obj), c = clock(), open = { ...a.item(), door: { ...a.item().door, open: 100 } };
    let frames = 0; const opt = { ...c, requestRender: () => { frames += 1; } };
    slideLeaf(obj, open, opt); c.run(SLIDE_MS / 2);
    const mid = leaf.position.x; expect(mid).toBeGreaterThan(0.2); expect(mid).toBeLessThan(leafX(open));
    slideLeaf(obj, a.item(), opt); c.run(1); expect(leaf.position.x).toBeLessThanOrEqual(mid); expect(c.q).toHaveLength(1);   // 앞의 움직임은 멈췄다
    c.run(SLIDE_MS); expect(leaf.position.x).toBe(0);
    slideLeaf(obj, open, opt); c.run(SLIDE_MS + 5); expect(leaf.position.x).toBeCloseTo(leafX(open), 9);
    expect(leaf.children.some(m => m.castShadow)).toBe(false);   // 문짝이 그림자를 던지면 움직이는 내내 그림자 맵을 다시 그린다
    expect(obj.children.find(m => m.name === 'door-steel').castShadow).toBe(true);
    expect(frames).toBeGreaterThan(3);
    expect(slideLeaf(new THREE.Group(), open, opt)).toBe(false);
  });
  test('1인칭: 가까이 가면 열리고 멀어지면 저장된 상태로 — 프로젝트는 그대로', () => {
    const a = doorScene(), obj = itemMesh(a.item(), { faces: ONE }), leaf = leafOf(obj), s0 = a.store.get();
    const sensor = createDoorSensor({ getItems: () => a.floor().items, meshOf: () => obj });
    let t = 1000; const walk = (eye, n) => { for (let i = 0; i < n; i++) sensor.step(t += 16, eye); };
    walk([4000, 5000], 60); expect(leaf.position.x).toBe(0);
    walk([4000, 1500], 10); expect(leaf.position.x).toBeGreaterThan(0); expect(leaf.position.x).toBeLessThan(1);
    walk([4000, 1500], 60); expect(leaf.position.x).toBeCloseTo(1.03, 6);
    walk([4000, 5000], 80); expect(leaf.position.x).toBeCloseTo(0, 9);
    walk([4000, 1500], 60); sensor.reset(); expect(leaf.position.x).toBe(0);
    expect(a.store.get()).toBe(s0);
  });
});

describe('3D에서 고르기 · 끌기 · 아래 줄', () => {
  function stage(a, { mode = 'iso' } = {}) {
    const ui = createUiState(), scene = new THREE.Scene(), group = new THREE.Group(), dom = document.createElement('canvas');
    dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 });
    const cam = new THREE.PerspectiveCamera(45, 1000 / 800, 0.1, 100); cam.position.set(4, 1.6, 7); cam.lookAt(4, 1.2, 0); cam.updateMatrixWorld(true);
    const load = () => { group.clear(); group.add(buildItems(a.floor())); group.updateMatrixWorld(true); }; load(); scene.add(group);
    const drag = createBodyDrag({ renderer: { domElement: dom }, getCamera: () => cam, getGroup: () => group, scene, store: a.store, ui, controls: { enabled: true }, getMode: () => mode });
    ui.set({ mode, selection: { type: 'item', id: a.door } }); drag.refresh();
    const px = v => { const q = v.clone().project(cam); return { clientX: ((q.x + 1) / 2) * 1000, clientY: ((1 - q.y) / 2) * 800 }; };
    const fire = (t, at) => dom.dispatchEvent(Object.assign(new MouseEvent(t, { button: 0, bubbles: true, ...at }), { pointerId: 1 }));
    return { ui, scene, drag, dom, px, fire, load, cam };
  }
  test('주황 점은 기계함 위에 · 문을 잡고 벽을 따라 끌면 끈 만큼 옮겨진다(앞면·방향 그대로 · 되돌리기 한 단계)', () => {
    const a = doorScene(), s = stage(a), before = a.item();
    expect(mm(s.scene.getObjectByName('slideHandle').position.y)).toBe(2100 + 200 + SLIDE_LIFT);
    const at = x => s.px(new THREE.Vector3(x, 1, 0.1)), seen = [];   // 벽면 위의 점
    s.fire('pointerdown', s.px(new THREE.Vector3(4, 1.0, 0.18)));
    const from = s.px(new THREE.Vector3(4, 1.0, 0.18));
    s.fire('pointermove', { clientX: from.clientX + at(4.8).clientX - at(4).clientX, clientY: from.clientY + 12 });
    seen.push(document.querySelector('.drag-readout')?.textContent ?? '');
    expect(a.item()).toBe(before);   // 놓기 전에는 쓰지 않는다
    s.fire('pointerup', from);
    const it = a.item();
    expect(Math.abs(it.pos[0] - 4800)).toBeLessThanOrEqual(20); expect(it.pos[1]).toBe(before.pos[1]);
    expect(it).toMatchObject({ side: before.side, rot: before.rot, flipH: before.flipH, z: 0, wallId: before.wallId });
    expect(seen[0]).toMatch(/옮김 · 벽까지 ◀ \d/);
    a.store.undo(); expect(a.item().pos).toEqual(before.pos);
    s.drag.destroy();
  });
  test('아래 줄: 열림 · 방향 · 벽 반대쪽 · 방식 · 유리 · 글자가 그대로 들어가고 눌린 단추가 지금 상태다 · 다른 문을 고르면 없다', () => {
    const a = doorScene(), s = stage(a), bar = document.querySelector('.door-toolbar'), b = (k, v) => bar.querySelector(`[data-k="${k}"][data-v="${v}"]`), on = (k, v) => b(k, v).getAttribute('aria-pressed') === 'true';
    expect(bar.hidden).toBe(false); expect(on('open', 0)).toBe(true);
    b('open', 100).click(); expect(a.item().door.open).toBe(100); expect([on('open', 0), on('open', 100)]).toEqual([false, true]);
    const was = opensRight(a.item()), to = was ? 'left' : 'right';
    expect(on('way', was ? 'right' : 'left')).toBe(true);
    b('way', to).click(); expect(opensRight(a.item())).toBe(!was); expect(on('way', to)).toBe(true);
    b('face', 1).click(); expect(a.item().flipV).toBe(true);
    const put = (k, v) => { const e = bar.querySelector(`[data-in="${k}"]`); e.value = v; e.dispatchEvent(new Event('change')); };
    put('way', 'pocket'); put('glass', 'circle'); put('text', ' 세척실 ');
    expect(a.item().door).toEqual({ open: 100, way: 'pocket', glass: 'circle', text: '세척실' });
    setItemFlag(a.store, [a.door], 'locked', true); s.drag.refresh(); bar.hidden = false;
    const other = a.put('door-swing-900', 7000);
    s.ui.set({ selection: { type: 'item', id: other } }); s.drag.refresh(); expect(bar.hidden).toBe(true);
    s.drag.destroy(); expect(document.querySelector('.door-toolbar')).toBeNull();
  });
  // 2026-12-07 사용자 사진: 벽에서 떨어진 자동문을 고르면 기구 줄(이동·돌리기·크기)과 문 줄이 함께 떠서 확대·회전할 때마다 겹쳤다.
  test('고른 것 하나에 줄 하나: 벽에서 떨어진 자동문은 문 줄만 뜨고 "가까운 벽에 붙이기"로 다시 붙는다(되돌리기 한 단계)', () => {
    const a = doorScene(), before = a.item();
    updateItem(a.store, a.door, { wallId: null, t: 0, pos: [4000, 1500] });   // 2D에서 벽 밖으로 끌어 놓은 문
    const s = stage(a), bar = document.querySelector('.door-toolbar'), shown = sel => { const e = document.querySelector(sel); return !!e && !e.hidden; };
    const loose = bar.querySelector('[data-row="loose"]');
    expect(shown('.door-toolbar')).toBe(true);
    expect(shown('.item-toolbar')).toBe(false);
    expect(loose.style.display).not.toBe('none');
    bar.querySelector('[data-k="seat"]').click();
    const it = a.item();
    expect(it.wallId).toBe(before.wallId);   // 가장 가까운 벽(아래 변 · 1.5 m)
    expect(it.pos).toEqual([4000, before.pos[1]]);
    expect(it.rot).toBe(before.rot);
    expect(loose.style.display).toBe('none');
    a.store.undo(); expect(a.item().wallId).toBeNull();
    s.drag.destroy();
  });
  test('벽에 붙은 자동문에는 "벽에 붙어 있지 않음" 줄이 없다', () => {
    const a = doorScene(), s = stage(a), loose = document.querySelector('.door-toolbar [data-row="loose"]');
    expect(loose.style.display).toBe('none');
    expect(document.querySelector('.item-toolbar')?.hidden ?? true).toBe(true);
    s.drag.destroy();
  });
});

describe('속성 패널 칸', () => {
  const html = a => { const d = document.createElement('div'); d.innerHTML = doorRowsHtml(a.floor(), a.item()); return d; };
  test('자동문에만 나온다 · 눌린 단추 · 값이 지금 상태 · 글자는 그대로 글자로(태그가 되지 않는다)', () => {
    const a = doorScene({ patch: { door: { open: 50, way: 'pocket', glass: 'circle', text: '<b>&"실' } } }), d = html(a);
    expect([...d.querySelectorAll('[aria-pressed="true"]')].map(b => `${b.name}:${b.dataset.v}`)).toEqual(['doorOpen:50', `doorWay:${opensRight(a.item()) ? 'right' : 'left'}`]);
    expect([d.querySelector('[name=doorLeaf]').value, d.querySelector('[name=doorGlass]').value, d.querySelector('[name=doorText]').value]).toEqual(['pocket', 'circle', '<b>&"실']);
    expect(d.querySelector('b')).toBeNull();
    const c = doorScene({ id: 'door-swing-900' }); expect(doorRowsHtml(c.floor(), c.item())).toBe('');
  });
  test('걸리는 까닭을 말한다', () => {
    const a = doorScene();
    expect(html(a).querySelectorAll('.error')).toHaveLength(0);
    for (const x of [2900, 5100]) putFloor(a.store, 'equip-generic', [x, 420], [600, 600, 850]);
    expect(html(a).querySelector('.error').textContent).toBe(DOOR_CLASH_ITEMS(1));
    expect(doorRowsHtml(a.floor(), a.item(), { clash: false })).not.toContain('error');
    const c = doorScene({ x: 1000 }), bad = [false, true].find(flipH => { updateItem(c.store, c.door, { flipH }); return html(c).querySelector('.error'); });
    expect(bad).not.toBeUndefined(); expect(html(c).querySelector('.error').textContent).toBe(DOOR_CLASH_WALL);
  });
  test('칸과 단추가 값을 바꾼다 · 잠긴 문은 여닫기만 · 남의 칸은 넘긴다', () => {
    const a = doorScene(), sel = { type: 'item', id: a.door }, el = (name, value) => ({ name, value }), press = (name, v) => ({ name, dataset: { v } });
    expect(applyDoorField(a.store, sel, el('w', '3'))).toBe(false); expect(doorRowsClick(a.store, sel, press('delete'))).toBe(false);
    expect(applyDoorField(a.store, sel, el('doorText', ' 식당 '))).toBe(true); applyDoorField(a.store, sel, el('doorGlass', 'circle'));
    expect(doorRowsClick(a.store, sel, press('doorOpen', '100'))).toBe(true);
    expect(a.item().door).toMatchObject({ text: '식당', glass: 'circle', open: 100 });
    setItemFlag(a.store, [a.door], 'locked', true);
    const was = a.item();
    doorRowsClick(a.store, sel, press('doorWay', opensRight(was) ? 'left' : 'right')); doorRowsClick(a.store, sel, press('doorFace')); applyDoorField(a.store, sel, el('doorText', 'x'));
    expect(a.item()).toBe(was);
    doorRowsClick(a.store, sel, press('doorOpen', '0')); expect(a.item().door.open).toBe(0);
    expect(activeFloor(a.store.get()).items).toHaveLength(1);
  });
});
