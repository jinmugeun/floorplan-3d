// 1인칭 정보 상자·조준점(2026-11-16 · 스펙 §3.3–3.4). 3D 컨테이너(#c3d) 위에 얹는 DOM과 화면 가운데 광선.
// 글자는 fpHudText.js가 만든다. 갱신은 카메라가 움직였거나 설정이 바뀐 때만, 최대 초당 10번이다(광선이 씬 전체를 훑는다).
import * as THREE from 'three';
import { roomInfoLines, aimText } from './fpHudText.js';
import { toWorldXY } from './camera.js';

export const HUD_MS = 100;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 광선이 맞힌 물체 → 조준 대상. 선(윤곽선 — Raycaster의 선 판정 폭이 1 m라 멀리서도 맞는다)·이름표·숨은 것은 건너뛴다.
// Raycaster는 visible을 보지 않으므로 부모까지 직접 본다(밑동 윤곽 wallFoot · 컷어웨이로 숨긴 벽).
// 벽에 덧칠한 면도 건너뛴다: 방 안쪽 벽면(wallFace)은 z-파이팅을 피하려 5 mm, 마감 영역(wallRegion)은 2 mm 띄워 그려
// 그것을 재면 도면보다 짧게 나온다(헤드리스 실측 995 · 2795 — build.js:166·143). 광선은 뒤의 벽 본체(실제 면)까지 간다.
export const OVERLAY_NAMES = new Set(['wallFace', 'wallRegion']);
export function hitTarget(o) {
  if (!o?.isMesh || OVERLAY_NAMES.has(o.name)) return null;
  for (let p = o; p; p = p.parent) if (!p.visible || p.name === 'labels') return null;
  for (let p = o; p; p = p.parent) {
    const u = p.userData ?? {};
    if (u.itemId) return { kind: 'item', id: u.itemId };
    if (u.ductId) return { kind: 'duct', id: u.ductId, segment: u.segment ?? 0 };
    if (u.wallId) return { kind: 'wall', id: u.wallId };
    if (p.name === 'floor') return { kind: 'floor', roomId: u.roomId };
    if (p.name === 'ceiling') return { kind: 'ceiling', roomId: u.roomId };
  }
  return null;
}

// getContext() → { floor, units, pyeong, areaMode, fovStep, calibrated }
export function createFpHud(container, { getCamera, getGroup, getContext }) {
  const el = document.createElement('div'); el.className = 'fp-hud'; el.hidden = true;
  el.innerHTML = '<div class="fp-info"></div><div class="fp-cross" aria-hidden="true"></div><div class="fp-aim"></div>';
  container.appendChild(el);
  const info = el.querySelector('.fp-info'), aim = el.querySelector('.fp-aim');
  const ray = new THREE.Raycaster(), mid = new THREE.Vector2(0, 0);
  let last = -Infinity, lastKey = '';
  function pick(cam) {
    const g = getGroup(); if (!g) return null;
    cam.updateMatrixWorld(); ray.setFromCamera(mid, cam);
    for (const h of ray.intersectObject(g, true)) { const t = hitTarget(h.object); if (t) return { ...t, point: [h.point.x * 1000, h.point.z * 1000, h.point.y * 1000] }; }
    return null;
  }
  return {
    show(on) { el.hidden = !on; last = -Infinity; lastKey = ''; },
    // t = rAF 시각(ms). force = 설정이 바뀐 직후(화각 단계 · 눈높이 · 창 크기).
    update(t, { force = false } = {}) {
      if (el.hidden) return;
      const cam = getCamera(); if (!cam) return;
      const key = [...cam.position.toArray(), ...cam.quaternion.toArray(), cam.fov].map(v => Number(v).toFixed(4)).join();
      if (!force && (t - last < HUD_MS || key === lastKey)) return;
      last = t; lastKey = key;
      const ctx = getContext(), eyeXY = toWorldXY(cam.position);
      info.innerHTML = roomInfoLines(ctx.floor, eyeXY, { ...ctx, camZ: cam.position.y * 1000, fovDeg: cam.fov }).map(l => `<div>${esc(l)}</div>`).join('');
      aim.textContent = ctx.aim === false ? '' : aimText(pick(cam), { floor: ctx.floor, eyeXY, units: ctx.units });   // 끄면 비워 숨긴다(.fp-aim:empty) · 광선도 쏘지 않는다(2026-12-09 보기 옵션)
    },
    destroy() { el.remove(); },
  };
}
