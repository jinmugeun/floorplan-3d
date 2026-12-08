// 양여닫이 철문의 2D 기호(2026-12-08 · geom/steelDoor.js): 구멍 양 끝 · 문틀 · 뒤로 90° 연 두 짝과 부채꼴(도면 관례 — 지금 열림과 상관없이).
// 방충망문이 달렸으면 앞에 양옆으로 반쯤 접힌 짝 넷(꺾인 선). 부품 형식은 symbols.js와 같다(로컬 mm · +y = 앞 · 반전은 아이템이 뒤집는다).
import { STEEL, STEEL_NET_ID, steelLayout } from '../geom/steelDoor.js';

const rect = (x, y, w, h, extra = {}) => ({ t: 'rect', x, y, w, h, ...extra });
const line = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 });
const arc = (x, y, r, a0, a1) => ({ t: 'arc', x, y, r, a0, a1 });
const ONE = { front: 100, back: 100 }, FOLD = (35 * Math.PI) / 180;   // 기호의 방충망은 35°만큼 접힌 모습

export function steelDoorParts(w, { door = null, faces = ONE } = {}) {
  const hw = w / 2, { FRAME, LEAF_T } = STEEL, { c, lw, p } = steelLayout(w), { front, back } = faces;
  const out = [line(-hw, -back, -hw, front), line(hw, -back, hw, front),
    rect(-hw, -back, FRAME, front + back, { fill: 'body' }), rect(hw - FRAME, -back, FRAME, front + back, { fill: 'body' }),
    rect(-c, -back - lw, LEAF_T, lw, { fill: '#ffffff' }), rect(c - LEAF_T, -back - lw, LEAF_T, lw, { fill: '#ffffff' }),
    arc(-c, -back, lw, -Math.PI / 2, 0), arc(c, -back, lw, Math.PI, Math.PI * 1.5)];
  if (door?.screen) for (const s of [-1, 1]) {   // 문틀 곁 경첩 → 바깥 짝 끝(앞으로) → 안쪽 짝 끝(다시 벽 줄)
    const x0 = s * c, x1 = s * (c - p * Math.cos(FOLD)), x2 = s * (c - 2 * p * Math.cos(FOLD)), y1 = front + p * Math.sin(FOLD);
    out.push(line(x0, front, x1, y1), line(x1, y1, x2, front));
  }
  return out;
}

// 라이브러리 타일 그림: 앞에서 본 문틀 · 아이보리 두 짝과 레버 · 방충망 제품은 그 앞에 다이아몬드 망 네 짝.
const NET = '<pattern id="sdn" width="110" height="140" patternUnits="userSpaceOnUse"><rect width="110" height="140" fill="#c9cdcf"/><path d="M0 70 L55 0 L110 70 L55 140 Z" fill="none" stroke="#ffffff" stroke-width="16"/></pattern>';
export function steelDoorThumb(productId, box = 96) {
  const w = 1800, h = 2100, hw = w / 2, { FRAME } = STEEL, { c, lw, p } = steelLayout(w), k = (box * 0.9) / Math.max(w, h), net = productId === STEEL_NET_ID;
  const r = (x, y0, y1, width, fill) => `<rect x="${x}" y="${-y1}" width="${width}" height="${y1 - y0}" fill="${fill}"/>`;
  const top = h - FRAME, lever = x => r(x, 990, 1010, 120, '#9aa0a6');
  const leaves = r(-c, 10, top, lw, '#e7e2d1') + r(c - lw, 10, top, lw, '#e7e2d1') + lever(-150) + lever(30);
  const panes = net ? [0, 1, 2, 3].map(i => r(-c + i * p + 30, 40, top - 70, p - 60, 'url(#sdn)') + r(-c + i * p, 1010, 1060, p, '#f3f4f2')).join('') + r(-c, top - 40, top, 2 * c, '#f3f4f2') : '';
  return `<svg class="tile-svg" width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" aria-hidden="true">${net ? `<defs>${NET}</defs>` : ''}<g transform="translate(${box / 2} ${box / 2 + (h / 2) * k}) scale(${k})" stroke="#3a4351" stroke-width="${1.2 / k}" stroke-linejoin="round">`
    + r(-hw, 0, h, FRAME, '#eeefeb') + r(hw - FRAME, 0, h, FRAME, '#eeefeb') + r(-hw, top, h, w, '#eeefeb') + leaves + panes + '</g></svg>';
}
