// 벽걸이 아이콘 줄(2026-12-02 둘째 판).
// 첫 판(단추 아홉 개짜리 판 · 15°씩)에 사용자가 물었다: "지금 너가 만든 기구 옆 도무 막대가 편하다고 생각해?"
// 그 뒤 다른 프로그램 방식을 조사했고, 사용자가 클립 스튜디오 오브젝트 런처를 "좋아 보이는데" 했다 → "더 서칭해서 좋은 방법을 찾아 적용".
// 업체 공통인 것만 담는다:
//  - 기구 **아래** 작은 한 줄(클립 스튜디오 런처 · 하우즈·아키스케치 도구 막대).
//  - 한 번에 크게 돌리는 단추: 45°(아키스케치·쿠홈·심즈 · 범위가 ±90이라 90°는 두 칸).
//  - 각도 숫자 칸(하우즈·아키스케치 · Enter로 넣기).
//  - 카메라 미리 정한 자리(클립 스튜디오 → '벽 앞에서 보기').
// 자주 쓰지 않는 숙이기·눕히기·높이는 '더보기' 안에 둔다(클립 스튜디오 '표시할 매니퓰레이터' — 필요한 것만 보이게).
// 끌어 돌리기는 기구 밑 파란 고리(swingRing.js)가 맡는다.
// ↺·↻는 위에서 보아 반시계·시계다(카메라가 어디 있든 같은 뜻). swing + = 시계 방향(2D 도면에서 시계).
// 자리는 매 프레임 기구 밑 · 고리 앞쪽 · 높이 화살표 아래 끝을 화면에 투영해, 그 아래에 둔다(아래에 자리가 없으면 기구 위). DOM이라 캔버스 클릭과 섞이지 않는다.
import { activeFloor } from '../state/schema.js';
import { canSwing, swingOf, tiltOf, rollOf, wallPose, SWING_MAX } from '../geom/wallSwing.js';
import { stepWallItem, resetWallAngles, swingItem } from '../state/wallSwingOps.js';
import { fmtLen } from '../util/units.js';
import { ringSpec, ringPoint } from './swingRing.js';
import { wallProxyPose } from './gizmoSwing.js';

export const BAR_ROT = 45, BAR_ROT_FINE = 15;
const STEP = 15, FINE = 5, LIFT = 50, LIFT_FINE = 10, GAP = 24;
const MORE = [
  ['숙이기', [['▲ 위로', 'tilt', -1, '앞을 위로 15° (Shift 5°)'], ['▼ 아래로', 'tilt', 1, '앞을 바닥 쪽으로 15° (Shift 5°)']]],
  ['눕히기', [['↺ 왼쪽', 'roll', 1, '정면에서 보아 반시계로 15° (Shift 5°)'], ['↻ 오른쪽', 'roll', -1, '정면에서 보아 시계 방향으로 15° (Shift 5°)']]],
  ['높이', [['▲ 50', 'z', 1, '50 mm 올리기 (Shift 10 mm)'], ['▼ 50', 'z', -1, '50 mm 내리기 (Shift 10 mm)']]],
];
const BTN = 'height:28px;padding:0 8px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;font:600 13px system-ui,sans-serif;color:#111827;cursor:pointer;white-space:nowrap;';
const btn = (label, k, s, tip) => `<button type="button" data-k="${k}"${s ? ` data-s="${s}"` : ''} title="${tip}" style="${BTN}">${label}</button>`;

