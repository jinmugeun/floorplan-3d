// 기구 아래 줄(2026-12-02 다섯째 판 — 벽걸이 아이콘 줄(wallToolbar)을 모든 기구로). 사용자: "크기를 키우고 줄이고하는 것도 아직없고 · 이동하는게 불편함 ·
// 높이를 조정할려고 하는데 각도 조절하는게 클릭되는 경우가 너무 빈번함 · 좌우이동하는것도 없음".
//  - 첫 줄: 큰 단추 셋 **이동 · 돌리기 · 크기**. 고른 일의 손잡이만 화면에 나온다(handles/index.js). 기구를 새로 고르면 이동이다.
//  - 둘째 줄: 그 일을 눌러서 하는 단추와 숫자 칸. 이름 옆 색점은 손잡이 색과 같다.
// 줄의 폭과 자리는 일을 바꿔도 그대로다(단추가 커서 밑에서 달아나지 않게): 세 일의 손잡이 점을 모두 피한 자리에 둔다.
// 대화 상자·팝오버(z 50~)보다 아래다. 자리는 매 프레임 화면에 투영해 손잡이 아래에 둔다(아래에 자리가 없으면 위). DOM이라 캔버스 클릭과 섞이지 않는다.
import { activeFloor } from '../state/schema.js';
import { updateItem, resizeItem } from '../state/floorOps.js';
import { normDeg } from '../geom/items.js';
import { canSwing, swingOf, tiltOf, rollOf, clampTilt, clampRoll } from '../geom/wallSwing.js';
import { resetWallAngles, swingItem } from '../state/wallSwingOps.js';
import { productById } from '../products/catalog.js';
import { fmtLen, parseLen } from '../util/units.js';
import { LIFT_MAX_MM } from './wallDrag.js';
import { sizeWith } from './handles/resize.js';
import { HANDLE_COLORS as C } from './handles/frame.js';
import { RING_COLORS as R } from './handles/rings.js';

export const BAR_ROT = 45, BAR_ROT_FINE = 15, BAR_STEP = 50, BAR_STEP_FINE = 10, BAR_WIDTH = 548;
const GAP = 22;
const TABS = [['move', '✥ 이동', '화살표를 끌어 좌우·높이를, 기구를 끌어 자유롭게 옮깁니다'], ['turn', '⟳ 돌리기', '고리를 끌어 돌립니다(5° · Shift 15° · Ctrl 1°)'], ['size', '⤢ 크기', '작은 상자를 끌어 너비·깊이·높이를, 주황 상자를 끌어 전체를 키우거나 줄입니다']];
const BTN = 'height:28px;padding:0 8px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;font:600 13px system-ui,sans-serif;color:#111827;cursor:pointer;white-space:nowrap;';
const btn = (label, k, s, tip, extra = '') => `<button type="button" data-k="${k}"${s ? ` data-s="${s}"` : ''} title="${tip}" aria-label="${tip}" style="${BTN}${extra}">${label}</button>`;
const name = (label, color) => `<span style="font-weight:600;color:#374151;white-space:nowrap"><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:4px"></i>${label}</span>`;
const input = (k, w, tip) => `<input data-in="${k}" type="text" inputmode="decimal" title="${tip} — 숫자를 넣고 Enter" aria-label="${tip}" style="width:${w}px;height:28px;box-sizing:border-box;padding:0 5px;border:1px solid #d1d5db;border-radius:6px;font:600 13px system-ui,sans-serif;text-align:right">`;
const ROW = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px;';
const gap = '<span style="width:6px"></span>';
const wallOnly = html => `<span data-wall="1" style="${ROW}">${html}</span>`, floorOnly = html => `<span data-wall="0" style="${ROW}">${html}</span>`;
const way = (label, k, s, to) => btn(label, k, s, `화면에서 보이는 ${to}으로 ${BAR_STEP} mm (Shift ${BAR_STEP_FINE})`);

