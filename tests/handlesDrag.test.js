// @vitest-environment jsdom
// 3D 손잡이 잡기와 끌기(2026-12-02 다섯째 판 · 사용자 "높이를 조정할려고 하는데 각도 조절하는게 클릭되는 경우가 너무 빈번함 · 크기를 키우고 줄이고하는 것도
// 아직없고 · 좌우이동하는것도 없음"). 고른 일(이동 · 돌리기 · 크기)의 손잡이만 잡힌다 · 손잡이 하나 = 값 하나 · 놓을 때 한 번(되돌리기 한 단계) · Esc 취소.
import { describe, test, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { setItemFlag, updateItem } from '../src/state/floorOps.js';
import { wallAxis } from '../src/geom/items.js';
import { createDragLatch, previewItemMesh } from '../src/view3d/pick3d.js';
import { hideEditOnly } from '../src/view3d/handles/parts.js';
import { itemFrame, localPoint, HANDLE_COLORS } from '../src/view3d/handles/frame.js';
import { RING_KEYS, RING_COLORS, fieldValue, ringPoint } from '../src/view3d/handles/rings.js';
import { anchorFor } from '../src/view3d/handles/resize.js';
import { createItemHandles, canHandle, HANDLE_MODES } from '../src/view3d/handles/index.js';
import { setupItem as setup, quatOf } from './helpers/handleItem.js';

const SIZE = 800, made = [];
const near = (a, b, tol = 1e-6) => expect(a.distanceTo(b)).toBeLessThan(tol);
const mid = ([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], plus = (p, d) => [p[0] + d[0], p[1] + d[1]];
afterEach(() => { for (const m of made.splice(0)) { m.h.destroy(); m.dom.remove(); } document.querySelectorAll('.drag-readout').forEach(e => e.remove()); });

// dir: 가운데에서 카메라 쪽(three). 원근 카메라 dist m.
function drive(a, dir = [1, 1.4, 2], { dist = 4, plan = false } = {}) {
  const dom = document.createElement('div'); document.body.appendChild(dom);
  dom.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100), c = itemFrame(a.item()).center;
  camera.position.copy(c).add(new THREE.Vector3(...dir).normalize().multiplyScalar(dist)); camera.lookAt(c); camera.updateMatrixWorld();
  const scene = new THREE.Scene(), group = new THREE.Group(), items = new THREE.Group(); items.name = 'items'; group.add(items); scene.add(group);
  const s = a.item().size, mesh = new THREE.Mesh(new THREE.BoxGeometry(s[0] / 1000, s[2] / 1000, s[1] / 1000), new THREE.MeshBasicMaterial()); mesh.name = 'item'; mesh.userData.itemId = a.id; items.add(mesh);
  previewItemMesh(mesh, a.item());
  const controls = { enabled: true }, starts = [], ends = [], modes = [], flags = { keep: false };
  const h = createItemHandles({ renderer: { domElement: dom }, getCamera: () => camera, scene, store: a.store, getGroup: () => group, controls, dragLatch: createDragLatch(), keepRatio: () => flags.keep, isPlan: () => plan, onStart: () => starts.push(1), onEnd: () => ends.push(1), onMode: m => modes.push(m) });
  made.push({ h, dom });
  h.show(a.item());
  const toScreen = p => { const v = p.clone().project(camera); return [((v.x + 1) / 2) * SIZE, ((1 - v.y) / 2) * SIZE]; };
  const part = n => h.object().getObjectByName(n), world = (n, v = [0, 0, 0]) => new THREE.Vector3(...v).applyMatrix4(part(n).matrixWorld);
  const arrow = key => [toScreen(world(`moveArrow-${key}`)), toScreen(world(`moveArrow-${key}`, [0, 52, 0]))], cube = key => toScreen(world(`sizeCube-${key}`)), ring = (key, deg) => toScreen(ringPoint(part('turnHandles'), key, deg));
  const ptr = (type, [x, y], extra = {}) => dom.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, ...extra }));
  const pull = (from, to, extra = {}) => { ptr('pointerdown', from, extra); for (const k of [0.3, 0.7, 1]) ptr('pointermove', [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k], extra); };
  const drag = (from, to, extra = {}) => { pull(from, to, extra); ptr('pointerup', to, extra); };
  // 다른 고리와 겹치지 않는 시작 각도
  const free = key => { for (let d = 20; d < 380; d += 5) { const p = ring(key, d); if (RING_KEYS.every(k => k === key || Array.from({ length: 72 }, (_, i) => ring(k, i * 5)).every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 40))) return d; } throw new Error('자리 없음'); };
  const shown = n => { let on = true; for (let o = part(n); o; o = o.parent) on = on && o.visible; return on; };
  const text = () => [...document.querySelectorAll('.drag-readout')].at(-1)?.textContent;
  return { h, dom, camera, scene, mesh, controls, starts, ends, modes, flags, part, shown, arrow, cube, ring, ptr, pull, drag, free, toScreen, text, center: () => toScreen(h.object().position) };
}

