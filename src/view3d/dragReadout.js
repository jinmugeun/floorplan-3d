// 끄는 동안 숫자(2026-12-02 · 하우즈·아키스케치처럼): 커서 옆에 '바닥에서 1250 mm (+250)' · '너비 450 mm (+70)' · '벽에서 30°'.
// 드래그 중에는 store에 쓰지 않으므로(§15.2) 속성 칸은 놓는 순간에야 바뀐다 — 그 사이를 이 글자가 메운다. 클릭은 가로채지 않는다.
import { fmtLen } from '../util/units.js';

const TURN = { swing: '벽에서', rot: '회전', tilt: '숙임', roll: '눕힘' };
const SIZE = { w: ['너비', 0], d: ['깊이', 1], h: ['높이', 2] };
const signed = (v, units) => (v < 0 ? '−' : '+') + fmtLen(Math.abs(v), units);

// info = 무엇을 끄는가(handles/*.js의 update) · base = 시작 아이템 · patch = 지금 미리보기 · gaps = [화면 왼쪽 벽까지, 오른쪽 벽까지](mm 또는 null)
export function infoText(info, base, patch, { units = 'mm', gaps = null } = {}) {
  const len = v => fmtLen(v, units, { unit: true });
  if (info.turn) return `${TURN[info.turn]} ${info.value}°`;
  if (info.size) {
    const S = patch.size, same = [0, 1, 2].filter(i => S[i] !== base.size[i]).length < 2, t = SIZE[info.size];
    if (t && same) return `${t[0]} ${len(S[t[1]])} (${signed(S[t[1]] - base.size[t[1]], units)})`;
    return `너비 ${fmtLen(S[0], units)} × 깊이 ${fmtLen(S[1], units)} × 높이 ${len(S[2])} (${Math.round((Math.max(...S) / Math.max(...base.size)) * 100)}%)`;
  }
  const out = [], z = patch.z ?? base.z;
  if (info.move === 'y' || info.move === 'wall') out.push(`바닥에서 ${len(z)}${z === base.z ? '' : ` (${signed(z - base.z, units)})`}`);
  if (info.move === 'x' || info.move === 'z') { const p = patch.pos ?? base.pos, d = Math.hypot(p[0] - base.pos[0], p[1] - base.pos[1]); out.push(`${len(d)} 옮김`); }
  if (info.move === 'floor') { const p = patch.pos ?? base.pos; out.push(`도면 가로 ${signed(p[0] - base.pos[0], units)} · 세로 ${signed(p[1] - base.pos[1], units)}${units === 'ftin' ? '' : ' mm'}`); }
  if (gaps && (gaps[0] !== null || gaps[1] !== null)) out.push(`벽까지 ◀ ${gaps[0] === null ? '–' : fmtLen(gaps[0], units)} · ${gaps[1] === null ? '–' : fmtLen(gaps[1], units)} ▶`);
  return out.join(' · ');
}

export function createReadout() {
  let el = null;
  return {
    el: () => el,
    show(text, x, y) {
      if (!el) {
        el = document.createElement('div');
        el.className = 'drag-readout';
        Object.assign(el.style, { position: 'fixed', pointerEvents: 'none', zIndex: '60', padding: '3px 8px', borderRadius: '5px', background: 'rgba(17,24,39,0.88)', color: '#fff', font: '13px/1.5 system-ui, sans-serif', whiteSpace: 'nowrap' });
        document.body.appendChild(el);
      }
      el.textContent = text; el.style.left = `${Math.round(x) + 16}px`; el.style.top = `${Math.round(y) + 16}px`; el.hidden = !text;
    },
    hide() { if (el) el.hidden = true; },
    destroy() { el?.remove(); el = null; },
  };
}
