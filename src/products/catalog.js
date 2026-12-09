// 제품 카탈로그(순수 데이터). 2D는 symbol로 선화를 그리고, 3D는 shape가 있으면 스테인리스 형상(view3d/shapes), 없으면 예전 조합 형상이다.
// size = [너비 w(좌우), 깊이 d(앞뒤), 높이 h] mm. zDefault = "바닥으로부터의 높이"(item.z) 기본값.
// opening이 있는 제품(문·창·개구부)은 벽에 그 크기의 구멍을 뚫는다(opening.sill = zDefault).
// 2026-10-20 · 계획 17 Task 3: 카탈로그 = [남는 기존 21종(+ 2026-10-26 공기질 함체 = 22) · 식별번호 엑셀 급식기구(catalogKitchen.js) · 숨김 단종(catalogLegacy.js)].
//  - PRODUCTS는 숨김까지 전부다: '배치된 제품' 탭·즐겨찾기·조회(productById)가 쓴다. 라이브러리의 칩·'전체'·검색은 isListed(숨김 제외)만 본다.
//  - 남는 기존 제품의 카테고리는 칩 이름으로 옮겼다: 문·창·기둥·개구부 → '건축 요소', 디퓨저·팬·환기캡 → '후드·환기'. 도면 기구(catalogDrawing.js)는
//    '도면 기구' 그대로 숨김(견적표 DRAWING_CATEGORY 규칙 — estimate.js).
// asset(계획 15): 실사 3D 모델이 있는 제품 — 숨김 단종(시드 7종 · 계획 15b 생성 2종)과 학교 구입 제품(계획 20 · kitchenAssets.js — 계획 17 D4
// "새 화면은 생성 모델을 쓰지 않는다"를 구입목록 제품에 한해 바꿨다: 앱 화면 비교에서 형상보다 나은 생성 모델만 붙인다).
import { DRAWING_PRODUCTS, DRAWING_PRICES } from './catalogDrawing.js';
import { LEGACY_PRODUCTS, LEGACY_PRICES } from './catalogLegacy.js';
import { KITCHEN_PRODUCTS, PURCHASE_PRODUCTS, KITCHEN_PRICES, KITCHEN_CATEGORIES } from './catalogKitchen.js';
import { expandProjectProducts } from './projectProducts.js';
import { TRENCH_WIDTHS, trenchId } from '../geom/trench.js';
import { GRATING_SIZES, gratingId } from '../geom/grating.js';
import { COVER_ID, BAR_ID, DIVIDER_ID, DIVIDER_COLOR, TRANSOM_ID } from '../geom/finish.js';

const BUILDING = { name: '건축 요소', subs: ['문', '창문', '기둥', '개구부', '트렌치', '그레이팅', '마감'] };
const VENT_PARTS = ['디퓨저', '팬', '환기캡', '공기질'];
// 칩 10개: 엑셀 9개(후드·환기 끝에 환기 부속 하위 셋 + 공기질) + 건축 요소.
export const CATEGORIES = [
  ...KITCHEN_CATEGORIES.map(c => (c.name === '후드·환기' ? { name: c.name, subs: [...c.subs, ...VENT_PARTS] } : c)),
  BUILDING,
];

// 카테고리 색(라이브러리 타일 썸네일 배경). 심벌 선화가 잘 보이게 옅은 색만 쓴다.
// 숨김 단종 제품의 옛 카테고리 색도 남긴다 — '배치된 제품' 탭에 그 타일이 나올 수 있다.
export const CATEGORY_COLORS = {
  '조리': '#eef1f4', '세척·소독': '#eaf0f3', '냉장·냉동': '#e9f0f5', '싱크·조리대': '#edf0f2', '배식': '#f3efe6',
  '후드·환기': '#e9eef2', '운반·보관': '#eef0f2', '가구·사무': '#f3ece1', '위생·기타': '#eef2ef', '건축 요소': '#f6efe2',
  // 숨김 단종(옛 카테고리)
  '문/창문': '#f6efe2', '가전': '#eef1f4', '침대/매트리스': '#f5efe6', '드레스룸/행거': '#f3ece1', '수납가구': '#f2f0ea', '소파': '#eef0f4',
  '책상/테이블': '#f3ece1', '의자/스툴': '#f1ece4', '화장대/거울': '#f0f2f4', '주방싱크/욕실': '#eaf0f3', '조명': '#fdf6dd', '구조물': '#eceef0',
  '환기 설비': '#e9eef2', '도면 기구': '#eef0f2',
};

