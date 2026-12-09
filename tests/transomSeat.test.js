// 퇴식구 상부 유리창 — 벽 없이도 놓기(2026-12-09 · 사용자 스크린샷 2026-12-09 115641: 퇴식구·배식구가 벽 없이 스텐바 둘 + 커버 붙은 퇴식대로만 되어 있어
// 벽에만 붙던 첫 판은 놓을 수 없었다). 사용자 결정: 한 제품이 알아서 — 스텐바·기둥 사이면 그 사이를 꽉 채우고, 벽 위면 벽 속, 둘 다 아니면 2100 높이에 선다.
// 높이: 아래 2100 · 위 = 스텐바 윗면(스텐바가 2400보다 낮으면 높이 600 그대로 윗면만 맞춘다).
import { describe, test, expect } from 'vitest';
import { BAR_ID, TRANSOM_ID } from '../src/geom/finish.js';
import { postGap, transomHeight, seatTransom, isPost, GAP } from '../src/geom/transomSeat.js';
import { productById } from '../src/products/catalog.js';
import { createItem } from '../src/state/schema.js';
import { makeWall } from '../src/geom/walls.js';
import { placeGhost, canPlace } from '../src/state/placement.js';
import { collidingIds } from '../src/geom/collide.js';
import { openingsOnWall } from '../src/geom/openings.js';

const bar = (pos, patch = {}) => createItem(productById(BAR_ID), { pos, ...patch });
const glass = (patch = {}) => createItem(productById(TRANSOM_ID), patch);
const floorOf = (items = [], walls = []) => ({ items, walls, height: 2700 });
const r = v => Math.round(v * 10) / 10;

describe('스텐바 사이 틈 찾기(postGap)', () => {
  const A = bar([1000, 0]), B = bar([3600, 0]);   // 200 × 200 · 마주 보는 면 1100 ~ 3500

  test('가로로 선 둘: 커서가 마주 보는 면 사이 · 중심선 가까이면 그 틈(너비 2400 · 가운데 · 방향 0 · 깊이 200)', () => {
    const g = postGap([A, B], [2300, 50]);
    expect(g).toMatchObject({ gap: 2400, depth: 200, rot: 0 });
    expect(g.center.map(r)).toEqual([2300, 0]);
    expect([g.a.id, g.b.id].sort()).toEqual([A.id, B.id].sort());
  });

  test('커서가 중심선에서 (깊이/2 + 400) 밖이거나 두 면 사이가 아니면 없다', () => {
    expect(postGap([A, B], [2300, 499])).not.toBeNull();
    expect(postGap([A, B], [2300, 501])).toBeNull();
    expect(postGap([A, B], [1050, 0])).toBeNull();   // 왼쪽 스텐바 몸통 위
    expect(postGap([A, B], [4000, 0])).toBeNull();
  });

  test('세로로 선 둘은 방향 90 · 놓은 순서와 상관없다', () => {
    const g = postGap([bar([0, 3000]), bar([0, 1000])], [30, 2000]);
    expect(g).toMatchObject({ gap: 1800, rot: 90 });
    expect(g.center.map(r)).toEqual([0, 2000]);
  });

  test('한 줄에 셋이면 커서가 든 이웃 틈(건너편까지 잇지 않는다)', () => {
    const items = [bar([0, 0]), bar([2000, 0]), bar([4000, 0])];
    expect(postGap(items, [1000, 0]).center.map(r)).toEqual([1000, 0]);
    expect(postGap(items, [3000, 0]).center.map(r)).toEqual([3000, 0]);
    expect(postGap(items, [3000, 0]).gap).toBe(1800);
  });

  test('나란한 두 줄(퇴식구 · 배식구)에서는 커서 쪽 줄 · 대각선으로 잇지 않는다', () => {
    const items = [bar([0, 0]), bar([2400, 0]), bar([0, 1500]), bar([2400, 1500])];
    expect(postGap(items, [1200, 100]).center.map(r)).toEqual([1200, 0]);
    expect(postGap(items, [1200, 1400]).center.map(r)).toEqual([1200, 1500]);
    expect(postGap(items, [1200, 750])).toBeNull();   // 두 줄 가운데: 어느 줄에서도 400 + 100 밖
  });

  test(`틈은 ${GAP.MIN} ~ ${GAP.MAX}만 · 기둥(kind column)도 · 숨긴 것과 다른 제품은 아니다`, () => {
    expect(postGap([bar([0, 0]), bar([450, 0])], [225, 0])).toBeNull();           // 틈 250
    expect(postGap([bar([0, 0]), bar([20400, 0])], [10200, 0])).toBeNull();       // 틈 20200
    const col = createItem(productById('column-square'), { pos: [3000, 0] });     // 400 × 400
    expect(postGap([bar([0, 0]), col], [1500, 0])).toMatchObject({ gap: 2700, depth: 200 });
    expect(postGap([bar([0, 0]), bar([3000, 0], { hidden: true })], [1500, 0])).toBeNull();
    expect(postGap([bar([0, 0]), createItem(productById('opening-pass'), { pos: [3000, 0] })], [1500, 0])).toBeNull();
    expect([isPost(col), isPost(bar([0, 0])), isPost(glass())]).toEqual([true, true, false]);
  });

  test('비스듬히(30°) 마주 선 둘도 · 그 축으로 돌지 않은 둘은 아니다', () => {
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6), A2 = bar([0, 0], { rot: 30 }), B2 = bar([2000 * c, 2000 * s], { rot: 30 });
    const g = postGap([A2, B2], [1000 * c, 1000 * s]);
    expect(g).toMatchObject({ gap: 1800, rot: 30 });
    expect(postGap([bar([0, 0]), bar([2000 * c, 2000 * s])], [1000 * c, 1000 * s])).toBeNull();
  });

  test('깊이는 둘 중 얕은 것 · 윗면은 둘 중 낮은 것', () => {
    const g = postGap([bar([0, 0], { size: [200, 300, 3000] }), bar([2600, 0], { size: [200, 200, 2700] })], [1300, 0]);
    expect(g).toMatchObject({ gap: 2400, depth: 200, top: 2700 });
  });
});

