// 신상중 템플릿 배경 = 원 도면(2026-11-27 · tools/products/sinsang-background.mjs): DXF 가져오기의 "원 도면을 배경으로 남기기"와 같은 선분 + 구입 번호·실 이름 글자를
// public/templates/sinsang-plan.png로 굽고 템플릿 background에 주소를 넣는다(world = offset + 픽셀 × scale — io/dxf/trace.js와 같다).
import { test, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { traceSvg, repairHead, BG_PX, OPACITY } from '../tools/products/sinsang-background.mjs';
import { buildSinsangProject } from '../src/samples/sinsang.js';
import { activeFloor } from '../src/state/schema.js';

const at = rel => fileURLToPath(new URL(`../${rel}`, import.meta.url));

test('traceSvg: 긴 변 = px · offset = 상자 왼쪽 위 · scale = mm/픽셀(trace.js finish와 같은 키 순서) · 60 mm 미만 선은 뺀다 · 글자는 왼쪽 아래 기준 · 특수 문자 이스케이프', () => {
  const segs = new Float32Array([0, 0, 2000, 0, 0, 0, 0, 1000, 10, 10, 40, 10]);   // 셋째(30 mm)는 뺀다
  const { svg, lines, bg } = traceSvg(segs, [0, 0, 2000, 1000], { px: 400, texts: [{ p: [1000, 500], h: 200, text: '13 <a&b>' }] });
  expect(lines).toBe(2);
  expect(Object.keys(bg)).toEqual(['src', 'width', 'height', 'scale', 'offset', 'opacity', 'visible', 'locked']);
  expect(bg).toMatchObject({ src: 'templates/sinsang-plan.png', width: 400, height: 200, scale: 5, offset: [0, 0], opacity: OPACITY, visible: true, locked: true });
  expect(svg).toContain('<text x="200.0" y="100.0"');
  expect(svg).toContain('font-size="40.0"');
  expect(svg).toContain('13 &lt;a&amp;b&gt;');
});

test('repairHead: 첫 줄 "  0ECTION"(\\r\\nS 3바이트 빠짐)만 고친다 · 멀쩡한 파일은 같은 버퍼', () => {
  const bad = Buffer.from('  0ECTION\r\n  2\r\nHEADER', 'latin1'), good = Buffer.from('  0\r\nSECTION\r\n  2\r\nHEADER', 'latin1');
  expect(repairHead(bad).toString('latin1')).toBe(good.toString('latin1'));
  expect(repairHead(good)).toBe(good);
});

test('커밋된 신상중 템플릿: 배경 = 공개 파일 주소(데이터 URL 아님 — 앱 첫 다운로드가 늘지 않는다) · 파일이 있고 PNG 크기가 같다 · 벽을 모두 덮는다', () => {
  const p = buildSinsangProject(), bg = p.background;
  expect(bg).toMatchObject({ src: 'templates/sinsang-plan.png', visible: true, locked: true, opacity: OPACITY });
  const file = at(`public/${bg.src}`);
  expect(existsSync(file)).toBe(true);
  const png = readFileSync(file);
  expect(png.toString('latin1', 1, 4)).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([bg.width, bg.height]);
  expect(Math.max(bg.width, bg.height)).toBe(BG_PX);
  const [x0, y0] = bg.offset, x1 = x0 + bg.width * bg.scale, y1 = y0 + bg.height * bg.scale;
  for (const w of activeFloor(p).walls) for (const e of [w.a, w.b]) {
    expect(e[0] >= x0 && e[0] <= x1 && e[1] >= y0 && e[1] <= y1, `${w.id} ${e}`).toBe(true);
  }
});
