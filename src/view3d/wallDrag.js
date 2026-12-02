// 3D 몸체로 벽걸이 기구 끌기(2026-12-02 · 사용자 "3D 안에서 자리배치가 너무 까다로움 … 사용자가 편하게 · 비슷한 회사·게임 방식을 알아보고").
// 업계 공통(심즈 · 언리얼 표면 스냅 · 스케치업 glue · 매직플랜 입면): 벽에 붙는 물건은 커서를 따라 벽면에 붙어 움직인다 — 좌우와 높이가 한 번에.
// 커서 아래 **보이는** 벽면(컷어웨이로 감추거나 투명한 벽은 건너뛴다)으로 옮겨 붙고, 벽이 없으면 지금 벽의 면 평면 위에서 움직인다.
// 3D 끌기로는 벽에서 떨어지지 않는다(떼기는 2D). 순수 조각만 둔다 — 연결은 bodyDrag.js.
import * as THREE from 'three';
import { wallAxis, placeOnWall } from '../geom/items.js';
import { dot, sub } from '../geom/vec.js';
import { seatOpts } from '../geom/wallSwing.js';

export const LIFT_MAX_MM = 8000;   // 속성 패널 '바닥으로부터의 높이'의 최대값(propsPanel.js)과 같다
export const WALL_MESH_NAMES = new Set(['wall', 'wallFace', 'wallRegion']);
const SNAP = 10;   // bodyDrag의 DRAG_SNAP_MM과 같은 격자(순환 import를 피해 값만 같다)
const snap = v => Math.round(v / SNAP) * SNAP;
const opaque = m => [].concat(m.material ?? []).every(x => (x.opacity ?? 1) >= 1);

// 지금 벽의 side 쪽 면 평면과 광선의 교점(월드 mm [x, y, 높이]). 평면과 거의 나란한 광선(위에서 내려다봄)은 높이가 터무니없이 튀므로 null —
// 문턱 0.15(시선과 벽면이 약 9° 안): 0.05에서는 거의 내려다보는 원근 시점에서 1 px에 높이가 수백 mm씩 튀었다(검토 2026-12-02).
export function wallPlaneHit(ray, wall, side) {
  const r = ray?.ray ?? ray, { n } = wallAxis(wall), s = side >= 0 ? 1 : -1;
  const normal = new THREE.Vector3(n[0] * s, 0, n[1] * s);
  if (!r || Math.abs(r.direction.dot(normal)) < 0.15) return null;
  const pt = new THREE.Vector3((wall.a[0] + (n[0] * s * wall.thickness) / 2) / 1000, 0, (wall.a[1] + (n[1] * s * wall.thickness) / 2) / 1000);
  const hit = r.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, pt), new THREE.Vector3());
  return hit ? [hit.x * 1000, hit.z * 1000, hit.y * 1000] : null;
}

// 커서 아래 보이는 벽(층 그룹의 바로 아래 자식 — applyCutawayTo와 같은 자리). 맞은 벽 · 점 · 면(side), 없으면 null.
// 벽의 세로 면만 받는다: 윗면을 맞히면 높이가 벽 높이로 튀고, 끝 마구리를 맞히면 중심선 어느 쪽인지가 흔들려 반대 면으로 넘어갔다(검토 2026-12-02).
// side는 맞은 면의 바깥 방향이 벽 법선(+n) 쪽이면 1이다.
export function wallUnderRay(ray, group, walls) {
  const cands = (group?.children ?? []).filter(o => o.isMesh && o.visible && WALL_MESH_NAMES.has(o.name) && o.userData?.wallId && opaque(o));
  const r = ray?.ray ?? ray;
  if (!r || !cands.length) return null;
  const rc = new THREE.Raycaster(r.origin, r.direction);
  for (const h of rc.intersectObjects(cands, false)) {
    const wall = walls.find(w => w.id === h.object.userData.wallId);
    if (!wall || !h.face) continue;
    const fn = h.face.normal.clone().transformDirection(h.object.matrixWorld), { n } = wallAxis(wall), along = fn.x * n[0] + fn.z * n[1];
    if (Math.abs(fn.y) > 0.3 || Math.abs(along) < 0.7) continue;   // 윗면·밑면 · 끝 마구리
    return { wall, p: [h.point.x * 1000, h.point.z * 1000, h.point.y * 1000], side: along > 0 ? 1 : -1 };
  }
  return null;
}