describe('높이 규칙(transomHeight)', () => {
  test('아래 2100 · 위 = 스텐바 윗면 · 2400보다 낮으면 높이 600으로 윗면만 맞춘다', () => {
    expect(transomHeight(2700)).toEqual({ z: 2100, h: 600 });
    expect(transomHeight(3000)).toEqual({ z: 2100, h: 900 });
    expect(transomHeight(2400)).toEqual({ z: 2100, h: 300 });
    expect(transomHeight(2300)).toEqual({ z: 1700, h: 600 });
  });
});

describe('놓을 자리(seatTransom) — 스텐바 사이 · 벽 속 · 홀로 섬', () => {
  const wall = makeWall({ a: [0, 5000], b: [6000, 5000], thickness: 200, height: 3000 });
  const bars = [bar([1000, 0], { size: [200, 200, 2700] }), bar([3600, 0], { size: [200, 200, 2700] })];

  test('스텐바 사이: 그 틈을 꽉 채운 바닥 제품(벽 없음) · 아래 2100 · 위 = 스텐바 윗면 · 면 자리에 안내선', () => {
    const s = seatTransom(floorOf(bars, [wall]), glass(), [2300, 40]);
    expect(s.mode).toBe('posts');
    expect(s.item).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, size: [2400, 200, 600], z: 2100, rot: 0 });
    expect(s.item.pos.map(r)).toEqual([2300, 0]);
    expect(s.guides).toEqual([{ type: 'v', x: 1100 }, { type: 'v', x: 3500 }]);
    expect(s.faces).toBeUndefined();
  });

  test('스텐바가 3000이면 유리 900 · 너비는 mm 아래로 내린다(맞닿아도 겹치지 않게)', () => {
    const s = seatTransom(floorOf([bar([0, 0], { size: [200, 200, 3000] }), bar([2400.6, 0], { size: [200, 200, 3000] })]), glass(), [1200, 0]);
    expect(s.item.size).toEqual([2200, 200, 900]);
    expect(s.item.z).toBe(2100);
  });

  test('벽 위: 지금처럼 벽 속(창 · 구멍 2100 ~ 2700) · 벽면까지 거리를 안다', () => {
    const s = seatTransom(floorOf([], [wall]), glass(), [3000, 5080]);
    expect(s.mode).toBe('wall');
    expect(s.item).toMatchObject({ kind: 'window', attach: 'wall', wallId: wall.id, z: 2100 });
    expect(s.item.pos.map(r)).toEqual([3000, 5000]);
    expect(s.faces).toEqual({ front: 100, back: 100 });
    const [hole] = openingsOnWall([s.item], wall);
    expect([hole.z0, hole.z1, Math.round(hole.u1 - hole.u0)]).toEqual([2100, 2700, 2400]);
  });

  test('둘 다 아니면 그 자리에 2100 높이로 선다(벽 필요 없음)', () => {
    const s = seatTransom(floorOf([], [wall]), glass(), [3000, 2000]);
    expect(s.mode).toBe('free');
    expect(s.item).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, size: [2400, 200, 600], z: 2100, pos: [3000, 2000] });
  });

  test('스텐바 사이가 벽보다 먼저 · 구획선(가상 벽)에는 벽 속으로 들어가지 않는다', () => {
    const near = makeWall({ a: [0, 300], b: [6000, 300], thickness: 200, height: 3000 });
    expect(seatTransom(floorOf(bars, [near]), glass(), [2300, 150]).mode).toBe('posts');
    const line = { ...makeWall({ a: [0, 2000], b: [6000, 2000], thickness: 200, height: 3000 }), virtual: true };
    expect(seatTransom(floorOf([], [line]), glass(), [3000, 2000]).mode).toBe('free');
  });

  test('Ctrl(맞춤 끔)이면 스텐바 사이 · 벽이어도 그 자리 그대로', () => {
    const s = seatTransom(floorOf(bars, [wall]), glass(), [2300, 40], { noSnap: true });
    expect(s.mode).toBe('free');
    expect(s.item.pos).toEqual([2300, 40]);
  });

  test('옮길 때: 벽 속에 있던 것을 빈 곳으로 끌면 벽에서 풀려 바닥 제품이 된다 · 크기 · 높이는 그대로', () => {
    const inWall = seatTransom(floorOf([], [wall]), glass(), [3000, 5000]).item;
    const s = seatTransom(floorOf([], [wall]), { ...inWall, size: [1800, 200, 700] }, [3000, 2000]);
    expect(s.item).toMatchObject({ kind: 'product', attach: 'floor', wallId: null, size: [1800, 200, 700], z: 2100 });
  });

  test('홀로 선 자리는 pos(잡은 자리만큼 옮긴 몸통)로 두고 틈 · 벽은 커서로 찾는다', () => {
    const s = seatTransom(floorOf([], []), glass(), [5000, 5000], { pos: [4000, 4000] });
    expect(s.item.pos).toEqual([4000, 4000]);
  });

  test('맞춘 유리창은 스텐바 · 아래 퇴식대와 충돌이 아니다(높이가 다르고 스텐바와는 맞닿기만)', () => {
    const counter = createItem(productById('ss-16'), { pos: [2300, 0] });
    const s = seatTransom(floorOf([...bars, counter]), glass(), [2300, 0]);
    const placed = { ...s.item, pos: s.item.pos.map(Math.round) };
    expect([...collidingIds([...bars, counter, placed])]).toEqual([]);
  });
});

