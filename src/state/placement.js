// 제품 배치 규칙 한 벌(2026-11-27): 2D 배치 도구(view2d/tools/placeTool.js)·3D 배치(view3d/place3d.js)가 같은 함수를
// 지난다(끌어 놓기 app/dndActions.js는 배치 도구를 거친다) — 같은 점이면 같은 아이템(필드·스냅·벽 부착·천장 z)이 나온다.
// 고스트 계산은 placeTool.ghostAt을 글자 그대로 옮겼다(tests/placement.test.js가 옮기기 전 본문과 맞춰 본다).
// 문구·토스트는 부르는 쪽 몫이다(state/는 ui/를 부르지 않는다 — 아키텍처 §9).
import { createItem } from './schema.js';
import { addItem } from './floorOps.js';
import { snapItemPos, nearestWallPlacement, WALL_ATTACH_DIST } from '../geom/items.js';
import { isAutoDoor, isModelDoor, doorFaces } from '../geom/autoDoor.js';
import { roomySide } from '../geom/doorClash.js';
import { isTransom } from '../geom/finish.js';
import { seatTransom } from '../geom/transomSeat.js';

// 점 p(월드 mm)에 놓일 아이템 + 스냅 가이드. 천장 제품은 층 높이에서 제품 높이를 뺀 z로 매달고, 벽 부착 제품은
// 300 mm 안의 가장 가까운 벽에 붙이며(문·창·개구부는 벽 두께 안에 박힌다 — embed), 나머지는 벽면·다른 아이템
// 모서리에 스냅한다(숨긴 아이템 제외). noSnap(Ctrl)이면 스냅하지 않는다.
export function placeGhost(floor, product, p, { noSnap = false } = {}) {
  const embed = !!product.opening;
  const item = createItem(product, { pos: [p[0], p[1]] });
  // 퇴식구 상부 유리창(2026-12-09): 스텐바·기둥 사이면 그 틈을 꽉 채우고 · 벽 위면 벽 속 · 아니면 그 자리(geom/transomSeat.js — 끌어 옮길 때도 같은 규칙)
  if (isTransom(item)) { const s = seatTransom(floor, item, p, { noSnap }); return { item: s.item, guides: s.guides, ...(s.faces ? { faces: s.faces } : {}) }; }
  if (product.attach === 'ceiling') {
    item.z = Math.max(0, Math.round(floor.height - item.size[2]));  // 천장에 매단다
    return { item, guides: [] };
  }
  if (product.attach === 'wall') {
    // 벽걸이 기본 각도(productTuning.js — 2026-12-02 워터릴 "기본세팅"): 그 각도로 돌린 자리에 앉힌다(2D 자리 = (벽 · t · side · 크기 · swing)).
    const ang = !embed && product.wallAngles ? product.wallAngles : null;
    const hit = nearestWallPlacement(floor.walls, p, item.size, WALL_ATTACH_DIST, { embed, swing: ang?.swing ?? 0 });
    if (!hit) return { item, guides: [] };
    const seated = { ...item, pos: [hit.pos[0], hit.pos[1]], rot: hit.rot, wallId: hit.wallId, t: hit.t, side: hit.side, ...(ang ?? {}) };
    // 자동문(2026-12-03): 열릴 자리가 있는 쪽으로 열리게 놓는다 · 틀이 벽면 앞에 서므로 고스트도 벽면까지 거리(faces)를 안다
    if (isModelDoor(seated)) { const door = isAutoDoor(seated) ? roomySide(floor, seated) : seated; return { item: door, guides: [], faces: doorFaces(door, floor.walls) }; }
    return { item: seated, guides: [] };
  }
  if (noSnap) return { item, guides: [] };
  const s = snapItemPos(item, { walls: floor.walls, items: floor.items.filter(i => !i.hidden) });
  return { item: { ...item, pos: s.pos }, guides: s.guides };
}

// 벽 부착 제품은 벽 위에만 놓인다(§16.12 · 감사 §40). 벽에 붙지 못한 고스트는 놓을 자리가 아니다.
export const canPlace = (product, ghost) => product.attach !== 'wall' || !!ghost?.item?.wallId;

// 고스트를 문서에 넣고(되돌리기 한 단계) 그 아이템을 고른다. 새 아이템 id를 돌려준다.
// 놓을 수 없으면 아무것도 바꾸지 않고 null이다 — 부르는 쪽이 DROP_NEEDS_WALL로 알린다(조용한 무동작 금지 · §14.8).
export function commitPlace(store, ui, product, ghost) {
  if (!canPlace(product, ghost)) return null;
  const item = { ...ghost.item, pos: [Math.round(ghost.item.pos[0]), Math.round(ghost.item.pos[1])] };
  addItem(store, item);
  ui.set({ selection: { type: 'item', id: item.id } });
  return item.id;
}
