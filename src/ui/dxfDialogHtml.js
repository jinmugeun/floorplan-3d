// DXF 검토 대화상자의 틀(§18.6 · 2026-11-27 dxfDialog.js에서 뺐다 — 300줄 예산 · 구입목록 엑셀 칸을 더하며). 값은 부르는 쪽이 준다(설정 읽기는 dxfDialog.js).
import { esc } from '../util/html.js';
import { DXF_HEIGHT_RANGE } from './prefs.js';
import { UNITS } from './dxfNotes.js';
import { DXF_REGION_LABEL, DXF_NAME_DIVIDERS, DXF_EQUIPMENT_OPT, DXF_KITCHEN_WALLS } from './messages.js';
import { DXF_PURCHASE_OPT } from './purchaseMessages.js';

// §18.6이 글자로 정한 `기본 두께` 범위(층고 쪽 정본은 io/dxf/params.js HEIGHT_RANGE — prefs.js DXF_HEIGHT_RANGE가 재수출 · 2026-10-13 계획 16 · 최종 리뷰 F-6).
export const DXF_THICKNESS_RANGE = [50, 1000];

// 구입목록 엑셀(선택 · 2026-11-27): 고르면 곧바로 읽어 행 수·경고를 그 아래 줄에 적고, [가져오기]가 도면 번호대로 구입 제품으로 바꾼다(dxfPurchase.js).
export function dxfDialogHtml({ height, kitchenWalls, trace }) {
  return `<div class="modal-card dxf">
    <header><h2>DXF 가져오기</h2><button type="button" name="close" aria-label="닫기">✕</button></header>
    <p class="dxf-head" name="head"></p>
    <p class="error" name="error" hidden></p>
    <p class="hint" name="notice" hidden></p>
    <p class="hint" name="guide" hidden></p>
    <div class="dxf-body">
      <div class="dxf-col">
        <div class="toolbar"><input type="file" name="file" accept=".dxf" aria-label="DXF 파일"></div>
        <div class="dxf-layer-list" name="layers"></div>
        <div class="toolbar"><button type="button" name="wallOnly">벽 후보만</button><button type="button" name="all">전체</button><button type="button" name="auto">자동 판정 되돌리기</button></div>
      </div>
      <div class="dxf-col"><canvas name="preview" width="560" height="420" aria-label="추출 미리보기"></canvas></div>
      <div class="dxf-col dxf-opts">
        <label name="regionRow" hidden>${DXF_REGION_LABEL} <select name="region"></select></label>
        <label>층고<input type="number" name="height" min="${DXF_HEIGHT_RANGE[0]}" max="${DXF_HEIGHT_RANGE[1]}" step="10" value="${height}"> mm</label>
        <label>기본 두께 <input type="number" name="thickness" min="${DXF_THICKNESS_RANGE[0]}" max="${DXF_THICKNESS_RANGE[1]}" step="10" value="200"> mm</label>
        <label>단위 <select name="units">${UNITS.map(([n, v]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label>
        <label><input type="checkbox" name="preset" checked> 벽만 남기기</label>
        <label><input type="checkbox" name="openFaces" checked> 창·문 레이어의 긴 선도 벽면으로 쓰기</label>
        <label><input type="checkbox" name="autoNames" checked> 방 이름 자동</label>
        <label><input type="checkbox" name="nameDividers"> ${esc(DXF_NAME_DIVIDERS)}</label>
        <label><input type="checkbox" name="openings" checked> 문·창 배치</label>
        <label><input type="checkbox" name="equipment" checked> ${esc(DXF_EQUIPMENT_OPT)}</label>
        <label><input type="checkbox" name="kitchenWalls"${kitchenWalls ? ' checked' : ''}> ${esc(DXF_KITCHEN_WALLS)}</label>
        <label><input type="checkbox" name="trace"${trace ? ' checked' : ''}> 원 도면을 배경으로 남기기</label>
        <label class="dxf-purchase">${esc(DXF_PURCHASE_OPT)}<input type="file" name="purchase" accept=".xlsx,.xls,.xlsm" aria-label="${esc(DXF_PURCHASE_OPT)}"></label>
        <p class="muted tiny" name="purchaseInfo" hidden></p>
        <p class="dxf-nums" name="nums"></p>
        <p class="warn" name="warn" hidden></p>
        <p class="warn" name="unmatched" hidden></p>
        <p class="muted" name="hist"></p>
        <p class="muted tiny" name="ms"></p>
      </div>
    </div>
    <div class="dxf-progress" name="progress" hidden><div class="bar"><i name="bar"></i></div><span name="step"></span></div>
    <footer><button type="button" name="cancel">취소</button><button type="button" name="import" disabled>가져오기</button></footer>
  </div>`;
}
