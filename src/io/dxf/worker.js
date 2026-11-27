// DXF 파이프라인 전체가 도는 워커(§18.1 · §18.9). 메인 스레드는 40 MB를 2~4 s 동안 막을 수 없다.
// **전개 결과는 여기 남는다**: 레이어 체크가 바뀌면 extract만 다시 돈다(재파싱 없음 · 실측 ≈ 0.4 s).
// 취소는 메인의 terminate() 한 줄이므로 여기에 취소 플래그를 두지 않는다.
// 이 파일과 그 import 사슬은 DOM·ui를 건드리지 않는다(문구는 코드로만 보내고 ui/messages.js가 옮긴다).
// 좌표는 prepare가 mm로 맞춘 뒤의 것이다(2026-10-06): ex0은 전개 원본(원 단위), ex는 그것을 단위 배율로 바꾼 mm 좌표다.
import { decodeDxf, DxfError } from './decode.js';
import { parseDxf, headerNum } from './parse.js';
import { explode, scaleExplode } from './explode.js';
import { layerStats, defaultChecked, roleLayers, heightHint } from './classify.js';
import { planRegions } from './regions.js';
import { extractWalls } from './walls.js';
import { buildProject, unitScale, drawingTitle, INSUNITS_SCALE } from './toProject.js';
import { buildOpenings } from './openings.js';
import { setBlockTable } from './blockOpenings.js';
import { checkRoles } from './roles.js';
import { DXF_PARAMS } from './params.js';
import { purchaseLabels, nearBox } from '../../purchase/labels.js';

const HUGE_EXTENTS = 10_000_000;   // 10 km — 여러 장이 한 파일에 흩어져 있다는 신호(§18.5)
// roles: 이 도면의 역할표(roles.checkRoles의 table · 2026-10-12 계획 12 Task 9) — parse 메시지의 옵션으로 오고, prepare(레이어 행)와
// doExtract(문자 역할)가 쓴다. 블록 종류는 blockOpenings의 모듈 수준 표로 간다(setBlockTable).
let doc = null, ex0 = null, ex = null, rows = null, meta = null, roles = null;
const post = (msg, transfer = []) => self.postMessage(msg, transfer);
// blocks를 함께 보낸다: 진행 막대 2단계가 "도면 해석 중 (블록 N개)"이라 파싱이 끝나기 전에도 N이 필요하다.
const progress = (phase, pct) => post({ type: 'progress', phase, pct, blocks: doc?.counts?.blocks ?? 0 });
const inBox = (p, b) => !b || (p[0] >= b.x0 && p[0] <= b.x1 && p[1] >= b.y0 && p[1] <= b.y1);

// 전개 원본(ex0)을 배율 k로 mm 좌표(ex)로 만들고, 그 좌표로 레이어 통계·도면 후보·ROI를 낸다(둘 다 mm 문턱을 쓴다 —
// layerGuess의 길이 문턱, regions의 ROI_LINK 500). 단위는 **추출 전**에 맞춘다(2026-10-06 · 계획 10 이월 ①): extractWalls의
// DXF_PARAMS가 전부 mm라 m 도면을 원 좌표로 돌리면 벽 0개였다. 사람이 검토 창에서 단위를 바꾸면 doExtract가 다시 부른다.
function prepare(k) {
  ex = scaleExplode(ex0, k);
  rows = layerStats(doc, ex, { roles });
  const live = new Set(rows.filter(r => !r.off).map(r => r.name));
  // 도면 후보(2026-10-02): 벽 선이 든 덩어리는 모두 후보이고 첫 후보(가장 큰 것)가 기본값이다 — 고르는 것은 검토 창이다.
  const checked = defaultChecked(rows);
  // 후보를 구별해 주는 문자는 실명이 놓이는 레이어(문자·기타·벽 역할)에서만 고른다 — 기구 라벨은 글자가 커도 힌트가 아니다.
  const nameLayers = new Set(rows.filter(r => r.role === 'text' || r.role === 'other' || r.role === 'wall').map(r => r.name));
  const regions = planRegions(ex.segs.filter(s => live.has(s.layer)), checked, ex.texts.filter(t => nameLayers.has(t.layer)));
  // 제목 후보는 역할이 text·other인 레이어뿐이다(사전 검토 I-6 — 높이만 보면 급식기구의
  // 지시선 라벨 '퇴식동선'(h 1,725)이 제목 '경산 사동중'(레이어 T · h 980)을 이긴다).
  const titleLayers = new Set(rows.filter(r => r.role === 'text' || r.role === 'other').map(r => r.name));
  meta = { fileName: meta?.fileName ?? '', scale: k, roi: regions[0] ?? null, regions, live, titleLayers };
  return { checked };
}

