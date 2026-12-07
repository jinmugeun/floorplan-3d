// 속성 패널의 자동 슬라이딩도어 칸(2026-12-03): 열림 · 열리는 방향 · 문짝 방식 · 유리 · 글자. 3D의 문 아래 줄(view3d/doorBar.js)과 같은 글자·같은 함수다.
import { activeFloor } from '../state/schema.js';
import { setDoor, setDoorWay, flipDoorFace } from '../state/doorOps.js';
import { isAutoDoor, isDoubleDoor, opensRight, DOOR } from '../geom/autoDoor.js';
import { doorClash } from '../geom/doorClash.js';
import { field } from './fieldUtils.js';
import { toast } from './toast.js';
import { esc } from '../util/html.js';
import { DOOR_CLASH_ITEMS, DOOR_CLASH_WALL, DOOR_CLASH_PATH, DOOR_CLASH_SAME, DOOR_CLASH_HOLE, LOCKED_ITEM_EDIT } from './messages.js';

export const OPEN_STEPS = [[0, '닫힘'], [50, '반쯤'], [100, '열림']];
export const WAY_LABELS = { face: '벽 앞으로 밀림', pocket: '벽 속으로 들어감' }, GLASS_LABELS = { clear: '맑은 유리', circle: '원 무늬' };
// 문이 열릴 자리에 걸리는 것을 한 줄씩 말한다.
export const clashLines = c => [c.items.length ? DOOR_CLASH_ITEMS(c.items.length) : '', c.path ? DOOR_CLASH_PATH : '', c.same ? DOOR_CLASH_SAME : '', c.wall ? DOOR_CLASH_WALL : '', c.hole ? DOOR_CLASH_HOLE : ''].filter(Boolean);

const options = (labels, now) => Object.entries(labels).map(([v, l]) => `<option value="${v}" ${v === now ? 'selected' : ''}>${l}</option>`).join('');
const press = (name, v, label, on) => `<button type="button" name="${name}" data-v="${v}" aria-pressed="${on}">${label}</button>`;

export function doorRowsHtml(floor, it, { clash = true } = {}) {
  if (!isAutoDoor(it)) return '';
  const d = it.door, right = opensRight(it), one = !isDoubleDoor(it);   // 양개(2026-12-07)는 가운데에서 갈라진다 — 방향 · 벽 반대쪽 · 문짝 방식이 없다
  return `${clash ? clashLines(doorClash(floor, it)).map(t => `<p class="error">${t}</p>`).join('') : ''}
        <h3>문 열기</h3>
        <div class="row three">${OPEN_STEPS.map(([v, l]) => press('doorOpen', v, l, d.open === v)).join('')}</div>
        ${one ? `<h3>열리는 방향 (문 앞에서 볼 때)</h3>
        <div class="row">${press('doorWay', 'left', '◀ 왼쪽', !right)}${press('doorWay', 'right', '오른쪽 ▶', right)}</div>
        <div class="row one"><button type="button" name="doorFace">벽 반대쪽으로 옮기기</button></div>
        ${field('문짝', `<select name="doorLeaf">${options(WAY_LABELS, d.way)}</select>`)}` : ''}
        ${field('유리', `<select name="doorGlass">${options(GLASS_LABELS, d.glass)}</select>`)}
        ${field('유리 글자', `<input type="text" name="doorText" maxlength="${DOOR.TEXT_MAX}" value="${esc(d.text)}" placeholder="예: 조리실">`)}`;
}

const target = (store, sel) => { const it = sel?.type === 'item' ? activeFloor(store.get()).items.find(x => x.id === sel.id) : null; return isAutoDoor(it) ? it : null; };
const KEYS = { doorLeaf: 'way', doorGlass: 'glass', doorText: 'text' };
// 칸 하나. 자기 칸이 아니면 false(propsPanel이 다음 처리기로 넘긴다).
export function applyDoorField(store, sel, el) {
  const key = KEYS[el?.name];
  if (!key) return false;
  const it = target(store, sel);
  if (it?.locked) toast(LOCKED_ITEM_EDIT);
  else if (it) setDoor(store, it.id, { [key]: key === 'text' ? el.value.trim() : el.value });
  return true;
}
export function doorRowsClick(store, sel, el) {
  const name = el?.name;
  if (!['doorOpen', 'doorWay', 'doorFace'].includes(name)) return false;
  const it = target(store, sel);
  if (!it) return true;
  if (name === 'doorOpen') setDoor(store, it.id, { open: Number(el.dataset.v) });   // 여닫기는 잠긴 문도 된다(자리를 바꾸지 않는다)
  else if (it.locked) toast(LOCKED_ITEM_EDIT);
  else if (name === 'doorWay') setDoorWay(store, it.id, el.dataset.v === 'right');
  else flipDoorFace(store, it.id);
  return true;
}
