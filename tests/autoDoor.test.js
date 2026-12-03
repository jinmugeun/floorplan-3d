// 자동 슬라이딩도어(2026-12-03)의 순수 부분: 아이템 필드 · 자리 계산 · 열리는 방향 · 겹침 검사 · 놓을 때 방향 고르기 · 2D 기호 · 조작 함수.
import { describe, test, expect } from 'vitest';
import { createItem, normalizeItem } from '../src/state/schema.js';
import { placeGhost } from '../src/state/placement.js';
import { updateItem, resizeItem } from '../src/state/floorOps.js';
import { replaceProduct, pasteItems } from '../src/state/itemOps.js';
import { setDoor, setDoorWay, flipDoorFace } from '../src/state/doorOps.js';
import { productById } from '../src/products/catalog.js';
import { nearestWallPlacement, itemCorners } from '../src/geom/items.js';
import { openingsOnWall } from '../src/geom/openings.js';
import { memoCollisions } from '../src/geom/collide.js';
import { DOOR, isAutoDoor, normDoor, opensRight, doorTop, doorLayout, doorBox, steadySide } from '../src/geom/autoDoor.js';
import { doorClash, isClash, floorClashes, dragClashes, roomySide } from '../src/geom/doorClash.js';
import { symbolParts, symbolSvg } from '../src/products/symbols.js';
import { autoDoorThumb } from '../src/products/doorSymbol.js';
import { createItemDragger } from '../src/view2d/tools/itemDrag.js';
import { createUiState } from '../src/state/uistate.js';
import { doorScene, putFloor } from './helpers/autoDoorScene.js';

const ONE = { front: 100, back: 100 };
const span = box => { const c = itemCorners(box), xs = c.map(p => p[0]), ys = c.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map(Math.round); };

describe('아이템 필드 door', () => {
  test('제품 두 가지 — 벽 구멍은 다른 문과 같은 크기(너비 × 높이)로 뚫린다 · 단가 미정 0원', () => {
    for (const id of ['door-slide-auto', 'door-slide-auto-circle']) {
      const p = productById(id);
      expect(p).toMatchObject({ kind: 'door', attach: 'wall', symbol: 'doorAuto', size: [1000, 40, 2100], opening: { w: 1000, h: 2100, sill: 0 }, price: 0, sub: '문' });
      expect(isAutoDoor(createItem(p))).toBe(true);
    }
    expect(isAutoDoor(createItem(productById('door-slide-900')))).toBe(false);
    const a = doorScene();
    expect(openingsOnWall(a.floor().items, a.wall)).toMatchObject([{ z0: 0, z1: 2100 }]);
  });
  test('없으면 제품 기본값 · 이상한 값은 버린다 · 다른 아이템의 door는 지운다', () => {
    expect(createItem(productById('door-slide-auto')).door).toEqual({ open: 0, way: 'face', glass: 'clear', text: '' });
    expect(createItem(productById('door-slide-auto-circle')).door.glass).toBe('circle');
    const it = createItem(productById('door-slide-auto'), { door: { open: 250, way: 'up', glass: 'x', text: `  ${'가'.repeat(30)}  ` } });
    expect(it.door).toEqual({ open: 100, way: 'face', glass: 'clear', text: '가'.repeat(DOOR.TEXT_MAX) });
    expect(createItem(productById('door-slide-auto'), { door: { open: 'x', text: 3 } }).door).toMatchObject({ open: 0, text: '' });
    expect('door' in normalizeItem({ ...createItem(productById('door-swing-900')), door: { open: 50 } })).toBe(false);
    expect('door' in normDoor({ kind: 'product', productId: 'x' })).toBe(false);
  });
  test('저장했다 열어도 그대로 · 제품을 바꾸면 새 제품 기본값(원 무늬 ↔ 맑은 유리) · 다른 문으로 바꾸면 사라진다', () => {
    const a = doorScene();
    setDoor(a.store, a.door, { open: 50, way: 'pocket', text: '조리실' });
    expect(normalizeItem(JSON.parse(JSON.stringify(a.item()))).door).toEqual({ open: 50, way: 'pocket', glass: 'clear', text: '조리실' });
    replaceProduct(a.store, [a.door], productById('door-slide-auto-circle'));
    expect(a.item().door).toEqual({ open: 0, way: 'face', glass: 'circle', text: '' });
    replaceProduct(a.store, [a.door], productById('door-swing-900'));
    expect('door' in a.item()).toBe(false);
  });
});

