// 1인칭에서 문 누르기(2026-12-08 사용자 요청 "1인칭 모드에서 문을 클릭하면 열리게 · 자동문은 가까이 가면 열리고 멀어지면 닫히는 것 유지").
//  - 철문(geom/steelDoor.js): 누르면 열리고 다시 누르면 닫힌다. 닫힌 방충망을 누르면(망이 앞에 있다) 방충망만 접히고 펴진다.
//  - 자동문은 누르지 않는다 — 가까이 가면 열리는 센서(doorMotion.createDoorSensor) 그대로. 예전 갈색 문(여닫이 · 미닫이)은 움직이는 문짝이 없다.
// 화면만 바꾸고 프로젝트에는 쓰지 않는다(자동문 센서와 같다 — 되돌리기 단계 · 저장 안 된 변경이 생기지 않는다). 1인칭을 나가면(reset) 저장된 상태로 돌아간다.
// 1인칭 동안 장면을 다시 지으면(모델 도착 등) 새 문은 저장된 각도로 서므로 step이 연 상태를 다시 얹는다.
import * as THREE from 'three';
import { isSteelDoor } from '../geom/steelDoor.js';
import { poseSteel, steelPose, swingSteel } from './steelMotion.js';
import { itemMeshOf } from './pick3d.js';
import { hitTarget } from './fpHud.js';

const inNet = o => { for (let p = o; p && p.name !== 'item'; p = p.parent) if (p.name === 'netPair') return true; return false; };

// motion: steelMotion.swingSteel에 넘길 시계(테스트 — { raf: null }이면 곧바로 끝 각도)
export function createFpDoors({ getGroup, getCamera, getItems, requestRender = () => {}, motion = {} }) {
  const opened = new Map();   // 아이템 id → 이번 1인칭에서 바꾼 문 상태 { open, screen, net }
  const ray = new THREE.Raycaster(), at = new THREE.Vector2();
  const itemOf = id => (getItems() ?? []).find(x => x.id === id) ?? null;
  function hit(ndc) {
    const g = getGroup(), cam = getCamera();
    if (!g || !cam) return null;
    g.updateMatrixWorld(); cam.updateMatrixWorld(); at.set(ndc.x, ndc.y); ray.setFromCamera(at, cam);   // 방금 돌린 문짝 · 방충망의 자리로 맞힌다
    for (const h of ray.intersectObject(g, true)) { const t = hitTarget(h.object); if (t) return { ...t, object: h.object }; }
    return null;
  }
  return {
    // 누른 자리(화면 −1..1)의 문을 여닫는다. 문을 눌렀으면 true(firstPerson이 커서를 다시 잠그지 않는다).
    click(ndc) {
      const h = hit(ndc), it = h?.kind === 'item' ? itemOf(h.id) : null, obj = isSteelDoor(it) ? itemMeshOf(getGroup(), it.id) : null;
      if (!obj) return false;
      const now = opened.get(it.id) ?? it.door, net = now.screen && inNet(h.object);
      const next = net ? { ...now, net: now.net > 0 ? 0 : 100 } : { ...now, open: now.open > 0 ? 0 : 100 };
      opened.set(it.id, next); obj.userData.fpDoor = true;
      swingSteel(obj, { ...it, door: next }, { requestRender, ...motion });
      return true;
    },
    // 매 프레임: 다시 지은 문(표시가 없다)에 연 상태를 다시 얹는다.
    step() {
      for (const [id, d] of opened) {
        const obj = itemMeshOf(getGroup(), id);
        if (obj && !obj.userData.fpDoor) { obj.userData.fpDoor = true; poseSteel(obj, steelPose(d)); requestRender(); }
      }
    },
    // 1인칭을 나갈 때: 저장된 상태로(움직이는 중이면 멈춘다).
    reset() {
      for (const id of opened.keys()) {
        const obj = itemMeshOf(getGroup(), id), it = itemOf(id);
        if (!obj) continue;
        obj.userData.run = (obj.userData.run ?? 0) + 1; delete obj.userData.fpDoor;
        if (isSteelDoor(it)) poseSteel(obj, steelPose(it.door));
      }
      if (opened.size) requestRender();
      opened.clear();
    },
  };
}