describe('이동', () => {
  test('각도 고리가 잡히지 않는다 — 높이 화살표 줄 ±12 px은 높이 아니면 몸체뿐이다(비스듬히 · 벽 정면)', () => {
    for (const dir of [[1, 1.4, 2], [0, 0.18, 1]]) {
      const a = setup('hood-wall', { swing: 90, roll: -90 }), d = drive(a, dir), [, top] = d.arrow('y+'), [, low] = d.arrow('y-'), seen = new Set();
      for (let y = top[1]; y <= low[1]; y += 6) { const k = (y - top[1]) / (low[1] - top[1]), x0 = top[0] + (low[0] - top[0]) * k; for (let x = x0 - 12; x <= x0 + 12; x += 6) { d.ptr('pointermove', [x, y]); seen.add(d.text()); } }
      expect([...seen].sort()).toEqual(['끌어서 벽을 따라 옮기기(좌우 · 높이)', '높이 바꾸기 — 끌어서']);
      expect([d.shown('moveArrow-y+'), d.shown('ringFrame-swing'), d.shown('sizeCube-w+')]).toEqual([true, false, false]);
    }
  });
  test('벽걸이 화살표: 좌우는 벽을 따라(t)만 · 높이는 z만 — 놓을 때 한 번 · 한 단계', () => {
    const a = setup(), before = a.item(), d = drive(a, [0.3, 0.3, 1]), s0 = a.store.get(), c = itemFrame(before).center;
    const p = mid(d.arrow('x+')), { dir, len } = wallAxis(a.wall()), g = plus(d.toScreen(c.clone().add(new THREE.Vector3(dir[0] * 0.3, 0, dir[1] * 0.3))), d.toScreen(c).map(v => -v));
    let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);
    d.pull(p, plus(p, g));
    expect([seen, d.controls.enabled]).toEqual([0, false]);   // 궤도·몸체 끌기·선택에 넘기지 않는다
    expect(a.store.get()).toBe(s0);                           // 끄는 동안에는 쓰지 않는다(§15.2)
    expect(Math.abs(d.mesh.position.x - c.x)).toBeGreaterThan(0.2);
    expect(d.text()).toMatch(/^\d+ mm 옮김 · 벽까지 ◀ \d+ · \d+ ▶$/);
    d.ptr('pointerup', plus(p, g));
    const it = a.item();
    expect(Math.abs((it.t - before.t) * len - 300)).toBeLessThan(60);   // 화살표 자리에서 잰 원근이라 가운데와 조금 다르다
    expect([it.z, it.rot, it.size, it.wallId]).toEqual([before.z, before.rot, before.size, before.wallId]);
    expect([d.controls.enabled, d.starts.length, d.ends.length]).toEqual([true, 1, 1]);
    a.store.undo();
    expect(a.item()).toEqual(before);
    d.h.show(a.item());
    const q = mid(d.arrow('y+'));
    d.drag(q, plus(q, [0, -50]));
    expect(a.item().z).toBeGreaterThan(before.z);
    expect(a.item().z % 10).toBe(0);
    expect({ ...a.item(), z: before.z }).toEqual(before);
  });
  test('바닥 기구 화살표: 그 축만 · Shift 100 mm · 위로 올리면 아래 화살표도 생긴다 · Ctrl 1 mm', () => {
    const a = setup('sofa-3'), before = a.item(), d = drive(a, [0.5, 1, 2], { dist: 8 }), p = mid(d.arrow('x+'));
    d.drag(p, plus(p, [60, 0]));
    expect(a.item().pos[0]).toBeGreaterThan(before.pos[0] + 100);
    expect([a.item().pos[1], a.item().z]).toEqual([before.pos[1], 0]);
    a.store.undo(); d.h.show(a.item());
    const q = mid(d.arrow('y+'));
    d.drag(q, plus(q, [0, -70]), { shiftKey: true });
    expect([a.item().z > 0, a.item().z % 100]).toEqual([true, 0]);
    d.h.show(a.item());
    expect(d.shown('moveArrow-y-')).toBe(true);
    const r = mid(d.arrow('y+'));
    d.pull(r, plus(r, [0, -33]), { ctrlKey: true });
    const z1 = Number(d.text().match(/바닥에서 (\d+)/)[1]);
    d.ptr('pointerup', plus(r, [0, -33]), { ctrlKey: true });
    expect(a.item().z).toBe(z1);
  });
  test('화살표는 기구 밖에서 시작하고 가운데는 몸체다 · 거의 카메라를 향한 화살표는 숨는다(위에서 본 높이)', () => {
    const a = setup(), d = drive(a), c = d.center();
    for (const k of ['x+', 'x-', 'y+', 'y-']) expect(Math.hypot(...plus(d.arrow(k)[0], c.map(v => -v)))).toBeGreaterThan(27);
    expect(d.h.overBody({ clientX: c[0] + 10, clientY: c[1] - 8 })).toBe(true);
    expect(d.h.overBody({ clientX: 5, clientY: 5 })).toBe(false);
    for (let g = 0; g < 360; g += 30) { d.ptr('pointermove', plus(c, [18 * Math.cos((g * Math.PI) / 180), 18 * Math.sin((g * Math.PI) / 180)])); expect(d.text()).toContain('끌어서 벽을 따라'); }   // 가운데 20 px은 화살표가 잡지 않는다
    const top = drive(setup('sofa-3'), [0, 1, 0.01]);
    expect([top.shown('moveArrow-y+'), top.shown('moveArrow-x+'), top.shown('moveArrow-z+')]).toEqual([false, true, true]);
  });
  test('한 칸 옮기기·방향키는 보이는 그대로다 — 벽걸이 ← → 벽을 따라 · ↑ ↓ 높이 · 카메라를 반대편으로 돌려도 →는 오른쪽', () => {
    const key = (k, extra = {}) => { const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }); document.body.dispatchEvent(ev); return ev; };
    const a = setup(), before = a.item(), len = wallAxis(a.wall()).len, d = drive(a, [0, 0.2, 1]), sx = () => d.toScreen(itemFrame(a.item()).center)[0], x0 = sx();
    expect(key('ArrowRight').defaultPrevented).toBe(true);
    expect(Math.abs((a.item().t - before.t) * len)).toBeCloseTo(10, 0);
    expect(sx()).toBeGreaterThan(x0);
    key('ArrowUp', { shiftKey: true });
    expect(a.item().z).toBe(before.z + 100);
    key('ArrowDown');
    expect(a.item().z).toBe(before.z + 90);
    d.h.nudge('y', -1, 50);
    expect(a.item().z).toBe(before.z + 40);
    const inp = document.createElement('input'); document.body.appendChild(inp);
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); inp.remove();
    expect(a.item().z).toBe(before.z + 40);               // 입력 칸 안의 방향키는 기구를 옮기지 않는다
    d.h.show(null);
    expect(key('ArrowRight').defaultPrevented).toBe(false);   // 고른 것이 없으면 2D 방향키의 몫이다
    for (const [dir, want] of [[[0, 1, 1], [10, 0]], [[0, 1, -1], [-10, 0]], [[1, 1, 0], [0, -10]], [[-1, 1, 0], [0, 10]]]) {
      const b = setup('sofa-3'), e = drive(b, dir, { dist: 8 });
      e.h.nudge('h', 1, 10);
      expect([b.item().pos[0] - 2500, b.item().pos[1] - 2000]).toEqual(want);
    }
  });
});