describe('자리', () => {
  test('다 열면 개구부가 온전히 트인다 · 틀은 문짝이 멈추는 자리까지 감싼다', () => {
    for (const w of [800, 1000, 1500]) {
      const f = doorLayout(w), p = doorLayout(w, 'pocket');
      expect(f.l0 + f.travel).toBe(w / 2); expect(p.l0 + p.travel).toBe(w / 2);
      expect(f.l0).toBeLessThan(-w / 2); expect(f.l1).toBeGreaterThan(w / 2);
      expect(f.x1 - DOOR.POST).toBe(f.l1 + f.travel); expect(f.x0 + DOOR.POST).toBe(f.l0);
    }
  });
  test('doorBox: 벽 앞으로 160 · 열리는 쪽으로 길다 · 좌우 반전은 방향을, 앞뒤 반전은 벽 반대편으로', () => {
    const a = doorScene(), it = a.item(), right = span(doorBox(it, ONE));
    expect(right.slice(2)).toEqual([100, 260]);   // 벽면(y = 100)에서 160
    const L = doorLayout(1000), lens = [4000 - right[0], right[1] - 4000].sort((x, y) => x - y);
    expect(lens).toEqual([-L.x0, L.x1]);
    const flip = span(doorBox({ ...it, flipH: true }, ONE));
    expect([4000 - flip[0], flip[1] - 4000]).toEqual([right[1] - 4000, 4000 - right[0]]);
    expect(span(doorBox({ ...it, flipV: true }, ONE))).toEqual([right[0], right[1], -260, -100]);
    expect(span(doorBox({ ...it, door: { ...it.door, way: 'pocket' } }, ONE))).toEqual([3430, 4570, -115, 115]);
    expect(doorBox(it, ONE).size[2]).toBe(2100 + doorTop(it));
    expect(doorTop({ kind: 'door', productId: 'door-swing-900' })).toBe(0);
  });
  test('문 앞에서 볼 때의 방향: 반전 하나는 왼쪽, 둘이면 다시 오른쪽', () => {
    expect([[0, 0], [1, 0], [0, 1], [1, 1]].map(([h, v]) => opensRight({ flipH: !!h, flipV: !!v }))).toEqual([true, false, false, true]);
  });
  test('벽을 따라 옮길 때 앞면을 지킨다 — 점이 벽면을 크게 벗어나야 반대편으로 넘어간다 · 다른 제품은 그대로', () => {
    const a = doorScene(), it = a.item(), walls = a.floor().walls, seat = p => steadySide(it, nearestWallPlacement(walls, p, it.size, 300, { embed: true }), walls, p);
    expect(nearestWallPlacement(walls, [4300, -5], it.size, 300, { embed: true }).side).toBe(-it.side);   // 흔들리기만 해도 넘어가던 것
    for (const y of [-5, 5, -150]) expect(seat([4300, y])).toMatchObject({ side: it.side, rot: it.rot });
    expect(seat([4300, -280]).side).toBe(-it.side);
    const swing = { ...it, productId: 'door-swing-900' }, hit = nearestWallPlacement(walls, [4300, -5], it.size, 300, { embed: true });
    expect(steadySide(swing, hit, walls, [4300, -5])).toBe(hit);
  });
  test('크기를 바꾸거나 복사해도 앞면·방향·설정이 남는다', () => {
    const a = doorScene({ patch: { flipH: true, door: { text: '세척실' } } }), before = a.item();
    resizeItem(a.store, a.door, [1200, 40, 2100]);
    expect(a.item()).toMatchObject({ side: before.side, rot: before.rot, flipH: true, size: [1200, 40, 2100] });
    const [copy] = pasteItems(a.store, [a.item()], { delta: [2500, 0] });
    expect(a.item(copy)).toMatchObject({ side: before.side, rot: before.rot, flipH: true, wallId: a.wall.id, door: { text: '세척실' } });
  });
});