export const SYMBOL_NAMES = ['box', 'bed', 'sofa', 'table', 'chair', 'door', 'window', 'column', 'columnRound', 'circle', 'sink', 'range', 'fridge', 'lamp', 'hood', 'appliance', 'diffuser', 'fan', 'ventcap', 'trench', 'grating', 'doorAuto', 'doorSteel', 'divider'];

export const ATTACH_LABELS = { floor: '바닥에 서있는 제품', floorLay: '바닥에 깔리는 제품', wall: '벽에 붙는 제품', ceiling: '천장에 붙는 제품' };

// 남는 기존 제품의 단가(원 · 정적 — 명세 §17). 구조물(기둥·개구부)은 사는 물건이 아니라 도면 요소라 0원이다.
const KEPT_PRICES = {
  'door-swing-900': 180000, 'door-swing-1000': 190000, 'door-double-1800': 360000, 'door-slide-1500': 420000, 'door-pocket-900': 390000, 'door-slide-900': 300000,
  'door-slide-auto': 0, 'door-slide-auto-circle': 0, 'door-slide-auto-double': 0,   // 단가 미정(2026-12-03 · 양개 2026-12-07)
  'door-steel-double': 0, 'door-steel-double-net': 0,   // 단가 미정(철문 · 방충망 2026-12-08)
  'window-slide-1200': 260000, 'window-slide-1800': 380000, 'window-fix-600': 140000,
  'column-square': 0, 'column-round': 0, 'opening-pass': 0,
  'diffuser-650': 120000, 'diffuser-650-350': 95000, 'diffuser-500-350': 85000,
  'fan-exhaust-700': 2600000, 'fan-supply-filter': 3100000, 'fan-wall-500': 380000,
  'ventcap-100': 35000, 'ventcap-150': 45000,
  'aq-enclosure': 0,   // 단가 미정(2026-10-26 — 사용자 확인 대기)
  'fryer-ultrasonic-stand': 0,   // 단가 미정(2026-11-16)
  ...Object.fromEntries(TRENCH_WIDTHS.map(w => [trenchId(w), 0])),   // 트렌치 덮개 단가 미정(2026-12-01 — 사용자 확인 대기)
  ...Object.fromEntries(GRATING_SIZES.map(s => [gratingId(s), 0])),   // 그레이팅 단가 미정(2026-12-01)
  [COVER_ID]: 0, [BAR_ID]: 0, [DIVIDER_ID]: 0, [TRANSOM_ID]: 0,   // 마감재 단가 미정(2026-12-08 · 상부 유리창 2026-12-09)
};
// 이름은 그대로 PRICES다 — 읽는 쪽(견적서·테스트)이 바뀌지 않는다.
export const PRICES = { ...KEPT_PRICES, ...KITCHEN_PRICES, ...LEGACY_PRICES, ...DRAWING_PRICES };

const P = (id, name, code, category, sub, size, attach, symbol, extra = {}) =>
  ({ id, name, code, category, sub, size, attach, symbol, zDefault: 0, color: '#cfd4da', kind: 'product', tags: '', price: PRICES[id] ?? 0, ...extra });
const hole = (kind, w, h, sill, color) => ({ kind, color, zDefault: sill, opening: { w, h, sill } });
export const WINDOW_COLOR = '#9fd3e3';   // 창 유리 색(미닫이창 · 고정창 — 퇴식구 상부 유리창 유리도 이 색 · view3d/transom3d.js)

