// @vitest-environment jsdom
// 자동문 "돌리기"(2026-12-09 사용자 "자동문은 돌리기가 왜 안 됨?" → "열리는 방향 좌우 바꾸기"): 벽에 박힌 문은 각도가 벽에 고정이라
// 2D의 Q(90° 회전)는 아무 말 없이 무시됐고 회전 손잡이도 없었다(3D 문 줄에는 방향 단추가 있다). 외짝 자동문의 돌리기 = 열리는 방향 왼쪽 ↔ 오른쪽.
// 양개 자동문 · 철문은 좌우 대칭이라 방향이 없다(그대로).
import { describe, test, expect } from 'vitest';
import { opensRight } from '../src/geom/autoDoor.js';
import { turnItems } from '../src/state/doorOps.js';
import { createItemDragger } from '../src/view2d/tools/itemDrag.js';
import { createUiState } from '../src/state/uistate.js';
import { itemHandles } from '../src/view2d/items2d.js';
import { doorScene, putFloor } from './helpers/autoDoorScene.js';

describe('turnItems — Q · 돌리기', () => {
  test('외짝 자동문은 열리는 방향이 좌우로 바뀐다(자리 · 각도 · 벽 그대로) · 다시 하면 처음 · 되돌리기 한 단계', () => {
    const a = doorScene(), before = a.item(), was = opensRight(before);
    turnItems(a.store, [a.door], 90);
    expect(opensRight(a.item())).toBe(!was);
    expect(a.item()).toMatchObject({ pos: before.pos, rot: before.rot, wallId: before.wallId, side: before.side });
    a.store.undo();
    expect(a.item()).toEqual(before);
    turnItems(a.store, [a.door], 90); turnItems(a.store, [a.door], 90);
    expect(opensRight(a.item())).toBe(was);
  });

  test('문과 바닥 제품을 함께 고르면 제품은 90° 돌고 문은 방향이 바뀐다 — 되돌리기 한 번에 둘 다', () => {
    const a = doorScene(), sofa = putFloor(a.store, 'ss-16', [3000, 3000]), r0 = a.item(sofa).rot, was = opensRight(a.item());
    turnItems(a.store, [a.door, sofa], 90);
    expect(a.item(sofa).rot).toBe((r0 + 90) % 360);
    expect(opensRight(a.item())).toBe(!was);
    a.store.undo();
    expect([a.item(sofa).rot, opensRight(a.item())]).toEqual([r0, was]);
  });

  test('양개 자동문 · 철문 · 잠긴 문 · 창은 그대로', () => {
    for (const id of ['door-slide-auto-double', 'door-steel-double']) {
      const a = doorScene({ id, x: 4500 }), before = a.item();
      turnItems(a.store, [a.door], 90);
      expect(a.item()).toEqual(before);
    }
    const l = doorScene({ patch: { locked: true } }), lb = l.item();
    turnItems(l.store, [l.door], 90);
    expect(l.item()).toEqual(lb);
    const w = doorScene({ id: 'window-slide-1200' }), wb = w.item();
    turnItems(w.store, [w.door], 90);
    expect(w.item()).toEqual(wb);
  });
});

describe('2D 회전 손잡이 — 외짝 자동문', () => {
  // 사용자 "내가 말하는 거는 2D에서 말하는 거야 · 3D에서는 있네"(3D 문 줄에는 ◀ 왼쪽으로 · 오른쪽으로 ▶가 있다)
  const rig = a => createItemDragger({ store: a.store, ui: createUiState(), view: { camera: { scale: 0.1 } } });
  const rotAt = it => itemHandles(it, 0.1).rotHandle;

  test('고르면 파란 회전 손잡이가 잡히고 누르기만 해도 열리는 방향이 바뀐다(끌지 않아도) · 되돌리기 한 단계', () => {
    const a = doorScene(), d = rig(a), before = a.item(), was = opensRight(before);
    expect(d.handleHit(before, rotAt(before))).toEqual({ kind: 'rotate' });
    d.start('rotate', [a.door], rotAt(before));
    d.finish();
    expect(opensRight(a.item())).toBe(!was);
    expect(a.item()).toMatchObject({ pos: before.pos, rot: before.rot, wallId: before.wallId, side: before.side, flipV: before.flipV });
    a.store.undo();
    expect(a.item()).toEqual(before);
  });

  test('누른 채 끌어도 한 번만 바뀐다(각도는 벽에 고정)', () => {
    const a = doorScene(), d = rig(a), before = a.item(), was = opensRight(before), q = rotAt(before);
    d.start('rotate', [a.door], q);
    for (const k of [1, 2, 3]) d.apply([q[0] + k * 300, q[1] + k * 200], {});
    d.finish();
    expect(opensRight(a.item())).toBe(!was);
    expect(a.item().rot).toBe(before.rot);
  });

  test('양개 자동문 · 철문 · 창 · 잠긴 문에는 회전 손잡이가 없다', () => {
    for (const id of ['door-slide-auto-double', 'door-steel-double', 'window-slide-1200']) {
      const a = doorScene({ id, x: 4500 }), it = a.item();
      expect(rig(a).handleHit(it, rotAt(it))?.kind).not.toBe('rotate');
    }
    const l = doorScene({ patch: { locked: true } });
    expect(rig(l).handleHit(l.item(), rotAt(l.item()))).toBeNull();
  });
});
