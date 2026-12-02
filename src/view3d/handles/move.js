// 이동 손잡이(2026-12-02 다섯째 판 · 사용자 "제품 이동하는게 불편함 · 높이를 조정할려고 하는데 각도 조절하는게 클릭되는 경우가 너무 빈번함 · 좌우이동하는것도 없음").
// 넷째 판은 높이 화살표와 각도 고리 셋을 한꺼번에 띄웠다. 재 보니 높이 화살표 줄 ±16 px 안을 눌렀을 때 고리가 잡히는 점이 43~56%였다
// (벽을 정면에서 보면 숙이기 고리가 세로로 서서 화살표를 덮는다). 그래서 고른 일의 손잡이만 보인다 — 이동에는 화살표와 몸체뿐이다.
//  - 벽걸이: 좌우(벽을 따라 · 빨강) 둘 · 위아래(초록) 둘. 벽에서 떨어지는 화살표는 없다.
//  - 바닥·천장 기구: 좌우(빨강) · 앞뒤(파랑) · 높이(초록 — 바닥에 있으면 위쪽만).
//  - 화살표는 기구 **바깥**에서 시작한다. 기구 몸체(가운데)를 끌면 자유롭게 움직인다(bodyDrag.js).
import * as THREE from 'three';
import { wallAxis } from '../../geom/items.js';
import { seatAlong, LIFT_MAX_MM } from '../wallDrag.js';
import { HANDLE_COLORS, extentAlong, placeDist, sinTo, FLAT_SIN } from './frame.js';
import { mat, put, YAX } from './parts.js';

export const MOVE_SNAP = 10, MOVE_SNAP_SHIFT = 100;   // mm · Ctrl 1 mm
export const ARROW_PX = 52, ARROW_GAP = 12, ARROW_MIN = 30, ARROW_MAX = 120, ARROW_PICK = 16;
const BODY = 22;   // 화면에서 가운데 이만큼(px)은 몸체 몫이다(index.BODY_PX) — 잡는 폭은 거기서부터 화살표 끝까지라 사이에 빈틈이 없다

// 기구가 움직일 수 있는 방향들(three 단위 벡터).
export function moveDirs(fr, item) {
  const x = fr.along ?? new THREE.Vector3(1, 0, 0), out = [['x', 1, x], ['x', -1, x]];
  if (!fr.along) { const z = new THREE.Vector3(0, 0, 1); out.push(['z', 1, z], ['z', -1, z]); }
  out.push(['y', 1, YAX]);
  if (fr.along || item.z > 0) out.push(['y', -1, YAX]);
  return out.map(([axis, sign, v]) => ({ key: `${axis}${sign > 0 ? '+' : '-'}`, axis, sign, dir: v.clone().multiplyScalar(sign), line: v }));
}
export const moveSnap = ev => (ev?.ctrlKey ? 1 : ev?.shiftKey ? MOVE_SNAP_SHIFT : MOVE_SNAP);

// 축 axis(line 방향)로 mm만큼 옮긴 자리 패치 — 놓일 자리를 눈금에 맞춘다. 움직이지 않은 축은 원래 값 그대로다(소수 좌표가 흔들리지 않게).
export function movePatch(item, wall, axis, mm, snap = MOVE_SNAP) {
  const to = v => Math.round(v / snap) * snap;
  if (axis === 'y') return { z: Math.max(Math.min(0, item.z), Math.min(LIFT_MAX_MM, to(item.z + mm))) };
  if (wall) return seatAlong(wall, item, to(item.t * wallAxis(wall).len + mm), item.z);
  return { pos: axis === 'x' ? [to(item.pos[0] + mm), item.pos[1]] : [item.pos[0], to(item.pos[1] + mm)] };
}

export function createMoveTool({ screen }) {
  const group = new THREE.Group(), arrows = {};
  group.name = 'moveHandles';
  // 화살표 하나: 1 단위 = 화면 1 px. 로컬 +Y로 뻗는다.
  for (const axis of ['x', 'y', 'z']) for (const s of ['+', '-']) {
    const g = new THREE.Group(), m = mat(HANDLE_COLORS[axis]), key = axis + s;
    const shaft = put(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, ARROW_PX - 22, 10).translate(0, (ARROW_PX - 22) / 2, 0), m), `moveShaft-${key}`);
    const head = put(new THREE.Mesh(new THREE.ConeGeometry(10, 22, 20).translate(0, ARROW_PX - 11, 0), m), `moveHead-${key}`);
    g.name = `moveArrow-${key}`; g.add(shaft, head); g.visible = false;
    group.add(g); arrows[key] = { g, m, base: HANDLE_COLORS[axis], grab: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), def: null };
  }
  return {
    group, name: 'move',
    place({ item, frame, s, eye, plan }) {
      for (const a of Object.values(arrows)) a.def = null;
      for (const d of moveDirs(frame, item)) {
        const a = arrows[d.key], sin = sinTo(d.dir, eye), ext = extentAlong(frame, d.dir);
        if (sin < FLAT_SIN || (plan && d.axis === 'y')) continue;   // 거의 카메라를 향한 화살표 · 평면 보기의 높이(아래 줄의 칸으로 바꾼다)
        const at = placeDist(ext, s, sin, { gap: ARROW_GAP, min: ARROW_MIN, max: ARROW_MAX });
        a.def = d; a.wall = !!frame.along;
        a.from.copy(d.dir).multiplyScalar(at).add(frame.center);
        a.grab.copy(d.dir).multiplyScalar(Math.min(at, Math.max(ext, (BODY * s) / sin))).add(frame.center);
        a.to.copy(a.from).addScaledVector(d.dir, (ARROW_PX * s) / sin);
        a.g.position.copy(a.from).sub(frame.center);
        a.g.quaternion.setFromUnitVectors(YAX, d.dir);
        a.g.scale.set(s, s / sin, s);   // 누운 화살표는 길이만 늘려 화면 길이를 지킨다
      }
      for (const a of Object.values(arrows)) a.g.visible = !!a.def;
    },
    handles: () => Object.entries(arrows).filter(([, a]) => a.def).map(([key, a]) => ({ key, pts: [a.grab, a.to], r: ARROW_PICK, label: `${a.def.axis === 'y' ? '높이 바꾸기' : a.wall ? '좌우로 옮기기' : '이 방향으로 옮기기'} — 끌어서` })),
    hot(key) { for (const [k, a] of Object.entries(arrows)) a.m.color.set(k === key ? HANDLE_COLORS.hot : a.base); },
    active(key, on) { for (const [k, a] of Object.entries(arrows)) if (a.def) a.g.visible = !on || k[0] === key[0]; },   // 끄는 동안 그 축의 화살표만
    begin(key, ev, { item, wall, frame }) {
      const { axis, line } = arrows[key].def, o = frame.center.clone(), from = screen.alongAxis(o, line, ev.clientX, ev.clientY);
      return from === null ? null : { axis, line: line.clone(), o, from, item, wall };
    },
    update(d, ev) {
      const u = screen.alongAxis(d.o, d.line, ev.clientX, ev.clientY);
      return u === null ? null : { patch: movePatch(d.item, d.wall, d.axis, (u - d.from) * 1000, moveSnap(ev)), info: { move: d.axis } };
    },
  };
}
