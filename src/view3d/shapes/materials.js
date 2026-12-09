// 형상 공유 재질(계획 17 Task 5). 모든 스테인리스 형상 아이템이 재질 6개를 나눠 쓴다(perMesh 표시가 없어 disposeGroup이 지우지 않는다 —
// 충돌은 재질을 칠하지 않고 붉은 상자 선으로 보인다: items3d.paintItem의 shared 규칙). 사용자가 색을 바꾼 아이템만 tintedSteel(perMesh).
// 헤어라인 텍스처(public/textures/metal-brushed/ — ambientCG Metal009 CC0)는 DOM이 있을 때만 받는다(node 테스트는 바탕색).
// 받으면 재질에 붙이고 onShapeTexturesReady 구독자에게 알린다(items3d.js가 itemAssets.assetsChanged로 넘겨 view3d가 다시 그린다).
// 환경 맵은 itemAssets가 가진 것(envMapNow · onEnvMap)을 쓴다 — 금속 재질은 환경 맵이 없으면 검게 보인다(envMap.js 머리).
import * as THREE from 'three';
import { envMapNow, onEnvMap } from '../itemAssets.js';
import { steelEnvNow, onSteelEnv } from '../envMap.js';
import { sheetNormalTexture } from './sheetNormal.js';

export const SHAPE_MATERIALS = ['steel', 'dark', 'glass', 'accent', 'food', 'greens'];
export const STEEL_BASE = '#c9ced3';          // 텍스처가 오기 전·node의 스테인리스 색
export const STEEL_TINT = [1.28, 1.3, 1.33];  // 텍스처(어두운 회색 헤어라인)를 곱할 색 — 시안 proto.html steel 스타일 값
const TEX_DIR = 'textures/metal-brushed/', TEX_REPEAT = 2;   // 텍스처 한 장 = 0.5 m(uv는 merge.boxProjectUv의 미터)

// 자동문(2026-12-03 · autoDoor3d.js): 사진의 스테인리스는 기구보다 어둡고 윤이 난다 · 맑은 유리 · 검은 고무·단추
// 색·거칠기 질감은 쓰지 않는다: 넓은 기계함·기둥에서 구름 같은 얼룩으로 보였다(사진은 매끈한 헤어라인) — 결(법선) 질감만 붙인다.
const DOOR_STEEL = '#85898c', SHEET_COLOR = '#d4d7da';

let mats = null, loading = false;
const subs = new Set();
export const onShapeTexturesReady = cb => { subs.add(cb); return () => { subs.delete(cb); }; };
const notifyReady = () => { for (const cb of subs) cb(); };

