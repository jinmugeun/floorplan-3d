// 벽걸이 기구 돌리기(2026-12-02 · 사용자 "워터릴 기준축을 통해서 각도 조절" + "다른 벽걸이 기구도 같이 돌릴 수 있게").
// 축 = 벽 설치 자리(뒷면 가운데가 벽면에 닿는 점) · 모서리가 벽에 묻히지 않게 필요한 만큼만 앞으로 띄운다.
import { describe, test, expect } from 'vitest';
import { placeOnWall, itemCorners, wallAxis, normDeg } from '../src/geom/items.js';
import { dot, sub } from '../src/geom/vec.js';
import { SWING_MAX, canSwing, clampSwing, swingOf, seatOpts, wallBaseRot, foldDeg, swingFromRot, swingTracker, swingDragger, wallMount, seatPoint } from '../src/geom/wallSwing.js';

const W = { id: 'w1', a: [0, 0], b: [4000, 0], thickness: 200 };        // 북쪽 벽: 안쪽(+y) 면 y = 100
const OBL = { id: 'w2', a: [0, 0], b: [3000, 4000], thickness: 200 };   // 비스듬한 벽(53.13°)
const SIZE = [460, 220, 480];                                           // 74 자동워터릴
// 벽면(side 쪽)에서 바깥으로 잰 거리(mm). 음수면 벽 속이다.
const faceDist = (wall, side, p) => { const { n } = wallAxis(wall), s = side >= 0 ? 1 : -1; return dot(sub(p, wall.a), n) * s - wall.thickness / 2; };

describe('placeOnWall + swing', () => {
  test('swing 0은 지금 식과 똑같다(옵션 없음 · 0 · embed)', () => {
    for (const wall of [W, OBL]) for (const side of [1, -1]) {
      expect(placeOnWall(wall, 0.4, side, SIZE, { swing: 0 })).toEqual(placeOnWall(wall, 0.4, side, SIZE));
      expect(placeOnWall(wall, 0.4, side, SIZE, { embed: true, swing: 30 })).toEqual(placeOnWall(wall, 0.4, side, SIZE, { embed: true }));
    }
  });

  test('돌리면 rot = 벽 각도 + swing이고, 어떤 꼭짓점도 벽 속에 없으며 하나는 벽면에 닿는다', () => {
    for (const wall of [W, OBL]) for (const side of [1, -1]) for (const swing of [15, 30, -45, 90, -90]) {
      const r = placeOnWall(wall, 0.5, side, SIZE, { swing });
      expect(r.rot).toBeCloseTo(normDeg(wallBaseRot(wall, side) + swing), 9);
      const d = itemCorners({ pos: r.pos, rot: r.rot, size: SIZE }).map(c => faceDist(wall, side, c));
      expect(Math.min(...d)).toBeCloseTo(0, 6);
      for (const v of d) expect(v).toBeGreaterThan(-1e-6);
    }
  });

  test('뒷면 가운데는 설치 자리에서 바깥 법선으로 (W/2)|sin θ|만큼 떨어진 곳이다(벽을 따라 미끄러지지 않는다)', () => {
    const r = placeOnWall(W, 0.5, 1, SIZE, { swing: 30 });
    const f = [-Math.sin((r.rot * Math.PI) / 180), Math.cos((r.rot * Math.PI) / 180)];
    const back = [r.pos[0] - f[0] * SIZE[1] / 2, r.pos[1] - f[1] * SIZE[1] / 2];
    expect(back[0]).toBeCloseTo(2000, 6);
    expect(back[1]).toBeCloseTo(100 + 230 * 0.5, 6);
  });
});

