// 스텐 그레이팅 형상(2026-12-01 · 사용자 사진 IMG_8204): 바깥 틀 4 + 살(짧은 변 방향 · geom/grating.js 배열) + 가로대 + 밑판(어두운 구덩이).
// 아이템 높이(기본 10)가 살 높이다 — 바닥 위에 얹힌 얇은 판(트렌치 덮개와 같은 A안: 바닥을 파지 않는다). 살 사이로 보이는 것은 밑판(dark)이라
// 실제처럼 구덩이 위 덮개로 읽힌다. 가로대는 살 윗면에서 조금 내려 꿴다(사진).
import { gratingPattern } from '../../geom/grating.js';

export function grating(P) {
  const { w, d, h, hw, hd, hh } = P.size;
  const mm = v => v / 1000;
  const p = gratingPattern(w * 1000, d * 1000), f = mm(p.frame), b = mm(p.bar);
  const base = Math.min(0.001, h * 0.1), rod = Math.min(mm(3), h * 0.3);
  P.box('dark', [w - 2 * f, base, d - 2 * f], [0, -hh + base / 2, 0]);
  P.box('steel', [w, h, f], [0, 0, -hd + f / 2]);
  P.box('steel', [w, h, f], [0, 0, hd - f / 2]);
  P.box('steel', [f, h, d - 2 * f], [-hw + f / 2, 0, 0]);
  P.box('steel', [f, h, d - 2 * f], [hw - f / 2, 0, 0]);
  const yRod = hh - rod / 2 - Math.min(mm(2), h * 0.2);
  if (p.along === 'd') {
    for (const x of p.bars) P.box('steel', [b, h, d - 2 * f], [mm(x), 0, 0]);
    for (const z of p.rods) P.box('steel', [w - 2 * f, rod, rod], [0, yRod, mm(z)]);
  } else {
    for (const z of p.bars) P.box('steel', [w - 2 * f, h, b], [0, 0, mm(z)]);
    for (const x of p.rods) P.box('steel', [rod, rod, d - 2 * f], [mm(x), yRod, 0]);
  }
}
