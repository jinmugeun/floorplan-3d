// 끄는 동안 숫자(2026-12-02 · 하우즈·아키스케치처럼): 3D에서 벽걸이를 끄는 동안 커서 옆에 '바닥에서 1200 mm' · '벽에서 30°'.
// 드래그 중에는 store에 쓰지 않으므로(§15.2) 속성 칸은 놓는 순간에야 바뀐다 — 그 사이를 이 글자가 메운다. 클릭은 가로채지 않는다.
import { fmtLen } from '../util/units.js';

export function readoutText({ z = null, swing = null, tilt = 0, roll = 0 } = {}, { units = 'mm' } = {}) {
  const out = [];
  if (z !== null && z !== undefined) out.push(`바닥에서 ${fmtLen(z, units, { unit: true })}`);
  if (swing !== null && swing !== undefined) out.push(`벽에서 ${swing}°`);
  if (tilt) out.push(`숙임 ${tilt}°`);   // 숙이기·눕히기(2026-12-02)는 0이 아닐 때만
  if (roll) out.push(`눕힘 ${roll}°`);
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
        Object.assign(el.style, { position: 'fixed', pointerEvents: 'none', zIndex: '60', padding: '2px 7px', borderRadius: '4px', background: 'rgba(17,24,39,0.86)', color: '#fff', font: '12px/1.5 system-ui, sans-serif', whiteSpace: 'nowrap' });
        document.body.appendChild(el);
      }
      el.textContent = text; el.style.left = `${Math.round(x) + 14}px`; el.style.top = `${Math.round(y) + 14}px`; el.hidden = !text;
    },
    hide() { if (el) el.hidden = true; },
    destroy() { el?.remove(); el = null; },
  };
}
