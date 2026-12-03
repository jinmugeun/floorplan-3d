import { activeFloor } from '../../state/schema.js';
import { placeGhost, commitPlace } from '../../state/placement.js';
import { drawItem } from '../items2d.js';
import { DROP_NEEDS_WALL } from '../../ui/messages.js';

// 배치 고스트(반투명 제품 + 스냅 가이드 점선) 그리기. placeTool과 structTool이 나눠 쓴다(§13.2).
export function drawGhost(ctx, v, ghost) {
  if (!ghost?.item) return;
  drawItem(ctx, v, ghost.item, { alpha: 0.6, outline: v.COLORS.wallSel, labels: false, faces: ghost.faces });
  for (const g of ghost.guides ?? []) {
    const [w, h] = [ctx.canvas.clientWidth || ctx.canvas.width, ctx.canvas.clientHeight || ctx.canvas.height];
    ctx.save(); ctx.strokeStyle = v.COLORS.guide; ctx.setLineDash([8, 6]); ctx.beginPath();
    if (g.type === 'v') { const x = Math.round(v.toScreen([g.x, 0])[0]) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    else { const y = Math.round(v.toScreen([0, g.y])[1]) + 0.5; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke(); ctx.restore();
  }
}

// 라이브러리 타일을 누르면 켜지는 도구. 한 번 배치하면 선택 도구로 돌아간다(오늘의집과 같은 동작).
// 고스트·놓기 규칙은 state/placement.js 한 벌이다 — 3D 배치(view3d/place3d.js)가 같은 함수를 지난다(2026-11-27).
export function createPlaceTool({ store, ui, view, product, onDone = () => {}, toast = () => {} }) {
  const ghostAt = (p, noSnap) => placeGhost(activeFloor(store.get()), product, p, { noSnap });
  let ghost = ghostAt([0, 0], false);

  return {
    name: 'place', opts: {}, product,
    hint: `${product.name}을(를) 배치할 위치를 클릭해주세요. 메시지를 누르거나 [Esc]를 누르면 취소됩니다.`,
    getGhost: () => ghost,
    onPointerMove(p, ev) { ghost = ghostAt(p, !!ev?.ctrlKey); },
    onPointerDown(p, ev) {
      ghost = ghostAt(p, !!ev?.ctrlKey);
      // 벽 부착 제품은 벽 위에만 놓인다(§16.12 · 감사 §40). 끌어 놓기 경로(app/dndActions.js)가
      // 쓰는 것과 **같은 문구**로 알리고 놓지 않는다 — 두 경로가 다르게 동작하던 자리다.
      // 도구는 켜진 채 남는다: 벽을 그린 뒤 다시 클릭할 수 있다.
      const id = commitPlace(store, ui, product, ghost);
      if (!id) { toast(DROP_NEEDS_WALL); return; }
      onDone(id); // 인터페이스대로 새 아이템 id를 넘긴다(취소 경로는 인자 없음)
    },
    onPointerUp() {},
    onKey(ev) { if (ev.key === 'Escape') { onDone(); return true; } return false; },
    onHintClick() { onDone(); },
    onContextMenu() { onDone(); return null; },
    draw(ctx, v) { drawGhost(ctx, v, ghost); },
    cancel() {},
  };
}
