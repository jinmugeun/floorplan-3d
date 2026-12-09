// 3D 크기 셈(2026-12-02 · 사용자 "제품의 크기를 키우고 줄이고하는 것도 아직없고").
// 면 손잡이를 끌면 그 면이 커서를 따라오고 **맞은편 면은 제자리에 남는다**(파워포인트 · 틴커캐드 · 우리 2D 크기 핸들과 같은 규칙).
// 바닥 기구는 늘 바닥에(밑면), 벽걸이는 늘 벽에(설치 자리) 붙어 있다 — 그쪽 면에는 손잡이가 없다.
import { wallAxis } from '../../geom/items.js';
import { ITEM_RANGE, itemSizeMax } from '../../state/schema.js';
import { seatAlong } from '../wallDrag.js';
import { itemFrame, localPoint } from './frame.js';

export const SIZE_AXIS = { w: 0, h: 2, d: 1 };   // 손잡이 축 → size 칸
export const SIZE_SNAP = 10;                     // mm · Ctrl 1 mm
const LOCAL = { w: 0, h: 1, d: 2 };              // 손잡이 축 → 로컬 축 번호(너비 · 높이 · 깊이)
const MIN = ITEM_RANGE.size[0], ZMAX = ITEM_RANGE.z[1];

// 한 축을 value(mm)로. keep이면 나머지도 같은 배율 — 어느 축도 범위를 벗어나지 않는 배율에서 멈춘다(비율이 깨지지 않게).
export function sizeWith(item, key, value, { keep = false, snap = SIZE_SNAP } = {}) {
  const i = SIZE_AXIS[key], v = Math.max(MIN, Math.min(itemSizeMax(item, i), snap ? Math.round(value / snap) * snap : Math.round(value)));
  if (!keep) return item.size.map((s, j) => (j === i ? v : s));
  return scaleAll(item, v / item.size[i]);
}
// 셋 모두 k배(정수 mm).
export function scaleAll(item, k) {
  const lo = Math.max(...item.size.map(s => MIN / s)), hi = Math.min(...item.size.map((s, j) => itemSizeMax(item, j) / s)), c = Math.max(lo, Math.min(hi, k));
  return item.size.map(s => Math.round(s * c));
}
// 바닥 기구의 밑면을 끌 때 높이 상한 = 지금 윗면(바닥 아래로 내려가면 z가 0에서 멈추고 윗면이 대신 올라갔다). 그 밖은 제한 없음.
export const sizeCap = (item, wall, key, sign) => (!wall && key === 'h' && sign < 0 ? (Number(item.z) || 0) + item.size[2] : Infinity);
// 제자리에 남을 로컬 점([너비, 높이, 깊이] 반쪽 비율): 끈 면의 맞은편 + 바닥 기구는 밑면 · 벽걸이는 뒷면.
export function anchorFor(item, wall, key, sign) {
  const a = wall ? [0, 0, -1] : [0, -1, 0];
  if (key !== 'all') a[LOCAL[key]] = -sign;
  return a;
}
// 새 크기의 자리 패치. 벽걸이는 벽을 따라(t) · 높이(z)로만 맞추고 벽에 다시 앉힌다(벽에 수직인 자리는 벽 접촉이 정한다).
export function resizeSeat(item, wall, size, anchor) {
  const at = localPoint(itemFrame(item, wall), anchor), clampZ = z => Math.max(Math.min(0, item.z), Math.min(ZMAX, Math.round(z)));
  if (!wall) {
    const b = localPoint(itemFrame({ ...item, size }), anchor);
    return { size, pos: [Math.round(item.pos[0] + (at.x - b.x) * 1000), Math.round(item.pos[1] + (at.z - b.z) * 1000)], z: clampZ(item.z + (at.y - b.y) * 1000) };
  }
  const { dir, len } = wallAxis(wall), next = { ...item, size }, along = item.t * len;
  const first = seatAlong(wall, next, along, item.z), b = localPoint(itemFrame({ ...next, ...first }, wall), anchor);
  const u = ((at.x - b.x) * dir[0] + (at.z - b.z) * dir[1]) * 1000;
  return { size, ...seatAlong(wall, next, first.t * len + u, clampZ(item.z + (at.y - b.y) * 1000)) };
}
