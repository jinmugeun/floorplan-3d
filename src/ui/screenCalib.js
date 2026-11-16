// 모니터 맞추기(2026-11-16 · 스펙 §3.2): 실제 카드(ISO/IEC 7810 ID-1 — 신용카드·신분증·교통카드, 85.60 × 53.98 mm)를 화면에 대고
// 사각형 가로를 맞추면 화소 간격(mm/물리 화소)을 얻는다. 1인칭 '실제 크기' 화각이 이 값으로 계산된다(util/fpScale.fovFor).
// 화면 해상도(screen.width)를 쓰지 않는 이유: 브라우저 확대에 따른 값이 브라우저마다 다르다. devicePixelRatio는 확대를 따라간다.
import { focusTrap } from './dialogBase.js';
import { screenPitch, setScreenPitch } from './prefs.js';
import { CARD_MM, cardCssWidth, pitchFromCard } from '../util/fpScale.js';

export const CALIB_RANGE = [120, 900];   // 슬라이더(CSS px)

export function openScreenCalib({ onSave = () => {}, onClose = () => {}, dpr = () => globalThis.devicePixelRatio || 1 } = {}) {
  const w0 = Math.min(CALIB_RANGE[1], Math.max(CALIB_RANGE[0], cardCssWidth(screenPitch(), dpr())));
  const root = document.createElement('div'); root.className = 'modal';
  root.innerHTML = `<div class="modal-card">
    <header><h2>모니터 맞추기</h2><button type="button" name="close" aria-label="닫기">✕</button></header>
    <div class="modal-body">
      <p>신용카드·신분증·교통카드를 화면에 대고, 파란 사각형의 가로가 카드 가로와 꼭 같아지게 슬라이더를 움직여 주세요. 1인칭 '실제 크기' 화각이 이 값으로 계산됩니다.</p>
      <div class="calib-rect" name="rect"></div>
      <div class="toolbar"><input type="range" name="w" min="${CALIB_RANGE[0]}" max="${CALIB_RANGE[1]}" step="1" value="${w0}" aria-label="사각형 가로(px)"><output name="out"></output></div>
      <p class="hint">창을 다른 모니터로 옮기면 다시 맞춰 주세요. 브라우저 확대(Ctrl +/−)는 바꿔도 됩니다.</p>
      <div class="toolbar"><button type="button" name="save">저장</button><button type="button" name="cancel">취소</button></div>
    </div></div>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(`[name="${s}"]`);
  const draw = () => { const w = Number(q('w').value); q('rect').style.width = `${w}px`; q('rect').style.height = `${Math.round((w * CARD_MM[1]) / CARD_MM[0])}px`; q('out').textContent = `${w} px`; };
  const close = () => { root.remove(); trap.destroy(); onClose(); };
  q('w').addEventListener('input', draw);
  q('save').onclick = () => { setScreenPitch(pitchFromCard(Number(q('w').value), dpr())); close(); onSave(); };
  q('cancel').onclick = close; q('close').onclick = close;
  root.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } });
  draw();
  const trap = focusTrap(root, { focus: '[name="w"]' });
  return { close };
}