describe('놓기(placeGhost) — 벽이 없어도 놓인다', () => {
  test('라이브러리 제품은 바닥 제품(2400 × 200 × 600 · 2100 높이)이라 벽 없는 곳에도 놓을 수 있다', () => {
    const p = productById(TRANSOM_ID);
    expect(p).toMatchObject({ attach: 'floor', kind: 'product', size: [2400, 200, 600], zDefault: 2100 });
    expect(p.opening).toBeUndefined();
    const g = placeGhost(floorOf([], []), p, [1000, 1000]);
    expect(canPlace(p, g)).toBe(true);
    expect(g.item).toMatchObject({ attach: 'floor', z: 2100 });
  });

  test('스텐바 사이를 가리키면 맞춘 자리 · 벽을 가리키면 벽 속(벽면까지 거리도)', () => {
    const p = productById(TRANSOM_ID), wall = makeWall({ a: [0, 5000], b: [6000, 5000], thickness: 200, height: 3000 });
    const f = floorOf([bar([1000, 0], { size: [200, 200, 2700] }), bar([3600, 0], { size: [200, 200, 2700] })], [wall]);
    expect(placeGhost(f, p, [2300, 0]).item).toMatchObject({ size: [2400, 200, 600], attach: 'floor' });
    const w = placeGhost(f, p, [3000, 5000]);
    expect(w.item).toMatchObject({ kind: 'window', attach: 'wall', wallId: wall.id });
    expect(w.faces).toEqual({ front: 100, back: 100 });
  });
});