export function createWallToolbar({ renderer, getCamera, store, canShow = () => true, canFront = () => true, onFront = () => {}, getRingSpec = () => null }) {
  let el = null, id = null, raf = 0, more = false, busy = false, parts = null;
  const floor = () => activeFloor(store.get());
  const current = () => (id ? floor().items.find(x => x.id === id) ?? null : null);
  function build() {
    el = document.createElement('div');
    el.className = 'wall-toolbar';
    el.hidden = true;
    el.style.cssText = 'position:fixed;z-index:55;background:#fff;border:1px solid #9ca3af;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.22);padding:5px 6px;font:13px system-ui,sans-serif;color:#111827;user-select:none;';
    el.innerHTML = '<div data-row="main" style="display:flex;align-items:center;gap:4px">'
      + btn(`↺ ${BAR_ROT}°`, 'swing', -1, `위에서 보아 반시계로 ${BAR_ROT}° (Shift ${BAR_ROT_FINE}°) — 파란 고리를 끌면 15°씩, Ctrl을 누른 채 끌면 1°씩`)
      + `<input data-in="swing" type="number" min="${-SWING_MAX}" max="${SWING_MAX}" step="1" title="벽에서 돌린 각도(°) — 숫자를 넣고 Enter" aria-label="벽에서 돌린 각도" style="width:46px;height:28px;box-sizing:border-box;padding:0 4px;border:1px solid #d1d5db;border-radius:6px;font:600 13px system-ui,sans-serif;text-align:right"><span style="margin:0 2px 0 -2px">°</span>`
      + btn(`↻ ${BAR_ROT}°`, 'swing', 1, `위에서 보아 시계 방향으로 ${BAR_ROT}° (Shift ${BAR_ROT_FINE}°) — 파란 고리를 끌면 15°씩, Ctrl을 누른 채 끌면 1°씩`)
      + '<span style="width:1px;height:20px;background:#d1d5db;margin:0 2px"></span>'
      + btn('벽 앞에서 보기', 'front', 0, '벽을 똑바로 마주 보는 자리로 카메라를 옮깁니다(높이·좌우 자리 맞추기)')
      + btn('각도 0', 'reset', 0, '좌우·숙이기·눕히기를 모두 0(벽과 나란히)')
      + btn('더보기 ▾', 'more', 0, '숙이기·눕히기·높이')
      + '</div><div data-more hidden style="margin-top:6px;padding-top:6px;border-top:1px solid #e5e7eb">'
      + MORE.map(([label, bs]) => `<div style="display:flex;align-items:center;gap:4px;margin:3px 0"><span style="width:44px;font-weight:600;color:#374151">${label}</span>${bs.map(([t, k, s, tip]) => btn(t, k, s, tip)).join('')}</div>`).join('')
      + '<div data-vals style="color:#374151;margin-top:4px;line-height:1.4"></div></div>';
    parts = { input: el.querySelector('[data-in="swing"]'), more: el.querySelector('[data-more]'), moreBtn: el.querySelector('[data-k="more"]'), front: el.querySelector('[data-k="front"]'), vals: el.querySelector('[data-vals]') };
    el.addEventListener('click', ev => {
      const b = ev.target.closest?.('button[data-k]');
      if (!b || !id) return;
      const k = b.dataset.k, s = Number(b.dataset.s);
      if (k === 'more') more = !more;
      else if (k === 'front') { const it = current(); if (it) onFront(it); }
      else if (k === 'reset') resetWallAngles(store, id);
      else if (k === 'swing') stepWallItem(store, id, { swing: s * (ev.shiftKey ? BAR_ROT_FINE : BAR_ROT) });
      else stepWallItem(store, id, { [k]: s * (k === 'z' ? (ev.shiftKey ? LIFT_FINE : LIFT) : (ev.shiftKey ? FINE : STEP)) });
      sync();
    });
    // 숫자 칸: Enter(또는 칸을 떠날 때) 넣고, Esc는 되돌린다. 빈칸·숫자 아님은 넣지 않는다.
    parts.input.addEventListener('change', () => { const v = parts.input.value.trim(); if (id && v !== '' && Number.isFinite(Number(v))) swingItem(store, id, Number(v)); sync(true); });
    parts.input.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') parts.input.blur();
      else if (ev.key === 'Escape') { sync(true); parts.input.blur(); }
      ev.stopPropagation();   // 칸 안의 키는 앱 단축키가 아니다
    });
    el.addEventListener('pointerdown', ev => ev.stopPropagation());   // 줄 위 클릭이 선택 해제·궤도 조작으로 새지 않게
    document.body.appendChild(el);
  }
  // 값과 자리를 맞춘다. 기구가 없어졌거나 보일 조건이 아니면 숨긴다. 숫자 칸은 쓰는 중이면 건드리지 않는다(force = 되돌리기).
  function sync(force = false) {
    const it = current();
    if (!el) return;
    if (!it || !canSwing(it) || !canShow(it)) { el.hidden = true; return; }
    el.hidden = false;
    if (force || document.activeElement !== parts.input) parts.input.value = String(swingOf(it));
    parts.more.hidden = !more;
    parts.moreBtn.textContent = more ? '접기 ▴' : '더보기 ▾';
    parts.moreBtn.setAttribute('aria-expanded', String(more));
    parts.front.hidden = !canFront();
    parts.vals.textContent = `숙임 ${tiltOf(it)}° · 눕힘 ${rollOf(it)}° · 바닥에서 ${fmtLen(it.z, store.get().units ?? 'mm', { unit: true })}`;
    place(it);
  }
  function place(it) {
    const cam = getCamera(), rc = renderer.domElement.getBoundingClientRect(), wall = floor().walls.find(w => w.id === it.wallId);
    if (!cam || !rc.width || !wall) return;
    const ps = wallPose(it), spec = getRingSpec() ?? ringSpec(wall, it), V = cam.position.constructor;
    const scr = (x, y, z) => { const v = new V(x / 1000, y / 1000, z / 1000).project(cam); return { x: rc.left + ((v.x + 1) / 2) * rc.width, y: rc.top + ((1 - v.y) / 2) * rc.height, back: v.z > 1 }; };
    const c = scr(ps.pos[0], ps.h, ps.pos[1]), top = scr(ps.pos[0], ps.top, ps.pos[1]);
    // 높이 화살표(TransformControls Y)의 아래 끝도 가리지 않는다: 화면 크기 배율(three TransformControlsGizmo의 factor · size 1)의 0.6/4 아래.
    const g = wallProxyPose(it).position, gp = new V(...g), f = cam.isOrthographicCamera ? (cam.top - cam.bottom) / (cam.zoom || 1) : cam.position.distanceTo(gp) * Math.min((1.9 * Math.tan((Math.PI * (cam.fov ?? 50)) / 360)) / (cam.zoom || 1), 7);
    const low = [scr(ps.pos[0], spec.y, ps.pos[1]), scr(g[0] * 1000, (g[1] - (0.6 * f) / 4) * 1000, g[2] * 1000), ...[-90, -45, 0, 45, 90].map(a => { const p = ringPoint(spec, a); return scr(p[0], spec.y, p[1]); })];
    el.style.visibility = busy || c.back ? 'hidden' : 'visible';   // 끄는 동안 · 카메라 뒤
    const w = el.offsetWidth || 0, h = el.offsetHeight || 0;
    let y = Math.max(...low.map(p => p.y)) + GAP;
    if (y + h > rc.top + rc.height - 8) y = Math.min(top.y, c.y) - GAP - h;   // 아래에 자리가 없으면 기구 위에
    y = Math.max(rc.top + 8, Math.min(y, rc.top + rc.height - h - 8));
    const x = Math.max(rc.left + 8, Math.min(c.x - w / 2, rc.left + rc.width - w - 8));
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
    // 고리를 끄는 동안 숨긴다(기구와 고리를 가리지 않게).
    setBusy(b) { busy = !!b; if (el && busy) el.style.visibility = 'hidden'; },
    hide() { id = null; if (raf) globalThis.cancelAnimationFrame?.(raf); raf = 0; if (el) el.hidden = true; },
    destroy() { this.hide(); el?.remove(); el = null; },
  };
}
