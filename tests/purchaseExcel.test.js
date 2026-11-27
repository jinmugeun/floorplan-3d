// 구입목록 엑셀 읽기(2026-11-27 · 앱): 시트·머리글 줄을 열 번호가 아니라 머리글 이름으로 찾는다 · 신상중 실파일은 도구(고정 열)와 같은 행이 나온다.
import { test, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { headerCols, findTable, parsePurchaseSheets, readPurchaseExcel, schoolOf } from '../src/purchase/excel.js';
import { purchaseRows as toolRows, COL, HEAD_ROWS, SHEET, SIZE_FILL } from '../tools/products/purchase-lib.mjs';

const XLSX_PATH = fileURLToPath(new URL('../../신상중/02.기구구입목록_경산 신상중(261021).xlsx', import.meta.url));
const HEAD = ['번호', '도면\n번호', '급식기구명', '규격(mm)', '비고', '수량', '단위', '단가(원)', '조달수수료(원)', '금액 (원)', '계약방법', '물품식별번호', '구분', '종류', '업체', '기구 배치 위치'];

test('headerCols: 신상중 머리글 → 도구의 고정 열(COL)과 같다 · 띄어쓰기·줄바꿈·괄호 단위·다른 이름도 읽는다 · 종류가 없으면 구분', () => {
  expect(headerCols(HEAD)).toEqual({ ...COL });
  const other = headerCols(['순번', '도면 번호', '품 명', '규 격', '수량', '단가', '계약 방식', '식별번호', '구분', '업체명', '설치 위치', '금액']);
  expect(other).toEqual({ no: 0, dwg: 1, name: 2, spec: 3, qty: 4, price: 5, contract: 6, kid: 7, kind: 8, vendor: 9, loc: 10 });
  expect(headerCols(['번호', '품명', '수량'])).toBe(null);                     // 규격이 없으면 표가 아니다
  expect(headerCols(['', '', ''])).toBe(null);
});

test('findTable · parsePurchaseSheets: 제목 줄 아래 머리글을 찾고 그 뒤 행을 읽는다 · 여러 시트면 "전체" · 학교 이름은 제목에서 · 종류 칸 없으면 알린다', () => {
  const title = ['경산 신상중 급식기구 구입목록 (전체)'];
  const body = [['1', '1', '전기 인덕션 취반기', '150인용 (572×800×1500)', '', 2, '대', 7000000, 0, 0, 'S2B', 202606158754353, '', '기구', '신성하인스', '조리실2']];
  const aoa = [title, [], ['', 46321], HEAD, ...body];
  expect(findTable(aoa)).toEqual({ head: 3, col: { ...COL } });
  expect(schoolOf(aoa, 3, 'x.xlsx')).toBe('경산 신상중');
  expect(schoolOf([[], HEAD], 1, '02.기구구입목록_어느 중학교(2610).xlsx')).toBe('02.기구구입목록_어느 중학교(2610)');
  const r = parsePurchaseSheets([{ name: '조리실', aoa: [HEAD, ...body] }, { name: '기구구입목록(전체)', aoa }, { name: '메모', aoa: [['메모']] }], { fileName: 'a.xlsx' });
  expect(r).toMatchObject({ sheet: '기구구입목록(전체)', school: '경산 신상중', fileName: 'a.xlsx', issues: [] });
  expect(r.rows.map(x => [x.no, x.kid, x.size])).toEqual([[1, '202606158754353', [572, 800, 1500]]]);
  const noKind = parsePurchaseSheets([{ name: 'S', aoa: [['번호', '도면번호', '품명', '규격', '수량', '단가', '계약방법'], [3, 3, '고정식 작업대', '1200×750×850', 1, 500, 'G2B']] }]);
  expect(noKind.rows.map(x => x.name)).toEqual(['고정식 작업대']);
  expect(noKind.issues.map(i => i.code)).toEqual(['noKind']);
  expect(parsePurchaseSheets([{ name: 'S', aoa: [['번호', '품명', '규격', '수량'], [1, '작업대', '1200×750×850', 1]] }]).issues.map(i => i.code)).toEqual(['noKind', 'noDwg', 'noContract']);
  expect(() => parsePurchaseSheets([{ name: 'S', aoa: [['아무 표도 아님']] }])).toThrow(expect.objectContaining({ code: 'no-table' }));
});

test('readPurchaseExcel: 엑셀 바이트 → 행(xlsx는 누를 때 불러온다) · 망가진 파일은 code bad-file', async () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['학교 구입목록'], HEAD, [5, 5, '고정식 작업대', '1200×750×850', '', 1, '대', 480000, 0, 0, 'G2B', 25255109, '', '기구', '에이치케이', '조리실']]), '전체');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const r = await readPurchaseExcel(buf, { fileName: 't.xlsx' });
  expect(r.rows).toEqual([expect.objectContaining({ no: 5, dwg: 5, kid: '25255109', size: [1200, 750, 850], price: 480000, contract: 'G2B', loc: '조리실' })]);
  await expect(readPurchaseExcel(new Uint8Array([1, 2, 3, 4]).buffer, { fileName: 'bad.xlsx' })).rejects.toMatchObject({ code: expect.stringMatching(/bad-file|no-table/) });
});

test.skipIf(!existsSync(XLSX_PATH))('신상중 실파일: 앱이 읽은 행 = 도구(고정 열 · 시트 이름 · 머리 4줄)가 읽은 행 — 규격에 크기 없는 두 행은 카탈로그 크기(알림)', async () => {
  const buf = readFileSync(XLSX_PATH);
  const app = await readPurchaseExcel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), { fileName: '02.기구구입목록_경산 신상중(261021).xlsx' });
  const ws = XLSX.read(buf).Sheets[SHEET];
  const tool = toolRows(XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }).slice(HEAD_ROWS));
  expect(app.sheet).toBe(SHEET);
  expect(app.school).toBe('경산 신상중');
  // 앱에는 신상중만의 크기 채우기 표(SIZE_FILL — 사람이 근거를 단 값)가 없다: 규격에 크기 없는 두 행(41 살균수 제조장치 · 74 자동워터릴)은 카탈로그가 아는 크기
  // (같은 식별번호 제품 · 같은 번호·이름의 학교 구입 제품 — SIZE_FILL이 purchaseData를 거쳐 든 값)를 쓰고 알린다 → 행이 도구와 하나도 다르지 않다
  expect(app.issues.map(i => [i.code, i.no, i.size])).toEqual([['sizeFilled', '41', [...SIZE_FILL['no:41'].size]], ['sizeFilled', '74', [...SIZE_FILL['202303206019265'].size]]]);
  expect(app.rows).toEqual(tool);
  // 카탈로그 크기 없이(fill 표 비움) 읽으면 그 두 행은 '규격에 크기 없음'으로 빠진다(앱이 멈추지 않는다)
  const bare = await readPurchaseExcel(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), { fileName: 'x.xlsx', fill: {} });
  expect(bare.issues.map(i => [i.code, i.no])).toEqual([['size', '41'], ['size', '74']]);
  expect(bare.rows).toEqual(tool.filter(r => r.no !== 41 && r.no !== 74));
});