// 점(월드 mm [x, y, 높이])이 벽 면의 범위(길이 · 바닥 ~ 벽 높이) 안인가.
const insideWall = (wall, p) => { const { dir, len } = wallAxis(wall), a = dot(sub([p[0], p[1]], wall.a), dir); return a >= 0 && a <= len && p[2] >= 0 && p[2] <= (wall.height ?? 2400); };

// 끄는 동안 기구가 붙을 벽과 점. 커서가 지금 벽 면의 범위 안이면 늘 지금 벽이다 — 지금 벽이 컷어웨이로 숨었거나 문 구멍 위를 지나도
// 그 뒤의 다른 벽으로 순간이동하지 않는다(검토 2026-12-02). 범위를 벗어나면(벽 끝 너머) 커서 아래 보이는 다른 벽으로 옮겨 붙고,
// 그것도 없으면 지금 벽 면 평면 위(벽 끝에서 멈춤 — wallDragSeat)다.
export function wallDragTarget(ray, group, walls, cur, side) {
  const own = cur ? wallPlaneHit(ray, cur, side) : null;
  if (own && insideWall(cur, own)) return { wall: cur, p: own, side };
  const other = wallUnderRay(ray, group, walls);
  if (other && other.wall.id !== cur?.id) return other;
  return own ? { wall: cur, p: own, side } : null;
}

// 잡은 오프셋: 기구의 설치 자리(벽 따라 t)·밑면 높이(z)에서 잡은 벽 점까지. 끄는 동안 이만큼을 빼서 기구가 커서 밑에서 튀지 않게 한다.
export function grabOffset(wall, item, p) {
  const { dir, len } = wallAxis(wall);
  return { along: dot(sub([p[0], p[1]], wall.a), dir) - item.t * len, h: p[2] - item.z };
}

// 맞은 벽 점 → 새 자리 패치. side는 점이 벽 중심선의 어느 쪽인가(가운데면 sideHint). t는 기구가 벽 끝 밖으로 나가지 않게 자른다
// (nearestWallPlacement와 같은 규칙) · z는 10 mm · 0 ~ LIFT_MAX_MM · pos·rot은 placeOnWall(seatOpts — 돌린 각도 유지).
export function wallDragSeat(wall, item, p, grab, sideHint = item.side) {
  const { dir, n } = wallAxis(wall), v = sub([p[0], p[1]], wall.a), off = dot(v, n);
  const side = Math.abs(off) < 1e-6 ? (sideHint >= 0 ? 1 : -1) : off > 0 ? 1 : -1;
  return seatAlong(wall, item, snap(dot(v, dir) - grab.along), Math.max(0, Math.min(LIFT_MAX_MM, snap(p[2] - grab.h))), side);
}
// 벽 시작점에서 along(mm) 자리 · 밑면 높이 z에 앉힌다. 기구가 벽 끝 밖으로 나가지 않게 자른다. 이동 화살표(handles/move.js)와 크기(handles/resize.js)도 쓴다.
export function seatAlong(wall, item, along, z, side = item.side) {
  const { len } = wallAxis(wall), half = item.size[0] / 2, lo = Math.min(half, len / 2), hi = Math.max(len - half, len / 2);
  const t = len ? Math.max(lo, Math.min(along, hi)) / len : 0, r = placeOnWall(wall, t, side, item.size, seatOpts({ ...item, wallId: wall.id }));
  return { wallId: wall.id, t, side, z, pos: [Math.round(r.pos[0]), Math.round(r.pos[1])], rot: r.rot };
}
