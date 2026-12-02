import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { activeFloor } from '../state/schema.js';
import { buildFloorGroup, disposeGroup, toThree, sceneSignature, TRANSPARENT_OPACITY } from './build.js';
import { hiddenWallIds, applyCutawayTo, shotCutaway, soloMeshVisible } from './cutaway.js';
import { planBounds } from '../geom/elevation.js';
import { cameraDistance, fitDistance, shotPosition, canReframeShot } from './fit.js';
import { sunPosition, nightFactor } from './sun.js'; import { installOutline, outlineEnabled } from './outlinePass.js';
import { applyPerfMode } from './perfMode.js';
import { headingDeg, toWorldXY } from './camera.js';
import { createFirstPerson } from './firstPerson.js'; import { createFpMode } from './fpMode.js';
import { orthoViewParams, createItemPicker, createDragLatch } from './pick3d.js';
import { createFacePicker } from './facePick.js';
import { createBodyDrag } from './bodyDrag.js'; import { createPlace3D } from './place3d.js'; import { createPoseFastPath } from './poseFast.js'; import { hideEditOnly } from './wallManip.js';   // 3D 배치(라이브러리 클릭·끌어 놓기 — 2D와 같은 규칙 state/placement.js)
import { createOrthoView } from './orthoView.js';
import { cullLabels, createCameraWatch, labelRefreshKind, LABEL_DEBOUNCE_MS } from './labels3d.js';
import { labelDensity } from '../ui/prefs.js';
import { createRebuildGate, shaderPrewarm } from './rebuildGate.js';
import { warmShaders } from './shaderWarm.js'; import { enableAssets, onAssetsReady, setEnvMap } from './itemAssets.js'; import { createEnvMap } from './envMap.js';