const HTML = `<div data-row="tabs" style="${ROW}gap:4px">${TABS.map(([k, label, tip]) => `<button type="button" data-tab="${k}" title="${tip}" style="height:34px;min-width:104px;padding:0 14px;border-radius:8px;border:1px solid #d1d5db;font:700 14px system-ui,sans-serif;cursor:pointer;white-space:nowrap">${label}</button>`).join('')}</div>`
  + `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #e5e7eb;min-height:28px">`
  + `<div data-row="move" style="${ROW}">${wallOnly(name('좌우', C.x) + way('◀', 'h', -1, '왼쪽') + way('▶', 'h', 1, '오른쪽') + gap)}`
  + `${floorOnly(name('자리', '#6b7280') + way('◀', 'h', -1, '왼쪽') + way('▲', 'v', 1, '뒤쪽(위)') + way('▼', 'v', -1, '앞쪽(아래)') + way('▶', 'h', 1, '오른쪽') + gap)}`
  + `${name('높이', C.y)}${btn('▼', 'z', -1, `${BAR_STEP} mm 내리기 (Shift ${BAR_STEP_FINE})`)}${input('z', 62, '바닥에서 높이')}${btn('▲', 'z', 1, `${BAR_STEP} mm 올리기 (Shift ${BAR_STEP_FINE})`)}${gap}`
  + `${btn('벽 앞에서 보기', 'front', 0, '벽을 똑바로 마주 보는 자리로 카메라를 옮깁니다(높이·좌우 자리 맞추기)')}</div>`
  + `<div data-row="turn" style="${ROW}">${name('좌우', R.swing)}${btn(`↺ ${BAR_ROT}°`, 'turn', -1, `위에서 보아 반시계로 ${BAR_ROT}° (Shift ${BAR_ROT_FINE}°)`)}${input('turn', 44, '좌우 각도')}${btn(`↻ ${BAR_ROT}°`, 'turn', 1, `위에서 보아 시계 방향으로 ${BAR_ROT}° (Shift ${BAR_ROT_FINE}°)`)}`
  + `${wallOnly(gap + name('숙이기', R.tilt) + input('tilt', 44, '앞으로 숙인 각도') + name('눕히기', R.roll) + input('roll', 44, '옆으로 눕힌 각도'))}${btn('각도 0', 'reset', 0, '각도를 모두 0으로')}</div>`
  + `<div data-row="size" style="${ROW}">${name('너비', C.x)}${input('w', 56, '너비')}${name('깊이', C.z)}${input('d', 56, '깊이')}${name('높이', C.y)}${input('h', 56, '높이')}`
  + `<label title="하나를 바꾸면 나머지도 같은 비율로" style="display:flex;align-items:center;gap:3px;white-space:nowrap;cursor:pointer"><input type="checkbox" data-keep>비율 유지</label>${btn('처음 크기', 'orig', 0, '제품의 원래 크기로')}</div></div>`;

