// 벽걸이 도구 막대(2026-12-02 · 사용자 "회전하는게 너무 불편하고 어려워 · 버벅거리는 경우도 너무 많음 · 다른 업체도 이런 식으로 만들었나?").
// 고리를 끄는 방식(3D 개발 도구식)을 버리고, 아키스케치처럼 기구를 고르면 바로 옆에 뜨는 도구 막대로 돌린다 — 누를 때마다 15°(Shift 5°)
// · 높이 50 mm(Shift 10). 끌지 않으니 누를 때 한 번만 다시 그린다(끄는 동안의 버벅임이 없다). 사용자 "이대로 바꿔라"(그림 벽걸이-도구막대-안.png).
// 방향은 기구 정면을 보는 사람 기준이다: ◀ = 정면이 왼쪽으로(swing +) · ▼ 아래로 = 앞이 바닥 쪽(tilt +) · ↺ 왼쪽 = 반시계(roll +).
// 자리는 매 프레임 기구 3D 가운데를 화면에 투영해 그 오른쪽에 둔다(한 점 투영 — 다시 그리지 않는다). DOM이라 캔버스 클릭과 섞이지 않는다.
import { activeFloor } from '../state/schema.js';
import { canSwing, swingOf, tiltOf, rollOf, wallPose } from '../geom/wallSwing.js';
import { stepWallItem, resetWallAngles } from '../state/wallSwingOps.js';
import { fmtLen } from '../util/units.js';

const STEP = 15, FINE = 5, LIFT = 50, LIFT_FINE = 10, GAP = 36;
const ROWS = [
  ['좌우', [['◀ 15°', 'swing', 1, '정면을 왼쪽으로 15° (Shift 5°)'], ['15° ▶', 'swing', -1, '정면을 오른쪽으로 15° (Shift 5°)']]],
  ['숙이기', [['▲ 위로', 'tilt', -1, '앞을 위로 15° (Shift 5°)'], ['▼ 아래로', 'tilt', 1, '앞을 바닥 쪽으로 15° (Shift 5°)']]],
  ['눕히기', [['↺ 왼쪽', 'roll', 1, '반시계로 15° (Shift 5°)'], ['↻ 오른쪽', 'roll', -1, '시계 방향으로 15° (Shift 5°)']]],
  ['높이', [['▲ 50', 'z', 1, '50 mm 올리기 (Shift 10 mm)'], ['▼ 50', 'z', -1, '50 mm 내리기 (Shift 10 mm)']]],
];
const BTN = 'min-width:64px;padding:4px 8px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;font:600 13px system-ui,sans-serif;cursor:pointer;';

export function createWallToolbar({ renderer, getCamera, store, canShow = () => true }) {
  let el = null, id = null, raf = 0, vals = null;
  const current = () => (id ? activeFloor(store.get()).items.find(x => x.id === id) ?? null : null);
  function build() {
    el = document.createElement('div');
    el.className = 'wall-toolbar';
    el.hidden = true;
    el.style.cssText = 'position:fixed;z-index:55;background:#fff;border:1px solid #9ca3af;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.22);padding:8px 10px;font:13px system-ui,sans-serif;color:#111827;user-select:none;';
    el.innerHTML = '<div style="color:#6b7280;margin-bottom:6px">누를 때마다 15° · Shift 5°</div>'
      + ROWS.map(([label, bs]) => `<div style="display:flex;align-items:center;gap:6px;margin:4px 0"><span style="width:44px;font-weight:600;color:#374151">${label}</span>${bs.map(([t, k, s, tip]) => `<button type="button" data-k="${k}" data-s="${s}" title="${tip}" style="${BTN}">${t}</button>`).join('')}</div>`).join('')
      + `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><button type="button" data-k="reset" title="좌우·숙이기·눕히기를 모두 0(벽과 나란히)" style="${BTN}">각도 0으로</button><span data-vals style="color:#374151;line-height:1.4"></span></div>`;
    vals = el.querySelector('[data-vals]');
    el.addEventListener('click', ev => {
      const b = ev.target.closest?.('button[data-k]');
      if (!b || !id) return;
      const k = b.dataset.k, s = Number(b.dataset.s);
      if (k === 'reset') resetWallAngles(store, id);
      else stepWallItem(store, id, { [k]: s * (k === 'z' ? (ev.shiftKey ? LIFT_FINE : LIFT) : (ev.shiftKey ? FINE : STEP)) });
      sync();
    });
    el.addEventListener('pointerdown', ev => ev.stopPropagation());   // 막대 위 클릭이 선택 해제·궤도 조작으로 새지 않게
    document.body.appendChild(el);
  }
  // 값 글자와 자리를 맞춘다. 기구가 없어졌거나 보일 조건이 아니면 숨긴다.
  function sync() {
    const it = current();
    if (!el) return;
    if (!it || !canSwing(it) || !canShow(it)) { el.hidden = true; return; }
    el.hidden = false;
    const units = store.get().units ?? 'mm';
    vals.innerHTML = `좌우 ${swingOf(it)}° · 숙임 ${tiltOf(it)}° · 눕힘 ${rollOf(it)}°<br>바닥에서 ${fmtLen(it.z, units, { unit: true })}`;
    const cam = getCamera(), ps = wallPose(it), rc = renderer.domElement.getBoundingClientRect();
    if (!cam || !rc.width) return;
    const v = new cam.position.constructor(ps.pos[0] / 1000, ps.h / 1000, ps.pos[1] / 1000).project(cam);
    el.style.visibility = v.z > 1 ? 'hidden' : 'visible';   // 카메라 뒤
    const sx = rc.left + ((v.x + 1) / 2) * rc.width, sy = rc.top + ((1 - v.y) / 2) * rc.height, w = el.offsetWidth || 0, h = el.offsetHeight || 0;
    let x = sx + GAP;
    if (x + w > rc.left + rc.width - 8) x = sx - GAP - w;   // 오른쪽에 자리가 없으면 왼쪽에
    x = Math.max(rc.left + 8, Math.min(x, rc.left + rc.width - w - 8));
    const y = Math.max(rc.top + 8, Math.min(sy - h / 2, rc.top + rc.height - h - 8));
    el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`;
  }
  const loop = () => { raf = 0; if (!id) return; sync(); raf = globalThis.requestAnimationFrame?.(loop) ?? 0; };
  return {
    el: () => el,
    sync,
    show(item) {
      if (!el) build();
      const again = id === item.id;
      id = item.id;
      sync();
      if (!again || !raf) { if (raf) globalThis.cancelAnimationFrame?.(raf); raf = globalThis.requestAnimationFrame?.(loop) ?? 0; }
    },
    hide() { id = null; if (raf) globalThis.cancelAnimationFrame?.(raf); raf = 0; if (el) el.hidden = true; },
    destroy() { this.hide(); el?.remove(); el = null; },
  };
}
