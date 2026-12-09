// 크기 손잡이(2026-12-02 다섯째 판 · 사용자 "제품의 크기를 키우고 줄이고하는 것도 아직없고" · 클립 스튜디오 그림의 상자 손잡이).
//  - 면마다 작은 상자: 너비(빨강 · 양옆) · 높이(초록) · 깊이(파랑). 끌면 그 면만 움직인다. 벽·바닥에 붙은 면에는 없다.
//  - 주황 상자 하나: 바깥으로 끌면 전체가 같은 비율로 커진다(파워포인트의 모서리 손잡이).
//  - Shift를 누르면 면 손잡이도 비율을 지킨다(2D 크기 핸들과 같다) · 아래 줄의 '비율 유지'를 켜도 같다.
// 축은 기구의 로컬 축이다(돌린 기구는 손잡이도 함께 돌아 있다).
import * as THREE from 'three';
import { HANDLE_COLORS, placeDist, sinTo, FLAT_SIN } from './frame.js';
import { mat, lmat, put, lines } from './parts.js';
import { sizeWith, scaleAll, anchorFor, resizeSeat, sizeCap, SIZE_SNAP, SIZE_AXIS } from './resize.js';

export const CUBE_PX = 13, CUBE_GAP = 16, CUBE_MIN = 52, CUBE_MAX = 170, CUBE_PICK = 14, ALL_PX = 17;
const AX = { w: ['x', 0, '너비'], h: ['y', 1, '높이'], d: ['z', 2, '깊이'] };
const FAR = 36;   // 주황 상자는 다른 손잡이에서 화면으로 이만큼(px) 떨어진 자리를 고른다

// 보일 면 손잡이: 벽걸이는 뒷면(벽), 바닥 기구는 밑면(바닥) 손잡이가 없다 — 바닥에서 떠 있으면(z > 0) 밑면 손잡이도 있다(이동 손잡이의 아래 화살표와 같은 규칙 ·
// 2026-12-09 사용자: 2100 높이에 뜬 퇴식구 상부 유리창이 좌 · 우 · 위는 되는데 아래는 크기를 바꿀 수 없었다). 밑면을 끌면 윗면은 제자리(resize.anchorFor) · 바닥에서 멈춘다(sizeCap).
export const sizeFaces = (wall, item = null) => (wall ? ['w+', 'w-', 'h+', 'h-', 'd+'] : ['w+', 'w-', 'd+', 'd-', 'h+', ...(item?.z > 0 ? ['h-'] : [])]);

