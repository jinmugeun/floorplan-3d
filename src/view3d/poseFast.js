// 기구 하나의 자세만 바뀐 변경은 장면 전체를 다시 짓지 않고 그 기구 하나만 옮긴다(2026-12-02 · 사용자 "회전하는게 … 버벅거리는 경우도 너무 많음").
// 신상중 도면에서 도구 막대 단추 한 번에 장면 전체 리빌드(벽 · 기구 수백 개 · 모델 복제)로 화면 반영까지 0.17~0.63 s가 걸렸다.
// 조건(하나라도 아니면 지금처럼 다시 짓는다 — rebuildGate):
//  - 활성 층 · 벽 · 방 · 덕트 · 보기 설정이 그대로이고, 아이템 목록의 id·순서가 그대로다.
//  - 바뀐 아이템이 정확히 하나이고 앞뒤 모두 벽걸이(canSwing)이거나 앞뒤 모두 벽에 붙지 않은 제품(kind 'product' — 2026-12-02 다섯째 판)이며, 설비(kind 'equipment' — 덕트에 이어질 수 있다)가 아니다.
//    바닥에 묻힌 덮개(트렌치·그레이팅)는 바닥과 함께 지은 것이라 뺀다.
//  - 충돌 표시(빨간 기구)가 그대로다 — 바닥 기구를 옮겨 새로 겹치거나 풀리면 다시 짓는다.
//  - 바뀐 필드가 자세뿐이다(pos · rot · z · t · side · wallId · swing · tilt · roll).
//  - 3D 치수·간격 치수를 켜지 않았다(그 선은 아이템 자리로 지은 것이다).
// 하는 일: 아이템 오브젝트를 새 자세로(previewItemMesh — items3d와 같은 식) · 이름표를 새 윗점 위로. 서명은 부르는 쪽이 받아들인다(gate.accept).
import { activeFloor } from '../state/schema.js';
import { canSwing, wallPose } from '../geom/wallSwing.js';
import { floorClashes } from '../geom/doorClash.js';
import { isAutoDoor, isModelDoor } from '../geom/autoDoor.js';
import { isSteelDoor } from '../geom/steelDoor.js';
import { swingSteel } from './steelMotion.js';
import { slideLeaf } from './doorMotion.js';
import { isFloorInset } from '../geom/grating.js';
import { previewItemMesh, itemMeshOf } from './pick3d.js';

const POSE = new Set(['pos', 'rot', 'z', 't', 'side', 'wallId', 'swing', 'tilt', 'roll']);
const LABEL_LIFT = 150;   // labels3d.js의 LABEL_LIFT와 같은 값
const rest = s => { const f = activeFloor(s) ?? {}; return JSON.stringify([f.walls, f.rooms, f.ducts ?? [], s.activeFloor ?? 0, s.view ?? {}]); };

const free = it => it.kind === 'product' && !it.wallId && !isFloorInset(it);
const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

// 앞뒤 상태에서 아이템이 정확히 하나만 다르면 [앞, 뒤], 아니면 null.
function oneChanged(prev, next) {
  if (!prev || !next || prev === next) return null;
  const a = activeFloor(prev)?.items ?? [], b = activeFloor(next)?.items ?? [];
  if (a.length !== b.length) return null;
  let hit = null;
  for (let i = 0; i < a.length; i++) {
    if (a[i].id !== b[i].id) return null;
    if (a[i] === b[i] || JSON.stringify(a[i]) === JSON.stringify(b[i])) continue;
    if (hit !== null) return null;
    hit = i;
  }
  return hit === null ? null : [a[hit], b[hit]];
}

// 앞뒤 상태가 "기구 하나의 자세만" 다르면 바뀐(뒤) 아이템, 아니면 null.
export function poseOnlyChange(prev, next) {
  const pair = oneChanged(prev, next);
  if (!pair) return null;
  const [x, y] = pair, b = activeFloor(next).items;
  if (y.kind === 'equipment' || !((canSwing(x) && canSwing(y)) || (free(x) && free(y)))) return null;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!POSE.has(k) && JSON.stringify(x[k]) !== JSON.stringify(y[k])) return null;
  const v3 = next.view?.v3 ?? {};
  if (v3.dims || v3.gapDims || rest(prev) !== rest(next)) return null;
  if (v3.collision !== false && (!canSwing(y) || b.some(isModelDoor)) && !sameSet(floorClashes(activeFloor(prev)), floorClashes(activeFloor(next)))) return null;   // 벽걸이는 자동문이 열릴 자리에 걸릴 수 있다
  return y;
}
// 자동문 하나의 열림만 바뀌었으면(2026-12-03 — [열기] · 되돌리기) 그 문, 아니면 null. 문짝만 밀면 되니 장면을 다시 짓지 않는다.
// 철문(2026-12-08)은 철문 열림 · 방충망 열림이 그렇다(방충망을 달고 떼는 것은 다시 짓는다).
export function doorOpenChange(prev, next) {
  const pair = oneChanged(prev, next);
  if (!pair || rest(prev) !== rest(next)) return null;
  const [a, b] = pair, steel = isSteelDoor(a) && isSteelDoor(b);
  if (!(steel || (isAutoDoor(a) && isAutoDoor(b)))) return null;
  const moved = steel ? a.door.screen === b.door.screen && (a.door.open !== b.door.open || a.door.net !== b.door.net) : a.door.open !== b.door.open;
  const bare = it => JSON.stringify({ ...it, door: { ...it.door, open: 0, ...(steel ? { net: 0 } : {}) } });
  return moved && bare(a) === bare(b) ? b : null;
}

// store 구독에서 부른다: 매번 직전 상태를 기억하고, 자세만 바뀌었으면 옮기고 true. 3D가 숨겨져 있으면 하지 않는다(보일 때 문이 다시 짓는다).
export function createPoseFastPath({ store, getGroup, isVisible, requestRender = () => {} }) {
  let prev = store.get();
  return {
    tryApply() {
      const next = store.get(), old = prev;
      prev = next;
      if (!isVisible()) return false;
      const g = getGroup(), door = g && doorOpenChange(old, next);
      if (door) return (isSteelDoor(door) ? swingSteel : slideLeaf)(itemMeshOf(g, door.id), door, { requestRender });
      const it = poseOnlyChange(old, next);
      const obj = it && g ? itemMeshOf(g, it.id) : null;
      if (!obj) return false;
      previewItemMesh(obj, it);
      const ps = wallPose(it);
      g.traverse(o => { if (o.isSprite && o.userData?.itemId === it.id) { o.position.set(ps.pos[0] / 1000, (ps.top + LABEL_LIFT) / 1000, ps.pos[1] / 1000); o.updateMatrixWorld(); } });
      return true;
    },
  };
}
