// 경산 신상중 급식실 샘플(2026-10-13 · 사용자 요청 "경산신상중학교 배치를 모든 사람이 볼 수 있게 템플릿으로"). sinsang.json은 급식기구 배치도 DXF(sinsang-A ·
// 196석 안)를 우리 가져오기(점수판과 같은 길: 역할표 · 기구 배치 켬 · 이름 구획선 끔 · 배경 트레이스 없음)로 들여온 결과 그대로다 — 벽 62 · 방 13(실명 11) ·
// 문 16 · 창 16 · 통로 9 · 기둥 14 · 기구 167(제품 115 · 일반 상자 52). 원 도면의 선·가져오기 기록(meta.dxfImport)은 싣지 않는다(95 KB · gzip 10 KB).
// 배경(2026-11-27 · 사용자 요청 "원본 도면을 다른 창에 띄워 보며 배치해야 한다"): 원 도면 선 + 구입 번호·실 이름 글자를 구운 PNG의 **주소**
// (public/templates/sinsang-plan.png · 207 KB — tools/products/sinsang-background.mjs)다. 데이터 URL로 넣지 않아 이 파일과 앱 묶음은 그대로다.
// 다시 뽑으려면 app/.superpowers/sdd/scratch/sinsang-sample.mjs(코퍼스 DXF 필요). 가져온 기구는 제품을 바꾸기 전까지 견적 0원이다(dxfProduct · 계획 13).
// 계획 17 Task 9(2026-10-20): 기구 115개는 엑셀 급식기구로 재연결했고 방 바닥 칩 에폭시 · 벽 안쪽 흰 타일을 입혔다(tools/products/remap-samples.mjs) —
// 다시 뽑으면 그 도구를 한 번 더 돌려 마감을 굽는다(기구는 이미 엑셀이라 0개).
// 계획 20(2026-11-09): 도면 구입 번호로 짝지은 기구 145개는 구입목록 제품이고, 크기·회전을 제품에 맞췄다(너비·깊이를 ±90°로 되돌림 · 정면은 가까운
// 벽을 등짐 — tools/products/sinsang-remap.mjs --apply). 2026-11-27 사용자 결정 "엑셀에 적혀있는 규격으로": 크기는 너비·깊이·높이 모두 그 짝의 구입목록
// 엑셀 규격이다(전에는 평면 발자국 = 도면 그림 바깥 크기 — 문 선·급배수 기호까지 잡혔다). 93대가 바뀌었다.
import spec from './sinsang.json';
import { migrate } from '../state/schema.js';

// 매번 새 객체를 돌려준다(템플릿으로 시작한 프로젝트가 원본 spec을 고치면 안 된다). migrate가 파생값(면적 등)을 앱 규칙으로 다시 계산한다.
export function buildSinsangProject() { return migrate(structuredClone(spec)); }