describe('크기', () => {
  test('면을 끌면 그 축만 커지고 맞은편 면은 제자리 · 끄는 동안 메시를 늘려 보여 준다 · 한 단계', () => {
    const a = setup('sofa-3', { rot: 20 }), before = a.item(), d = drive(a, [0.6, 1.2, 2], { dist: 9 });
    d.h.setMode('size');
    const p = d.cube('w+'), c = d.center(), L = Math.hypot(p[0] - c[0], p[1] - c[1]), g = [((p[0] - c[0]) / L) * 60, ((p[1] - c[1]) / L) * 60], an = anchorFor(before, null, 'w', 1), keep = localPoint(itemFrame(before), an);
    d.pull(p, plus(p, g));
    expect(d.mesh.scale.x).toBeGreaterThan(1.02);
    expect([d.mesh.scale.y, d.mesh.scale.z]).toEqual([1, 1]);
    expect(d.text()).toMatch(/^너비 \d+ mm \(\+\d+\)$/);
    d.ptr('pointerup', plus(p, g));
    const it = a.item();
    expect(it.size[0]).toBeGreaterThan(before.size[0]);
    expect([it.size[0] % 10, it.size[1], it.size[2]]).toEqual([0, before.size[1], before.size[2]]);
    near(localPoint(itemFrame(it), an), keep, 0.0011);
    a.store.undo();
    expect(a.item()).toEqual(before);
  });
  test('주황 상자는 전체를 같은 비율로 · Shift·비율 유지도 · Esc는 크기까지 되돌린다', () => {
    const a = setup(), before = a.item(), d = drive(a);
    d.h.setMode('size');
    const c = d.center(), all = d.cube('all'), out = plus(c, [(all[0] - c[0]) * 1.5, (all[1] - c[1]) * 1.5]);
    d.drag(all, out);
    const k = a.item().size.map((v, i) => v / before.size[i]);
    expect(Math.max(...k) - Math.min(...k)).toBeLessThan(0.01);
    expect(k[0]).toBeCloseTo(1.5, 1);
    a.store.undo(); previewItemMesh(d.mesh, a.item()); d.mesh.scale.set(1, 1, 1); d.h.show(a.item());   // 앱에서는 다시 지은 메시다
    const p = d.cube('w+'), L = Math.hypot(p[0] - c[0], p[1] - c[1]), to = plus(p, [((p[0] - c[0]) / L) * 40, ((p[1] - c[1]) / L) * 40]);
    for (const [extra, keep] of [[{ shiftKey: true }, false], [{}, true]]) {
      d.flags.keep = keep;
      d.pull(p, to, extra);
      const m = d.mesh.scale.toArray();
      expect(Math.max(...m) - Math.min(...m)).toBeLessThan(0.02); expect(m[0]).toBeGreaterThan(1.02);
      expect(d.text()).toMatch(/^너비 \d+ × 깊이 \d+ × 높이 \d+ mm \(\d+%\)$/);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      d.ptr('pointerup', to, extra);
      expect(d.mesh.scale.toArray()).toEqual([1, 1, 1]);
      expect(a.item()).toEqual(before);
    }
  });
  test('좌우 반전한 기구도 늘리는 동안 반전이 남는다 · 정면에서 본 깊이 손잡이는 숨는다', () => {
    const o = new THREE.Object3D(), it = { pos: [0, 0], z: 0, rot: 0, size: [100, 200, 300], flipH: true, attach: 'floor' };
    previewItemMesh(o, it, { size: [200, 200, 450] });
    expect(o.scale.toArray()).toEqual([-2, 1.5, 1]);
    previewItemMesh(o, it);
    expect(o.scale.toArray()).toEqual([-1, 1, 1]);
    const d = drive(setup(), [0, 0.05, 1]);
    d.h.setMode('size');
    expect([d.shown('sizeCube-w+'), d.shown('sizeCube-h+'), d.shown('sizeCube-d+'), d.shown('sizeCube-all')]).toEqual([true, true, false, true]);
  });
  test('손잡이끼리 겹치지 않는다: 주황 상자는 다른 상자에서 떨어진 자리를 고른다', () => {
    for (const dir of [[1, 1.4, 2], [0, 0.2, 1], [-2, 1, 1], [1, 3, 0.4]]) for (const id of ['hood-wall', 'sofa-3']) {
      const d = drive(setup(id), dir, { dist: 8 });
      d.h.setMode('size');
      const all = d.cube('all');
      for (const k of ['w+', 'w-', 'h+', 'h-', 'd+', 'd-']) if (d.shown(`sizeCube-${k}`)) { const p = d.cube(k); expect(Math.hypot(p[0] - all[0], p[1] - all[1])).toBeGreaterThan(22); }
    }
  });
});

