// 자동 슬라이딩도어(2026-12-03 · 사용자 사진 2장: 초록 벽의 외짝 자동문 · 원 무늬 시트지를 붙인 "AI CLASS" 유리문).
// 아이템 크기 = 지나가는 개구부(너비 × 높이)라 벽 구멍·치수·견적은 다른 문과 똑같다. 틀·기계함·문짝은 그 밖으로 나간다 — 그 자리를 여기서 잰다.
// 로컬 좌표(mm): 원점 = 개구부 가운데(벽 중심선), +x = 문짝이 열리는 쪽, +y = 앞(레일·단추가 보이는 쪽). 반전(flipH · flipV)이 축을 뒤집는다.
// door = { open: 0 닫힘 ~ 100 열림, way: 'face' 벽 앞으로 밀림 | 'pocket' 벽 속으로 들어감 | 'fix' 양개(아래), glass: 'clear' | 'circle', text: 유리 글자 }.
// 양개(2026-12-07 · 사용자 사진 "양쪽이 열리는 자동문"): 벽 구멍 안에 [고정 유리 | 문짝 | 문짝 | 고정 유리] · 기계함도 구멍 안 위쪽 — way 'fix' 하나뿐이다.
// 양개의 자리 계산은 오른쪽 짝(+x로 열림)이고 왼쪽 짝은 그 거울이다.
// 치수는 사진 비율로 어림했다(문 1000 × 2100 기준): 기둥 70 · 기계함 높이 180 · 벽에서 160 튀어나옴 · 문짝 40.
import { placeOnWall, wallAxis, RAD } from './items.js';
import { wallBand } from './openings.js';
import { sub, dot, dist } from './vec.js';
import { isSteelDoor, normSteel, steelBox } from './steelDoor.js';
import { isTransom } from './finish.js';

export const DOOR = Object.freeze({ POST: 70, DEPTH: 160, HEAD: 180, TOP: 20, LEAF_T: 40, LAP: 30, TRIM: 15, TEXT_MAX: 20 });
export const ONE_WALL = Object.freeze({ front: 100, back: 100 });   // 벽을 모를 때(라이브러리 그림·벽에서 뗀 문) — 두께 200 벽 한 장
export const DOOR_WAYS = ['face', 'pocket'], DOOR_GLASS = ['clear', 'circle'];
export const DOUBLE_DOOR_ID = 'door-slide-auto-double';
export const AUTO_DOOR_IDS = ['door-slide-auto', 'door-slide-auto-circle', DOUBLE_DOOR_ID];
export const isAutoDoor = it => it?.kind === 'door' && AUTO_DOOR_IDS.includes(it.productId);   // geom은 카탈로그를 읽지 않는다(트렌치와 같다)
export const isDoubleDoor = it => isAutoDoor(it) && it.productId === DOUBLE_DOOR_ID;
// 2D에서 '돌리면' 열리는 방향이 좌우로 바뀌는 문(2026-12-09 사용자 "2D에서 자동문 돌리기가 안 됨" → "열리는 방향 좌우 바꾸기"): 외짝 자동문.
// 벽에 박힌 문의 각도는 벽에 고정이다(명세 8.5) · 양개 자동문 · 철문은 좌우 대칭이라 방향이 없다.
export const turnsByWay = it => isAutoDoor(it) && !isDoubleDoor(it);
// 제 모양 · 제 상태(door)를 가진 문: 자동문 + 철문(2026-12-08 · geom/steelDoor.js). 문 줄 · 2D 틀 테두리 · 열릴 자리 검사가 이것으로 고른다.
export const isModelDoor = it => isAutoDoor(it) || isSteelDoor(it);
// 벽면까지 거리(doorFaces)를 받아 짓는 것: 제 모양 문 + 퇴식구 상부 유리창(2026-12-09 · 틀이 벽 두께를 채운다 — geom/finish.js). 3D · 배치 고스트가 고른다.
export const wantsFaces = it => isModelDoor(it) || isTransom(it);
const waysOf = productId => (productId === DOUBLE_DOOR_ID ? ['fix'] : DOOR_WAYS);

export const doorDefaults = productId => ({ open: 0, way: waysOf(productId)[0], glass: productId === 'door-slide-auto-circle' ? 'circle' : 'clear', text: '' });
// normalizeItem이 부른다: 자동문만 door를 갖고(없으면 제품 기본값), 다른 아이템의 door는 버린다.
export function normDoor(out) {
  if (isSteelDoor(out)) return normSteel(out);
  if (!isAutoDoor(out)) { if ('door' in out) delete out.door; return out; }
  const b = doorDefaults(out.productId), s = out.door && typeof out.door === 'object' ? out.door : {}, n = Number(s.open);
  out.door = {
    open: Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : b.open,
    way: waysOf(out.productId).includes(s.way) ? s.way : b.way, glass: DOOR_GLASS.includes(s.glass) ? s.glass : b.glass,
    text: typeof s.text === 'string' ? s.text.replace(/\s+/g, ' ').trim().slice(0, DOOR.TEXT_MAX) : b.text,
  };
  return out;
}