export function createView3D(container, store, ui, { onFpFallback = () => {}, openMenu = () => {}, itemActions = {}, surfaceActions = {}, onOrthoView = () => {}, place = {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; installOutline(renderer, { enabled: () => outlineEnabled(store.get().view) });   // 윤곽선 = renderer.render를 감싼 후처리(계획 17 Task 6 — 화면·1인칭·투영·렌더샷이 같은 render 줄로 탄다)
  container.appendChild(renderer.domElement); enableAssets(); let envMap = null; try { envMap = createEnvMap(renderer); setEnvMap(envMap); } catch (e) { console.warn(`환경 맵 생략: ${e?.message ?? e}`); }   // 실사 에셋은 3D가 있을 때만 받는다(계획 15 Task B — 그 전에는 requestAsset이 no-op) · 환경 맵은 에셋 재질만(envMap.js · 계획 15b — 금속 생성 모델이 검게 보이지 않게)
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xeef1f4);
  const persp = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -500, 1000);
  let camera = persp;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.zoomToCursor = true;   // 휠 확대는 커서가 가리키는 곳으로 다가간다(2026-11-16 사용자 선택 — 전에는 화면 가운데(궤도 중심)로만 다가갔다)
  // three r155+ 물리 광량 단위. 급식실 룩(계획 17 Task 6 · 시안 proto.html steel): 반구광 바닥색을 회색으로 · 보조광 하나 · 옅은 그림자(intensity 0.5).
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb9bcc2, 1.2); scene.add(hemi); const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(-6, 6, 3); scene.add(fill);
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-12, 30, -18); sun.castShadow = true; sun.shadow.normalBias = 0.03; sun.shadow.intensity = 0.5; scene.add(sun);   // 그림자 여드름(줄무늬) 방지 — 텍셀 ≈ 2 cm(512² · ±5 m) · 계획 15 최종 리뷰 D-m6
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xdfe4e9 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.005; ground.receiveShadow = true; scene.add(ground);

  let group = null, mode = 'iso', raf = 0, alive = true, cullFirst = false;
  // 2D를 보는 동안은 store가 바뀌어도 짓지도 그리지도 않고(서명도 안 잰다) 3D로 돌아올 때 한 번 짓는다 + 유휴 셰이더 예열 — 시작 뒤 한 번 예열 장면(shaderWarm.js), 처음 보이는 리빌드 뒤 한 번 실제 장면
  // (2026-10-13 · 계획 13 Task 3 리뷰 P3-1: 2D 가져오기 클릭에 숨은 3D 리빌드 178 ms + 셰이더 링크가 얹혔다 · 사전 검토 I-4 — rebuildGate.js).
  // 보류했던 리빌드 뒤 첫 프레임은 라벨을 먼저 잰다(cullFirst): 라벨 컬링은 120 ms 디바운스라 그 사이 첫 프레임에 라벨이 전부 겹쳐 보였다(전에는 숨은 컬링이 해 두었다).
  const gate = createRebuildGate({ isVisible: () => alive && ui.get().mode !== '2d', signature: () => sceneSignature(store.get()), rebuild, render: () => { cullFirst = true; requestRender(); },
    warmup: () => alive && warmShaders(renderer, scene, ov.camera() ?? camera, store.get().view), prewarm: shaderPrewarm(renderer, scene, () => ov.camera() ?? camera) }); const offAssets = onAssetsReady(() => { gate.invalidate(); requestRender(); });   // 에셋 도착은 서명 밖의 사유 + 보이는 동안 invalidate는 짓기만 한다(사전 검토 I-3)
  const fp = new PointerLockControls(camera, renderer.domElement);   // 2026-11-16: Esc로 락이 풀려도 나가지 않는다 — 커서만 풀고 끌어 둘러보기(firstPerson.js · 한 번 더 Esc = 나가기)
  // 1인칭 조작은 firstPerson.js(§15.1 — 락이 거부돼도 드래그로 둘러보고 WASD로 걷는다), 보기(눈높이·화각·정보 상자·이름표)는 fpMode.js다. requestRender는 아래 함수 선언이라 콜백이 돌 때는 이미 있다.
  const fpCtl = createFirstPerson({
    dom: renderer.domElement, controls: fp, camera: () => camera,
    requestRender: () => requestRender(),
    onFallback: (on, why) => onFpFallback(on, why),
  });
  const fpMode = createFpMode({ container, store, getCamera: () => camera, getGroup: () => group, isActive: () => mode === 'fp', requestRender: () => requestRender() });
  // size는 두 변(mm)이다: fitDistance가 정사각 근사 대신 실제 직사각형 bbox로 거리를 잡는다.
  // 계산과 빈 층 기본값의 정본은 geom/elevation.planBounds 하나다(리뷰 I-5: 전에는 두 벌이었고 기본값만 달랐다 — depth 6000 vs 8000).
  const bounds = () => planBounds(activeFloor(store.get()).walls);
  const center = () => bounds().center;
  // 2D 투영(정면/배면/좌/우/평면/저면)의 고정 직교 카메라는 orthoView.js에 있다(§15.12 Step 9a).
  // 피커는 콜백으로만 넘긴다: orthoView가 pick3d를 직접 import하지 않게.
  const ov = createOrthoView({
    container, store, controls, bounds, onOrthoView, getMode: () => mode,
    requestRender: () => requestRender(), detachPicker: () => picker.detach(), reattachPicker: () => reattachPicker(),
    onCameraChange: () => scheduleLabelCull(),   // 프리셋 진입·이탈에는 'change'가 없다 → 라벨을 다시 잰다(§15.12)
  });
  // rebuild가 picker를 읽으므로 picker를 먼저 만든다(TDZ).
  // 기즈모를 다시 붙여도 되는 상황(1인칭·투영 아님, 드래그 중 아님)에서만 붙인다.
  let bodyDrag = null;   // 아래에서 만든다(선택·모드가 바뀔 때 핸들을 다시 세운다 — §17.5)
  const reattachPicker = () => { if (mode === 'fp' || ov.isActive()) picker.detach(); else if (!picker.isDragging() && !bodyDrag?.isDragging()) picker.attach(ui.get().selection); bodyDrag?.refresh(); };
  // 컷어웨이가 감춘 벽을 모두 되돌린다(1인칭·투영 뷰는 벽을 숨기지 않는다). 밑동 윤곽만 계속 숨긴다.
  const showAllWalls = () => group?.children.forEach(m => { if (m.userData.wallId) m.visible = m.name !== 'wallFoot'; });
  const dragLatch = createDragLatch(); const poseFast = createPoseFastPath({ store, getGroup: () => group, isVisible: () => gate.isVisible() && mode !== 'fp' }); // 빗장: 기즈모 드래그가 끝난 클릭은 두 피커 모두 무시한다 · 빠른 길: 벽걸이 자세만 바뀌면 다시 짓지 않는다(poseFast.js · 1인칭은 충돌 상자를 지을 때 만들어 제외)
  const picker = createItemPicker({ renderer, getCamera: () => ov.camera() ?? camera, controls, scene, store, ui, getGroup: () => group, getMode: () => mode, requestRender, openMenu, itemActions, dragLatch });
  // 아이템 피커 다음에 등록한다: 아이템을 맞히지 못한 클릭이 비워 놓은 선택을 면 피커가 덮어쓴다.
  const facePicker = createFacePicker({ renderer, getCamera: () => ov.camera() ?? camera, scene, getGroup: () => group, store, ui, openMenu, surfaceActions, getMode: () => mode, requestRender, dragLatch });
  // 몸체 드래그(바닥 위 이동)와 벽 부착 제품의 슬라이드 핸들. 기즈모와 같은 빗장·트랜잭션 계약을 쓴다.
  bodyDrag = createBodyDrag({ renderer, getCamera: () => ov.camera() ?? camera, getGroup: () => group, scene, store, ui, controls, requestRender, dragLatch, getMode: () => mode, isOrtho: () => ov.isActive(), onEnd: () => reattachPicker() });
  const placer = createPlace3D({ renderer, getCamera: () => ov.camera() ?? camera, getGroup: () => group, scene, store, ui, getMode: () => mode, isOrtho: () => ov.isActive(), requestRender, ...place });   // 피커들 다음에 건다(배치 중에는 피커가 물러나고 이것이 클릭·우클릭을 받는다)
  function rebuild() { if (group) { scene.remove(group); disposeGroup(group); } group = buildFloorGroup(activeFloor(store.get()), store.get().view); scene.add(group); if (mode === 'fp') fpMode.prepGroup(group); reattachPicker(); scheduleLabelCull(); }
  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h);
    persp.aspect = w / h; persp.updateProjectionMatrix();
    if (camera === ortho) frustum();
    ov.resize(); fpMode.resize();     // 2D 투영의 절두체는 화면 비율을, 1인칭 '실제 크기' 화각은 창 높이를 따른다
    scheduleLabelCull();
  }
  // 직교 카메라의 절두체를 원근 카메라와 같은 화각으로 맞춘다(전환 때 크기가 튀지 않게).
  function frustum() {
    const dist = camera.position.distanceTo(controls.target) || 10;
    const fov = store.get().view.cameraPreset.fov;
    const h = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * dist;
    const w = (h * (container.clientWidth || 1)) / (container.clientHeight || 1);
    ortho.left = -w; ortho.right = w; ortho.top = h; ortho.bottom = -h; ortho.updateProjectionMatrix();
  }
  function setProjection(kind) {
    const next = kind === 'ortho' ? ortho : persp;
    if (next === camera) return;
    next.position.copy(camera.position); next.up.copy(camera.up);
    camera = next;
    controls.object = camera; // OrbitControls는 매 update()에서 this.object를 다시 읽으므로 재대입이 통한다
    if (camera === ortho) frustum();
    else { camera.aspect = (container.clientWidth || 1) / (container.clientHeight || 1); camera.fov = store.get().view.cameraPreset.fov; camera.updateProjectionMatrix(); }
    camera.lookAt(controls.target); controls.update(); requestRender();
  }
  function applyCameraPreset({ elevation = 35, azimuth = 47, fov = 60 } = {}) {
    const t = controls.target;
    const r = camera.position.distanceTo(t) || cameraDistance(bounds().extent);
    const el = THREE.MathUtils.degToRad(elevation), az = THREE.MathUtils.degToRad(azimuth);
    camera.position.set(t.x - r * Math.cos(el) * Math.sin(az), t.y + r * Math.sin(el), t.z + r * Math.cos(el) * Math.cos(az));
    if (camera.isPerspectiveCamera) { camera.fov = fov; camera.updateProjectionMatrix(); } else frustum();
    controls.update(); requestRender();
  }
  function zoomBy(factor) {
    const dir = camera.position.clone().sub(controls.target);
    camera.position.copy(controls.target.clone().add(dir.multiplyScalar(1 / factor)));
    if (camera === ortho) frustum();
    controls.update(); requestRender();
  }
  // 미니맵용: 월드 mm 좌표와 방위(0 = 북, 시계방향). 계산은 camera.js가 한다.
  function getCameraInfo() {
    const p = camera.position, t = controls.target;
    return { pos: toWorldXY(p), target: toWorldXY(t), heading: headingDeg(p, t) };
  }
  function setTarget([x, y]) {
    const t = toThree([x, y, 0]);
    const d = camera.position.clone().sub(controls.target);
    controls.target.copy(t);
    camera.position.copy(t.clone().add(d));
    controls.update(); requestRender();
  }
  // 물리 광량 환산(계획 17 Task 6): 기본 강도 0.8 → 방향광 1.4(× 1.75), 환경광 0.6 → 반구광 1.2(× 2) — 급식실 룩 시안의 값.
  // 저장 형식(view.sun)과 햇빛 팝오버는 그대로다(밤 계수 nightFactor도 그대로).
  function applySun(s = {}) {
    const p = sunPosition(s);
    sun.position.set(p[0], p[1], p[2]);
    const night = nightFactor(s);                  // 밤에는 방향광·환경광을 함께 줄인다
    sun.intensity = (s.intensity ?? 0.8) * 1.75 * night;
    hemi.intensity = (s.ambient ?? 0.6) * 2 * (0.4 + 0.6 * night);
    requestRender();
  }
  // 도면 전체가 들어오도록 카메라를 다시 잡는다. 현재 모드(plan / iso)의 프레이밍을 그대로 쓴다.
  function frameScene() {
    const b = bounds(), t = toThree([b.center[0], b.center[1], 0]); controls.target.copy(t);
    const { elevation, azimuth, fov } = store.get().view.cameraPreset;
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    // 거리 계산은 전부 fit.js에 있다(이 파일의 300줄 상한): bbox 8꼭짓점을 절두체에 넣는 닫힌 식이
    // 종횡비·고도·방위를 함께 보아 여백 8%를 고정한다(§15.4 · 감사 §12의 "절반만 차던" 프레이밍).
    // fov·azimuth·고도는 아래에서 실제로 쓰는 값을 **그대로** 넘겨야 한다: 50을 가정하면 60° 카메라에서
    // 거리가 24% 과대해지고(tan25°/tan30°), 방위가 다르면 경사 보정이 빗나가 도면이 잘린다.
    const r = fitDistance(b.extent, {
      aspect: w / h, height: activeFloor(store.get()).height, width: b.size[0], depth: b.size[1],
      fov, elevation: mode === 'plan' ? 90 : elevation, azimuth: mode === 'plan' ? 0 : azimuth,
    });
    // 평면 분기도 절두체를 갱신한다(m-1): resize()의 frustum()은 **옮기기 전** 거리로 계산돼 직교 투영에서 여백이 빠졌다.
    if (mode === 'plan') { camera.position.set(t.x, r, t.z + 0.01); if (camera === ortho) frustum(); }
    else {
      const el = THREE.MathUtils.degToRad(elevation), az = THREE.MathUtils.degToRad(azimuth);
      camera.position.set(t.x - r * Math.cos(el) * Math.sin(az), t.y + r * Math.sin(el), t.z + r * Math.cos(el) * Math.cos(az));
      if (camera.isPerspectiveCamera) { camera.fov = fov; camera.updateProjectionMatrix(); } else frustum();
    }
    controls.update(); requestRender();
  }
  // 하단 바 "화면 맞추기"(키 0)의 3D 쪽 동작. 모드는 바꾸지 않는다.
  function fit() { if (mode === 'fp') return; resize(); frameScene(); }
  // 렌더샷: 화면과 다른 해상도로 한 장 렌더해 dataURL을 돌려준다. 2D에서 불러도(렌더샷·시방서 입면) API가 gate.fresh로 감싸 보류한 리빌드를 먼저 한다(계획 14 Task B).
  // setSize(w, h, false)는 캔버스 CSS 크기를 건드리지 않으므로 화면이 흔들리지 않는다.
  function renderImage({ width = 1920, height = 1080, preset = null } = {}) {
    if (!gate.isVisible()) { prepFrame(); cullNow(); }   // 2D에서 찍으면 화면 프레임이 하던 컷어웨이·라벨 컬링을 지금 한다(전에는 숨은 프레임이 해 두었다 — 같은 그림)
    const prev = new THREE.Vector2(); renderer.getSize(prev); const prevRatio = renderer.getPixelRatio();
    let cam = ov.camera() ?? camera, shotAt = null;
    if (preset) {
      const b = bounds();
      // size는 평면·저면 절두체가 도면의 가로·세로를 보게 한다(리뷰 I-6). 화면의 2D 투영(orthoView.setOrthoView)과 **같은 인자**여야 인쇄물과 화면의 프레임이 갈리지 않는다.
      const p = orthoViewParams(preset, { center: b.center, extent: b.extent, size: b.size, height: activeFloor(store.get()).height, aspect: width / height });
      const shot = new THREE.OrthographicCamera(-p.halfW, p.halfW, p.halfH, -p.halfH, 0.01, 1000);
      shot.position.set(...p.pos); shot.up.set(...p.up);
      shot.lookAt(new THREE.Vector3(...p.target)); shot.updateProjectionMatrix();
      cam = shot; shotAt = [p.pos[0] * 1000, p.pos[2] * 1000, p.pos[1] * 1000];
    }
    // 화면↔출력 종횡비 차이만큼 거리를 보정한다(§16.9 · 감사 §10): 방향과 사용자의 줌은 그대로 둔다. 조건·수학은 fit.js에 있다(이 파일의 300줄 상한): 프리셋·1인칭·2D 투영은 타지 않는다(리뷰 I-1).
    const home = canReframeShot({ preset, isScreenCamera: cam === camera, isPerspective: cam.isPerspectiveCamera, controlsEnabled: controls.enabled }) ? camera.position.clone() : null;
    const prevAspect = cam.isPerspectiveCamera ? cam.aspect : null;
    // 렌더가 던져도(컨텍스트 소실 · 오염된 캔버스) 화면이 렌더샷 상태로 남지 않게 되돌리기는 finally에 있다(리뷰 I-3).
    try {
      // 정면도·측면도는 앞쪽 벽을 지운다(§17.4(2) · 감사 §37). try **안**이다(리뷰 m-9): 밖에 두면 여기 닿기 전에 던진 렌더가 화면을 "앞 벽이 지워진" 채로 남겼다(finally의 resize()도 돌지 않았다).
      if (shotAt) { const hid = shotCutaway(activeFloor(store.get()), shotAt, preset, store.get().view); if (hid) applyCutawayTo(group, { hidden: hid, baseOpacity: store.get().view.wallOpacity ?? 1 }); else showAllWalls(); }
      if (home) { const b = bounds(); camera.position.copy(shotPosition({ position: home, target: controls.target, center: toThree([b.center[0], b.center[1], 0]), extentMm: b.extent, aspect: width / height, screenAspect: camera.aspect, fov: camera.fov, height: activeFloor(store.get()).height, width: b.size[0], depth: b.size[1] })); }
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      if (cam.isPerspectiveCamera) { cam.aspect = width / height; cam.updateProjectionMatrix(); }
      else if (cam.isOrthographicCamera) {
        // 현재 카메라가 직교(2D 투영 ortho2, 또는 projection: 'ortho')이면 절두체가 화면 비율로 잡혀 있다.
        // 세로 폭(halfH)은 유지하고 가로 폭만 목표 비율로 다시 잡아 오프스크린 버퍼에서 늘어나지 않게 한다.
        const halfH = (cam.top - cam.bottom) / 2, halfW = halfH * (width / height);
        cam.left = -halfW; cam.right = halfW; cam.updateProjectionMatrix();
      }
      const off = hideEditOnly(scene); try { renderer.render(scene, cam); } finally { for (const o of off) o.visible = true; }   // 편집용 표시(벽걸이 고리 — wallManip.js)는 렌더샷에 찍지 않는다
      return renderer.domElement.toDataURL('image/png');
    } finally {
      if (home) camera.position.copy(home);   // 화면 카메라는 건드리지 않은 것으로 되돌린다
      if (prevAspect !== null) { cam.aspect = prevAspect; cam.updateProjectionMatrix(); }
      renderer.setPixelRatio(prevRatio);
      renderer.setSize(prev.x, prev.y, false);
      resize(); requestRender();             // 다음 프레임에 평소 상태로 되돌린다(직교 절두체도 여기서 다시 잡힌다)
    }
  }
  function setMode(m, opts = {}) {
    ov.clearOrthoView(); // 모드 버튼을 누르면 투영에서 빠져나온다(하단 바 선택도 비운다)
    resize(); // 숨겨져 있다가 보이는 경우 크기를 다시 맞춘다
    mode = m;
    if (m === 'fp') {
      setProjection('perspective'); // 1인칭은 원근 카메라 전용(PointerLockControls가 persp에 묶여 있다)
      store.dispatch(d => { d.view.projection = 'perspective'; }, { record: false });
      controls.enabled = false; const at = opts.at ?? center();
      fpMode.enter(at);   // 눈높이(방 바닥 + 1600) · 1인칭 화각 · 이름표 숨김 · 정보 상자
      reattachPicker(); // 1인칭에는 기즈모가 없다: 아이템을 고른 채 들어오면 여기서 떼어 낸다(보이지 않는 편집 방지)
      fpCtl.enter();   // 락을 걸어 보고, 실패하면 드래그로 둘러보는 1인칭으로 내려간다(§15.1)
      showAllWalls();
      requestRender(); return;
    }
    controls.enabled = true;
    fpCtl.exit(); fpMode.exit();   // 리스너·키 집합·포인터 락을 한 곳에서 정리한다(1/2/3 키로 떠나는 경로 포함) · 정보 상자를 닫고 이름표를 되돌린다
    group?.children.forEach(mm => { if (mm.name === 'ceiling') mm.visible = false; });
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = m === 'plan' ? 0.05 : Math.PI / 2 - 0.02;
    reattachPicker(); // 투영에서 모드 키로 빠져나온 경우 ui 구독이 먼저 떼어 둔 기즈모를 되살린다
    frameScene();
  }
  // 카메라에서 입력(위치·고도)만 만들어 넘긴다: 메시 루프는 cutaway.js가 갖는다(§17.1 · 300줄 예산).
  function applyCutaway() {
    if (!group) return;
    const view = store.get().view;
    const p = camera.position, camMm = [p.x * 1000, p.z * 1000, p.y * 1000];
    const d = new THREE.Vector3().subVectors(p, controls.target);
    const elev = THREE.MathUtils.radToDeg(Math.asin(d.y / (d.length() || 1)));
    const baseOpacity = view.display === 'transparent' ? Math.min(view.wallOpacity ?? 1, TRANSPARENT_OPACITY.wall) : (view.wallOpacity ?? 1);
    applyCutawayTo(group, { hidden: hiddenWallIds(activeFloor(store.get()), camMm, elev, view), seeThrough: !!view.v3?.wallTransparent, baseOpacity });
  }
  // 단일 공간 모드를 끄면 컷어웨이가 손대지 않는 바닥·천장도 다시 보이게 되돌린다.
  function applySolo() {
    if (!group) return;
    const solo = ui.get().soloRoom ?? null;
    const room = (solo ? activeFloor(store.get()).rooms.find(r => r.id === solo) : null) ?? null;
    for (const m of group.children) m.visible = soloMeshVisible(m, room, mode);
  }
  function frame(t) {
    if (cullFirst) { cullFirst = false; cullNow(); }   // raf를 비우기 전이다: cullNow의 requestRender가 프레임을 하나 더 걸지 않게. 이때는 setMode가 카메라·크기를 이미 잡았다
    raf = 0; if (!alive) return;
    if (mode === 'fp') {
      fpCtl.step(t); showAllWalls(); renderer.render(scene, ov.camera() ?? camera); fpMode.update(t);
      if (fpMoved(camera)) scheduleLabelCull();   // 1인칭에도 'change'가 없다: 걸음이 멈춘 뒤 한 번 잰다
      requestRender(); return;
    }
    prepFrame(); renderer.render(scene, ov.camera() ?? camera);
  }
  // 그리기 전 씬 상태(컷어웨이·단일 공간). 2D 투영은 정면·평면 도면이다: 궤도 카메라 기준의 컷어웨이로 벽을 지우면 도면이 비어 보인다.
  // 2D에서 찍는 렌더샷도 먼저 부른다(계획 14 Task B): 숨긴 동안은 프레임이 돌지 않아 컷어웨이·라벨이 지난 상태로 남는다.
  function prepFrame() { controls.update(); if (ov.isActive()) showAllWalls(); else applyCutaway(); applySolo(); }
  function requestRender() { if (!raf && gate.isVisible()) raf = requestAnimationFrame(frame); } // 숨겨진 캔버스는 그리지 않는다: 2D 동안의 프레임이 셰이더 링크를 클릭에 얹었다(계획 14 Task B)
  controls.addEventListener('change', requestRender);
  // 3D 라벨 겹침 억제(§15.12 · 감사 §11): 매 프레임 76개를 투영하면 궤도가 무거워지므로
  // 카메라가 멈춘 뒤 120 ms에 한 번만 잰다. 씬을 다시 짓거나 창이 바뀔 때도 다시 잰다.
  let labelTimer = 0, lastDensity = labelDensity();
  const fpMoved = createCameraWatch();   // 1인칭 렌더 루프는 움직인 프레임에만 디바운스를 건다
  function scheduleLabelCull() { clearTimeout(labelTimer); labelTimer = setTimeout(cullNow, LABEL_DEBOUNCE_MS); }
  function cullNow() { // 행렬부터(2026-10-13 · 최종 리뷰 X-5): lookAt은 새 회전 전에 matrixWorld를 갱신해, 숨은 렌더가 없는 첫 컬링(직교·2D 프리셋)이 옛 자세로 쟀다
    (ov.camera() ?? camera).updateMatrixWorld(); clearTimeout(labelTimer); labelTimer = 0;
    const g = group?.children.find(m => m.name === 'labels');
    if (!g || !g.children.length) return;
    cullLabels(g, ov.camera() ?? camera, { width: container.clientWidth || 1, height: container.clientHeight || 1, density: labelDensity() });
    requestRender();
  }
  controls.addEventListener('change', scheduleLabelCull);
  let lastPreset = null, lastSun = null, lastPerf = null;
  function applyViewSettings() {
    const v = store.get().view;
    setProjection(v.projection);
    const ps = JSON.stringify(v.cameraPreset);
    if (ps !== lastPreset) { lastPreset = ps; applyCameraPreset(v.cameraPreset); } // 값이 실제로 바뀐 경우에만: 궤도 드래그를 되돌리지 않는다
    const ss = JSON.stringify(v.sun);
    if (ss !== lastSun) { lastSun = ss; applySun(v.sun); }
    // 성능 모드(§13.4): 픽셀 비율·그림자는 렌더러에 바로 먹이고, 라벨·윤곽선은 sceneSignature가
    // 바꿔 놓은 씬이 이미 빼고 지었다. 값이 바뀔 때만 만진다(슬라이더 드래그로 매번 부르지 않게).
    // lastPerf = null이라 생성 시점의 첫 호출도 돌지만 생성자가 넣은 값과 같아 no-op이다(renderImage가 픽셀 비율을 1로 내렸다 되돌리므로 렌더샷이 도는 중에는 모드를 바꾸지 않는다).
    const pm = v.perfMode ?? 'display';
    if (pm !== lastPerf) { lastPerf = pm; applyPerfMode(pm, { renderer, sun, dpr: devicePixelRatio }); requestRender(); }
  }
  // 기하·표시 모드가 실제로 바뀐 경우에만 씬을 다시 만든다(슬라이더 드래그 같은 { record: false } 연속 dispatch로 재빌드하지 않게).
  // 서명 비교와 "2D를 보는 동안은 보류만" 규칙은 문(rebuildGate.js)이 갖는다. 숨김이면 requestRender도 버려진다.
  const unsub = store.subscribe(() => { if (poseFast.tryApply()) { gate.accept(); reattachPicker(); } else gate.onStoreChange(); applyViewSettings(); requestRender(); });
  const unsubUi = ui.subscribe(() => {
    gate.onVisible(); reattachPicker(); // 2D → 평면/3D/1인칭(ui.set({ mode }))이면 보류한 리빌드를 먼저 한 번(숨김·깨끗하면 no-op). 기즈모를 붙일지 뗄지는 한 곳(reattachPicker)에서만 판단한다
    requestRender();
  });
  const ro = new ResizeObserver(() => { resize(); requestRender(); }); ro.observe(container);
  gate.onStoreChange(); resize(); setMode('iso'); applyViewSettings();   // 앱은 2D로 시작한다: 첫 빌드도 3D가 처음 보일 때로 미룬다
  return { renderer, scene, controls, setMode, getMode: () => mode, setProjection, applyCameraPreset, applySun, getCamera: () => camera, zoomBy, fit, renderImage: gate.fresh(renderImage), ensureFresh: gate.ensureFresh, getCameraInfo, setTarget, requestRender, cycleFpFov: () => fpMode.cycleFov(), refreshFp: () => fpMode.refresh(), fpEscapeConsumed: () => fpCtl.escapeConsumed(),
    // 라벨 밀도는 kvp라 sceneSignature에 없다(§17.10). '끔' 진입·이탈만 다시 짓고 나머지는 다시 센다(I-2).
    refreshLabels() { const d = labelDensity(), kind = labelRefreshKind(lastDensity, d); lastDensity = d; if (kind === 'rebuild') gate.invalidate(); else scheduleLabelCull(); requestRender(); },
    setOrthoView: ov.setOrthoView, clearOrthoView: ov.clearOrthoView, setGizmoMode: m => picker.setGizmoMode(m), getGizmoMode: () => picker.getGizmoMode(), capture: gate.fresh(() => renderer.domElement.toDataURL('image/png')), destroy() { alive = false; clearTimeout(labelTimer); if (raf) { cancelAnimationFrame(raf); raf = 0; } unsub(); unsubUi(); offAssets(); picker.destroy(); bodyDrag?.destroy(); placer.destroy(); facePicker.destroy(); ro.disconnect(); controls.dispose(); fpCtl.exit(); fpMode.destroy(); fp.dispose(); if (group) { scene.remove(group); disposeGroup(group); group = null; } setEnvMap(null); envMap?.dispose(); renderer.dispose(); renderer.domElement.remove(); } };
}
