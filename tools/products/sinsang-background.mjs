// 신상중 템플릿 배경 = 원 도면(2026-11-27 · 사용자: "배치할 때 원본 도면을 보면서 해야 하는데 창을 하나 더 띄워 확인해야 한다").
// DXF 가져오기 검토 창의 "원 도면을 배경으로 남기기"(trace)와 같은 선분을 템플릿과 같은 길(runDrawing · 역할표 · 기구 켬 · 구획선 끔 —
// .superpowers/sdd/scratch/sinsang-sample.mjs)로 뽑아 PNG로 굽고(public/templates/sinsang-plan.png) src/samples/sinsang.json의 background에
// 그 주소를 넣는다. 앱 가져오기는 PNG를 data URL로 프로젝트에 넣지만(자동 저장 5 MB 한도 때문에 2048 px · 1.2 MB 이하 — io/dxf/trace.js)
// 템플릿은 주소만 들어(공개 파일) 더 선명하게(4096 px) 굽고 앱 첫 다운로드도 늘지 않는다. 그리기 규칙(흰 바탕 · 선 색 · 60 mm 미만 선 빼기 ·
// 불투명도 0.35 · world = offset + 픽셀 × scale)은 trace.js와 같다.
// 템플릿과 같은 길인지 확인: 다시 뽑은 벽이 템플릿 벽과 같아야 한다(다르면 멈춘다 — 배경이 어긋난다).
// 원 DXF(../dxf · corpus sinsang-A) 첫 줄이 깨져 있으면('  0ECTION' — 2026-11-09 저장 때 3바이트 빠짐) 메모리에서만 고쳐 읽는다(파일은 손대지 않는다).
//   node tools/products/sinsang-background.mjs [--px 4096]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { corpus, runDrawing, loadRoles, fileOf, explodeRaw, APP } from '../dxf-corpus/lib.mjs';
import { TRACE_COLOR } from '../../src/io/dxf/trace.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE = resolve(HERE, '../../src/samples/sinsang.json'), OUT_REL = 'templates/sinsang-plan.png', OUT = resolve(HERE, '../../public', OUT_REL);
export const BG_PX = 4096, MIN_SEG = 60, OPACITY = 0.35, LINE_PX = 1.5;
// 글자(앱 가져오기 배경에는 없다 — 선분만 굽는다): 원 도면을 따로 띄우지 않으려면 구입 번호(급식-기구구입 · 급식-재사용)와 실 이름(A-CON)이 보여야 한다.
// 도면 제목·치수·격자 기호·문 폭(TEX · DIM · RXCOBAL · door · T_L …)은 빼고, 글자 높이 TEXT_MIN_MM 미만(블록 안 모델 코드 13 mm — 1 px)도 뺀다.
// 글자 기준점은 왼쪽 아래(DXF TEXT 기본)로 그린다 — 가운데 맞춤 글자는 글자 폭 반만큼 오른쪽으로 밀려 보일 수 있다.
export const TEXT_LAYERS = Object.freeze(['급식-기구구입', '급식-재사용', '급식-기구NO', '급식-미구입', '급식기구', '급식기구1', 'A-CON', '0', '2']), TEXT_MIN_MM = 50;

// 깨진 첫 줄('  0ECTION' = '  0\r\nSECTION'에서 '\r\nS' 3바이트가 빠짐)만 고친다 — 다른 꼴이면 그대로.
export function repairHead(buf) {
  return buf.subarray(0, 9).toString('latin1') === '  0ECTION' ? Buffer.concat([Buffer.from('  0\r\nS', 'latin1'), buf.subarray(3)]) : buf;
}

