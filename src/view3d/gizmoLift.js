// 기즈모 위아래 이동(2026-11-27 · 사용자 "3D에서 제품을 위아래로 옮길 수 없다"). 이동 기즈모에 초록 수직 화살표
// (three Y)를 더하고, 그 화살표 드래그를 아이템 z(바닥으로부터의 높이, mm)로 바꾼다. 오늘의집과 같은 모양이다:
// 빨강·파랑 수평 화살표 + 초록 수직 화살표(+ 바닥 평면 핸들). pick3d.js가 262줄이라 순수 조각은 여기 둔다 —
// 드래그 계약(트랜잭션 · 놓을 때 한 번 dispatch · [Esc]·Ctrl+Z 취소)은 pick3d.js의 것을 그대로 쓴다.
export const LIFT_SNAP_MM = 10;      // 기즈모의 setTranslationSnap(0.01)과 같은 격자
export const LIFT_MAX_MM = 8000;     // 속성 패널 '바닥으로부터의 높이'의 최대값(propsPanel.js)과 같다

// 이동 모드의 Y 축 드래그인가. 회전 모드의 'Y'는 수직축 회전이라 아니다.
export const isLift = g => g?.mode === 'translate' && typeof g.axis === 'string' && g.axis.includes('Y');

// 끈 높이 → 문서 z. 10 mm 격자 위 · 0 아래로는 내려가지 않는다(바닥을 뚫지 않는다) · 패널 최대값까지.
export function liftZ(raw) {
  const z = Math.round((Number(raw) || 0) / LIFT_SNAP_MM) * LIFT_SNAP_MM;
  return Math.min(LIFT_MAX_MM, Math.max(0, z));
}

// 위아래 드래그의 미리보기 패치: z만 바뀐다. pos·rot은 아이템 값 그대로다 — 바닥면 드래그처럼 프록시에서 읽어
// 반올림하면 소수 좌표(DXF 가져오기)가 위아래 이동만으로 0.5 mm씩 옆으로 움직인다.
// 프록시 y는 아이템 중심(z + 높이/2)이다(pick3d.attach · items3d.js와 같은 수식).
export function liftPatch(object, item) {
  return { pos: [...item.pos], z: liftZ(object.position.y * 1000 - item.size[2] / 2), rot: item.rot };
}

// 이동 기즈모에서 세로 평면(XY·YZ)과 가운데 점(XYZ)을 뺀다: showY를 켜면 셋이 함께 켜지는데, 그 핸들은
// 바닥 위 자리와 높이를 한 번에 바꿔 버린다(위아래 이동은 화살표 하나가 맡는다). 보이는 핸들(gizmo)과
// 잡히는 핸들(picker)을 함께 뺀다. 회전·크기 기즈모는 건드리지 않는다. 첫 렌더 전에 부르므로 GPU에 올라간
// 것이 없다 — 지오메트리만 버린다(재질은 three가 핸들끼리 나눠 쓰는 것이 있다). 뺀 개수를 돌려준다.
const TRIM = new Set(['XY', 'YZ', 'XYZ']);
export function trimTranslateHandles(gizmo) {
  const g = gizmo?._gizmo;   // three 0.169 TransformControls의 TransformControlsGizmo(pick3d 테스트가 핸들 이름을 못 박는다)
  let n = 0;
  for (const grp of [g?.gizmo?.translate, g?.picker?.translate]) {
    for (const o of [...(grp?.children ?? [])]) {
      if (!TRIM.has(o.name)) continue;
      grp.remove(o); o.geometry?.dispose?.(); n += 1;
    }
  }
  return n;
}