describe('열릴 자리 — doorClash', () => {
  const room = a => doorClash(a.floor(), a.item());
  test('비어 있으면 아무것도 없다 · 자동문이 없으면 예전 충돌 결과를 그대로 돌려준다', () => {
    const a = doorScene();
    expect(room(a)).toEqual({ items: [], wall: false, path: false, same: false, hole: false });
    expect(floorClashes(a.floor()).size).toBe(0);
    const b = doorScene({ id: 'door-swing-900' });
    expect(floorClashes(b.floor())).toBe(memoCollisions(b.floor().items));
  });
  test('열리는 쪽 벽 앞의 기구와 걸린다(둘 다 빨강) · 반대쪽 기구와는 걸리지 않는다 · 방향을 바꾸면 뒤집힌다', () => {
    const a = doorScene(), right = span(doorBox(a.item(), ONE)), far = right[1] - 4000 > 4000 - right[0] ? 1 : -1;   // 긴 쪽 = 열리는 쪽
    const blocked = putFloor(a.store, 'equip-generic', [4000 + far * 1100, 400], [600, 600, 850]);
    putFloor(a.store, 'equip-generic', [4000 - far * 1100, 400], [600, 600, 850]);
    expect(room(a).items).toEqual([blocked]);
    expect([...floorClashes(a.floor())].sort()).toEqual([a.door, blocked].sort());
    expect([...dragClashes(a.floor(), [blocked])].sort()).toEqual([a.door, blocked].sort());
    setDoorWay(a.store, a.door, !opensRight(a.item()));
    expect(room(a).items).toHaveLength(1); expect(room(a).items).not.toContain(blocked);
    flipDoorFace(a.store, a.door);
    expect(room(a).items).toEqual([]);   // 벽 반대편에는 기구가 없다
    updateItem(a.store, blocked, { hidden: true });
    flipDoorFace(a.store, a.door); setDoorWay(a.store, a.door, !opensRight(a.item()));
    expect(room(a).items).toEqual([]);   // 숨긴 기구는 세지 않는다
  });
  test('벽 속으로 들어가는 문은 벽 앞 기구와 걸리지 않는다', () => {
    const a = doorScene();
    for (const x of [2900, 5100]) putFloor(a.store, 'equip-generic', [x, 420], [600, 600, 850]);
    expect(room(a).items).toHaveLength(1);
    setDoor(a.store, a.door, { way: 'pocket' });
    expect(isClash(room(a))).toBe(false);
  });
  test('벽걸이 기구가 문짝 길에 있으면 걸린다 · 문보다 위에 있으면 괜찮다', () => {
    const a = doorScene(), b = span(doorBox(a.item(), ONE)), x = b[1] - 4000 > 4000 - b[0] ? 5100 : 2900;
    const hung = a.put('hood-wall', x, { z: 1200 });
    expect(room(a).items).toEqual([hung]);
    updateItem(a.store, hung, { z: 2400 });
    expect(room(a).items).toEqual([]);
  });
  test('방구석이라 옆 벽이 모자라면 wall — 놓을 때는 자리가 있는 쪽으로 열리게 놓는다', () => {
    for (const x of [1000, 8000]) {
      const a = doorScene({ x }), both = [false, true].map(flipH => doorClash(a.floor(), { ...a.item(), flipH }).wall);
      expect(both.filter(Boolean), x).toHaveLength(1);
      const placed = roomySide(a.floor(), a.item());
      expect(doorClash(a.floor(), placed).wall).toBe(false);
      setDoor(a.store, a.door, { way: 'pocket' });
      expect([false, true].map(flipH => doorClash(a.floor(), { ...a.item(), flipH }).wall)).toEqual(both);
    }
  });
  test('T자 칸막이로 나뉜 벽은 한 줄로 본다(벽 조각 끝을 넘어도 벽이 이어지면 된다)', () => {
    const a = doorScene(), it = a.item(), w = a.wall, mid = [w.a[0] + (w.b[0] - w.a[0]) * (it.t + 0.08), 0], cut = { ...w, b: mid }, rest = { ...w, id: 'rest', a: mid };
    const t = Math.abs(it.pos[0] - cut.a[0]) / Math.abs(cut.b[0] - cut.a[0]);
    const floor = { ...a.floor(), walls: [...a.floor().walls.filter(q => q.id !== w.id), cut, rest], items: [{ ...it, t }] };
    for (const flipH of [false, true]) expect(doorClash(floor, { ...it, t, flipH }).wall).toBe(false);
    const short = { ...floor, walls: floor.walls.filter(q => q.id !== 'rest') };   // 이어지는 조각이 없으면 그쪽으로는 못 연다
    expect([false, true].map(flipH => doorClash(short, { ...it, t, flipH }).wall).filter(Boolean)).toHaveLength(1);
  });
  test('열린 문짝이 옆 문을 막으면 hole · 창은 벽 앞 방식이면 괜찮고 벽 속 방식이면 걸린다', () => {
    const a = doorScene(), b = span(doorBox(a.item(), ONE)), x = b[1] - 4000 > 4000 - b[0] ? 5100 : 2900;
    const other = a.put('door-swing-900', x);
    expect(room(a).hole).toBe(true);
    updateItem(a.store, other, { hidden: true });
    expect(room(a).hole).toBe(false);
    a.put('window-slide-1200', x, { z: 900 });
    expect(room(a).hole).toBe(false);
    setDoor(a.store, a.door, { way: 'pocket' });
    expect(room(a).hole).toBe(true);
  });
  test('나란한 자동문 둘의 틀이 겹치면 서로 걸린다', () => {
    const a = doorScene(), b = a.put('door-slide-auto', 5300);
    expect([...floorClashes(a.floor())].sort()).toEqual([a.door, b].sort());
  });
});