// 선분(앱 좌표 · 선분당 4 float) → SVG 한 장(흰 바탕 · trace.js와 같은 규칙) + background 값(키 순서까지 trace.js finish와 같다).
// texts = [{ p: 앱 좌표, h: mm, text }](없으면 선분만).
export function traceSvg(segs, box, { px = BG_PX, minSeg = MIN_SEG, lineWidth = LINE_PX, texts = [] } = {}) {
  const [x0, y0, x1, y1] = box, W = x1 - x0, H = y1 - y0, k = px / Math.max(W, H);
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), n = Math.floor(segs.length / 4), d = [];
  for (let i = 0; i < n; i++) {
    const ax = segs[i * 4], ay = segs[i * 4 + 1], bx = segs[i * 4 + 2], by = segs[i * 4 + 3];
    if (Math.hypot(bx - ax, by - ay) < minSeg) continue;
    d.push(`M${((ax - x0) * k).toFixed(1)} ${((ay - y0) * k).toFixed(1)}L${((bx - x0) * k).toFixed(1)} ${((by - y0) * k).toFixed(1)}`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>`
    + `<path d="${d.join('')}" fill="none" stroke="${TRACE_COLOR}" stroke-width="${lineWidth}" stroke-linecap="round"/>`
    + texts.map(t => `<text x="${((t.p[0] - x0) * k).toFixed(1)}" y="${((t.p[1] - y0) * k).toFixed(1)}" font-family="Malgun Gothic, sans-serif" font-size="${(t.h * k).toFixed(1)}" fill="${TRACE_COLOR}">${esc(t.text)}</text>`).join('')
    + '</svg>';
  return { svg, lines: d.length, bg: { src: OUT_REL, width: w, height: h, scale: 1 / k, offset: [x0, y0], opacity: OPACITY, visible: true, locked: true } };
}

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sameWalls = (a, b) => a.length === b.length && a.every((w, i) => ['a', 'b'].every(e => Math.hypot(w[e][0] - b[i][e][0], w[e][1] - b[i][e][1]) < 1) && Math.abs(w.thickness - b[i].thickness) < 1);

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const argv = process.argv.slice(2), px = argv.includes('--px') ? +argv[argv.indexOf('--px') + 1] : BG_PX;
  const entry = corpus().find(d => d.id === 'sinsang-A'), path = entry && fileOf(entry);
  if (!path) throw new Error('DXF가 없다 — ../dxf(DXF_DIR)에 신상중 급식기구 배치도 · tools/dxf-corpus/corpus.json에 sinsang-A');
  const orig = readFileSync(path), raw = repairHead(orig);
  if (raw !== orig) console.log('원 DXF 첫 줄이 깨져 있어 메모리에서만 고쳐 읽었다(파일은 그대로):', path);
  const r = await runDrawing(entry, { roles: await loadRoles(resolve(APP, 'tools/dxf-corpus/roles'), 'sinsang-A'), dividers: false, equipment: true, trace: true, raw });
  if (!r || r.error) throw new Error(`가져오기 실패: ${JSON.stringify(r?.error ?? r)}`);
  if (!r.trace?.segs?.length) throw new Error('배경 선분이 없다');
  const text = readFileSync(SAMPLE, 'utf8'), spec = JSON.parse(text);
  if (!sameWalls(r.project.floors[0].walls, spec.floors[0].walls)) throw new Error('다시 뽑은 벽이 템플릿 벽과 다르다 — 도면이 바뀌었거나 가져오기 규칙이 바뀌었다(배경이 어긋난다). 템플릿부터 다시 뽑을지 정한다');
  const [bx0, by0, bx1, by1] = r.trace.box, clean = t => String(t.text ?? '').replace(/\P/g, ' ').replace(/s+/g, ' ').trim();
  const texts = (await explodeRaw(raw)).texts.filter(t => TEXT_LAYERS.includes(t.layer) && t.h >= TEXT_MIN_MM && clean(t))
    .map(t => ({ p: r.toApp(t.p), h: t.h, text: clean(t) })).filter(t => t.p[0] >= bx0 && t.p[0] <= bx1 && t.p[1] >= by0 && t.p[1] <= by1);
  const { svg, lines, bg } = traceSvg(r.trace.segs, r.trace.box, { px, texts });
  const { default: sharp } = await import('sharp');
  mkdirSync(dirname(OUT), { recursive: true });
  const png = await sharp(Buffer.from(svg)).png({ palette: true, colours: 16, compressionLevel: 9 }).toBuffer();
  writeFileSync(OUT, png);
  spec.background = bg;
  writeFileSync(SAMPLE, JSON.stringify(spec));   // 원본처럼 한 줄 · 끝 줄바꿈 없음(sinsang-remap.mjs와 같다)
  console.log(`배경 ${bg.width}×${bg.height} px · 선 ${lines} · 글자 ${texts.length} · ${(png.length / 1024).toFixed(0)} KB → public/${OUT_REL} · 1 px = ${bg.scale.toFixed(2)} mm · 벽 ${spec.floors[0].walls.length}개 템플릿과 같음`);
}