function make() {
  const std = o => new THREE.MeshStandardMaterial(o);
  return {
    steel: std({ color: STEEL_BASE, metalness: 0.7, roughness: 0.55, envMapIntensity: 1, side: THREE.DoubleSide }),
    dark: std({ color: '#3a3f45', metalness: 0.2, roughness: 0.6, envMapIntensity: 0.5 }),
    glass: std({ color: '#9fb8c4', metalness: 0, roughness: 0.1, transparent: true, opacity: 0.45, envMapIntensity: 1 }),
    accent: std({ color: '#dfe3e7', metalness: 0.3, roughness: 0.45, envMapIntensity: 0.8 }),
    food: std({ color: '#d9a24a', metalness: 0, roughness: 0.8 }),
    greens: std({ color: '#5f8a3a', metalness: 0, roughness: 0.8 }),
    doorSteel: std({ color: DOOR_STEEL, metalness: 0.9, roughness: 0.34, envMapIntensity: 1.15, side: THREE.DoubleSide }),
    doorGlass: std({ color: '#dcebef', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.1, envMapIntensity: 0.6, depthWrite: false }),
    doorInk: std({ color: '#0d0f11', metalness: 0, roughness: 0.45, envMapIntensity: 0.3 }),
    // 양여닫이 철문 · 방충망(2026-12-08 · steelDoor3d.js): 아이보리 도장 문짝 · 흰 도장 문틀 · 흰 알루미늄 방충망 틀 · 회색 망(비친다)
    doorPaint: std({ color: '#d3cfc0', metalness: 0.05, roughness: 0.55, envMapIntensity: 0.6 }),
    framePaint: std({ color: '#eeefeb', metalness: 0.15, roughness: 0.45, envMapIntensity: 0.7 }),
    netAlu: std({ color: '#f3f4f2', metalness: 0.35, roughness: 0.4, envMapIntensity: 0.8 }),
    // 판 스테인리스(2026-12-08 · 퇴식대 커버 · 스텐바 — shapes/misc.sheet): 넓은 판이라 기구 steel의 색 질감이 구름 얼룩으로 보였다. 사용자 "조금 더
    // 스텐 느낌" → 후보 A~D 렌더 비교에서 C안: 색 질감 없는 금속 + 가는 결 · 아주 약한 물결(sheetNormal.js — 처음 쓸 때 만든다) +
    // 스테인리스 전용 환경(envMap.steelScene — 밝은 세로 띠가 비친다. 방 환경은 세로 판에 고른 회색만 비쳐 칠한 판 같았다).
    sheet: std({ color: SHEET_COLOR, metalness: 1, roughness: 0.16, envMapIntensity: 1, side: THREE.DoubleSide }),
    // 퇴식구 상부 유리창(2026-12-09 · transom3d.js): 자동문 유리(거의 투명)는 틀만 보여 사용자 "그냥 비어 있는 느낌" → 후보 A~D 렌더 비교에서 C안:
    // 푸른 기 도는 반투명 유리 + 같은 판에 얹은 반사 층(검은 유전체를 더하기로 — 바탕 없이 비친 빛만 남아 유리가 투명해도 보인다 · 스테인리스 전용 환경의 밝은 띠).
    transomGlass: std({ color: '#8fbcc4', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.38, envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide }),
    transomGlassRefl: std({ color: '#000000', metalness: 0, roughness: 0.02, envMapIntensity: 6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    netFabric: std({ color: '#6c706e', metalness: 0, roughness: 0.9, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
  };
}
function applyEnv(tex) { if (!mats) return; for (const k of ['steel', 'dark', 'glass', 'accent', 'doorSteel', 'doorGlass', 'doorInk', 'doorPaint', 'framePaint', 'netAlu', 'transomGlass']) { mats[k].envMap = tex ?? null; mats[k].needsUpdate = true; } applySteelEnv(steelEnvNow()); }
onEnvMap(applyEnv);
// 판 스테인리스 · 상부 유리창 반사 층은 스테인리스 전용 환경(없으면 방 환경)
function applySteelEnv(tex) { if (!mats) return; for (const k of ['sheet', 'transomGlassRefl']) { mats[k].envMap = tex ?? envMapNow() ?? null; mats[k].needsUpdate = true; } }
onSteelEnv(applySteelEnv);

function loadTextures() {
  if (loading || typeof document === 'undefined') return;
  loading = true;
  const L = new THREE.TextureLoader();
  Promise.all(['color', 'rough', 'normal'].map(k => L.loadAsync(`${TEX_DIR}${k}.webp`))).then(([map, roughnessMap, normalMap]) => {
    for (const t of [map, roughnessMap, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(TEX_REPEAT, TEX_REPEAT); t.anisotropy = 8; }
    map.colorSpace = THREE.SRGBColorSpace;
    Object.assign(mats.steel, { map, roughnessMap, normalMap, roughness: 0.75 });
    mats.steel.normalScale.set(0.15, 0.15);
    mats.steel.color.setRGB(...STEEL_TINT);
    mats.steel.needsUpdate = true;
    mats.doorSteel.normalMap = normalMap; mats.doorSteel.normalScale.set(0.3, 0.3); mats.doorSteel.needsUpdate = true;
    notifyReady();
  }).catch(e => console.warn(`스테인리스 텍스처 생략: ${e?.message ?? e}`));
}

export function shapeMaterial(name) {
  if (!mats) { mats = make(); applyEnv(envMapNow()); loadTextures(); }
  if (name === 'sheet' && !mats.sheet.userData.grain) {   // 결·물결 법선은 판 스테인리스를 처음 쓸 때 한 번(1024² — 기구만 있는 프로젝트는 만들지 않는다)
    mats.sheet.userData.grain = true;
    const t = sheetNormalTexture();
    if (t) { mats.sheet.normalMap = t; mats.sheet.needsUpdate = true; }
  }
  return mats[name] ?? mats.steel;
}

// 사용자가 색을 바꾼 아이템의 스테인리스: 공유 재질을 복제해 색만 바꾼다(아이템 전용 — disposeGroup이 지운다).
// 텍스처가 붙은 뒤의 복제(map 있음)는 고른 색에 공유 스테인리스와 같은 STEEL_TINT를 곱한다(같은 작업 색 공간 setRGB — loadTextures와 똑같은 배율):
// 어두운 헤어라인을 밝히는 보정이라, 빼면 고른 색(≤ 1)만 곱해져 고른 색보다 어둡게 보인다(계획 17 Task 5 리뷰). 텍스처 전에는 고른 색 그대로다.
// name = 'sheet'(판 스테인리스 — 색 질감이 없어 고른 색 그대로)도 같은 길이다.
export function tintedSteel(color, name = 'steel') {
  const m = shapeMaterial(name).clone();
  m.color.set(color);
  if (m.map) m.color.multiply(new THREE.Color(...STEEL_TINT));
  m.userData = { perMesh: true };
  return m;
}

// 테스트 훅: 텍스처 도착 알림을 흉내 낸다(three 로더를 대역으로 바꾸지 않고 items3d 배선을 시험한다).
export const __notifyShapeTexturesReady = notifyReady;
// __resetShapeMaterials는 구독자도 비운다 — items3d의 모듈 배선(onShapeTexturesReady)까지 지워지니 items3d를 쓰는 테스트에서는 부르지 않는다.
export function __resetShapeMaterials() { mats = null; loading = false; subs.clear(); }
