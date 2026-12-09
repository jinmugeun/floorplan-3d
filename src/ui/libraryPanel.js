import { CATEGORIES, PRODUCTS, productById, productsIn, searchProducts, sortProducts, fmtSize, ATTACH_LABELS, CATEGORY_COLORS } from '../products/catalog.js';
import { symbolSvg } from '../products/symbols.js';
import { autoDoorThumb } from '../products/doorSymbol.js';
import { steelDoorThumb } from '../products/steelDoorSymbol.js';
import { activeFloor } from '../state/schema.js';
import { esc } from '../util/html.js';
import { chipsHtml, wasChipFocused, refocusChip } from './libraryChips.js';
import { LIB_TAB_KITCHEN, LIB_MORE, LIB_MORE_LABEL } from './messages.js';

const key = id => `fav:${id}`;
// 즐겨찾기는 프로젝트 파일이 아니라 브라우저에 남긴다(계정이 없으므로). 저장이 막힌 브라우저에서도 죽지 않는다.
export const isFav = id => { try { return localStorage.getItem(key(id)) === '1'; } catch { return false; } };
export const toggleFav = id => { try { isFav(id) ? localStorage.removeItem(key(id)) : localStorage.setItem(key(id), '1'); } catch { /* 저장 불가 */ } };
export const favProducts = () => PRODUCTS.filter(p => isFav(p.id));

const TABS = [['ohouse', LIB_TAB_KITCHEN], ['fav', '즐겨찾기'], ['placed', '배치된 제품']];
// '전체' 그리드는 칩마다 앞의 몇 장만 보인다(계획 17 Task 4): 엑셀 급식기구 ~500장을 한꺼번에 그리면 DOM이 무겁다(타일마다 SVG) —
// 나머지는 칩의 [더 보기 (n)]으로 들어간다. 칩 하나를 고르면 그 칩의 타일은 전부다.
export const GRID_PER_CHIP = 12;

