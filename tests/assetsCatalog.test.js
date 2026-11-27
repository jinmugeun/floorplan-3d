// 시드 에셋 ↔ 카탈로그 ↔ NOTICE 정합(2026-10-13 · 계획 15 Task C). 시드 7종은 Poly Haven CC0(사전 검토 p15-preflight §4 · 할 일 14)이고
// tools/assets/seed.mjs → pack.mjs가 public/models/<id>.glb·manifest.json·NOTICE.md를 쓴다. 이 테스트는 네트워크 없이 저장소에 든 결과만 본다:
// 카탈로그 asset이 manifest와 1:1 · 파일이 포장 그대로(bytes·sha256 — CRLF 변환 같은 손상을 잡는다) · 예산(fit ≥ 0.85 · 생성은 0.75) · NOTICE가 manifest에서 나온 그대로.
// 생성 모델(2026-10-15 · 계획 15b · README §7.7): manifest = 시드 + GENERATED, source = { kind: 'generated', url: 입력 사진 URL, license, author }.
import { describe, test, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { PRODUCTS, productById } from '../src/products/catalog.js';
import { checkManifestEntry, noticeMarkdown } from '../tools/assets/lib.mjs';
import kitchenAssets from '../src/products/kitchenAssets.js';

const at = rel => new URL(`../${rel}`, import.meta.url);
const man = JSON.parse(readFileSync(at('public/models/manifest.json'), 'utf8'));
const sources = JSON.parse(readFileSync(at('tools/assets/sources.json'), 'utf8'));
const ids = Object.keys(man.products);
const SEEDS = ['chair-dining', 'chair-office', 'desk-student', 'dining-6', 'light-pendant', 'side-table', 'sofa-3'];
const GENERATED = ['range-gas-3', 'sink-single'];                              // S2B 사진 → ComfyUI TRELLIS.2(2026-10-15 · 계획 15b)
// 신상중 구입 제품(2026-11-06 · 계획 20): link-picks.mjs가 고르기 표(tools/assets/picks/sinsang.json)대로 축별 포장한 생성 모델(Idol · 일부 TRELLIS.2 재포장).
const SINSANG = Object.keys(kitchenAssets);
// 실물 사진으로 만든 모델(2026-11-13 · 공기질 함체): 사용자가 찍은 사진 6장 → Pixal3D 멀티뷰 형상 + 사진 질감. 사진이 우리 것이라 출처 URL이 없다.
// 초음파 튀김봉(2026-11-16): 사용자 사진 6장 + 줄자 실측 → 치수 형상 + 제어함 정면·진동자 사진 질감.
const OWN_PHOTO = ['aq-enclosure', 'fryer-ultrasonic-stand'];
const ALL = [...SEEDS, ...GENERATED, ...SINSANG, ...OWN_PHOTO].sort();

describe('시드 에셋(계획 15 Task C)', () => {
  // 정면은 SchoolDesk_01만 −Z다(2026-10-13 · 계획 15 Task D 검수 시트): 책 상자의 트인 쪽(학생이 앉는 쪽)이 원본에서 −Z였다 — 원근으로 앞(+Z)·뒤에서
  // 찍어 보니 +Z 쪽은 막힌 판, −Z 쪽에서 상자 안이 보였다. 앱의 앞은 사용자 쪽 +Z다(교실 템플릿: 책상 rot 0 · 교탁이 −Y에서 마주 본다).
  test('sources.json은 사전 검토의 7쌍(Poly Haven · 1k · Y-up)이고 정면은 +Z(학생 책상만 −Z) · manifest가 같은 7종을 담는다', () => {
    expect(Object.keys(sources).sort()).toEqual(SEEDS);
    expect(Object.fromEntries(Object.entries(sources).map(([id, s]) => [id, s.asset]))).toEqual({
      'chair-dining': 'painted_wooden_chair_01', 'chair-office': 'GreenChair_01', 'sofa-3': 'sofa_02', 'dining-6': 'painted_wooden_table',
      'side-table': 'painted_wooden_nightstand', 'desk-student': 'SchoolDesk_01', 'light-pendant': 'modern_ceiling_lamp_01',
    });
    for (const [id, s] of Object.entries(sources)) expect(s, id).toMatchObject({ kind: 'polyhaven', front: id === 'desk-student' ? '-z' : '+z', up: 'y', resolution: '1k' });
    expect([...ids].sort()).toEqual(ALL);
  });

  test('카탈로그 asset ↔ manifest 1:1 — asset 값은 제품 id(파일 models/<id>.glb)', () => {
    const withAsset = PRODUCTS.filter(p => p.asset && !p.extra?.variantOf);
    expect(withAsset.map(p => p.id).sort()).toEqual([...ids].sort());
    for (const p of withAsset) expect(p.asset, p.id).toBe(p.id);
    // 구입목록 변형 제품(2026-11-27 · 행 규격만 다른 같은 제품)은 원 제품의 모델 파일을 그대로 쓴다
    const variants = PRODUCTS.filter(q => q.extra?.variantOf && q.asset);
    expect(variants.length).toBeGreaterThan(0);
    for (const p of variants) expect(p.asset, p.id).toBe(p.extra.variantOf);
  });

  test('파일은 포장 그대로다(존재 · bytes · sha256 · GLB 머리) · 예산 안(fit ≥ 0.85 · 생성은 0.75) · 크기는 지금 카탈로그 size', () => {
    for (const id of ids) {
      const e = man.products[id], file = at(`public/models/${id}.glb`);
      expect(existsSync(file), id).toBe(true);
      const buf = readFileSync(file);
      expect(buf.byteLength, id).toBe(e.bytes);
      expect(createHash('sha256').update(buf).digest('hex'), id).toBe(e.sha256);
      expect([buf.toString('latin1', 0, 4), buf.readUInt32LE(4)], id).toEqual(['glTF', 2]);
      expect(checkManifestEntry(e), id).toEqual({ ok: true, problems: [] });
      expect(e.extensions, id).toContain('EXT_meshopt_compression');
      // 카탈로그 size가 바뀌면 다시 포장해야 한다(균일 맞춤의 기준 축이 달라진다).
      expect(e.size, id).toEqual(productById(id).size);
      if (GENERATED.includes(id)) expect(e.source, id).toEqual({ kind: 'generated', url: expect.stringMatching(/^https:\/\/www\.s2b\.kr\//), license: '자체 생성물', author: expect.stringMatching(/TRELLIS/) });
      else if (SINSANG.includes(id)) {
        // 2026-11-26 밤: ② 부품 조립(사진을 보고 부품표 → 코드 조립)도 같은 표로 연결 · 사용자가 준 사진(제조사 그림 캡처)은 URL 대신 그 표시
        expect(e.source, id).toEqual({ kind: 'generated', url: expect.stringMatching(/^https?:\/\/|^사용자 제공 사진/), license: '자체 생성물', author: expect.stringMatching(/Idol|TRELLIS|부품 조립/) });
        expect(e.fit, id).toEqual([1, 1, 1]);                                     // 축별 포장(명세 D3)
        expect(e.rawFit.every(f => f > 0 && f <= 1.02), id).toBe(true);
      } else if (OWN_PHOTO.includes(id)) {
        expect(e.source, id).toEqual({ kind: 'generated', url: null, license: '자체 생성물', author: expect.stringMatching(/실물 사진/) });
        expect(e.fit, id).toEqual([1, 1, 1]);
      } else expect(e.source, id).toEqual({ kind: 'polyhaven', url: `https://polyhaven.com/a/${sources[id].asset}`, license: 'CC0-1.0', author: expect.stringMatching(/\S/) });
    }
  });

  test('NOTICE.md는 manifest에서 나온 그대로이고 출처 URL·작가·CC0-1.0·사이트 라이선스 URL을 모두 적는다', () => {
    // autocrlf 체크아웃(Windows)은 텍스트 줄 끝을 CRLF로 바꾼다 — 내용만 비교한다.
    const notice = readFileSync(at('NOTICE.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(notice).toBe(noticeMarkdown(man, id => productById(id)?.name));
    for (const id of ids) {
      const { url, author } = man.products[id].source;
      if (url !== null) expect(notice, id).toContain(url);                     // 실물 사진 모델(OWN_PHOTO)은 URL이 없다
      expect(notice, id).toContain(author);
    }
    expect(notice).toContain('CC0-1.0');
    expect(notice).toContain('https://polyhaven.com/license');
    expect(notice).toContain('생성 모델');                                      // generated 항목이 있으면 생성 경로 문장이 붙는다(lib.noticeMarkdown)
  });

  test('천장 부착 펜던트(light-pendant)는 부착·zDefault·size가 그대로이고 모델 높이가 꽉 찬다(윗면 = 천장)', () => {
    // 천장 제품은 배치 때 z = 층고 − h(placeTool · roomTemplates · DXF 가져오기)라 아이템 윗면이 천장이다. 모델의 높이 축 fit이 1이면
    // 모델 꼭대기(천장 받침)가 아이템 윗면 = 천장에 붙는다(런타임 fitClone이 축별로 맞추므로 모델 바닥 = 아이템 바닥).
    expect(productById('light-pendant')).toMatchObject({ attach: 'ceiling', zDefault: 0, size: [300, 300, 600], asset: 'light-pendant' });
    expect(man.products['light-pendant'].fit[1]).toBe(1);
  });
});

test('신상중 구입 제품 모델(계획 20): 고르기 표에서 모델이 있는 제품 = kitchenAssets = 카탈로그 asset · 표에서 model false인 제품은 모델 없음', () => {
  const picks = JSON.parse(readFileSync(at('tools/assets/picks/sinsang.json'), 'utf8'));
  const withModel = Object.keys(picks).filter(k => !k.startsWith('_') && picks[k].model !== false).sort();
  expect([...SINSANG].sort()).toEqual(withModel);
  for (const id of SINSANG) expect(productById(id)?.asset, id).toBe(id);
  // 2026-11-26 밤: 예전 '사진 문제 5종'은 새 사진·부품 조립으로 모델이 생겼다 — 남은 model false(사용자가 형상을 고른 발판소독기·식탁)는 여전히 모델 없음
  const noModel = Object.keys(picks).filter(k => !k.startsWith('_') && picks[k].model === false);
  expect(noModel.length).toBeGreaterThan(0);
  for (const id of noModel) expect(productById(id).asset, id).toBeUndefined();
});