function doParse(buf, fileName, rawRoles = null) {
  // 앞 파일의 전개 결과를 **맨 먼저** 비운다(Task 10 리뷰 F1). 이 줄이 없으면 재파싱이 실패했을 때
  // (A.dxf 성공 → B.dwg 거절) 앞 도면의 ex·meta가 살아남아, 뒤따르는 extract가 !ex 검사를 통과해
  // **앞 도면의 프로젝트를 조용히 돌려준다**. 비워 두면 그 extract가 정직하게 not-dxf로 떨어진다.
  // 전개 원본 ex0도 함께 비운다(2026-10-06): 남아 있으면 단위를 바꾼 extract가 prepare로 앞 도면을 되살린다.
  // 역할표·블록 종류표도 함께 비운다(2026-10-12 · Task 9): 앞 파일의 표가 다음 파일(표 없이 연 것 · 실패한 것)에 새면 안 된다.
  doc = ex0 = ex = rows = meta = roles = null;
  setBlockTable(null);
  progress('decode', 0);
  const t0 = performance.now();
  const { txt, ver, codepage, encoding } = decodeDxf(buf);
  const tDecode = performance.now() - t0;
  const t1 = performance.now();
  doc = parseDxf(txt, { onProgress: p => progress('parse', p) });
  const tParse = performance.now() - t1;
  const t2 = performance.now();
  ex0 = explode(doc, { arcSteps: 12, onProgress: p => progress('explode', p) });
  const tExplode = performance.now() - t2;
  meta = { fileName };
  // 표의 잘못된 칸은 버린다(그 이름은 규칙으로 간다) — 형식 검사는 도구(llm-roles --validate)가 사람에게 알린다.
  roles = rawRoles ? checkRoles(rawRoles).table : null;
  setBlockTable(roles?.blocks ?? null);
  // 단위(§18.5): $INSUNITS를 알면 바로 그 배율(1배 통계를 헛되이 내지 않는다). 모르면 원 좌표 ROI의 긴 변으로 추정한다(10~1000이면 m) —
  // 그때만 먼저 1배로 한 번 본다.
  const insunits = headerNum(doc.header, '$INSUNITS', 70, 0);
  const known = INSUNITS_SCALE[insunits];
  let { checked } = prepare(known ?? 1);
  const u = known ? { scale: known, guessed: false } : unitScale(insunits, meta.roi ? Math.max(meta.roi.x1 - meta.roi.x0, meta.roi.y1 - meta.roi.y0) : 0);
  if (!known && u.scale !== 1) ({ checked } = prepare(u.scale));
  const roi = meta.roi, regions = meta.regions;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const s of ex.segs) for (const p of [s.a, s.b]) {
    bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]);
    by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]);
  }
  // 제목·방 이름은 **꺼진 레이어의 문자도 쓴다**: 이 도면의 실명은 꺼진 TEXT2에 들어 있다.
  const texts = ex.texts.filter(t => inBox(t.p, roi));
  post({ type: 'parsed', summary: {
    ver, codepage, encoding, insunits, unitScale: u.scale, unitsGuessed: u.guessed,
    layers: rows, checked: [...checked],
    layerHeight: heightHint(rows, checked),   // 벽 레이어 이름 꼬리의 층고 후보(2026-10-13 · 계획 16 Task A · 파싱 시점 기본 체크 기준 — 검토 창은 지금 체크로 다시 계산한다)
    // 좌표가 이미 mm라 배율을 곱하지 않는다.
    regions: regions.map(r => ({ size: [Math.round(r.x1 - r.x0), Math.round(r.y1 - r.y0)], lenM: Math.round(r.len / 1000), wallM: Math.round(r.wallLen / 1000), hint: r.hint })),
    blocks: doc.counts.blocks, blocksUsed: doc.counts.blocksUsed, entities: doc.counts.entities,
    segs: ex.segs.length, arcs: ex.arcs.length, texts: ex.texts.length,
    others: [...ex.others], skipped: [...ex.skipped],
    title: drawingTitle(texts, fileName, meta.titleLayers),
    size: roi ? [Math.round(roi.x1 - roi.x0), Math.round(roi.y1 - roi.y0)] : [0, 0],
    manySheets: Math.max(bx1 - bx0, by1 - by0) > HUGE_EXTENTS,
    ms: { decode: Math.round(tDecode), parse: Math.round(tParse), explode: Math.round(tExplode) },
  } });
}

