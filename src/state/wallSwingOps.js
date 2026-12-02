// 벽걸이 기구 돌리기 조작(2026-12-02 · geom/wallSwing.js). pos·rot은 (wallId, t, side, size, swing)의 결과라 각도를 바꾸면 벽에 다시 앉힌다.
// floorOps.js(282줄)에 두지 않고 나눴다(300줄 규칙). updateItems와 같은 dispatch(normalizeItem을 지난다)를 직접 쓴다 — floorOps를 import하면 순환이 된다.
import { activeFloor, normalizeItem } from './schema.js';
import { placeOnWall } from '../geom/items.js';
import { canSwing, clampSwing, swingOf, seatOpts } from '../geom/wallSwing.js';

// 벽·아이템·각도 → 패치 { swing, pos(정수 mm), rot }. 3D·2D 미리보기와 속성 칸이 함께 쓴다.
export function swingSeat(wall, item, swing) {
  const s = clampSwing(swing);
  const r = placeOnWall(wall, item.t, item.side, item.size, { ...seatOpts(item), swing: s });
  return { swing: s, pos: [Math.round(r.pos[0]), Math.round(r.pos[1])], rot: r.rot };
}

// 각도를 바꾼다. 잠긴 아이템 · 돌릴 수 없는 아이템(문·창·벽 없음) · 같은 값이면 아무것도 하지 않는다(빈 되돌리기 단계 없음).
export function swingItem(store, id, swing, opts = {}) {
  const f = activeFloor(store.get()), it = f.items.find(x => x.id === id);
  if (!it || it.locked || !canSwing(it)) return store.get();
  const w = f.walls.find(x => x.id === it.wallId);
  if (!w || swingOf(it) === clampSwing(swing)) return store.get();
  const patch = swingSeat(w, it, swing);
  return store.dispatch(d => {
    const g = activeFloor(d), i = g.items.findIndex(x => x.id === id);
    if (i >= 0) g.items[i] = normalizeItem({ ...g.items[i], ...patch });
  }, opts);
}
