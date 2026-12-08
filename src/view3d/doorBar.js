// 3D에서 고른 자동 슬라이딩도어 아래의 줄(2026-12-03): 다른 기구의 이동·돌리기·크기 줄(itemToolbar.js)과 같은 생김새 · 같은 자리 규칙이다.
// 첫 줄 = 여닫기와 열리는 방향(가장 자주 누르는 것), 둘째 줄 = 벽 반대쪽 · 문짝 방식 · 유리 · 글자. 옮기기는 문을 잡고 벽을 따라 민다(bodyDrag.js).
// 철문(2026-12-08): 첫 줄 = "철문" 여닫기, 둘째 줄(data-row steel) = 방충망 없음 · 닫힘 · 열림 · 여는 쪽 바꾸기. 자동문 둘째 줄(data-row auto)은 숨는다.
import * as THREE from 'three';
import { activeFloor } from '../state/schema.js';
import { setDoor, setDoorWay, flipDoorFace } from '../state/doorOps.js';
import { attachToNearestWall } from '../state/floorOps.js';
import { isAutoDoor, isDoubleDoor, isModelDoor, opensRight, doorBox, doorFaces, DOOR } from '../geom/autoDoor.js';
import { isSteelDoor } from '../geom/steelDoor.js';
import { OPEN_STEPS, WAY_LABELS, GLASS_LABELS, NET_STEPS, netOn, netPatch } from '../ui/doorRows.js';
import { wallGaps, itemAABB, wallAxis } from '../geom/items.js';
import { infoText } from './dragReadout.js';

const GAP = 14, BLUE = '#1f5fd0';
const ROW = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px;';
const BTN = 'height:28px;padding:0 9px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;font:600 13px system-ui,sans-serif;color:#111827;cursor:pointer;white-space:nowrap;';
const BIG = 'height:34px;min-width:64px;font-weight:700;font-size:14px;border-radius:8px;';
const btn = (k, v, label, tip, extra = '') => `<button type="button" data-k="${k}" data-v="${v}" title="${tip}" style="${BTN}${extra}">${label}</button>`;
const pick = (k, labels, tip) => `<select data-in="${k}" title="${tip}" aria-label="${tip}" style="${BTN}padding:0 4px">${Object.entries(labels).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
const gap = '<span data-one style="width:8px"></span>';
const ONE_ONLY = '[data-k="way"],[data-k="face"],[data-in="way"],[data-one]';   // 외짝 자동문에만 있는 칸
const TAG = t => `<span data-steel style="font-weight:700;color:#374151;margin-right:2px">${t}</span>`;
const SEP = `margin-top:6px;padding-top:6px;border-top:1px solid #e5e7eb`;
// 벽에서 떨어진 문(2D에서 벽 밖으로 끌어 놓았을 때)만 맨 위에 보이는 줄 — 무엇이 잘못됐고 한 번에 고치는 단추.
const LOOSE = `<div data-row="loose" style="${ROW}margin-bottom:6px;padding:5px 8px;border-radius:8px;background:#fef3c7;color:#92400e;font-weight:600">⚠ 벽에 붙어 있지 않은 문입니다${btn('seat', 1, '가까운 벽에 붙이기', '가장 가까운 벽에 문을 다시 붙입니다', `${BIG}background:${BLUE};color:#fff;border-color:${BLUE}`)}</div>`;
const HTML = LOOSE + `<div style="${ROW}">${TAG('철문')}${OPEN_STEPS.map(([v, l]) => btn('open', v, l, `문을 ${l} 상태로`, BIG)).join('')}${gap}${btn('way', 'left', '◀ 왼쪽으로', '문 앞에서 볼 때 왼쪽으로 열리게', BIG)}${btn('way', 'right', '오른쪽으로 ▶', '문 앞에서 볼 때 오른쪽으로 열리게', BIG)}</div>`
  + `<div data-row="steel" style="${ROW}${SEP}">${TAG('방충망')}${NET_STEPS.map(([v, l]) => btn('net', v, l, `방충망문 ${l}`, BIG)).join('')}<span style="width:8px"></span>${btn('flip', 1, '여는 쪽 바꾸기', '철문이 열리는 쪽과 방충망 쪽을 서로 바꿉니다', BIG)}</div>`
  + `<div data-row="auto" style="${ROW}${SEP}">${btn('face', 1, '벽 반대쪽으로', '기계함과 단추를 벽 반대편으로 옮깁니다')}${pick('way', WAY_LABELS, '문짝이 열리는 방식')}${pick('glass', GLASS_LABELS, '유리 무늬')}`
  + `<input data-in="text" type="text" maxlength="${DOOR.TEXT_MAX}" placeholder="유리 글자" title="유리에 붙일 글자 — 쓰고 Enter" aria-label="유리 글자" style="width:104px;height:28px;box-sizing:border-box;padding:0 6px;border:1px solid #d1d5db;border-radius:6px;font:600 13px system-ui,sans-serif"></div>`;