export function createItemToolbar({ renderer, getCamera, store, handles, canShow = () => true, canFront = () => true, onFront = () => {}, getKeep = () => false, setKeep = () => {} }) {
  let el = null, id = null, raf = 0, busy = false, parts = null;
  const floor = () => activeFloor(store.get()), units = () => store.get().units ?? 'mm';
  const current = () => (id ? floor().items.find(x => x.id === id) ?? null : null);
  const lift = (it, z) => { const v = Math.max(Math.min(0, it.z), Math.min(LIFT_MAX_MM, Math.round(z))); if (v !== it.z) updateItem(store, it.id, { z: v }); };
  const turnTo = (it, v) => { if (canSwing(it)) swingItem(store, it.id, v); else if (normDeg(v) !== normDeg(it.rot)) updateItem(store, it.id, { rot: normDeg(v) }); };
  const resize = (it, size) => { if (size.some((s, i) => s !== it.size[i])) resizeItem(store, it.id, size); };
  const original = it => productById(it.productId)?.size ?? null;
  // 숫자 칸: 칸 이름 → [지금 값(글자), 넣기]
  const FIELDS = {
    z: { get: it => fmtLen(it.z, units()), len: true, set: lift },
    turn: { get: it => String(canSwing(it) ? swingOf(it) : Math.round(normDeg(it.rot))), set: turnTo },
    tilt: { get: it => String(tiltOf(it)), set: (it, v) => { if (clampTilt(v) !== tiltOf(it)) updateItem(store, it.id, { tilt: clampTilt(v) }); } },
    roll: { get: it => String(rollOf(it)), set: (it, v) => { if (clampRoll(v) !== rollOf(it)) updateItem(store, it.id, { roll: clampRoll(v) }); } },
    ...Object.fromEntries([['w', 0], ['d', 1], ['h', 2]].map(([k, i]) => [k, { get: it => fmtLen(it.size[i], units()), len: true, set: (it, v) => resize(it, sizeWith(it, k, v, { keep: getKeep(), snap: 0 })) }])),
  };
  function commit(inp) {
    const it = current(), f = FIELDS[inp.dataset.in], raw = inp.value.trim();
    if (!it || raw === f.get(it)) return;   // 고치지 않은 칸은 쓰지 않는다(ft·in 표기는 왕복하지 않는다)
    const v = f.len ? parseLen(raw, units()) : Number(raw);
    if (raw !== '' && v !== null && Number.isFinite(v)) f.set(it, v);
  }
  function click(ev) {
    const tab = ev.target.closest?.('button[data-tab]'), b = ev.target.closest?.('button[data-k]'), it = current();
    if (!it) return;
    if (tab) handles.setMode(tab.dataset.tab);
    else if (b) {
      const k = b.dataset.k, s = Number(b.dataset.s), step = ev.shiftKey ? BAR_STEP_FINE : BAR_STEP;
      if (k === 'h' || k === 'v') handles.nudge(k, s, step);
      else if (k === 'z') lift(it, it.z + s * step);
      else if (k === 'front') onFront(it);
      else if (k === 'turn') turnTo(it, (canSwing(it) ? swingOf(it) : it.rot) + s * (ev.shiftKey ? BAR_ROT_FINE : BAR_ROT));
      else if (k === 'reset') { if (canSwing(it)) resetWallAngles(store, id); else turnTo(it, 0); }
      else if (k === 'orig') { const o = original(it); if (o) resize(it, [...o]); }
    }
    sync();
  }
  function build() {
    el = document.createElement('div');
    el.className = 'item-toolbar'; el.hidden = true;
    el.style.cssText = `position:fixed;z-index:40;width:${BAR_WIDTH}px;box-sizing:border-box;background:#fff;border:1px solid #9ca3af;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.22);padding:7px 8px;font:13px system-ui,sans-serif;color:#111827;user-select:none;`;
    el.innerHTML = HTML;
    const all = s => [...el.querySelectorAll(s)];
    parts = { tabs: all('[data-tab]'), rows: ['move', 'turn', 'size'].map(m => [m, el.querySelector(`[data-row="${m}"]`)]), inputs: all('[data-in]'), wall: all('[data-wall]'), front: el.querySelector('[data-k="front"]'), orig: el.querySelector('[data-k="orig"]'), keep: el.querySelector('[data-keep]') };
    el.addEventListener('click', click);
    parts.keep.addEventListener('change', () => setKeep(parts.keep.checked));
    for (const inp of parts.inputs) {   // Enter(또는 칸을 떠날 때) 넣고, Esc는 되돌린다. 빈칸·숫자 아님은 넣지 않는다.
      inp.addEventListener('change', () => { commit(inp); sync(inp); });
      inp.addEventListener('focus', () => inp.select());
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') inp.blur();
        else if (ev.key === 'Escape') { sync(inp); inp.blur(); }
        ev.stopPropagation();   // 칸 안의 키는 앱 단축키가 아니다
      });
    }
    el.addEventListener('pointerdown', ev => ev.stopPropagation());   // 줄 위 클릭이 선택 해제·궤도 조작으로 새지 않게
    document.body.appendChild(el);
  }
  // 값과 자리를 맞춘다. 기구가 없어졌거나 보일 조건이 아니면 숨긴다. 쓰는 중인 숫자 칸은 건드리지 않는다(force = 그 칸도 되돌리기).
  function sync(force = null) {
    const it = current();
    if (!el) return;
    if (!it || !canShow(it)) { el.hidden = true; return; }
    el.hidden = false;
    const mode = handles.mode(), wall = canSwing(it);
    for (const t of parts.tabs) {
      const on = t.dataset.tab === mode;
      if (t.getAttribute('aria-pressed') === String(on)) continue;
      t.setAttribute('aria-pressed', String(on));
      Object.assign(t.style, { background: on ? '#1f5fd0' : '#f9fafb', color: on ? '#fff' : '#111827', borderColor: on ? '#1f5fd0' : '#d1d5db' });
    }
    for (const [m, row] of parts.rows) row.style.display = m === mode ? 'flex' : 'none';
    for (const w of parts.wall) w.style.display = (w.dataset.wall === '1') === wall ? 'flex' : 'none';
    parts.front.style.display = wall && canFront() ? '' : 'none';
    parts.orig.style.display = original(it) ? '' : 'none';
    parts.keep.checked = getKeep();
    for (const inp of parts.inputs) { const v = FIELDS[inp.dataset.in].get(it); if (inp.value !== v && (force === inp || document.activeElement !== inp)) inp.value = v; }
    place(it);
  }
  function place(it) {
    const cam = getCamera(), rc = renderer.domElement.getBoundingClientRect(), pts = handles.points();
    if (!cam || !rc.width || !pts.length) return;
    el.style.maxWidth = `${Math.round(rc.width) - 16}px`;   // 좁은 화면에서는 둘째 줄이 접힌다
    const scr = p => { const v = p.clone().project(cam); return { x: rc.left + ((v.x + 1) / 2) * rc.width, y: rc.top + ((1 - v.y) / 2) * rc.height, back: v.z > 1 }; };
    const c = scr(handles.object().position), ys = pts.map(p => scr(p).y), w = el.offsetWidth || 0, h = el.offsetHeight || 0, bottom = rc.top + rc.height - 8, top = rc.top + 8;
    el.style.visibility = busy || c.back ? 'hidden' : 'visible';   // 끄는 동안 · 카메라 뒤
    const below = Math.max(...ys) + GAP, above = Math.min(...ys) - GAP - h;
    const y = below + h <= bottom ? below : above >= top ? above : bottom - h;   // 위에도 자리가 없으면 화면 맨 아래
    const x = Math.max(rc.left + 8, Math.min(c.x - w / 2, rc.left + rc.width - w - 8));
    el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(Math.max(top, y))}px`;
  }
  const loop = () => { raf = 0; if (!id) return; sync(); raf = globalThis.requestAnimationFrame?.(loop) ?? 0; };
  return {
    el: () => el,
    sync: () => sync(),
    show(item) {
      if (!el) build();
      const again = id === item.id;
      if (!again) setKeep(false);   // 비율 유지는 기구마다 새로 켠다(속성 패널과 같다)
      id = item.id;
      sync();
      if (!again || !raf) { if (raf) globalThis.cancelAnimationFrame?.(raf); raf = globalThis.requestAnimationFrame?.(loop) ?? 0; }
    },
    // 끄는 동안 숨긴다(기구와 손잡이를 가리지 않게).
    setBusy(b) { busy = !!b; if (el && busy) el.style.visibility = 'hidden'; },
    hide() { id = null; if (raf) globalThis.cancelAnimationFrame?.(raf); raf = 0; if (el) el.hidden = true; },
    destroy() { this.hide(); el?.remove(); el = null; },
  };
}
