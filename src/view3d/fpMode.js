// 1인칭 보기 설정(2026-11-16 · 스펙 §3): 눈높이 · 화각 단계 · 이름표 숨김 · 정보 상자. view3d.js(300줄 상한)는 부르기만 한다.
// 시선·이동·포인터 락은 firstPerson.js가 그대로 갖는다. 1인칭을 나가면 frameScene()이 궤도 화각(view.cameraPreset.fov)을 다시 넣는다.
import { toThree } from './build.js';
import { createFpHud } from './fpHud.js';
import { createDoorSensor } from './doorMotion.js';
import { createFpDoors } from './fpDoors.js';
import { itemMeshOf } from './pick3d.js';
import { roomAt } from '../vent/airflow.js';
import { activeFloor } from '../state/schema.js';
import { fpEye, fpFov, setFpFov, fpViewDist, screenPitch, fpAim } from '../ui/prefs.js';
import { eyeZ, fovFor, nextFovStep, FOV_LABEL } from '../util/fpScale.js';

export function createFpMode({ container, store, getCamera, getGroup, isActive, requestRender }) {
  const floor = () => activeFloor(store.get());
  const roomOf = xy => roomAt(xy, floor().rooms ?? [], floor().walls ?? []);
  const fovNow = () => fovFor(fpFov(), { canvasH: container.clientHeight, dpr: globalThis.devicePixelRatio || 1, pitch: screenPitch(), dist: fpViewDist() });
  const hud = createFpHud(container, {
    getCamera, getGroup,
    getContext: () => { const s = store.get(); return { floor: floor(), units: s.units ?? 'mm', pyeong: !!s.settings?.pyeong, areaMode: s.areaMode ?? 'net', fovStep: fpFov(), calibrated: !!screenPitch(), aim: fpAim() }; },
  });
  // 자동문(2026-12-03): 걸어서 가까이 가면 열린다
  const doors = createDoorSensor({ getItems: () => floor().items ?? [], meshOf: id => itemMeshOf(getGroup(), id) });
  // 철문(2026-12-08): 누르면 열고 닫는다(firstPerson.onClick → click) · 화면만 바꾼다(나가면 저장된 상태)
  const pressed = createFpDoors({ getGroup, getCamera, getItems: () => floor().items ?? [], requestRender });
  function applyFov() { const c = getCamera(); if (!c?.isPerspectiveCamera) return; c.fov = fovNow(); c.updateProjectionMatrix(); }
  // 1인칭 그룹: 천장을 보이고 이름표를 숨긴다(대상 이름은 조준점이 말한다). 리빌드 뒤에도 다시 부른다.
  function prepGroup(g) { g?.children.forEach(m => { if (m.name === 'ceiling') m.visible = true; if (m.name === 'labels') m.visible = false; }); }
  const settle = () => { applyFov(); hud.update(0, { force: true }); requestRender(); };
  return {
    enter(at) {
      const c = getCamera(), z = eyeZ(roomOf(at), fpEye());
      c.position.copy(toThree([at[0], at[1], z])); c.lookAt(toThree([at[0], at[1] - 1000, z]));
      prepGroup(getGroup()); hud.show(true); settle();
    },
    exit() { doors.reset(); pressed.reset(); hud.show(false); getGroup()?.children.forEach(m => { if (m.name === 'labels') m.visible = true; }); },
    prepGroup,
    update(t) { const c = getCamera(); doors.step(t, [c.position.x * 1000, c.position.z * 1000]); pressed.step(); hud.update(t); },
    click: ndc => isActive() && pressed.click(ndc),
    resize() { if (isActive()) settle(); },   // '실제 크기'는 창 높이를 따른다
    // [V]: 넓게 → 자연스럽게 → 실제 크기 → 넓게. 토스트에 쓸 새 단계를 돌려준다.
    cycleFov() {
      if (!isActive()) return null;
      setFpFov(nextFovStep(fpFov())); settle();
      return `화각 ${Math.round(getCamera().fov)}° ${FOV_LABEL[fpFov()]}`;
    },
    // 보기 팝오버에서 눈높이·화각·거리·모니터 맞추기를 바꾼 뒤: 지금 자리에서 눈높이를 다시 잡는다.
    refresh() {
      if (!isActive()) return;
      const c = getCamera();
      c.position.y = eyeZ(roomOf([c.position.x * 1000, c.position.z * 1000]), fpEye()) / 1000;
      settle();
    },
    destroy: () => hud.destroy(),
  };
}