const B = BUILDING.name, V = '후드·환기';
const KEPT_BASE = [
  // 건축 요소 — 문
  P('door-swing-900', '여닫이문 900', 'DR-0900', B, '문', [900, 40, 2100], 'wall', 'door', { ...hole('door', 900, 2100, 0, '#b98a54'), tags: '문 방문 여닫이' }),
  P('door-swing-1000', '여닫이문 1000', 'DR-1000', B, '문', [1000, 40, 2100], 'wall', 'door', { ...hole('door', 1000, 2100, 0, '#b98a54'), tags: '문 현관문 여닫이' }),
  P('door-double-1800', '양여닫이문 1800', 'DR-1800', B, '문', [1800, 40, 2100], 'wall', 'door', { ...hole('door', 1800, 2100, 0, '#b98a54'), tags: '문 양문 쌍문' }),
  P('door-slide-1500', '미닫이문 1500', 'DR-S150', B, '문', [1500, 40, 2100], 'wall', 'door', { ...hole('door', 1500, 2100, 0, '#b98a54'), tags: '문 미닫이 슬라이딩' }),
  // 외미닫이 900(2026-10-12): 벽 면을 따라 미끄러지는 외짝. DXF의 외미닫이 기호(신상중 A-DOOR 문짝 선 + 미닫이 화살표)가 이 제품으로 앉는다.
  P('door-slide-900', '미닫이문 900', 'DR-S090', B, '문', [900, 40, 2100], 'wall', 'door', { ...hole('door', 900, 2100, 0, '#b98a54'), tags: '문 미닫이 외미닫이 슬라이딩' }),
  // 포켓 미닫이(2026-10-06): 벽 속 주머니로 들어가는 외짝. DXF 창·문 블록의 "문_슬라이딩 포켓 900"이 이 제품으로 앉는다.
  P('door-pocket-900', '포켓 미닫이문 900', 'DR-P090', B, '문', [900, 40, 2100], 'wall', 'door', { ...hole('door', 900, 2100, 0, '#b98a54'), tags: '문 포켓 미닫이 슬라이딩 벽속' }),
  // 자동 슬라이딩도어(2026-12-03 · 사용자 사진 2장 — geom/autoDoor.js): 벽 앞 레일을 따라 밀리는 외짝 유리문. 크기 = 지나가는 개구부(틀·기계함은 그 밖이다).
  // 열림 · 방향 · 벽 속으로 들어가는 방식 · 유리 글자는 아이템의 door가 갖는다. id가 door-slide로 시작해 DXF로는 미닫이(SLIDING)로 나간다.
  ...[['door-slide-auto', '자동 슬라이딩도어 (맑은 유리)', 'DR-A100'], ['door-slide-auto-circle', '자동 슬라이딩도어 (원 무늬 유리)', 'DR-A100C']].map(([id, name, code]) =>
    P(id, name, code, B, '문', [1000, 40, 2100], 'wall', 'doorAuto', { ...hole('door', 1000, 2100, 0, '#c9ced3'), tags: '자동문 자동 슬라이딩도어 슬라이드도어 문 미닫이 유리문 스텐 스테인리스 센서 조리실 교실' })),
  // 자동 양개 슬라이딩도어(2026-12-07 · 사용자 사진): 벽 구멍 안에 [고정 유리 | 문짝 | 문짝 | 고정 유리] · 가운데에서 두 짝이 양옆 고정 유리 뒤로 갈라진다.
  // 크기 = 벽 구멍 = 고정 유리까지 전체(기계함도 구멍 안 위쪽) — 다 열면 가운데 절반쯤(3600이면 1730)이 트인다.
  P('door-slide-auto-double', '자동 양개 슬라이딩도어 (양옆 고정 유리)', 'DR-A360W', B, '문', [3600, 40, 2300], 'wall', 'doorAuto', { ...hole('door', 3600, 2300, 0, '#c9ced3'), tags: '자동문 양개 양개형 양쪽 두짝 갈라지는 자동 슬라이딩도어 슬라이드도어 유리문 고정유리 픽스 스텐 센서 출입구 현관 식당 급식실' }),
  // 양여닫이 철문(2026-12-08 · 사용자 사진 2장 — 전처리실 출입문 · geom/steelDoor.js): 아이보리 두 짝이 뒤로 열린다 · 방충망문(흰 틀 다이아몬드 망 4짝 접이)은 달고 뗄 수 있다.
  // 두 제품은 방충망이 처음부터 달렸는지만 다르다. 크기 = 벽 구멍. id가 door-로 시작해 DXF로는 문(DR)으로 나간다.
  ...[['door-steel-double', '양여닫이 철문 1800', 'DR-ST180', '철문 스틸도어 철제문 양여닫이 양문 쌍문 여닫이 출입문 전처리실 조리실 급식실 창고'],
    ['door-steel-double-net', '양여닫이 철문 + 방충망문 1800', 'DR-ST180N', '철문 스틸도어 철제문 양여닫이 양문 쌍문 방충망 방충망문 방충문 모기장 방범망 접이 폴딩 출입문 전처리실 조리실 급식실']].map(([id, name, code, tags]) =>
    P(id, name, code, B, '문', [1800, 40, 2100], 'wall', 'doorSteel', { ...hole('door', 1800, 2100, 0, '#e7e2d1'), tags })),
  // 건축 요소 — 창
  P('window-slide-1200', '미닫이창 1200', 'WD-1200', B, '창문', [1200, 40, 1200], 'wall', 'window', { ...hole('window', 1200, 1200, 900, WINDOW_COLOR), tags: '창 창문 미닫이' }),
  P('window-slide-1800', '미닫이창 1800', 'WD-1800', B, '창문', [1800, 40, 1200], 'wall', 'window', { ...hole('window', 1800, 1200, 900, WINDOW_COLOR), tags: '창 창문 거실창' }),
  P('window-fix-600', '고정창 600', 'WD-0600', B, '창문', [600, 40, 600], 'wall', 'window', { ...hole('window', 600, 600, 1200, WINDOW_COLOR), tags: '창 고정창 픽스창' }),
  // 건축 요소 — 기둥·개구부
  P('column-square', '사각 기둥', 'SR-CS', B, '기둥', [400, 400, 2300], 'floor', 'column', { kind: 'column', color: '#b6bdc4', tags: '기둥 사각 구조물' }),
  P('column-round', '원형 기둥', 'SR-CR', B, '기둥', [400, 400, 2300], 'floor', 'columnRound', { kind: 'column', color: '#b6bdc4', tags: '기둥 원형 구조물' }),
  P('opening-pass', '개구부', 'SR-OP', B, '개구부', [900, 40, 2100], 'wall', 'window', { ...hole('opening', 900, 2100, 0, '#e9e6e0'), tags: '개구부 통로 구멍' }),
  // 건축 요소 — 트렌치(2026-12-01 · 사용자 사진 IMG_8203 + 규격 800×150·200·250·300): 조리실 바닥 배수로 덮개. 한 아이템 = 트렌치 한 줄 —
  // 길이(너비 칸)를 늘이면 덮개가 800마다 되풀이된다(3D view3d/inset3d.js · 2D 기호 trench). 바닥과 평평하고(턱 없음 — 윗면이 바닥 높이) 기구와 충돌로
  // 세지 않는다(geom/trench.js). 두께 10 = 아이템 크기 하한(ITEM_RANGE.size) — 3D는 윗면만 그린다.
  ...TRENCH_WIDTHS.map(w => P(trenchId(w), `경량 논슬립 트렌치 덮개 800×${w}`, `TR-800-${w}`, B, '트렌치', [800, w, 10], 'floorLay', 'trench',
    { color: '#5f6266', tags: '트렌치 트렌치커버 덮개 뚜껑 그레이팅 배수로 배수 논슬립 미끄럼방지 경량 텅스텐 조리실 바닥' })),
  // 건축 요소 — 그레이팅(2026-12-01 · 사용자 사진 IMG_8204 · 국솥 앞 550×500 + 여러 크기): 스테인리스 틀 + 살 + 가로대를 그린 판(view3d/inset3d.js).
  // 트렌치 덮개처럼 바닥과 평평하고(턱 없음) 충돌로 세지 않는다(geom/grating.js isFloorInset). 크기는 자유롭게 바꾼다(살 개수가 따라 바뀐다).
  ...GRATING_SIZES.map(([w, d]) => P(gratingId([w, d]), `스텐 그레이팅 ${w}×${d}`, `GR-${w}-${d}`, B, '그레이팅', [w, d, 10], 'floorLay', 'grating',
    { color: '#c9ced3', tags: '그레이팅 스텐 스테인리스 배수 집수정 집수 덮개 뚜껑 국솥 트렌치 조리실 바닥' })),
  // 건축 요소 — 마감(2026-12-08 · 사용자 사진 KakaoTalk_20261123_161932753_01 — 세척실 퇴식구 · geom/finish.js): 퇴식대 커버 · 스텐바는 스테인리스 판으로 싼 상자
  // (형상 sheet — 얇거나 낮아도 판·작업대 꼴로 바꾸지 않는다) · 재료분리대는 트렌치처럼 바닥에 묻힌 띠(view3d/inset3d.js · 색 = 아이템 색).
  P(COVER_ID, '퇴식대 커버', 'FN-CV', B, '마감', [1800, 30, 760], 'floor', 'box', { shape: 'sheet', color: '#c9ced3', tags: '퇴식대 퇴식구 커버 덮개 가림판 앞판 스텐 스테인리스 판 마감 세척실 잔반처리대 세정대' }),
  P(BAR_ID, '스텐바', 'FN-BAR', B, '마감', [200, 200, 2400], 'floor', 'box', { shape: 'sheet', color: '#c9ced3', tags: '스텐바 스텐 스테인리스 기둥 커버 벽 끝 모서리 코너 코너가드 마감 퇴식구' }),
  P(DIVIDER_ID, '재료분리대 40', 'FN-DV40', B, '마감', [1000, 40, 10], 'floorLay', 'divider', { color: DIVIDER_COLOR, tags: '재료분리대 분리대 경계 바닥 마감 띠 스텐 스테인리스 에폭시 테라조 세척실 식당 40' }),
  // 퇴식구 상부 유리창(2026-12-09 · 사용자 스크린샷 — geom/finish.js · 앉을 자리 geom/transomSeat.js): 판 스테인리스 틀 + 유리 칸(너비 800마다 · view3d/transom3d.js).
  // 바닥 제품(2100 높이에 뜬다 — 벽 없이도 놓인다)이고 놓는 자리가 모양을 정한다: 스텐바·기둥 사이면 그 틈을 꽉 채우고 · 벽 위면 창처럼 벽 속(구멍) · 아니면 그 자리.
  P(TRANSOM_ID, '퇴식구 상부 유리창 (스텐 틀)', 'FN-TG', B, '마감', [2400, 200, 600], 'floor', 'window', { zDefault: 2100, color: '#c9ced3', attachLabel: '스텐바·기둥 사이에 맞춤 · 벽에 대면 벽 속', tags: '퇴식구 상부 유리창 유리 창 창문 고정창 픽스 픽스창 란마 상부창 스텐 스테인리스 틀 마감 세척실 식당 배식구' }),
  // 후드·환기 — 환기 부속(명세 §11.1). kind: 'equipment' + equip 씨앗 → createItem이 item.props로 옮긴다. 후드는 엑셀 제품이다.
  P('diffuser-650', '디퓨저 650×650', 'VD-6565', V, '디퓨저', [650, 650, 100], 'ceiling', 'diffuser', { kind: 'equipment', equip: { type: 'diffuser', a: 650, b: 650, cmh: 3200 }, color: '#e6eaef', tags: '디퓨저 급기 배기 천장' }),
  P('diffuser-650-350', '디퓨저 650×350', 'VD-6535', V, '디퓨저', [650, 350, 100], 'ceiling', 'diffuser', { kind: 'equipment', equip: { type: 'diffuser', a: 650, b: 350, cmh: 1500 }, color: '#e6eaef', tags: '디퓨저 급기 배기 천장' }),
  P('diffuser-500-350', '디퓨저 500×350', 'VD-5035', V, '디퓨저', [500, 350, 100], 'ceiling', 'diffuser', { kind: 'equipment', equip: { type: 'diffuser', a: 500, b: 350, cmh: 1000 }, color: '#e6eaef', tags: '디퓨저 급기 배기 천장' }),
  P('fan-exhaust-700', '배기팬(소음챔버 700)', 'VF-E700', V, '팬', [700, 700, 700], 'floor', 'fan', { kind: 'equipment', equip: { type: 'fan', flow: 'exhaust', chamber: [700, 700, 700] }, color: '#9aa3ab', tags: '팬 배기 송풍기 챔버' }),
  P('fan-supply-filter', '급기 필터팬', 'VF-SF', V, '팬', [700, 700, 700], 'floor', 'fan', { kind: 'equipment', equip: { type: 'fan', fanId: 'FB', flow: 'supply', chamber: [700, 700, 700] }, color: '#9aa3ab', tags: '팬 급기 필터 송풍기' }),
  P('fan-wall-500', '벽부형 환기팬', 'VF-W500', V, '팬', [500, 500, 300], 'wall', 'fan', { kind: 'equipment', equip: { type: 'fan', fanId: 'F-1', flow: 'exhaust', chamber: [500, 500, 300] }, zDefault: 2000, color: '#9aa3ab', tags: '팬 벽부 환기 배기' }),
  P('ventcap-100', 'STS 환기캡 Ø100', 'VP-100', V, '환기캡', [100, 100, 100], 'wall', 'ventcap', { kind: 'equipment', equip: { type: 'ventcap', dia: 100 }, zDefault: 2200, color: '#c6ccd2', tags: '환기캡 캡 벽 배기' }),
  P('ventcap-150', 'STS 환기캡 Ø150', 'VP-150', V, '환기캡', [150, 150, 150], 'wall', 'ventcap', { kind: 'equipment', equip: { type: 'ventcap', dia: 150 }, zDefault: 2200, color: '#c6ccd2', tags: '환기캡 캡 벽 배기' }),
  // 후드·환기 — 공기질 함체(2026-10-26 · 사용자 CAD 그림 1~10 + 외형도 DXF · 외형 510×217×310): 벽에 거는 센서 함체. 형상 enclosure(view3d/shapes/enclosure.js)
  // · asset(2026-11-13 · 사용자 선택 — 생성 형상보다 반듯): 도면 치수 상자 + 양옆 통풍구 덮개 형상에 실물 사진 6장을 질감으로(public/models/aq-enclosure.glb), 못 읽으면 형상 enclosure
  //   2026-11-16: 관측창을 70 mm 파고 센서 4개를 상자로 · 경첩 2개 · 잠금쇠 · 정면 볼트 8개(3 mm)를 형상으로 · 정면 사진의 휴대폰 반사를 지움(502 삼각형)
  // · assetOverhang: 덮개가 몸체(510) 밖으로 28 mm씩 나온다 — 모델은 566 폭으로 서고 몸체가 510에 맞는다(itemAssets.fitClone)
  //   깊이 1.5: 정면 볼트 머리 3 mm를 양쪽 1.5로 나눠 몸체 깊이 217을 지킨다(가운데가 1.5 mm 뒤로 가 벽에 묻힌다 — 눈에 안 띄는 값)
  // · 스테인리스 몸체 + 어두운 관측창(사용자 선택 — 렌더 비교) · 아랫면 1,200(호흡선 1.2~1.5 m에 함체 가운데 1,355가 든다) · DXF 평면 블록 AQ_BOX_PLAN(equipVocab.js).
  P('aq-enclosure', '공기질 함체', 'AQ-EN510', V, '공기질', [510, 217, 310], 'wall', 'box', { shape: 'enclosure', asset: 'aq-enclosure', assetOverhang: [28, 1.5, 0], zDefault: 1200, tags: '공기질 함체 공기질함체 측정 센서 모니터링 미세먼지 이산화탄소 CO2 벽부' }),
  // 조리 › 부침기 — 초음파 튀김봉(2026-11-16 · Zerone 초음파 튀김기 스탠드 · 사용자 실물 사진 6장 + 줄자 실측): 바퀴 달린 스탠드에 제어함·트레이를 달고,
  // ㄱ자 팔 끝 주름관에 진동자를 매달아 튀김기 기름에 담근다. 모델(public/models/fryer-ultrasonic-stand.glb)은 치수로 지은 형상 + 제어함 정면·진동자만 사진 질감.
  // · size = 모델 전체 범위: 가로 877(받침 왼쪽 끝 ~ 팔 끝 — 기둥이 가운데가 아니다) · 깊이 480(받침 다섯 발) · 높이 1,465(팔 꼭대기 · 실측 ①)
  // · 제어함 26 × 37 × 17 cm · 아랫면 69.5 cm(트레이가 제어함 위에 얹힌 사진으로 계산 — 사용자 동의) · 팔 62 cm · 진동자 26 cm
  P('fryer-ultrasonic-stand', '초음파 튀김봉', 'UF-ST1465', '조리', '부침기', [877, 480, 1465], 'floor', 'box', { asset: 'fryer-ultrasonic-stand', color: '#3a3f46', tags: '초음파 튀김봉 튀김기 튀김 기름 산패 오일 스탠드 이동식 Zerone 제로원' }),
];
// 도면 기구(DXF 가져오기의 일반 상자)는 남기되 숨긴다 — 사람이 라이브러리에서 고를 물건이 아니다(가져온 기구가 서는 자리).
const KEPT = [...KEPT_BASE, ...DRAWING_PRODUCTS.map(p => ({ ...p, hidden: true }))];
export const KEPT_IDS = /* @__PURE__ */ KEPT.map(p => p.id);   // 테스트 전용 — 앱 번들에 남지 않게(계획 17 최종 리뷰 M-1)
export const PRODUCTS = [...KEPT, ...KITCHEN_PRODUCTS, ...PURCHASE_PRODUCTS, ...LEGACY_PRODUCTS];

