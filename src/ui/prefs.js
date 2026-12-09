// 브라우저에만 남는 로컬 설정(kvp.*). 프로젝트 파일·저장 형식은 건드리지 않는다(§14의 전역 규칙).
// 패널 폭(layout.js)·미니맵 높이(shell.js)·즐겨찾기(libraryPanel.js)와 같은 성격이고,
// 사람마다·브라우저마다 다른 작업 습관을 담는다. 저장이 막힌 브라우저에서도 죽지 않는다.
import { HEIGHT_RANGE } from '../io/dxf/params.js';
import { clampEye, clampViewDist, validPitch, FOV_STEPS, FOV_DEFAULT, EYE_DEFAULT, VIEW_DIST_DEFAULT } from '../util/fpScale.js';

export const STICKY_TOOLS_KEY = 'kvp.stickyTools';

// 방·벽·기둥·개구부 도구를 커밋 뒤에도 켜 둘지(기본 켜짐 — 오늘의집과 같은 연속 그리기).
export function stickyTools() {
  try { return localStorage.getItem(STICKY_TOOLS_KEY) !== '0'; } catch { return true; }
}
export function setStickyTools(on) {
  try { localStorage.setItem(STICKY_TOOLS_KEY, on ? '1' : '0'); } catch { /* 저장 불가 */ }
}

// 덕트 계통은 직전 값을 기억한다(§17.9(1) · 감사 §15). 프로젝트 파일에는 남지 않는다 —
// 도구 옵션은 스토어가 아니므로 되돌리기 단계와도 무관하다(stickyTools와 같은 자리).
export const DUCT_SYSTEM_KEY = 'kvp.ductSystem';
export function lastDuctSystem() {
  try { return localStorage.getItem(DUCT_SYSTEM_KEY) ?? ''; } catch { return ''; }
}
export function setLastDuctSystem(s) {
  try { localStorage.setItem(DUCT_SYSTEM_KEY, String(s ?? '')); } catch { /* 저장 불가 */ }
}

// 3D 라벨 밀도(§17.10(2)). 'all' = 컬링하지 않는다 · 'auto' = 겹치면 점(●)으로 축약 · 'off' = 라벨 없음.
// 프로젝트 파일에는 남기지 않는다(저장 형식 무변경) — 그래서 sceneSignature에도 들어가지 않고,
// 값이 바뀔 때 main.js가 **명시적으로** 재빌드를 건다.
export const LABEL_DENSITY_KEY = 'kvp.labelDensity';
const DENSITIES = new Set(['all', 'auto', 'off']);
export function labelDensity() {
  try { const v = localStorage.getItem(LABEL_DENSITY_KEY); return DENSITIES.has(v) ? v : 'auto'; } catch { return 'auto'; }
}
export function setLabelDensity(v) {
  try { localStorage.setItem(LABEL_DENSITY_KEY, DENSITIES.has(v) ? v : 'auto'); } catch { /* 저장 불가 */ }
}

// DXF 가져오기의 로컬 설정 둘(§18.6). 프로젝트 파일에는 남지 않는다 — 저장 형식 무변경이
// 이 기능의 전제다(stickyTools·labelDensity와 같은 자리).
export const DXF_TRACE_KEY = 'kvp.dxfTrace';
export function dxfTrace() {
  try { return localStorage.getItem(DXF_TRACE_KEY) !== '0'; } catch { return true; }   // 기본 켜짐
}
export function setDxfTrace(on) {
  try { localStorage.setItem(DXF_TRACE_KEY, on ? '1' : '0'); } catch { /* 저장 불가 */ }
}
// 급식실 마감 칸(2026-10-20 · 계획 17 Task 8)의 마지막 선택. 기본 켬 — 이 앱의 DXF는 급식실 배치도다. 프로젝트 파일에는 남지 않는다(위 둘과 같은 자리).
export const DXF_KITCHEN_WALLS_KEY = 'kvp.dxfKitchenWalls';
export function dxfKitchenWalls() {
  try { return localStorage.getItem(DXF_KITCHEN_WALLS_KEY) !== '0'; } catch { return true; }   // 기본 켜짐
}
export function setDxfKitchenWalls(on) {
  try { localStorage.setItem(DXF_KITCHEN_WALLS_KEY, on ? '1' : '0'); } catch { /* 저장 불가 */ }
}