function doExtract(opts = {}) {
  if (!ex) throw new DxfError('not-dxf');
  // 단위는 **사람이 이긴다**(§18.5): 검토 창의 셀렉트가 보낸 배율이 적용된 배율과 다르면 전개 원본에서 다시 mm를 만든다.
  const want = Number(opts.scale) > 0 ? Number(opts.scale) : meta.scale;
  if (want !== meta.scale) prepare(want);
  const t0 = performance.now();
  progress('walls', 0);
  const openRole = roleLayers(rows, 'opening');
  const run = layers => extractWalls(ex, {
    wallLayers: layers,
    openFaceLayers: opts.useOpeningFaces === false ? new Set() : openRole,
    liveLayers: meta.live,
    thickness: opts.thickness ?? DXF_PARAMS.thickness,
    roi: meta.regions[opts.region] ?? meta.regions[0] ?? null,
  });
  // wallSet: 결과 r을 낸 벽 레이어(외미닫이 기호가 개구부 = 벽 레이어 면선이 없는 구간을 볼 때 쓴다 · 2026-10-12).
  let wallSet = new Set(opts.layers ?? []);
  let r = run(wallSet);
  // 체크가 비어 도형 추정으로 떨어졌으면 **그 추정 레이어로 다시** 추출한다(2026-10-02 내곡중 실측): 검토 창은 추정
  // 레이어를 켜진 것으로 보여 주므로, 결과도 "그 체크로 추출한 것"이어야 한다 — 폴백(두께 상위 여섯만)의 결과를
  // 그대로 내면 표시(벽 135개가 나올 체크)와 계산(47개)이 어긋난다.
  const guessedLayers = r.guessed ? [...r.guessedLayers] : [];
  if (guessedLayers.length) { const g = new Set(guessedLayers), again = run(g); if (again.walls.length) { r = again; wallSet = g; } }
  const tWalls = performance.now() - t0;
  if (!r.walls.length) throw new DxfError('no-walls');
  progress('rooms', 0);
  const t1 = performance.now();
  const texts = ex.texts.filter(t => inBox(t.p, r.roi));
  // 난간 선(2026-10-12 · 계획 12 Task 5): 역할 rail · 꺼지지 않은 레이어 중 벽으로 체크하지 않은 것(사람이 벽으로 체크하면 벽이다)의 도면 상자 안
  // 선분 — buildProject가 발코니를 닫는 구획선으로만 쓴다(railDividers.js · 벽 추출에는 넣지 않는다).
  const railRole = roleLayers(rows, 'rail');
  const rails = ex.segs.filter(s => railRole.has(s.layer) && !wallSet.has(s.layer) && inBox(s.a, r.roi) && inBox(s.b, r.roi));
  // 좌표가 이미 mm라(prepare) 앱 좌표로 옮길 때 배율은 1이다 — 적용된 단위 배율은 stats.unitScale로 따로 알린다.
  // 레이어 → 역할(검토 창이 보이는 행 그대로): 방 이름의 층과 기구 후보(익명 블록이 기구·벽 레이어 위인지)가 같은 표를 본다.
  const layerRoles = new Map(rows.map(row => [row.name, row.role]));
  const built = buildProject(r.walls, {
    height: opts.height ?? DXF_PARAMS.height,
    scale: 1, texts, fileName: meta.fileName, titleLayers: meta.titleLayers,
    autoNames: opts.autoNames !== false,
    // 방 이름은 레이어 역할로 고른다(문자 레이어 실명 우선 · 기구 라벨은 이름이 아니다 — toProject.nameRooms).
    nameRoles: layerRoles,
    columns: r.columns, rails, roles,
    // 실명만으로 구획선(2026-10-12 · 계획 12 Task 6): 검토 창 체크박스·점수판 --dividers가 켤 때만(기본 꺼짐 — 사용자 결정 2026-10-02).
    dividerByNames: opts.dividerByNames === true,
    // 기구 배치(2026-10-12 · 계획 13 Task 3): 기본 켬 — 검토 창 체크박스가 끈다(끄면 계획 12까지와 같은 결과). 후보는 고른 도면 상자(r.roi) 안만.
    ex, roi: r.roi, layerRoles, equipment: opts.equipment !== false,
    // 급식실 마감(2026-10-20 · 계획 17 Task 8): 기본 켬 — 검토 창 체크박스가 끈다. 벽 안쪽 흰 타일(바닥은 새 방 기본값 — geom/rooms.js).
    kitchenWalls: opts.kitchenWalls !== false,
    // 면적 기준선의 근거: 이 도면(± 10 m) 안의 치수. 측정점은 건물 밖 치수줄이 아니라 재는 자리에 있다.
    dims: ex.dims.filter(d => d.p1 && inBox(d.p1, r.roi && { x0: r.roi.x0 - 10000, y0: r.roi.y0 - 10000, x1: r.roi.x1 + 10000, y1: r.roi.y1 + 10000 })),
    // 개구부는 두 재료를 함께 쓴다: 스윙 호(ex.arcs)와 **벽 틈**(r.gaps · 사전 검토 C-2).
    openings: opts.openings === false ? () => [] : ({ walls, toApp }) =>
      buildOpenings({ ex, walls, toApp, scale: 1, openingLayers: openRole, wallLayers: wallSet, gaps: r.gaps }),
  });
  const tRooms = performance.now() - t1;
  // 구입 번호 글자(2026-11-27 · 구입목록 엑셀 자동 배치): 레이어 이름에 구입·재사용이 든 숫자 글자(꺼진 레이어도) → 앱 좌표(벽 상자 ± 3 m) → meta.purchaseLabels.
  // 엑셀을 가져오기와 함께 주든 나중에 더보기 메뉴로 주든 이 글자로 짝을 짓는다(purchase/project.js). 글자가 없으면 meta를 건드리지 않는다.
  const labels = purchaseLabels(ex.texts, built.toApp, nearBox(built.stats.size));
  if (labels.length) built.project.meta = { ...built.project.meta, purchaseLabels: { floor: built.project.floors[0].id, labels } };
  // 트레이스는 **ROI 안 · 꺼지지 않은 레이어를 전부** 그린다(체크 여부와 무관): 사람이 이어야 할
  // 경계(식당·조리실의 배식대)가 체크 해제된 급식기구 레이어에 있기 때문이다(§18.6).
  let trace = null, tTrace = 0;
  if (opts.trace !== false) {
    progress('trace', 0);
    const t2 = performance.now();
    const keep = ex.segs.filter(s => meta.live.has(s.layer) && inBox(s.a, r.roi) && inBox(s.b, r.roi));
    const arr = new Float32Array(keep.length * 4);
    let i = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of keep) {
      const a = built.toApp(s.a), b = built.toApp(s.b);
      arr[i++] = a[0]; arr[i++] = a[1]; arr[i++] = b[0]; arr[i++] = b[1];
      x0 = Math.min(x0, a[0], b[0]); x1 = Math.max(x1, a[0], b[0]);
      y0 = Math.min(y0, a[1], b[1]); y1 = Math.max(y1, a[1], b[1]);
    }
    trace = { segs: arr, box: [x0, y0, x1, y1] };
    tTrace = performance.now() - t2;
  }
  const stats = {
    ...built.stats, unitScale: meta.scale, guessed: guessedLayers.length > 0 || r.guessed, guessedLayers: guessedLayers.length ? guessedLayers : [...r.guessedLayers],
    hist: r.hist.slice(0, 10).map(([mm, len]) => [mm, Math.round(len)]),
    ms: { walls: Math.round(tWalls), rooms: Math.round(tRooms), trace: Math.round(tTrace) },
  };
  post({ type: 'extracted', project: built.project, stats, trace }, trace ? [trace.segs.buffer] : []);
}

// 메시지는 둘뿐이다. **취소 메시지는 없다**(사전 검토 M-3): client.cancel()이 terminate()만 부르고
// `{ type: 'cancel' }`을 보내는 호출자가 없어 그 분기는 죽은 코드였다(§18.9의 "취소 플래그를 두지
// 않는다"가 곧 이 뜻이다).
self.onmessage = ev => {
  const m = ev.data ?? {};
  try {
    if (m.type === 'parse') doParse(m.buf, m.fileName ?? '', m.roles ?? null);
    else if (m.type === 'extract') doExtract(m.opts);
  } catch (e) {
    // 문구는 보내지 않는다(ui/messages.js의 DXF_ERRORS[code]가 정본이다 — 워커는 ui/를 모른다).
    post({ type: 'error', code: e instanceof DxfError ? e.code : 'oom', message: String(e?.message ?? e) });
  }
};