// 문 앞(레일 쪽)에 선 사람이 볼 때 오른쪽으로 열리는가. 반전 하나면 거울이라 왼쪽이고, 둘 다면 다시 오른쪽이다(글자도 이 규칙으로 바로 세운다).
export const opensRight = it => !!it.flipH === !!it.flipV;
export const doorTop = it => (isAutoDoor(it) && it.door?.way !== 'fix' ? DOOR.TOP + DOOR.HEAD : 0);   // 개구부 윗면 위로 나가는 높이(주황 점·이름표 자리) · 양개는 구멍 안

// 로컬 x 자리: 틀 [x0, x1] · 닫힌 문짝 [l0, l1] · 다 열 때 미끄러지는 거리 travel(열면 개구부가 온전히 트인다).
// 양개(fix): 틀 = 구멍 · 기둥 안쪽을 넷으로 나눈 q마다 고정 유리 [q, 2q] · 오른쪽 짝 [0, q + LAP](고정 유리와 LAP만큼 겹친다)이 q만큼 열린다.
export function doorLayout(w, way = 'face') {
  const hw = w / 2, { POST, LAP } = DOOR;
  if (way === 'fix') { const q = (w - POST * 2) / 4; return { x0: -hw, x1: hw, l0: 0, l1: q + LAP, travel: q, fix: q }; }
  if (way === 'pocket') return { x0: -hw - POST, x1: hw + POST, l0: -hw, l1: hw + LAP, travel: w };
  const travel = w + LAP;
  return { x0: -hw - LAP - POST, x1: hw + LAP + travel + POST, l0: -hw - LAP, l1: hw + LAP, travel };
}

// 문이 앉은 벽의 앞면·뒷면까지 거리(mm · 벽 중심선에서). 벽 두 장이 등을 맞대고 겹쳐 있으면(geom/openings.wallBand) 그 바깥 면이다 —
// 앉은 벽의 면만 보면 틀이 뒤쪽 벽 속에 묻힌다. 벽이 없으면 undefined(쓰는 쪽이 ONE_WALL).
export const slideSign = it => (it.side >= 0 ? 1 : -1) * (it.flipH ? -1 : 1);   // 로컬 +x의 벽 축 방향(벽 a→b와 같으면 1)
export function doorFaces(item, walls) {
  const w = (walls ?? []).find(x => x.id === item.wallId);
  if (!w) return undefined;
  const L = isSteelDoor(item) || isTransom(item) ? { x0: -item.size[0] / 2, x1: item.size[0] / 2 } : doorLayout(item.size[0], item.door?.way), s = slideSign(item), uc = item.t * dist(w.a, w.b), u = [uc + s * L.x0, uc + s * L.x1].sort((a, b) => a - b);
  const { lo, hi } = wallBand(w, walls, u[0], u[1]), plus = (item.side >= 0 ? 1 : -1) * (item.flipV ? -1 : 1) > 0;   // 앞이 벽 법선 +n 쪽인가
  return plus ? { front: hi, back: -lo } : { front: -lo, back: hi };
}

// 자동문이 벽 밖에서 차지하는 상자(아이템 꼴 { pos, size, rot, z } — 겹침 검사 · 2D 테두리 · 2D 클릭). 벽 속으로 들어가는 문 · 양개는 벽과 테두리 두께뿐이다.
export function doorBox(item, faces = ONE_WALL) {
  if (isSteelDoor(item)) return steelBox(item, faces);   // 철문: 문틀 + 문선(구멍 안 · 벽 양면)
  const [w, , h] = item.size, way = item.door?.way, L = doorLayout(w, way), pocket = way === 'pocket' || way === 'fix';
  const { front, back } = faces, d = pocket ? front + back + DOOR.TRIM * 2 : DOOR.DEPTH;
  const x = ((L.x0 + L.x1) / 2) * (item.flipH ? -1 : 1), y = (pocket ? (front - back) / 2 : front + d / 2) * (item.flipV ? -1 : 1);
  const c = Math.cos(RAD(item.rot)), s = Math.sin(RAD(item.rot));
  return { pos: [item.pos[0] + x * c - y * s, item.pos[1] + x * s + y * c], size: [L.x1 - L.x0, d, h + (way === 'fix' ? 0 : DOOR.TOP + DOOR.HEAD)], rot: item.rot, z: item.z };
}

// 벽에 다시 앉힐 때 자동문의 앞면을 지킨다: nearestWallPlacement는 점이 벽 중심선의 어느 쪽인지로 앞면을 고르는데, 문은 늘 중심선 위에 있어
// 조금만 흔들려도 틀이 벽 반대편으로 넘어갔다 온다. 점이 벽면을 SIDE_PULL 넘게 벗어났을 때만 그쪽으로 넘긴다.
export const SIDE_PULL = 120;
export function steadySide(item, hit, walls, p) {
  const w = hit && isModelDoor(item) ? walls.find(x => x.id === hit.wallId) : null;
  if (!w || hit.side === item.side || (hit.wallId !== item.wallId && item.wallId)) return hit;
  const off = Math.abs(dot(sub(p, w.a), wallAxis(w).n));
  return off > w.thickness / 2 + SIDE_PULL ? hit : { ...hit, side: item.side, ...placeOnWall(w, hit.t, item.side, item.size, { embed: true }) };
}
