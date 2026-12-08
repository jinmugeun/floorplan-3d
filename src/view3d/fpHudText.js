// 1인칭 정보 상자·조준점의 글자(2026-11-16 · 스펙 §3.3–3.4). 문자열만 만든다 — three·DOM 없이 시험한다.
// 넓이는 2D 도면 라벨(view2d/labels2d.collectLabels)과 같은 함수·같은 기준이라 두 화면의 숫자가 글자까지 같다.
// 방 판정은 후드 라벨·풍량 표·레이어 트리와 같은 roomAt이다(경계에 선 사람도 같은 방으로 센다).
import { roomAt } from '../vent/airflow.js';
import { roomArea, roomInnerPolygon } from '../geom/rooms.js';
import { fmtArea, fmtLen } from '../util/units.js';
import { FOV_LABEL, horizontalDist } from '../util/fpScale.js';
import { isEquip, equipLabel } from '../vent/equipment.js';
import { productById } from '../products/catalog.js';
import { isSteelDoor } from '../geom/steelDoor.js';
import { sizeLabel } from '../view2d/ducts2d.js';

// 방마다의 넓이 기준 이름. 'gross'(실면적+내외벽)는 층 합계에만 벽을 더하므로 방 하나는 실면적이다(floorMgmt.totalArea).
export const AREA_BASIS = { net: '실면적', gross: '실면적', center: '도면 기준' };
const mm = (v, units) => fmtLen(v, units, { unit: true });

// 직사각형(꼭짓점 4개 · 네 각 직각)이면 [가로, 세로](mm), 아니면 null. 가로 = x축에 가까운 변.
export function rectSides(pts) {
  if (pts?.length !== 4) return null;
  const e = pts.map((p, i) => [pts[(i + 1) % 4][0] - p[0], pts[(i + 1) % 4][1] - p[1]]);
  const L = e.map(v => Math.hypot(v[0], v[1]));
  if (L.some(l => !(l > 0))) return null;
  for (let i = 0; i < 4; i++) { const a = e[i], b = e[(i + 1) % 4]; if (Math.abs(a[0] * b[0] + a[1] * b[1]) / (L[i] * L[(i + 1) % 4]) > 1e-3) return null; }
  return Math.abs(e[0][0]) >= Math.abs(e[0][1]) ? [L[0], L[1]] : [L[1], L[0]];
}

// camZ = 카메라 절대 높이(mm). 눈높이는 그 자리 방의 바닥에서 잰다(Q/E로 오르내린 만큼도 보인다).
export function roomInfoLines(floor, pos, { units = 'mm', pyeong = false, areaMode = 'net', camZ = 1600, fovDeg = 45, fovStep = 'natural', calibrated = false } = {}) {
  const r = roomAt(pos, floor?.rooms ?? [], floor?.walls ?? []);
  const eye = Math.round(camZ - (Number(r?.floorOffset) || 0));
  const view = `눈높이 ${mm(eye, units)} · 화각 ${Math.round(fovDeg)}° ${FOV_LABEL[fovStep] ?? ''}${fovStep === 'true' && !calibrated ? ' · 모니터 미보정' : ''}`;
  if (!r) return ['방 밖', view];
  const lines = [r.name || '이름 없는 공간', `넓이 ${fmtArea(roomArea(r, areaMode), { pyeong })} (${AREA_BASIS[areaMode] ?? AREA_BASIS.net})`];
  const sides = rectSides(roomInnerPolygon(r, floor.walls ?? []));
  if (sides) lines.push(`안쪽 ${mm(sides[0], units)} × ${mm(sides[1], units)}`);
  lines.push(r.hideCeiling ? '천장 없음' : `천장 높이 ${mm(r.height, units)}`);
  lines.push(view);
  return lines;
}

// 조준한 기구의 이름: 도면 이름(가져온 블록 이름) → 제품명, 설비는 번호(③ · 가 · Ø150)를 붙인다.
export function itemTitle(it) {
  const base = String(it?.name ?? '').trim() || productById(it?.productId)?.name || '기구';
  const tag = isEquip(it) ? equipLabel(it) : null;
  return tag ? `${base} ${tag}` : base;
}

// hit = { kind: 'wall'|'item'|'duct'|'floor'|'ceiling', id?, segment?, roomId?, point: [x, y, z] mm } — 빈 곳이면 null.
// 거리는 눈에서 맞은 점까지의 **수평** 거리다(도면 치수와 같은 방향 — 벽에 붙어 맞은편 벽을 보면 안쪽 치수가 나온다).
export function aimText(hit, { floor = {}, eyeXY = [0, 0], units = 'mm' } = {}) {
  if (!hit?.point) return '';
  const d = mm(Math.round(horizontalDist(eyeXY, hit.point)), units);
  if (hit.kind === 'wall') { const w = (floor.walls ?? []).find(x => x.id === hit.id); return `벽${w ? ` 두께 ${mm(w.thickness, units)}` : ''} · ${d}`; }
  if (hit.kind === 'item') {
    const it = (floor.items ?? []).find(x => x.id === hit.id);
    if (!it) return `기구 · ${d}`;
    return `${itemTitle(it)} · ${(it.size ?? []).map(n => Math.round(Number(n) || 0)).join('×')} · ${d}${isSteelDoor(it) ? ' · 클릭하면 열고 닫힘' : ''}`;   // 철문(2026-12-08 · fpDoors.js)
  }
  if (hit.kind === 'duct') {
    const du = (floor.ducts ?? []).find(x => x.id === hit.id);
    const seg = du?.segments?.[hit.segment ?? 0] ?? du?.segments?.[0];
    return `${du?.kind === 'supply' ? '급기' : '배기'} 덕트${seg ? ` ${sizeLabel(seg)}` : ''} · ${d}`;
  }
  if (hit.kind === 'ceiling') {
    const r = (floor.rooms ?? []).find(x => x.id === hit.roomId);
    return `천장 · 높이 ${mm(Math.round(hit.point[2] - (Number(r?.floorOffset) || 0)), units)}`;
  }
  if (hit.kind === 'floor') return `바닥 · ${d}`;
  return '';
}
