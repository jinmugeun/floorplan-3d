// 자동 슬라이딩도어의 2D 기호(2026-12-03): 벽 앞 기계함 · 지금 문짝(실선) · 반대 자리(점선) · 열리는 쪽 화살표. 벽 속으로 들어가는 문은 벽 속 주머니를 비운다.
// 부품 형식은 symbols.js와 같다(로컬 mm · +x = 열리는 쪽 · +y = 앞). 방향은 아이템의 반전이 뒤집는다.
import { DOOR, ONE_WALL, doorLayout, doorDefaults } from '../geom/autoDoor.js';

const rect = (x, y, w, h, extra = {}) => ({ t: 'rect', x, y, w, h, ...extra });
const line = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 });
const DASH = [45, 30];

export function autoDoorParts(w, { door = null, faces = ONE_WALL } = {}) {
  const way = door?.way ?? 'face', open = (door?.open ?? 0) / 100, L = doorLayout(w, way), hw = w / 2, ht = faces.front;
  const pocket = way === 'pocket', yc = pocket ? 0 : ht + 75, lw = L.l1 - L.l0;
  const leaf = (k, extra) => rect(L.l0 + L.travel * k, yc - DOOR.LEAF_T / 2, lw, DOOR.LEAF_T, extra);
  const out = [line(-hw, -faces.back, -hw, ht), line(hw, -faces.back, hw, ht)];   // 개구부 양 끝
  if (pocket) out.push(rect(hw, -45, L.travel + DOOR.LAP + 20, 90, { fill: 'body' }));
  else out.push(rect(L.x0, ht, L.x1 - L.x0, DOOR.DEPTH, { fill: 'body' }), ...[L.x0 + DOOR.POST, L.x1 - DOOR.POST].map(x => line(x, ht, x, ht + DOOR.DEPTH)));
  out.push(leaf(open < 0.5 ? 1 : 0, { dash: DASH }), leaf(open, { fill: '#ffffff' }));
  const y = (pocket ? ht : ht + DOOR.DEPTH) + 70, a = -w * 0.2, b = w * 0.45;   // 열리는 쪽 화살표(문 앞)
  return [...out, line(a, y, b, y), line(b, y, b - 80, y - 45), line(b, y, b - 80, y + 45)];
}

// 라이브러리 타일 그림: 평면 기호는 가는 줄이라 무슨 문인지 안 보인다 — 앞에서 본 모습(틀 · 기계함 · 유리 문짝 · 원 무늬 · 단추)을 그린다.
export function autoDoorThumb(productId, box = 96) {
  const w = 1000, h = 2100, L = doorLayout(w), top = h + DOOR.TOP, all = top + DOOR.HEAD, span = L.x1 - L.x0, k = (box * 0.9) / Math.max(span, all);
  const r = (x, y0, y1, width, fill) => `<rect x="${x}" y="${-y1}" width="${width}" height="${y1 - y0}" fill="${fill}"/>`;
  const lw = L.l1 - L.l0, gx = L.l0 + 55, gw = lw - 110, gy = 127, gh = top - 90 - gy, cx = gx + gw / 2, cy = -(gy + gh / 2);
  const circles = doorDefaults(productId).glass === 'circle' ? `<g clip-path="url(#adg)" stroke-width="${0.8 / k}">${[-1, 0, 1].flatMap(i => [0.275, 0.495].map(q => `<circle cx="${cx}" cy="${cy + i * gh * 0.365}" r="${q * gw}" fill="none"/>`)).join('')}</g><clipPath id="adg"><rect x="${gx}" y="${-(gy + gh)}" width="${gw}" height="${gh}"/></clipPath>` : '';
  return `<svg class="tile-svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true"><g transform="translate(${box / 2 - ((L.x0 + L.x1) / 2) * k} ${box / 2 + (all / 2) * k}) scale(${k})" stroke="#3a4351" stroke-width="${1.2 / k}" stroke-linejoin="round">`
    + r(L.x0, 0, all, DOOR.POST, '#b4bac0') + r(L.x1 - DOOR.POST, 0, all, DOOR.POST, '#b4bac0') + r(L.x0 + DOOR.POST, top, all, span - DOOR.POST * 2, '#c9ced3')
    + r(L.l0, 12, top, lw, '#c9ced3') + r(gx, gy, gy + gh, gw, '#e3f0f5') + circles + r(L.x0 + 14, 1375, 1525, 42, '#15171a') + r(L.x0 + 14, 1075, 1225, 42, '#15171a') + '</g></svg>';
}
