import { describe, test, expect } from 'vitest';
import { openingsOnWall, wallPieces } from '../src/geom/openings.js';
import { makeWall } from '../src/geom/walls.js';
import { createItem } from '../src/state/schema.js';
import { productById } from '../src/products/catalog.js';

const wall = (b = [4000, 0]) => makeWall({ a: [0, 0], b, thickness: 200, height: 2300 });
const on = (w, id, patch) => createItem(productById(id), { wallId: w.id, ...patch });

describe('벽 개구부', () => {
  test('문 하나는 좌·우·상단 3조각을 만든다(하단은 없다)', () => {
    const w = wall();
    const ops = openingsOnWall([on(w, 'door-swing-900', { t: 0.25 })], w);
    expect(ops).toEqual([{ u0: 550, u1: 1450, z0: 0, z1: 2100, itemId: ops[0].itemId }]);
    const pieces = wallPieces(w, ops, { start: 0, end: 4000 });
    expect(pieces).toEqual([
      { u0: 0, u1: 550, z0: 0, z1: 2300 },
      { u0: 550, u1: 1450, z0: 2100, z1: 2300 },
      { u0: 1450, u1: 4000, z0: 0, z1: 2300 },
    ]);
  });

  test('창 하나는 좌·하단·상단·우 4조각을 만든다', () => {
    const w = wall();
    const ops = openingsOnWall([on(w, 'window-slide-1200', { t: 0.5 })], w);
    expect(ops[0]).toMatchObject({ u0: 1400, u1: 2600, z0: 900, z1: 2100 });
    const pieces = wallPieces(w, ops, { start: 0, end: 4000 });
    expect(pieces).toHaveLength(4);
    expect(pieces[1]).toEqual({ u0: 1400, u1: 2600, z0: 0, z1: 900 });
    expect(pieces[2]).toEqual({ u0: 1400, u1: 2600, z0: 2100, z1: 2300 });
  });

  test('개구부가 없으면 벽 전체 한 조각이고 조각 길이 합은 벽 길이다(소수 길이)', () => {
    const w = wall([3000.5, 0]);
    expect(wallPieces(w, [], { start: 0, end: 3000.5 })).toEqual([{ u0: 0, u1: 3000.5, z0: 0, z1: 2300 }]);
    const ops = openingsOnWall([on(w, 'opening-pass', { t: 0.5 })], w);
    expect(ops[0].u0).toBeCloseTo(1050.25);
    const pieces = wallPieces(w, ops, { start: 0, end: 3000.5 });
    expect(pieces).toHaveLength(3); // 좌 · 상단 · 우
    expect(pieces[0].u1).toBeCloseTo(1050.25);
    expect(pieces[2].u1).toBeCloseTo(3000.5);
  });

  test('개구부 두 개는 사이 벽을 남기고 정렬된다', () => {
    const w = wall();
    const ops = openingsOnWall([on(w, 'window-slide-1200', { t: 0.75 }), on(w, 'door-swing-900', { t: 0.15 })], w);
    expect(ops.map(o => Math.round(o.u0))).toEqual([150, 2400]);
    const pieces = wallPieces(w, ops, { start: 0, end: 4000 });
    expect(pieces.filter(p => p.z0 === 0 && p.z1 === 2300).map(p => [p.u0, p.u1])).toEqual([[0, 150], [1050, 2400], [3600, 4000]]);
  });

  test('겹친 개구부는 서로의 구멍을 막지 않는다', () => {
    const w = wall();
    const ops = openingsOnWall([on(w, 'door-swing-900', { t: 0.25 }), on(w, 'window-slide-1200', { t: 0.3 })], w);
    const pieces = wallPieces(w, ops, { start: 0, end: 4000 });
    const over = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    for (const p of pieces) {
      for (const o of ops) {
        const du = over(p.u0, p.u1, o.u0, o.u1), dz = over(p.z0, p.z1, o.z0, o.z1);
        expect(du <= 1 || dz <= 1, `${p.u0}~${p.u1} / ${p.z0}~${p.z1}`).toBe(true);
      }
    }
  });

  // 2026-12-09 퇴식구 상부 유리창(벽 속이면 창 — geom/transomSeat.js): 개구부(0 ~ 2100) 바로 위에 같은 너비의 창(2100 ~ 2700)을 놓는다. 예전에는 구멍을 너비 방향으로만 차례로 깎아
  // 같은 구간의 둘째 구멍을 건너뛰었다(유리창 자리가 벽으로 막혀 틀이 벽 면과 겹쳐 깜빡였다).
  test('위아래로 쌓인 구멍(개구부 + 그 위 유리창)은 둘 다 뚫리고 그 위 벽만 남는다 · 놓은 순서와 상관없다', () => {
    const w = makeWall({ a: [0, 0], b: [4000, 0], thickness: 200, height: 3000 });
    const ops = openingsOnWall([on(w, 'opening-pass', { t: 0.5, size: [2400, 40, 2100] }), on(w, 'window-fix-600', { t: 0.5, size: [2400, 40, 600], z: 2100 })], w);
    expect(ops.map(o => [o.u0, o.u1, o.z0, o.z1])).toEqual([[800, 3200, 0, 2100], [800, 3200, 2100, 2700]]);
    const want = [{ u0: 0, u1: 800, z0: 0, z1: 3000 }, { u0: 800, u1: 3200, z0: 2700, z1: 3000 }, { u0: 3200, u1: 4000, z0: 0, z1: 3000 }];
    expect(wallPieces(w, ops, { start: 0, end: 4000 })).toEqual(want);
    expect(wallPieces(w, [...ops].reverse(), { start: 0, end: 4000 })).toEqual(want);
  });

  test('쌓인 구멍 사이가 떨어져 있으면 그 사이 벽(인방)이 남는다 · 너비가 다르면 겹치지 않는 곳은 제 구멍만', () => {
    const w = makeWall({ a: [0, 0], b: [4000, 0], thickness: 200, height: 3000 });
    const lo = { u0: 1000, u1: 3000, z0: 0, z1: 2100 }, hi = { u0: 1500, u1: 2500, z0: 2300, z1: 2800 };
    expect(wallPieces(w, [lo, hi], { start: 0, end: 4000 })).toEqual([
      { u0: 0, u1: 1000, z0: 0, z1: 3000 },
      { u0: 1000, u1: 1500, z0: 2100, z1: 3000 },
      { u0: 1500, u1: 2500, z0: 2100, z1: 2300 }, { u0: 1500, u1: 2500, z0: 2800, z1: 3000 },
      { u0: 2500, u1: 3000, z0: 2100, z1: 3000 },
      { u0: 3000, u1: 4000, z0: 0, z1: 3000 },
    ]);
  });

  test('시작·끝을 벽 접합만큼 늘려도 조각이 그 범위를 덮는다', () => {
    const w = wall();
    const ops = openingsOnWall([on(w, 'door-swing-900', { t: 0.5 })], w);
    const pieces = wallPieces(w, ops, { start: -100, end: 4100 });
    expect(pieces[0].u0).toBe(-100);
    expect(pieces[pieces.length - 1].u1).toBe(4100);
  });

  test('다른 벽·숨긴 아이템·일반 제품은 개구부가 아니다', () => {
    const w = wall();
    const items = [on(w, 'door-swing-900', { t: 0.5, hidden: true }), on(w, 'sofa-3', { t: 0.5 }), createItem(productById('door-swing-900'), { wallId: 'other', t: 0.5 })];
    expect(openingsOnWall(items, w)).toEqual([]);
  });
});
