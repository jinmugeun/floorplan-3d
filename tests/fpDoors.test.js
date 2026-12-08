// @vitest-environment jsdom
// 1인칭에서 문 누르기(2026-12-08 사용자 요청 "1인칭 모드에서 문을 클릭하면 열리게 · 자동문은 가까이 가면 열리고 멀어지면 닫히는 것 유지"):
// 철문은 누르면 열리고 다시 누르면 닫힌다 · 닫힌 방충망을 누르면 방충망만. 화면만 바꾸고 프로젝트에는 쓰지 않는다(자동문 센서와 같다).
import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { itemMesh } from '../src/view3d/items3d.js';
import { createFpDoors } from '../src/view3d/fpDoors.js';
import { aimText } from '../src/view3d/fpHudText.js';
import { leavesOf } from '../src/view3d/doorMotion.js';
import { STEEL_NET_ID } from '../src/geom/steelDoor.js';
import { doorScene } from './helpers/autoDoorScene.js';

const real = HTMLCanvasElement.prototype.getContext;
const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
beforeEach(() => { HTMLCanvasElement.prototype.getContext = () => pen; });   // 방충망 무늬 그림(jsdom에는 캔버스가 없다)
afterEach(() => { HTMLCanvasElement.prototype.getContext = real; });

// 장면: group → 'items' → 아이템(pick3d.itemMeshOf와 같은 구조). 방 안(y > 0 · three z > 0)이 방충망 쪽이다.
function world() {
  const a = doorScene({ id: STEEL_NET_ID, x: 4500 }), group = new THREE.Group(), items = new THREE.Group();
  items.name = 'items'; group.add(items);
  const build = () => { items.clear(); for (const it of a.floor().items) items.add(itemMesh(it, { faces: { front: 100, back: 100 } })); group.updateMatrixWorld(true); };
  build();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
  const look = (x, z, tx, tz) => { cam.position.set(x, 1.2, z); cam.lookAt(tx, 1.2, tz); cam.updateMatrixWorld(true); };
  const doors = createFpDoors({ getGroup: () => group, getCamera: () => cam, getItems: () => a.floor().items, motion: { raf: null } });
  const obj = id => items.children.find(o => o.userData.itemId === id);
  return { a, group, cam, look, doors, build, obj, pose: () => obj(a.door).userData.pose };
}
const AIM = { x: 0.1, y: 0 };   // 가운데에서 조금 비켜(두 짝이 맞닿은 줄 위가 아니게)

describe('1인칭에서 철문 누르기', () => {
  test('닫힌 방충망을 누르면 방충망만 접힌다 → 다시 가운데를 누르면 철문이 열린다 → 열린 문짝을 누르면 닫힌다 · 빈 문길은 아무것도 아니다 · 프로젝트는 그대로', () => {
    const w = world(), saved = w.a.item().door;
    w.look(4.5, 2.5, 4.5, 0);
    expect(w.doors.click(AIM)).toBe(true);
    expect(w.pose()).toEqual({ leaf: 0, net: 90 });
    expect(w.doors.click(AIM)).toBe(true);
    expect(w.pose()).toEqual({ leaf: 90, net: 90 });
    expect(w.doors.click(AIM)).toBe(false);   // 열린 문길 가운데 — 맞는 것이 없다
    const leaf = new THREE.Vector3(5.32, 1.2, -0.5).project(w.cam);   // 뒤로 열린 오른쪽 짝
    expect(w.doors.click({ x: leaf.x, y: leaf.y })).toBe(true);
    expect(w.pose()).toEqual({ leaf: 0, net: 90 });
    expect(w.a.item().door).toEqual(saved);
  });
  test('반대쪽 방에서 철문을 누르면 철문이 열린다(방충망은 그대로)', () => {
    const w = world();
    w.look(4.5, -2.5, 4.5, 0);
    expect(w.doors.click(AIM)).toBe(true);
    expect(w.pose()).toEqual({ leaf: 90, net: 0 });
  });
  test('1인칭 중에 장면을 다시 지어도 연 상태가 다시 얹힌다 · 나가면(reset) 저장된 상태로', () => {
    const w = world();
    w.look(4.5, 2.5, 4.5, 0); w.doors.click(AIM); w.doors.click(AIM);
    w.build(); expect(w.pose()).toEqual({ leaf: 0, net: 0 });
    w.doors.step(); expect(w.pose()).toEqual({ leaf: 90, net: 90 });
    w.doors.reset(); expect(w.pose()).toEqual({ leaf: 0, net: 0 });
    expect(w.doors.click(AIM)).toBe(true); expect(w.pose()).toEqual({ leaf: 0, net: 90 });   // 저장된 상태에서 다시 시작
  });
  test('자동문 · 벽 · 빈 곳은 누르지 않는다(자동문은 가까이 가면 열리는 센서 그대로)', () => {
    const w = world(), auto = w.a.put('door-slide-auto', 1500);
    w.build();
    const before = leavesOf(w.obj(auto)).map(l => l.position.x);
    w.look(1.5, 2.5, 1.5, 0);
    expect(w.doors.click({ x: 0, y: 0 })).toBe(false);
    expect(leavesOf(w.obj(auto)).map(l => l.position.x)).toEqual(before);
    w.look(7.5, 2.5, 7.5, 0); expect(w.doors.click({ x: 0, y: 0 })).toBe(false);   // 벽(이 장면에는 벽 메시가 없다 — 빈 곳)
  });
  test('조준점 글자: 철문이면 누르면 열고 닫힌다고 알린다', () => {
    const w = world(), it = w.a.item();
    expect(aimText({ kind: 'item', id: it.id, point: [4500, 0, 1000] }, { floor: w.a.floor(), eyeXY: [4500, 2500] })).toContain('클릭하면 열고 닫힘');
    const auto = w.a.put('door-slide-auto', 1500);
    expect(aimText({ kind: 'item', id: auto, point: [1500, 0, 1000] }, { floor: w.a.floor(), eyeXY: [1500, 2500] })).not.toContain('클릭');
  });
});