export function createSizeTool({ screen, keepRatio = () => false }) {
  const group = new THREE.Group(), cubes = {};
  group.name = 'sizeHandles';
  const add = (key, color, px) => {
    const m = mat(color), cube = put(new THREE.Mesh(new THREE.BoxGeometry(px, px, px), m), `sizeCube-${key}`);
    const edge = put(new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry), lmat('#ffffff', 0.95)), `sizeEdge-${key}`);
    const lead = put(new THREE.Line(lines([0, 0, 0, 0, 0, 1]), lmat(color, 0.7)), `sizeLead-${key}`);
    cube.add(edge); group.add(lead, cube);
    cubes[key] = { cube, lead, m, base: color, at: new THREE.Vector3(), def: null };
  };
  for (const key of ['w+', 'w-', 'h+', 'h-', 'd+', 'd-']) add(key, HANDLE_COLORS[AX[key[0]][0]], CUBE_PX);
  add('all', HANDLE_COLORS.all, ALL_PX);
  const line = new THREE.Vector3();

  return {
    group, name: 'size',
    place({ item, wall, frame, s, eye, plan }) {
      for (const c of Object.values(cubes)) c.def = null;
      const on = [];
      for (const key of sizeFaces(wall, item)) {
        const [, i] = AX[key[0]], sign = key[1] === '+' ? 1 : -1, dir = frame.axes[i].clone().multiplyScalar(sign), sin = sinTo(dir, eye), c = cubes[key];
        if (sin < FLAT_SIN || (plan && Math.abs(dir.y) > 0.7)) continue;   // 카메라를 똑바로 향한 면(정면에서 본 깊이) — 아래 줄의 숫자 칸으로 바꾼다
        c.def = { key: key[0], sign, dir };
        c.at.copy(frame.center).addScaledVector(dir, placeDist(frame.half[i], s, sin, { gap: CUBE_GAP, min: CUBE_MIN, max: CUBE_MAX }));
        on.push(screen.toScreen(c.at));
      }
      // 주황 상자: 화면 위 둘레에서 다른 손잡이와 가장 안 겹치는 자리(오른쪽 위부터)
      const cam = screen.camera(), right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const R = Math.max(CUBE_MIN + 22, Math.min(CUBE_MAX, Math.hypot(...frame.half) / s * 0.8)) * s, a = cubes.all;
      let best = null;
      for (const deg of [45, 135, 25, 155, 65, 115, -45, -135, -25, -155]) {
        const p = frame.center.clone().addScaledVector(right, Math.cos((deg * Math.PI) / 180) * R).addScaledVector(up, Math.sin((deg * Math.PI) / 180) * R), q = screen.toScreen(p);
        const d = Math.min(Infinity, ...on.map(o => Math.hypot(o[0] - q[0], o[1] - q[1])));
        if (!best || d > best.d + 1) best = { p, d };
        if (d >= FAR) break;
      }
      a.at.copy(best.p); a.def = { key: 'all', sign: 1 };
      for (const [key, c] of Object.entries(cubes)) {
        c.cube.visible = c.lead.visible = !!c.def;
        if (!c.def) continue;
        line.copy(c.at).sub(frame.center);
        c.cube.position.copy(line); c.cube.scale.setScalar(s);
        c.cube.quaternion.copy(key === 'all' ? cam.quaternion : frame.q);
        c.lead.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), line.clone().normalize()); c.lead.scale.set(1, 1, line.length());
      }
    },
    handles: () => Object.entries(cubes).filter(([, c]) => c.def).map(([key, c]) => ({ key, pts: [c.at], r: CUBE_PICK, label: key === 'all' ? '전체 크기 — 바깥으로 끌면 커집니다' : `${AX[key[0]][2]} 바꾸기 — 끌어서 (Shift 비율 유지)` })),
    hot(key) { for (const [k, c] of Object.entries(cubes)) c.m.color.set(k === key && k !== 'all' ? HANDLE_COLORS.hot : k === key ? '#ea580c' : c.base); },
    active(key, on) { for (const [k, c] of Object.entries(cubes)) if (c.def) c.cube.visible = c.lead.visible = !on || k === key; },
    begin(key, ev, { item, wall, frame }) {
      const def = cubes[key].def, o = frame.center.clone();
      if (key === 'all') { const c = screen.toScreen(o), r = Math.hypot(ev.clientX - c[0], ev.clientY - c[1]); return r < 4 ? null : { all: true, c, r, item, wall }; }
      const from = screen.alongAxis(o, def.dir, ev.clientX, ev.clientY);
      return from === null ? null : { ...def, dir: def.dir.clone(), o, from, item, wall };
    },
    update(d, ev) {
      const snap = ev.ctrlKey ? 0 : SIZE_SNAP;
      let size;
      if (d.all) {
        const k = Math.hypot(ev.clientX - d.c[0], ev.clientY - d.c[1]) / d.r, big = ['w', 'd', 'h'].reduce((p, q) => (d.item.size[SIZE_AXIS[q]] > d.item.size[SIZE_AXIS[p]] ? q : p));
        size = snap ? sizeWith(d.item, big, d.item.size[SIZE_AXIS[big]] * k, { keep: true, snap }) : scaleAll(d.item, k);   // 가장 긴 변을 눈금에 맞춘다
      } else {
        const u = screen.alongAxis(d.o, d.dir, ev.clientX, ev.clientY);
        if (u === null) return null;
        size = sizeWith(d.item, d.key, Math.min(sizeCap(d.item, d.wall, d.key, d.sign), d.item.size[SIZE_AXIS[d.key]] + (u - d.from) * 1000), { keep: ev.shiftKey || keepRatio(), snap });
      }
      return { patch: resizeSeat(d.item, d.wall, size, anchorFor(d.item, d.wall, d.all ? 'all' : d.key, d.sign)), info: { size: d.all ? 'all' : d.key } };
    },
  };
}