export function createLibraryPanel(container, { store, ui, onPick = () => {}, onDragEnd = () => {} }) {
  const st = { tab: 'ohouse', category: null, sub: null, q: '', sort: 'name', mode: 'place', replaceIds: [] };
  container.innerHTML = `
    <div class="tabs" data-part="tabs"></div>
    <p class="hint" data-part="note" hidden></p>
    <div data-part="chips"></div>
    <div class="lib-tools">
      <input type="search" name="q" placeholder="전체 검색 (이름·코드·태그)" aria-label="제품 검색">
      <select name="sort" aria-label="정렬"><option value="name">이름순</option><option value="size">크기순</option></select>
    </div>
    <div data-part="crumbs"></div>
    <div class="lib-list" data-part="list"></div>`;
  const part = n => container.querySelector(`[data-part="${n}"]`);

  const placedCounts = () => {
    const m = new Map();
    for (const i of activeFloor(store.get()).items) m.set(i.productId, (m.get(i.productId) ?? 0) + 1);
    return m;
  };
  function visible() {
    if (st.q.trim()) return sortProducts(searchProducts(st.q), st.sort);       // 검색은 항상 전체 검색(명세 LB-03)
    if (st.tab === 'fav') return sortProducts(favProducts(), st.sort);
    // 배치된 제품은 productById로 푼다(2026-11-27): 구입목록 엑셀에서 만든 프로젝트 제품은 카탈로그 목록(PRODUCTS) 밖이다
    if (st.tab === 'placed') { const m = placedCounts(); return sortProducts([...m.keys()].map(productById).filter(Boolean), st.sort); }
    // 칩이 없는 '전체'(§15.8)는 여기 오지 않는다 — renderList가 groupedHtml()로 먼저 그린다(계획 17 Task 4).
    return sortProducts(productsIn(st.category, st.sub), st.sort);
  }
  // 3D 표시 · 업체(2026-11-09 · 사용자 요청): 식별번호 엑셀은 이름·크기가 같아도 업체·옵션마다 식별번호가 따로라 같은 이름 타일이 여럿이다 —
  // 실사 3D 모델(asset)은 식별번호 하나에만 붙으므로 어느 타일인지 보이게 한다.
  function tileHtml(p, count) {
    const tint = CATEGORY_COLORS[p.category] ?? '#f4f6f8', vendor = p.extra?.vendor ?? '';
    return `<button type="button" class="tile" draggable="true" data-id="${p.id}" title="${esc(`${p.name} · ${p.attachLabel ?? ATTACH_LABELS[p.attach]}${vendor ? ` · ${vendor}` : ''}${p.asset ? ' · 실사 3D 모델' : ''}`)}">
      ${p.asset ? '<span class="tile-3d" aria-label="실사 3D 모델">3D</span>' : ''}
      <span class="tile-thumb" style="background:${esc(tint)}">${p.symbol === 'doorAuto' ? autoDoorThumb(p.id, 96) : p.symbol === 'doorSteel' ? steelDoorThumb(p.id, 96) : symbolSvg(p.symbol, p.size[0], p.size[1], { box: 96, solid: p.color })}</span>
      <span class="tile-name">${esc(p.name)}</span>
      <span class="tile-code muted">${esc(p.code)}${count ? ` · ${count}개` : ''}</span>
      ${vendor ? `<span class="tile-vendor muted">${esc(vendor)}</span>` : ''}
      <span class="tile-size muted">${fmtSize(p.size)}</span>
      <span class="fav ${isFav(p.id) ? 'on' : ''}" data-fav="${p.id}" role="button" tabindex="0" aria-label="즐겨찾기">★</span>
    </button>`;
  }
  function renderTabs() {
    part('tabs').innerHTML = TABS.map(([k, l]) => `<button type="button" data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('');
    const note = part('note');
    note.hidden = st.mode !== 'replace';
    note.textContent = '교체할 제품을 선택하세요. [Esc]를 누르면 취소됩니다.';
  }
  function renderCrumbs() {
    const c = part('crumbs');
    if (st.tab !== 'ohouse' || st.q.trim() || !st.category) { c.innerHTML = ''; return; }
    c.innerHTML = `<button type="button" data-up="1" class="crumb">‹ ${esc(st.category)}${st.sub ? ` / ${esc(st.sub)}` : ''}</button>`;
  }
  // 칩 행은 "급식기구" 탭에서만 뜻이 있다(즐겨찾기·배치된 제품은 카테고리 필터가 없다).
  function renderChips() {
    part('chips').innerHTML = st.tab === 'ohouse' && !st.q.trim() ? chipsHtml(CATEGORIES.map(c => c.name), { active: st.category }) : '';
  }
  // '전체' 그리드(검색·칩 없음): 칩마다 제목 + 앞 GRID_PER_CHIP장 + [더 보기 (n)].
  function groupedHtml() {
    return CATEGORIES.map(c => {
      const list = sortProducts(productsIn(c.name), st.sort);
      if (!list.length) return '';
      const more = list.length - GRID_PER_CHIP;
      return `<div class="lib-group"><h3>${esc(c.name)} <span class="muted">${list.length}</span></h3>
        <div class="tiles">${list.slice(0, GRID_PER_CHIP).map(p => tileHtml(p)).join('')}</div>
        ${more > 0 ? `<button type="button" class="lib-more" data-more="${esc(c.name)}" aria-label="${esc(LIB_MORE_LABEL(c.name, more))}">${esc(LIB_MORE(more))}</button>` : ''}</div>`;
    }).join('');
  }
  function renderList() {
    if (st.tab === 'ohouse' && !st.q.trim() && !st.category) { part('list').innerHTML = groupedHtml(); return; }
    const list = visible(), el = part('list');
    const counts = st.tab === 'placed' ? placedCounts() : null;
    const subs = st.tab === 'ohouse' && !st.q.trim() && st.category && !st.sub
      ? `<div class="subs">${[['', '전체'], ...(CATEGORIES.find(c => c.name === st.category)?.subs ?? []).map(s => [s, s])]
          .map(([v, l]) => `<button type="button" data-sub="${esc(v)}">${esc(l)}</button>`).join('')}</div>`
      : '';
    el.innerHTML = subs + (list.length
      ? `<div class="tiles">${list.map(p => tileHtml(p, counts?.get(p.id))).join('')}</div>`
      : `<p class="hint">해당하는 제품이 없습니다.</p>`);
  }
  function render() { renderTabs(); renderChips(); renderCrumbs(); renderList(); }

  const onClick = ev => {
    const fav = ev.target.closest('[data-fav]');
    if (fav) { ev.stopPropagation(); toggleFav(fav.dataset.fav); renderList(); return; }
    const tab = ev.target.closest('[data-tab]');
    if (tab) { st.tab = tab.dataset.tab; st.category = null; st.sub = null; render(); return; }
    if (ev.target.closest('[data-up]')) { if (st.sub) st.sub = null; else st.category = null; render(); return; }
    const catAll = ev.target.closest('[data-cat-all]');
    if (catAll) { const had = wasChipFocused(catAll); st.category = null; st.sub = null; render(); refocusChip(part('chips'), null, had); return; }
    const cat = ev.target.closest('[data-cat]');
    // 같은 칩을 다시 누르면 필터가 풀린다(§15.8) — 칩이 토글이라는 것을 누르면 바로 알 수 있다.
    if (cat) {
      const had = wasChipFocused(cat);
      st.category = st.category === cat.dataset.cat ? null : cat.dataset.cat; st.sub = null; render();
      refocusChip(part('chips'), st.category, had);
      return;
    }
    const more = ev.target.closest('[data-more]');
    // [더 보기]도 목록을 통째로 새로 그린다: 키보드로 눌렀으면 새로 켜진 칩으로 포커스를 옮기고, 깊은 묶음에서
    // 눌러 #panel이 아래로 내려가 있어도 탭·칩 행이 다시 보이게 한다(계획 17 Task 4 리뷰 I-1·I-2).
    if (more) {
      const had = document.activeElement === more;
      st.category = more.dataset.more; st.sub = null; render();
      try { part('tabs').scrollIntoView?.({ block: 'nearest' }); } catch { /* 스크롤 불가 환경 */ }   // 탭 바로 아래가 칩 행 — 둘 다 보인다
      refocusChip(part('chips'), st.category, had);
      return;
    }
    const sub = ev.target.closest('[data-sub]');
    if (sub) { st.sub = sub.dataset.sub || null; render(); return; }
    const tile = ev.target.closest('.tile');
    if (tile) {
      const p = productById(tile.dataset.id);
      if (!p) return;
      const mode = st.mode, itemIds = [...st.replaceIds];
      if (mode === 'replace') { st.mode = 'place'; st.replaceIds = []; renderTabs(); }
      onPick(p, { mode, itemIds });
    }
  };
  const onInput = ev => {
    // 검색 칸을 떠날 때의 change는 값이 그대로면 다시 그리지 않는다: 검색한 뒤 타일을 누르면 누르는 순간(blur → change) 타일이 새것으로 갈려 첫 클릭이 사라졌다(2026-12-03).
    if (ev.target.name === 'q' && ev.type === 'change' && st.q === ev.target.value) return;
    if (ev.target.name === 'q') { st.q = ev.target.value; renderChips(); renderCrumbs(); renderList(); return; } // 입력란은 다시 그리지 않아 포커스가 유지된다
    if (ev.target.name === 'sort') { st.sort = ev.target.value; renderList(); }
  };
  // §14.11: 끌어 놓기도 배치다. 드래그 중에는 무엇을 끌고 있는지 dataTransfer에서 읽을 수 없으므로
  // (dragover에서는 getData가 막혀 있다) ui 상태에 id를 실어 캔버스가 고스트를 그리게 한다.
  const onDragStart = ev => {
    const tile = ev.target.closest?.('.tile');
    const p = tile && productById(tile.dataset.id);
    if (!p) return;
    ev.dataTransfer?.setData('text/x-product', p.id);
    if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'copy';
    ui.set({ dragProduct: p.id });
  };
  // dragend는 드롭 성공·실패·[Esc] 취소를 가리지 않고 드래그 **소스**(이 타일)에서 일어난다.
  // 캔버스는 이 이벤트를 받을 수 없으므로(그래서 예전 view2d의 dragend 리스너는 죽은 코드였다)
  // 배선(app/dndActions.onDragEnd)에 알려 고스트·도구를 되돌릴 기회를 주고 나서 상태를 지운다.
  const onDragDone = () => { onDragEnd(); if (ui.get().dragProduct) ui.set({ dragProduct: null }); };
  container.addEventListener('click', onClick);
  container.addEventListener('input', onInput);
  container.addEventListener('change', onInput);
  container.addEventListener('dragstart', onDragStart);
  container.addEventListener('dragend', onDragDone);
  const unsub = store.subscribe(() => { if (st.tab === 'placed') renderList(); });
  render();
  return {
    destroy() { unsub(); container.removeEventListener('click', onClick); container.removeEventListener('input', onInput); container.removeEventListener('change', onInput); container.removeEventListener('dragstart', onDragStart); container.removeEventListener('dragend', onDragDone); container.innerHTML = ''; },
    setMode(mode, { itemIds = [] } = {}) { st.mode = mode; st.replaceIds = itemIds; renderTabs(); },
    get state() { return { ...st }; },
  };
}