export const isListed = p => !!p && !p.hidden;
const LISTED = PRODUCTS.filter(isListed);
const byId = new Map(PRODUCTS.map(p => [p.id, p]));
// 프로젝트 제품(2026-11-27 · 구입목록 엑셀 자동 배치 — projectProducts.js): 엑셀에서 만든 제품은 그 프로젝트에 든다(project.products). 앱(main.js)이
// setProjectProducts(() => store.get().products)로 지금 프로젝트를 잇는다 — 견적·2D·3D·속성 패널이 모두 productById를 지나므로 이 한 곳이면 된다(워커·테스트는
// 잇지 않아 카탈로그만). 차례 = 카탈로그(학교 구입 제품 빼고) → 지금 프로젝트 → 학교 구입 제품(purchaseData): 다른 학교 프로젝트의 ss-41 · 변형 id는
// 그 프로젝트 것이 이기고, 엑셀 카탈로그·문·창은 프로젝트가 가리지 못한다. 펼친 목록은 기록 배열이 바뀔 때만 다시 만든다(같은 내용이면 그대로).
const SCHOOL_IDS = new Set(PURCHASE_PRODUCTS.map(p => p.id));
let source = null, seen, seenKey = '', local = new Map();
export function setProjectProducts(fn) { source = typeof fn === 'function' ? fn : null; seen = undefined; seenKey = ''; local = new Map(); }
function projectProduct(id) {
  const list = source?.();
  if (list !== seen) {
    seen = list;
    const key = Array.isArray(list) && list.length ? JSON.stringify(list) : '';
    if (key !== seenKey) { seenKey = key; local = new Map(expandProjectProducts(list).map(p => [p.id, p])); }
  }
  return local.get(id);
}
export const productById = id => { const g = byId.get(id); return (g && !SCHOOL_IDS.has(id) ? g : projectProduct(id) ?? g) ?? null; };
export const productsIn = (category, sub = null) => LISTED.filter(p => p.category === category && (!sub || p.sub === sub));

// 명세 LB-03: 카테고리 안에 들어가 있어도 항상 전체를 검색한다(오늘의집의 불편 개선). 숨김 단종은 찾지 않는다.
export function searchProducts(q) {
  const s = String(q ?? '').trim().toLowerCase();
  if (!s) return [];
  return LISTED.filter(p => `${p.name} ${p.code} ${p.category} ${p.sub} ${p.tags}`.toLowerCase().includes(s));
}
export function sortProducts(list, by = 'name') {
  const vol = p => p.size[0] * p.size[1] * p.size[2];
  return [...list].sort((a, b) => (by === 'size' ? vol(a) - vol(b) : a.name.localeCompare(b.name, 'ko')));
}
// 설비 제품 id 목록(샘플·테스트·풍량 집계가 "이것이 설비다"를 카탈로그에서 한 번에 읽는다) — 숨김 단종 설비도 든다(옛 프로젝트의 풍량).
export const EQUIP_PRODUCT_IDS = /* @__PURE__ */ PRODUCTS.filter(p => p.kind === 'equipment').map(p => p.id);
export const fmtSize = size => `${Math.round(size[0])}×${Math.round(size[1])}×${Math.round(size[2])}`;