// 층고는 도면에 없다(§18.8). 3500은 강당중 조리실의 실적값이고, 사람이 고친 값을 기억한다. 예외: 벽 레이어 이름의 높이 꼬리(`WALL_2800`)는
// 검토 창이 층고 칸에 미리 넣지만 여기에는 남기지 않는다(2026-10-13 · 계획 16 Task A — 다음 도면의 기본값이 이 도면의 층고가 되면 안 된다).
export const DXF_HEIGHT_KEY = 'kvp.dxfHeight';
export const DXF_HEIGHT_RANGE = HEIGHT_RANGE;   // 정본은 params.js — 레이어 이름 높이 꼬리와 같은 범위를 본다(2026-10-13 계획 16)
export function dxfHeight() {
  try {
    const n = Number(localStorage.getItem(DXF_HEIGHT_KEY));
    return Number.isFinite(n) && n >= DXF_HEIGHT_RANGE[0] && n <= DXF_HEIGHT_RANGE[1] ? n : 3500;
  } catch { return 3500; }
}
export function setDxfHeight(mm) {
  const n = Number(mm);
  if (!Number.isFinite(n) || n < DXF_HEIGHT_RANGE[0] || n > DXF_HEIGHT_RANGE[1]) return;
  try { localStorage.setItem(DXF_HEIGHT_KEY, String(Math.round(n))); } catch { /* 저장 불가 */ }
}

// 1인칭 눈높이·화각 단계·보는 거리·화소 간격(2026-11-16 · 1인칭 실제 규격). 사람·모니터마다 다른 값이라 프로젝트 파일에는 남기지 않는다.
export const FP_EYE_KEY = 'kvp.fpEye', FP_FOV_KEY = 'kvp.fpFov', FP_VIEW_DIST_KEY = 'kvp.fpViewDist', SCREEN_PITCH_KEY = 'kvp.screenPitch';
const readRaw = key => { try { return localStorage.getItem(key); } catch { return null; } };
const writeRaw = (key, v) => { try { localStorage.setItem(key, String(v)); } catch { /* 저장 불가 */ } };
export const fpEye = () => clampEye(readRaw(FP_EYE_KEY) ?? EYE_DEFAULT);
export const setFpEye = mm => writeRaw(FP_EYE_KEY, Math.round(clampEye(mm)));
export const fpFov = () => { const v = readRaw(FP_FOV_KEY); return FOV_STEPS.includes(v) ? v : FOV_DEFAULT; };
export const setFpFov = s => writeRaw(FP_FOV_KEY, FOV_STEPS.includes(s) ? s : FOV_DEFAULT);
export const fpViewDist = () => clampViewDist(readRaw(FP_VIEW_DIST_KEY) ?? VIEW_DIST_DEFAULT);
export const setFpViewDist = mm => writeRaw(FP_VIEW_DIST_KEY, Math.round(clampViewDist(mm)));
export const screenPitch = () => validPitch(readRaw(SCREEN_PITCH_KEY));
export const setScreenPitch = mm => { if (validPitch(mm)) writeRaw(SCREEN_PITCH_KEY, validPitch(mm)); };
// 1인칭 조준 정보(가리킨 물체의 이름 · 크기 · 거리 — 2026-12-09 사용자 "옵션으로 끄고 켤 수 있게"). 기본 켜짐.
export const FP_AIM_KEY = 'kvp.fpAim';
export const fpAim = () => readRaw(FP_AIM_KEY) !== '0';
export const setFpAim = on => writeRaw(FP_AIM_KEY, on ? '1' : '0');