describe('놓기 · 조작', () => {
  test('placeGhost가 자리 있는 쪽을 고르고 벽면까지 거리를 알려 준다 · 다른 문에는 없다', () => {
    const a = doorScene({ x: 4500 }), f = { ...a.floor(), items: [] }, p = productById('door-slide-auto');
    const left = placeGhost(f, p, [900, 120]), right = placeGhost(f, p, [8100, 120]);
    for (const g of [left, right]) { expect(g.faces).toEqual(ONE); expect(doorClash(f, g.item).wall).toBe(false); }
    expect(left.item.flipH).not.toBe(right.item.flipH);
    expect('faces' in placeGhost(f, productById('door-swing-900'), [4500, 120])).toBe(false);
  });
  test('setDoor · 방향 · 벽 반대쪽은 한 번에 되돌리기 한 단계, 같은 값이면 쓰지 않는다 · 다른 문은 건드리지 않는다', () => {
    const a = doorScene(), s0 = a.store.get();
    setDoor(a.store, a.door, { open: 0 }); setDoorWay(a.store, a.door, opensRight(a.item()));
    expect(a.store.get()).toBe(s0);
    setDoor(a.store, a.door, { open: 100 }); expect(a.item().door.open).toBe(100);
    a.store.undo(); expect(a.item().door.open).toBe(0);
    const was = opensRight(a.item());
    setDoorWay(a.store, a.door, !was); expect(opensRight(a.item())).toBe(!was);
    const b = span(doorBox(a.item(), ONE));
    flipDoorFace(a.store, a.door);
    expect(span(doorBox(a.item(), ONE)).slice(0, 2)).toEqual(b.slice(0, 2));   // 문짝이 들어가는 벽 자리는 그대로
    const c = doorScene({ id: 'door-swing-900' }), s1 = c.store.get();
    setDoor(c.store, c.door, { open: 50 }); flipDoorFace(c.store, c.door);
    expect(c.store.get()).toBe(s1);
  });
});

describe('2D 기호', () => {
  test('부채꼴이 아니라 벽을 따라 미는 기호: 호가 없고, 문짝 실선 하나와 점선 하나 · 열면 둘이 자리를 바꾼다', () => {
    const at = door => symbolParts('doorAuto', 1000, 40, { door, faces: ONE }), L = doorLayout(1000);
    const closed = at({ open: 0, way: 'face' }), open = at({ open: 100, way: 'face' });
    for (const p of [closed, open]) { expect(p.some(q => q.t === 'arc')).toBe(false); expect(p.filter(q => q.dash)).toHaveLength(1); }
    const leaf = p => p.find(q => q.fill === '#ffffff').x, ghost = p => p.find(q => q.dash).x;
    expect([leaf(closed), ghost(closed)]).toEqual([L.l0, L.l0 + L.travel]);
    expect([leaf(open), ghost(open)]).toEqual([L.l0 + L.travel, L.l0]);
    expect(closed.find(q => q.fill === 'body')).toMatchObject({ x: L.x0, y: 100, w: L.x1 - L.x0, h: DOOR.DEPTH });   // 벽면 앞 기계함
    expect(at({ open: 0, way: 'pocket' }).find(q => q.fill === '#ffffff').y).toBe(-DOOR.LEAF_T / 2);                  // 벽 한가운데
    expect(symbolSvg('doorAuto', 1000, 40)).toContain('stroke-dasharray');
  });
  test('라이브러리 타일 그림은 앞에서 본 모습 — 원 무늬 제품만 원이 있다', () => {
    expect(autoDoorThumb('door-slide-auto')).not.toContain('<circle');
    expect(autoDoorThumb('door-slide-auto-circle').match(/<circle/g)).toHaveLength(6);
  });
});

describe('2D에서 끌기', () => {
  const rig = a => { const view = { camera: { scale: 0.1 } }; return createItemDragger({ store: a.store, ui: createUiState(), view }); };
  test('개구부가 아니라 벽 앞 틀·기계함을 눌러도 잡히고, 끈 만큼만 옮겨진다(커서로 튀지 않는다 · 앞면 그대로)', () => {
    const a = doorScene(), d = rig(a), before = a.item(), b = span(doorBox(before, ONE)), end = [b[1] - 4000 > 4000 - b[0] ? b[1] - 60 : b[0] + 60, 200];
    expect(d.pick(end)?.id).toBe(a.door);
    d.start('items', [a.door], end);
    d.apply([end[0] + 500, end[1] + 30], {});
    d.finish();
    expect(a.item()).toMatchObject({ pos: [4500, 0], side: before.side, rot: before.rot, wallId: a.wall.id });
    const c = doorScene({ id: 'door-swing-900' });
    expect(rig(c).pick(end)).toBeNull();
  });
  test('벽 바깥으로 크게 끌면 앞면이 반대편으로 넘어간다', () => {
    const a = doorScene(), d = rig(a), was = a.item().side;
    d.start('items', [a.door], [4000, 180]); d.apply([4000, -100], {}); d.finish();
    expect(a.item().side).toBe(-was); expect(a.item().wallId).toBe(a.wall.id);
  });
});