describe('도우미', () => {
  test('canSwing: 벽에 붙은 제품만(문·창·개구부 · 벽 없음 · 바닥 제외)', () => {
    expect(canSwing({ attach: 'wall', wallId: 'w1', kind: 'product' })).toBe(true);
    expect(canSwing({ attach: 'wall', wallId: 'w1', kind: 'equipment' })).toBe(true);
    expect(canSwing({ attach: 'wall', wallId: 'w1', kind: 'door' })).toBe(false);
    expect(canSwing({ attach: 'wall', wallId: null, kind: 'product' })).toBe(false);
    expect(canSwing({ attach: 'floor', wallId: 'w1', kind: 'product' })).toBe(false);
    expect(canSwing(null)).toBe(false);
  });

  test('clampSwing: 정수 · ±90 · 이상한 값은 0 · −0 없음', () => {
    expect(SWING_MAX).toBe(90);
    expect(clampSwing(100)).toBe(90);
    expect(clampSwing(-120)).toBe(-90);
    expect(clampSwing(12.6)).toBe(13);
    expect(clampSwing('x')).toBe(0);
    expect(Object.is(clampSwing(-0.2), 0)).toBe(true);
  });

  test('swingOf · seatOpts', () => {
    expect(swingOf({ attach: 'wall', wallId: 'w1', swing: 30 })).toBe(30);
    expect(swingOf({ attach: 'wall', wallId: 'w1' })).toBe(0);
    expect(swingOf({ attach: 'wall', wallId: 'w1', kind: 'window', swing: 30 })).toBe(0);
    expect(seatOpts({ attach: 'wall', wallId: 'w1', swing: 30 })).toEqual({ embed: false, swing: 30 });
    expect(seatOpts({ attach: 'wall', wallId: 'w1', kind: 'door', swing: 30 })).toEqual({ embed: true, swing: 0 });
  });

  test('foldDeg · swingFromRot: 벽 각도와의 차이를 (−180, 180]으로 접고 ±90에서 자른다', () => {
    expect(foldDeg(270)).toBe(-90);
    expect(foldDeg(180)).toBe(180);
    expect(swingFromRot(270, 300)).toBe(30);
    expect(swingFromRot(270, 240)).toBe(-30);
    expect(swingFromRot(0, 359)).toBe(-1);
    expect(swingFromRot(270, 0)).toBe(90);
    expect(swingFromRot(0, 200)).toBe(-90);
  });

  test('seatPoint: 돌린 기구의 설치 자리를 pos·rot에서 되짚는다(벽 찾기 기준점) · 안 돌렸으면 pos 그대로', () => {
    for (const wall of [W, OBL]) for (const side of [1, -1]) for (const swing of [30, -90, 45]) {
      const r = placeOnWall(wall, 0.4, side, SIZE, { swing });
      const p = seatPoint({ attach: 'wall', wallId: wall.id, swing, pos: r.pos, rot: r.rot, size: SIZE });
      const m = wallMount(wall, 0.4, side);
      expect(p[0]).toBeCloseTo(m[0], 6); expect(p[1]).toBeCloseTo(m[1], 6);
    }
    const it = { attach: 'wall', wallId: 'w1', pos: [1, 2], rot: 0, size: SIZE };
    expect(seatPoint(it)).toBe(it.pos);
  });

  test('wallMount: 설치 자리는 벽면(side 쪽) 위 점이다', () => {
    expect(wallMount(W, 0.5, 1)).toEqual([2000, 100]);
    expect(wallMount(W, 0.5, -1)).toEqual([2000, -100]);
  });

  test('swingTracker: 끄는 동안 각도를 이어 붙인다(±180 경계에서 뒤집히지 않는다)', () => {
    const tr = swingTracker(60, 10);
    expect(tr(40)).toBe(90);
    expect(tr(100)).toBe(150);
    expect(tr(200)).toBe(250);    // 자르기 전 값 — 끝값 너머로 더 끌어도 반대 끝으로 튀지 않는다
    expect(tr(-170)).toBe(240);   // 190 = -170 (한 바퀴 접힘)도 이어진다
    expect(tr(150)).toBe(200);
    expect(tr(10)).toBe(60);      // 시작 각도로 돌아오면 시작 값
  });

  // 검토 2026-12-02: 손잡이는 기구 가운데 앞쪽에 있어 설치 자리에서 잰 절대 각도가 지금 각도와 달랐다 — 잡자마자 45°가 30°로 튀었다.
  test('swingDragger: 잡은 자리에서 움직인 만큼만 돈다(잡자마자 튀지 않음 · 15° 눈금 · 0이면 정수 · 끝값에서 멈춤)', () => {
    const it = { attach: 'wall', wallId: 'w1', t: 0.5, side: 1, size: SIZE, swing: 45 };
    const m = wallMount(W, 0.5, 1), at = deg => { const r = (deg * Math.PI) / 180; return [m[0] + Math.cos(r) * 500, m[1] + Math.sin(r) * 500]; };
    const drag = swingDragger(W, it, at(100));
    expect(drag(at(101))).toBe(45);          // 1°만 움직이면 그대로(옛 식은 30으로 튀었다)
    expect(drag(at(118))).toBe(60);          // +18 → 63 → 15° 눈금
    expect(drag(at(118), 0)).toBe(63);
    expect(drag(at(200))).toBe(90);
    expect(drag(at(290))).toBe(90);          // 더 끌어도 −90으로 뒤집히지 않는다
    expect(drag(m)).toBe(90);                // 설치 자리 바로 위는 각도를 모른다 — 그대로
  });
});