// 셋째 판(2026-12-09 · 사용자 스크린샷 135706 — 스텐바와 기둥 사이에 맞춘 유리창이 삐뚤게 섰다 · "벽과 벽 사이가 멀어 한 제품으로 끝까지 안 닿는다"):
// 방향은 두 기둥 중심을 이은 선이 아니라 기둥 자신의 축(곧게) · 깊이는 두 기둥이 마주 보는 띠 · 벽 끝도 기둥처럼 · 20 m까지.
describe('곧게 맞춤 · 벽 끝 · 긴 구간', () => {
  test('스텐바와 기둥이 한 줄에서 조금 어긋나 있어도 유리창은 곧게(90°) · 둘이 마주 보는 띠에만', () => {
    const top = bar([0, 0]), col = createItem(productById('column-square'), { pos: [40, 5000] });   // 400 × 400 · 가운데가 40 어긋남
    const g = postGap([top, col], [20, 2500]);
    expect(g.rot).toBe(90);
    expect(g).toMatchObject({ gap: 5000 - 100 - 200, depth: 200 });
    expect(g.center.map(r)).toEqual([0, 2450]);   // 스텐바 띠(−100 ~ 100) 가운데 · 두 면(100 · 4800) 가운데
  });

  test('한 줄에 놓인 두 벽 사이(벽 끝 ↔ 벽 끝) · 깊이 = 벽 두께 · 윗면 = 벽 높이', () => {
    const w1 = makeWall({ a: [0, 0], b: [3000, 0], thickness: 200, height: 3000 }), w2 = makeWall({ a: [6000, 0], b: [9000, 0], thickness: 200, height: 3000 });
    const g = postGap([], [4500, 60], [w1, w2]);
    expect(g).toMatchObject({ gap: 3000, depth: 200, rot: 0, top: 3000 });
    expect(g.center.map(r)).toEqual([4500, 0]);
    const s = seatTransom(floorOf([], [w1, w2]), glass(), [4500, 60]);
    expect(s.mode).toBe('posts');
    expect(s.item).toMatchObject({ size: [3000, 200, 900], z: 2100, attach: 'floor' });
  });

  test('벽 끝 ↔ 스텐바도 · 벽 몸통 위를 가리키면 맞춤이 아니라 벽 속', () => {
    const w = makeWall({ a: [0, 0], b: [3000, 0], thickness: 200, height: 2700 }), b = bar([5100, 0], { size: [200, 200, 2700] });
    expect(postGap([b], [4000, 0], [w])).toMatchObject({ gap: 2000, depth: 200, rot: 0 });
    expect(postGap([b], [1500, 0], [w])).toBeNull();
    expect(seatTransom(floorOf([b], [w]), glass(), [1500, 0]).mode).toBe('wall');
  });

  test('방의 마주 보는 두 벽(옆면끼리) · 구획선은 잇지 않는다', () => {
    const room = [[0, 0, 6000, 0], [6000, 0, 6000, 4000], [6000, 4000, 0, 4000], [0, 4000, 0, 0]].map(([ax, ay, bx, by]) => makeWall({ a: [ax, ay], b: [bx, by], thickness: 200, height: 2700 }));
    expect(postGap([], [3000, 2000], room)).toBeNull();
    const v1 = { ...makeWall({ a: [0, 0], b: [3000, 0], thickness: 200, height: 2700 }), virtual: true }, w2 = makeWall({ a: [6000, 0], b: [9000, 0], thickness: 200, height: 2700 });
    expect(postGap([], [4500, 0], [v1, w2])).toBeNull();
  });

  test('긴 구간도 한 제품으로(12 m · 유리창 너비는 20 m까지)', () => {
    const g = postGap([bar([0, 0]), bar([12200, 0])], [6100, 0]);
    expect(g.gap).toBe(12000);
    expect(seatTransom(floorOf([bar([0, 0], { size: [200, 200, 2700] }), bar([12200, 0], { size: [200, 200, 2700] })]), glass(), [6100, 0]).item.size[0]).toBe(12000);
    expect(postGap([bar([0, 0]), bar([20400, 0])], [10200, 0])).toBeNull();   // 20 m 넘는 틈
  });
});