// 문을 미는 동안 커서 옆 글자: 옮긴 거리 · 개구부 양 끝에서 벽까지(화면 왼쪽 · 오른쪽 차례 · 축에 평행한 벽에서만 — handles의 gapsOf와 같은 셈).
export function doorDragText({ base, patch, wall, walls, camera, units = 'mm' }) {
  const it = { ...base, ...patch }, { dir } = wallAxis(wall), g = wallGaps(itemAABB(it), walls), k = Math.abs(dir[0]) > 0.999 ? ['left', 'right', 1, 0] : Math.abs(dir[1]) > 0.999 ? ['up', 'down', 0, 1] : null;
  const sx = d => new THREE.Vector3(it.pos[0] / 1000 + d * k[2], 1, it.pos[1] / 1000 + d * k[3]).project(camera).x;
  return infoText({ move: 'x' }, base, patch, { units, gaps: !k ? null : sx(0.1) >= sx(0) ? [g[k[0]], g[k[1]]] : [g[k[1]], g[k[0]]] });
}

export function createDoorBar({ renderer, getCamera, store, canShow = () => true }) {
  let el = null, id = null, raf = 0, busy = false;
  const floor = () => activeFloor(store.get());
  const current = () => { const it = id ? floor().items.find(x => x.id === id) : null; return isModelDoor(it) ? it : null; };
  function click(ev) {
    const b = ev.target.closest?.('button[data-k]'), it = current();
    if (!b || !it) return;
    const { k, v } = b.dataset;
    if (k === 'open') setDoor(store, it.id, { open: Number(v) });
    else if (k === 'net') setDoor(store, it.id, netPatch(v));
    else if (k === 'way') setDoorWay(store, it.id, v === 'right');
    else if (k === 'seat') attachToNearestWall(store, it.id);
    else flipDoorFace(store, it.id);
    sync();
  }
  function build() {
    el = document.createElement('div');
    el.className = 'door-toolbar'; el.hidden = true;
    el.style.cssText = 'position:fixed;z-index:40;box-sizing:border-box;background:#fff;border:1px solid #9ca3af;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.22);padding:7px 8px;font:13px system-ui,sans-serif;color:#111827;user-select:none;';
    el.innerHTML = HTML;
    el.addEventListener('click', click);
    el.addEventListener('pointerdown', ev => ev.stopPropagation());   // 줄 위 클릭이 선택 해제·궤도 조작으로 새지 않게
    for (const inp of el.querySelectorAll('[data-in]')) {
      inp.addEventListener('change', () => { const it = current(); if (it) setDoor(store, it.id, { [inp.dataset.in]: inp.value.trim() }); sync(); });
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') inp.blur();
        else if (ev.key === 'Escape') { const it = current(); if (it) inp.value = it.door[inp.dataset.in]; inp.blur(); }
        ev.stopPropagation();   // 칸 안의 키는 앱 단축키가 아니다
      });
    }
    document.body.appendChild(el);
  }
  function sync() {
    const it = current();
    if (!el) return;
    if (!it || !canShow(it)) { el.hidden = true; return; }
    el.hidden = false;
    const steel = isSteelDoor(it), on = { open: String(it.door.open), way: opensRight(it) ? 'right' : 'left', net: steel ? netOn(it.door) : '' };
    const shows = (sel, v) => { for (const e of el.querySelectorAll(sel)) if (e.style.display !== v) e.style.display = v; };
    el.querySelector('[data-row="loose"]').style.display = it.wallId ? 'none' : 'flex';
    shows(ONE_ONLY, isAutoDoor(it) && !isDoubleDoor(it) ? '' : 'none');   // 양개(2026-12-07)는 가운데에서 갈라진다 · 철문은 두 짝이 뒤로 연다 — 방향 · 벽 반대쪽 · 문짝 방식을 숨긴다
    shows('[data-row="auto"]', steel ? 'none' : 'flex'); shows('[data-row="steel"]', steel ? 'flex' : 'none'); shows('[data-steel]', steel ? '' : 'none');
    for (const b of el.querySelectorAll('button[data-k]')) {
      if (b.dataset.k === 'seat' || b.dataset.k === 'flip') continue;
      const hit = on[b.dataset.k] === b.dataset.v;
      if (b.getAttribute('aria-pressed') === String(hit)) continue;
      b.setAttribute('aria-pressed', String(hit));
      Object.assign(b.style, { background: hit ? BLUE : '#f9fafb', color: hit ? '#fff' : '#111827', borderColor: hit ? BLUE : '#d1d5db' });
    }
    for (const inp of el.querySelectorAll('[data-in]')) if (document.activeElement !== inp && inp.dataset.in in it.door && inp.value !== it.door[inp.dataset.in]) inp.value = it.door[inp.dataset.in];   // 철문에는 유리 · 글자가 없다
    place(it);
  }
  // 문틀 상자의 화면 범위 아래 가운데(자리가 없으면 위, 그것도 없으면 화면 맨 아래).
  function place(it) {
    const cam = getCamera(), rc = renderer.domElement.getBoundingClientRect();
    if (!cam || !rc.width) return;
    const b = doorBox(it, doorFaces(it, floor().walls)), r = (b.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), pts = [];
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [0, 1]) {
      const lx = x * b.size[0], ly = y * b.size[1];
      pts.push(new THREE.Vector3((b.pos[0] + lx * c - ly * s) / 1000, (b.z + z * b.size[2]) / 1000, (b.pos[1] + lx * s + ly * c) / 1000).project(cam));
    }
    const xs = pts.map(p => rc.left + ((p.x + 1) / 2) * rc.width), ys = pts.map(p => rc.top + ((1 - p.y) / 2) * rc.height);
    el.style.maxWidth = `${Math.round(rc.width) - 16}px`;
    el.style.visibility = busy || pts.some(p => p.z > 1) ? 'hidden' : 'visible';   // 끄는 동안 · 카메라 뒤
    const w = el.offsetWidth || 0, h = el.offsetHeight || 0, bottom = rc.top + rc.height - 8, top = rc.top + 8, below = Math.max(...ys) + GAP, above = Math.min(...ys) - GAP - h;
    const y = below + h <= bottom ? below : above >= top ? above : bottom - h, x = (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2;
    el.style.left = `${Math.round(Math.max(rc.left + 8, Math.min(x, rc.left + rc.width - w - 8)))}px`; el.style.top = `${Math.round(Math.max(top, y))}px`;
  }
  const loop = () => { raf = 0; if (!id) return; sync(); raf = globalThis.requestAnimationFrame?.(loop) ?? 0; };
  return {
    el: () => el,
    show(item) { if (!el) build(); id = item.id; sync(); if (!raf) raf = globalThis.requestAnimationFrame?.(loop) ?? 0; },
    setBusy(b) { busy = !!b; if (el && busy) el.style.visibility = 'hidden'; },
    hide() { id = null; if (raf) globalThis.cancelAnimationFrame?.(raf); raf = 0; if (el) el.hidden = true; },
    destroy() { this.hide(); el?.remove(); el = null; },
  };
}