describe('돌리기', () => {
  const turning = (a, dir, opt) => { const d = drive(a, dir, opt); d.h.setMode('turn'); return d; };
  test('고리마다 제 각도 하나만 · 로컬로 +32° 돌면 좌우 −30 · 숙이기 +30 · 눕히기 +30 · 한 단계', () => {
    for (const key of RING_KEYS) {
      const a = setup('hood-wall', { swing: 20, tilt: 10, roll: -15 }), before = a.item(), s0 = a.store.get(), d = turning(a), st = d.free(key);
      d.ptr('pointerdown', d.ring(key, st));
      expect(d.controls.enabled).toBe(false);
      for (const k of [10, 20, 32]) d.ptr('pointermove', d.ring(key, st + k));
      expect(a.store.get()).toBe(s0);
      const want = { swing: 20, tilt: 10, roll: -15 };
      want[key] = fieldValue(key, want[key], 32);
      expect(d.mesh.quaternion.angleTo(quatOf({ ...before, ...want, rot: before.rot + want.swing - 20 }))).toBeLessThan(1e-6);
      d.ptr('pointerup', d.ring(key, st + 32));
      expect({ swing: a.item().swing ?? 0, tilt: a.item().tilt ?? 0, roll: a.item().roll ?? 0 }).toEqual(want);
      a.store.undo();
      expect(a.item()).toEqual(before);
    }
  });
  test('끄는 동안 잡은 고리만 남고 주황 · 각도기(부채꼴 = 실제로 돈 만큼) · 숫자 — 놓으면 돌아온다', () => {
    const a = setup(), d = turning(a), st = d.free('tilt');
    d.ptr('pointerdown', d.ring('tilt', st));
    for (const k of [15, 30, 41]) d.ptr('pointermove', d.ring('tilt', st + k));
    expect(RING_KEYS.map(k => d.shown(`ring-${k}`))).toEqual([false, true, false]);
    expect(d.shown('ringHot-tilt')).toBe(true);
    expect(d.part('ringHot-tilt').material.color.getHexString()).toBe(RING_COLORS.active.slice(1));
    expect(d.shown('ringDial')).toBe(true);
    expect(d.part('ringWedge').geometry.drawRange.count).toBe(40 * 3);
    expect(d.text()).toBe('숙임 40°');
    d.ptr('pointerup', d.ring('tilt', st + 41));
    expect(RING_KEYS.map(k => d.shown(`ring-${k}`))).toEqual([true, true, true]);
    expect(d.shown('ringDial')).toBe(false);
    expect(a.item().tilt).toBe(40);
  });
  test('옆에서 납작하게 보이는 고리는 앞쪽 면을 미는 만큼(반지름 = 1라디안) 돈다 — 조금 위·조금 아래 어디서 봐도 같다', () => {
    for (const y of [0.1, 0, -0.1]) {   // 벽을 정면에서: 앞쪽을 오른쪽(동)으로 밀면 위에서 보아 반시계 = swing −
      const a = setup(), d = turning(a, [0, y, 1]), all = Array.from({ length: 360 }, (_, i) => d.ring('swing', i)), xs = all.map(p => p[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, R = (Math.max(...xs) - Math.min(...xs)) / 2;
      const p = all.filter(q => Math.abs(q[0] - cx - 60) < 4).sort((u, v) => (y >= 0 ? v[1] - u[1] : u[1] - v[1]))[0];
      d.drag(p, [p[0] + (R * 30 * Math.PI) / 180, p[1]]);
      expect(a.item().swing).toBe(-30);
    }
  });
  test('Ctrl 1° · Shift 15° · 끝값 너머로 더 끌어도 반대 끝으로 튀지 않는다', () => {
    const a = setup(), d = turning(a), st = d.free('roll');
    d.ptr('pointerdown', d.ring('roll', st));
    d.ptr('pointermove', d.ring('roll', st + 23), { ctrlKey: true });
    expect(d.text()).toBe('눕힘 23°');
    d.ptr('pointermove', d.ring('roll', st + 23), { shiftKey: true });
    expect(d.text()).toBe('눕힘 30°');
    for (let k = 40; k <= 250; k += 30) d.ptr('pointermove', d.ring('roll', st + k));
    d.ptr('pointerup', d.ring('roll', st + 250));
    expect(a.item().roll).toBe(90);
  });
  test('바닥 기구는 수평 고리 하나 · rot이 한 바퀴를 넘어 돈다 · 자리는 그대로', () => {
    const a = setup('sofa-3', { rot: 350 }), d = turning(a, [0.3, 1.6, 1], { dist: 8 });
    expect(RING_KEYS.map(k => d.shown(`ringFrame-${k}`))).toEqual([true, false, false]);
    d.ptr('pointerdown', d.ring('swing', 40));
    for (const k of [10, 20, 31]) d.ptr('pointermove', d.ring('swing', 40 - k));
    expect(d.text()).toBe('회전 20°');
    expect(d.part('ringWedge').geometry.drawRange.count).toBe(30 * 3);
    d.ptr('pointerup', d.ring('swing', 9));
    expect([a.item().rot, a.item().pos]).toEqual([20, [2500, 2000]]);
  });
});

describe('공통', () => {
  test('Esc·Ctrl+Z는 취소(단계 없음) · 움직이지 않은 클릭은 아무것도 바꾸지 않는다 · key 없는 합성 키에도 던지지 않는다', () => {
    for (const key of [{ key: 'Escape' }, { key: 'z', ctrlKey: true }]) {
      const a = setup(), d = drive(a), s0 = a.store.get(), x0 = d.mesh.position.clone(), p = mid(d.arrow('y+'));
      d.pull(p, plus(p, [0, -60]));
      expect(d.mesh.position.y).toBeGreaterThan(x0.y + 0.05);
      window.dispatchEvent(new Event('keydown'));
      const ev = new KeyboardEvent('keydown', { ...key, cancelable: true, bubbles: true });
      window.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
      d.ptr('pointerup', plus(p, [0, -60]));
      expect(a.store.get()).toBe(s0);
      near(d.mesh.position, x0);
      d.ptr('pointerdown', p); d.ptr('pointerup', p);
      expect(a.store.get()).toBe(s0);
      expect([d.controls.enabled, d.ends.length]).toEqual([true, 1]);
    }
  });
  test('올려놓으면 주황 + 무엇을 하는지 글자 · 벗어나면 되돌아온다 · 손잡이 밖은 그냥 지나간다', () => {
    const a = setup(), d = drive(a), p = mid(d.arrow('y+')), color = () => d.part('moveHead-y+').material.color.getHexString();
    d.ptr('pointermove', p);
    expect([color(), d.text(), d.dom.style.cursor]).toEqual([HANDLE_COLORS.hot.slice(1), '높이 바꾸기 — 끌어서', 'grab']);
    let seen = 0; d.dom.addEventListener('pointerdown', () => seen++);
    d.ptr('pointermove', [5, 5]);
    expect([color(), d.dom.style.cursor, document.querySelector('.drag-readout').hidden]).toEqual([HANDLE_COLORS.y.slice(1), '', true]);
    d.ptr('pointerdown', [5, 5]);
    expect([seen, d.controls.enabled]).toEqual([1, true]);
    d.ptr('pointermove', d.center());
    expect([d.text(), d.dom.style.cursor]).toEqual(['끌어서 벽을 따라 옮기기(좌우 · 높이)', 'move']);
  });
  test('새로 고르면 늘 이동부터 · 같은 기구를 다시 맞출 때는 하던 일 그대로 · 일은 셋', () => {
    expect(HANDLE_MODES).toEqual(['move', 'turn', 'size']);
    const a = setup(), d = drive(a);
    d.h.setMode('size'); d.h.show(a.item());
    expect(d.h.mode()).toBe('size');
    d.h.show(null); d.h.show(a.item());
    expect(d.h.mode()).toBe('move');
    d.h.setMode('없음');
    expect(d.h.mode()).toBe('move');
    expect(d.modes).toEqual(['size', 'move']);
  });
  test('잠긴 기구·문·선택 없음에는 손잡이가 없다 · 고를 때마다 새로 짓지 않는다 · 렌더샷에는 찍지 않는다', () => {
    const a = setup(), d = drive(a), root = d.h.object();
    expect([root.visible, root.isHandleRoot]).toEqual([true, true]);
    const pts = d.h.points().length;
    expect(pts).toBeGreaterThan(40);
    d.h.setMode('turn');
    expect(d.h.points()).toHaveLength(pts);               // 아래 줄 자리는 일을 바꿔도 같다
    const other = new THREE.Mesh(); d.scene.add(other);
    expect(hideEditOnly(d.scene)).toEqual([root]);
    expect([root.visible, other.visible]).toEqual([false, true]);
    expect(hideEditOnly(null)).toEqual([]);
    d.h.show(null);
    expect([root.visible, d.h.points().length]).toEqual([false, 0]);
    d.h.show(a.item());
    expect([d.h.object() === root, root.visible]).toEqual([true, true]);
    setItemFlag(a.store, [a.id], 'locked'); d.h.show(a.item());
    expect(root.visible).toBe(false);
    expect([canHandle(setup('door-swing-900').item()), canHandle(null), canHandle({ attach: 'wall', wallId: null })]).toEqual([false, false, true]);   // 벽에서 떨어진 벽 제품은 바닥 기구처럼
  });
  test('평면(위에서) 보기에는 높이·숙이기·눕히기 손잡이가 없다 — 비스듬히 보이는 구석의 기구도', () => {
    const d = drive(setup(), [0.5, 1.5, 1], { plan: true }), on = names => names.map(n => d.shown(n));
    expect(on(['moveArrow-x+', 'moveArrow-x-', 'moveArrow-y+', 'moveArrow-y-'])).toEqual([true, true, false, false]);
    d.h.setMode('turn');
    expect(on(RING_KEYS.map(k => `ringFrame-${k}`))).toEqual([true, false, false]);
    d.h.setMode('size');
    expect(on(['sizeCube-w+', 'sizeCube-d+', 'sizeCube-h+', 'sizeCube-h-', 'sizeCube-all'])).toEqual([true, true, false, false, true]);
  });
  test('멀어져도 화면에서 같은 크기다(fit) · 큰 기구를 가까이서 봐도 화살표·고리가 화면 안이다', () => {
    const a = setup(), d = drive(a), len = () => { const [p, q] = d.arrow('y+'); return Math.hypot(q[0] - p[0], q[1] - p[1]); }, L = len();
    d.camera.position.sub(d.h.object().position).multiplyScalar(6).add(d.h.object().position); d.camera.updateMatrixWorld(); d.h.fit();
    expect(Math.abs(len() - L)).toBeLessThan(8);
    const b = setup('sofa-3'); updateItem(b.store, b.id, { size: [5000, 900, 800] });
    const e = drive(b, [0.2, 0.7, 1], { dist: 3 });
    for (const p of [e.arrow('x+')[1], e.arrow('x-')[1], ...Array.from({ length: 24 }, (_, i) => e.ring('swing', i * 15))]) { expect(p[0]).toBeGreaterThan(0); expect(p[0]).toBeLessThan(SIZE); }
  });
});
