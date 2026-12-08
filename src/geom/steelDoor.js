// 양여닫이 철문 + 방충망문(2026-12-08 · 사용자 사진 2장 — 전처리실 출입문): 아이보리 철문 두 짝 · 그 앞에 흰 알루미늄 틀의 다이아몬드 방충망 4짝 접이문.
// 아이템 크기 = 벽 구멍(너비 × 높이)이라 벽 구멍·치수·견적은 다른 문과 같다. 문틀 · 문짝 · 방충망은 구멍 안이고 문선(테두리)만 벽 양면에 덮인다.
// 로컬 좌표(mm): 원점 = 구멍 가운데(벽 중심선) · +y = 앞(방충망이 접혀 나오는 쪽) · 철문 두 짝은 뒤(−y)로 연다(사진: 방충망 쪽에서는 경첩이 안 보인다).
// 앞·뒤는 자동문과 같은 규칙(side × flipV — geom/autoDoor.doorFaces)이라 "여는 쪽 바꾸기"는 flipV 하나다.
// door = { open: 철문 0 닫힘 ~ 100 열림(90°) · screen: 방충망문이 달렸나 · net: 방충망 0 닫힘 ~ 100 양옆에 접힘 }.
// 치수는 사진 비율로 어림했다(구멍 1800 × 2100): 문틀 50 · 문선 40(벽면에서 10) · 문짝 40 · 방충망 짝 두께 22 · 방충망 위 레일 35.
import { RAD } from './items.js';

export const STEEL = Object.freeze({ FRAME: 50, CASING: 40, LIP: 10, LEAF_T: 40, GAP: 4, FLOOR: 10, STOP: 0, NET_T: 22, TRACK: 35 });   // STOP: 문짝 뒷면이 벽면에서 들어간 거리(0 = 같은 면 — 몇 mm 들이면 윤곽선이 점선으로 깨진다)
export const STEEL_DOOR_ID = 'door-steel-double', STEEL_NET_ID = 'door-steel-double-net';
export const STEEL_DOOR_IDS = [STEEL_DOOR_ID, STEEL_NET_ID];
export const isSteelDoor = it => it?.kind === 'door' && STEEL_DOOR_IDS.includes(it.productId);   // geom은 카탈로그를 읽지 않는다(자동문과 같다)

export const steelDefaults = productId => ({ open: 0, screen: productId === STEEL_NET_ID, net: 0 });
const pct = (v, b) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : b; };
// normalizeItem이 부른다(geom/autoDoor.normDoor를 거쳐): 다른 문의 필드(way · glass · text)는 버린다.
export function normSteel(out) {
  const b = steelDefaults(out.productId), s = out.door && typeof out.door === 'object' ? out.door : {};
  out.door = { open: pct(s.open, b.open), screen: typeof s.screen === 'boolean' ? s.screen : b.screen, net: pct(s.net, b.net) };
  return out;
}

// 문틀 안쪽 반폭 c · 철문 한 짝 폭 lw(두 짝 사이 GAP) · 방충망 한 짝 폭 p(넷이 문틀 안쪽을 나눈다)
export function steelLayout(w) { const c = w / 2 - STEEL.FRAME; return { c, lw: c - STEEL.GAP / 2, p: c / 2 }; }
export const leafAngle = door => (90 * (door?.open ?? 0)) / 100;   // 철문 짝이 뒤로 도는 각도(도)
export const netAngle = door => (90 * (door?.net ?? 0)) / 100;     // 방충망 바깥 짝이 앞으로 도는 각도(도) — 안쪽 짝은 그 두 배로 되접힌다

// 로컬 구간 x [x0, x1] · y [y0, y1] → 아이템 꼴 상자 { pos, size, rot, z }(겹침 검사 · 2D 테두리 · 클릭)
function boxOf(item, [x0, x1], [y0, y1], h) {
  const x = ((x0 + x1) / 2) * (item.flipH ? -1 : 1), y = ((y0 + y1) / 2) * (item.flipV ? -1 : 1), c = Math.cos(RAD(item.rot)), s = Math.sin(RAD(item.rot));
  return { pos: [item.pos[0] + x * c - y * s, item.pos[1] + x * s + y * c], size: [x1 - x0, y1 - y0, h], rot: item.rot, z: item.z };
}
// 문틀 + 문선이 차지하는 상자(geom/autoDoor.doorBox가 철문이면 이것을 준다)
export function steelBox(item, { front, back }) {
  const hw = item.size[0] / 2, { CASING, LIP } = STEEL;
  return boxOf(item, [-hw - CASING, hw + CASING], [-back - LIP, front + LIP], item.size[2] + CASING);
}
// 열릴 자리: 뒤 = 철문 두 짝이 도는 자리(한 짝 폭 깊이) · 앞 = 방충망이 양옆에 접혀 나오는 자리(한 짝 폭 깊이 — 달렸을 때만)
export function steelZones(item, { front, back }) {
  const { c, lw, p } = steelLayout(item.size[0]), h = item.size[2], out = [boxOf(item, [-c, c], [-back - lw, -back], h)];
  if (item.door?.screen) out.push(boxOf(item, [-c, c], [front, front + p], h));
  return out;
}
