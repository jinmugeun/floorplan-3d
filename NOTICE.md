# NOTICE — 제품 3D 모델 출처

`public/models/`에 든 제품 3D 모델(GLB)의 출처·작가·라이선스다. `public/models/manifest.json`에서 `tools/assets/pack.mjs`가 만든다 — 손으로 고치지 않는다(`npm run assets:seed`·`assets:pack`이 다시 쓴다).
Poly Haven 에셋은 사이트 전체가 CC0-1.0(퍼블릭 도메인 헌정)이다 — https://polyhaven.com/license . 표기 의무는 없지만 출처와 작가를 남긴다. 포장 때 크기·축·원점을 앱 규약에 맞추고, 삼각형이 많으면 줄이고, 텍스처를 WebP로 바꿨다.
생성 모델(출처 종류 generated)은 제품 사진 한 장에서 만든 자체 생성물이다. 입력 사진은 S2B(학교장터) 등록 제품 사진과 제조사 공개 제품 사진이다 — 출처 칸이 그 사진(또는 제품 페이지) 주소다(입력 사진 규칙 `tools/assets/README.md` §5). 작가 칸에 TRELLIS.2가 있는 항목은 ComfyUI 네이티브 TRELLIS.2/Pixal3D(가중치 MIT · nvdiffrast 없는 경로)로 만들어 같은 규약으로 포장한 것이다.
Idol 생성 모델(작가 칸에 Idol)은 제품 사진(배경 지우기 BiRefNet · MIT · 짧은 변이 900 px보다 작으면 SeedVR2 7B로 키움 · Apache-2.0 — 작가 칸에 SeedVR2가 있는 항목)에서 ComfyUI Idol(가우시안 스플랫 · Apache-2.0 · FLUX.2 VAE Apache-2.0 · 영상 특징 DINOv3 · Meta DINOv3 License — 상업적 사용 허용)로 만들고, 우리 노드 splat_solid_mesh(tools/assets/idol/comfy-node)로 닫힌 메시와 질감을 구운 뒤 스테인리스 B 반광 재질을 입혀, 축마다 카탈로그 규격에 맞춰 포장한 것이다.

| 제품 | 이름 | 출처 | 작가 | 라이선스 |
|---|---|---|---|---|
| aq-enclosure | 공기질 함체 | — | 도면 치수 상자 + 창·센서·경첩·잠금쇠·볼트 형상 + 실물 사진 6장 질감(생성 모델 없이 직접 제작) — 3dtodomyen | 자체 생성물 |
| chair-dining | 식탁 의자 | https://polyhaven.com/a/painted_wooden_chair_01 | Kuutti Siitonen | CC0-1.0 (https://polyhaven.com/license) |
| chair-office | 사무용 의자 | https://polyhaven.com/a/GreenChair_01 | Kirill Sannikov | CC0-1.0 (https://polyhaven.com/license) |
| desk-student | 학생 책상 | https://polyhaven.com/a/SchoolDesk_01 | Ethan Place | CC0-1.0 (https://polyhaven.com/license) |
| dining-6 | 6인 식탁 | https://polyhaven.com/a/painted_wooden_table | Kirill Sannikov | CC0-1.0 (https://polyhaven.com/license) |
| fryer-ultrasonic-stand | 초음파 튀김봉 | — | 실측 치수 형상(받침·기둥·팔·주름관·진동자·트레이) + 실물 사진 6장 중 제어함 정면·진동자 질감(생성 모델 없이 직접 제작) — 3dtodomyen | 자체 생성물 |
| k-202210055017379 | 곡물받침대(스텐) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2022/10/05/202210055017379_1664929939331.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202210055019220 | 잔반 회수통(이중잔반통) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2022/10/05/202210055019220_1664939728224.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-202211225284092 | 높은 인덕션렌지 2구 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2022/11/22/202211225284092_1669103541278.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202303095951444 | 발판소독기 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2023/03/09/202303095951444_1678347541860.JPG | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202303206019265 | 자동워터릴 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2023/03/20/202303206019265_1679304339602.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-202506092622734 | 보냉고 2도어 | https://www.lassele.com/data/item/1742537996/LS525R2G7I2464Sk7J28.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202506092623836 | 보존식 냉동고(1식) | https://www.lassele.com/data/item/1739164646/LCT114FS_64yA7KeA17IKs67O402.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202506102633690 | 보온고 2도어(단문형) | https://www.lassele.com/data/item/1739166950/LH523G_64yA7KeA1_64yA7KeA1.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202506112657041 | 보냉고 2도어(앞뒤양문형) 유리도어 | https://www.lassele.com/data/item/1742796268/LP525R2G_64yA7KeA102.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202509094504657 | 소형냉장고(남휴게실) | https://www.lge.co.kr/kr/images/refrigerators/md10318831/gallery/large-m02.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202509094505167 | 소형냉장고 | https://www.lge.co.kr/kr/images/refrigerators/md08920429/gallery/large-m02.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202602137002127 | 밀대짤통 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/02/13/202602137002127_1770966879456.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-202606158754353 | 전기 인덕션 취반기 | https://ssung.kr/portfolio-category/pro01/ | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-20943266 | 이동 건조대 | https://www.hkk.co.kr/web/product/big/202403/70f0b7de88fc972117cef7b24179c959.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-21067750 | 청소도구 보관고 | https://www.hkk.co.kr/web/product/big/202101/de2a8f4a51f3ac6d2e91bbf7ba0f33f9.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-21677034 | 복합 소독보관고(전처리실) | https://www.hkk.co.kr/web/product/big/202108/98aeb7670a9be8db033383f979852df6.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-21959478 | 장화 보관고(9컬례) | https://www.hkk.co.kr/web/product/big/202109/6ccacf079ba5d230dac553170334d25f.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-22645461 | 식기자동투입장치 | https://praimkitchen.co.kr/wp-content/uploads/kboard_thumbnails/3/202209/63310044ed74d6839704.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-22795829 | 복합 소독보관고(배식용) | http://sun-kyung.co.kr/data/editor/2107/739163a27cb5b07d5eba128b5c18e673_1626591229_1434.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-22796924 | 위생복 보관고(12벌) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/02/11/202602116956927_1770785248500.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-22796938 | 청소도구 소독기 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/02/11/202602116957867_1770787468020.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-22898813 | 튀김운반차(돌리) | https://www.hskc.co.kr/기타제품/view/3813570 | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23237948 | 신발장(외부신발소독) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/09/22/202609229500411_1790056927847.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23498622 | 야채절단기 및 믹서기테이블 겸용소독기 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/05/202608059182332_1785908748818.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23688167 | 에어커튼 | https://shopping-phinf.pstatic.net/main_6112111/61121119506.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23688170 | 에어커튼 | https://shopping-phinf.pstatic.net/main_6112111/61121119506.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23855700 | 멀티 손세정대 | http://sun-kyung.co.kr/data/editor/2109/eaf20318580b4b0e19109a1045507d92_1630561011_1537.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23907340 | 1조 세정대(STS 배수구) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/20/202608209273217_1787210833057.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-23907341 | 1조 세정대(STS 배수구) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/20/202608209273322_1787210564264.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23907349 | 2조 세정대(STS 배수구) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/20/202608209273529_1787211828361.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-23908003 | 구근 탈피기 | https://img.g2b.go.kr:7073/Resource/CataAttach/XezCatalog/XZMOK/item_image/2020%2F05%2F18%2F1135fe39-7d5e-4d01-a14b-c4be87af6ad9.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-24290770 | 초음파야채세척기(40kg/회) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2023/02/24/202302245877850_1677223878496.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24397271 | 복합 손세정대 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/10/14/202610149620953_1791963681062.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24430449 | 냉장 냉동고 4도어 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/13/202608139235143_1786610324865.JPG | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24742924 | 복합 소독보관고(조리실) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/03/05/202603057201869_1772709728706.JPG | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24756275 | 컵자동세척기 | https://www.dy-plus.co.kr/images3/product/aws/aplus_cs06_detail.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24800721 | 보온보냉 배식대(하부선반형) | http://skik.co.kr/data/editor/2510/b1e9a26f58112a450921d019cd195a11_1760354765_1284.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-24819816 | 전기부침기(후드X) | http://skik.co.kr/data/editor/2506/45666847349e6967d6c24c245ee07fbc_1748825666_8156.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25067245 | 오븐(전기) | http://yujinace.com/wp-content/uploads/2023/08/03.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25100596 | 복합 소독보관고(세척실) | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2025/09/18/202509184668012_1758189906422.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25110875 | 트롤리 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2024/03/22/202403228371770_1711097095739.jpg | ② 부품 조립(실물 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25125194 | 다단식 운반차 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2024/03/26/202403268391893_1711429896880.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-25157834 | 전기 물끓이기 | https://etimerental.kr/web/upload/NNEditor/20240530/88549868311839f9b4df9c807688df26.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25188829 | 식기소독기(세척실) | https://img.g2b.go.kr:7073/Resource/CataAttach/XezCatalog/XZMOK/item_image/2023%2F10%2F31%2Fac9dd79e-ea00-4e39-bd53-6c618c01d953.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25195069 | 식기세척기 전기 1탱크 일반형 | https://praimkitchen.co.kr/wp-content/uploads/kboard_thumbnails/3/202303/6411578f15da89545624.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25255110 | 고정식 작업대 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/21/202608219276407_1787276910372.jpg | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| k-25258484 | 수저식판배분대 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/04/10/202604107795722_1775785695505.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25556917 | 전기 초음파튀김기 | https://hbk.kr/wp-content/uploads/2026/08/HKISK-200-500UFA.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25784932 | 전기 인덕션국솥 | http://skik.co.kr/data/editor/2510/2c995e023034f67d211a34b985abad78_1760349629_7148.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-25979532 | 애벌담금세척기 | https://cdn.imweb.me/upload/S201912198f45b75d0cda6/1101a7408b1b8.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-26105991 | 음식물처리기 | https://pimg2.daara.co.kr/mc2/mem_img/149/149231/20260710/1783669396_45.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| k-26298436 | 전기 교반기 | https://blogfiles.pstatic.net/MjAyNjA3MDdfMjMg/MDAxNzgzNDAyNDM1ODQz.zXK_PqSGdRkSegjHLVOh-x4xmTtCY45aoefpJv4D4h8g.igxYLRiwXXUhOf__XIooMoMy2tILS3m25Pu2-D_fmYcg.PNG/%EC%99%B8%EC%9E%A5%EC%8B%9D_AI_MIXI_v2.png | ComfyUI Idol(TripoSplat) + SeedVR2 업스케일 · splat_solid_mesh v4 · 스테인리스 B 반광 — 3dtodomyen 생성 | 자체 생성물 |
| light-pendant | 펜던트 조명 | https://polyhaven.com/a/modern_ceiling_lamp_01 | James Ray Cock | CC0-1.0 (https://polyhaven.com/license) |
| range-gas-3 | 가스 테이블렌지 3구 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/01/24/202601246554971_1769236508956.jpg | ComfyUI TRELLIS.2 생성(S2B 24441916 사진) | 자체 생성물 |
| side-table | 사이드 테이블 | https://polyhaven.com/a/painted_wooden_nightstand | Kirill Sannikov | CC0-1.0 (https://polyhaven.com/license) |
| sink-single | 1조 싱크대 | https://www.s2b.kr/S2BNfiledata/remu_product/rema/2026/08/20/202608209273322_1787210564264.jpg | ComfyUI TRELLIS.2 생성(S2B 23907341 사진) | 자체 생성물 |
| sofa-3 | 3인 소파 | https://polyhaven.com/a/sofa_02 | Kirill Sannikov | CC0-1.0 (https://polyhaven.com/license) |
| ss-103 | 미니 소독기(전처리실) | http://hains.kr/data/editor/2507/d69fa6199e4445accac38a8537c32c5a_1752566682_1674.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-12 | 국보온 운반카 | 사용자 제공 사진(제조사 그림 캡처) — 신상중/직접 구한 사진 | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-16 | 잔반처리대(1구,수저통) | 사용자 제공 사진(제조사 그림 캡처) — 신상중/직접 구한 사진 | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-22 | 세미기 | 사용자 제공 사진(제조사 그림 캡처) — 신상중/직접 구한 사진 | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-24 | 식품탈수기 | http://www.mrfs.co.kr/products/images/img12.jpg | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-27 | 김치 냉장고 | 사용자 제공 사진(제조사 그림 캡처) — 신상중/직접 구한 사진 | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-36 | 다용도 커터믹서기 | https://www.s2b.kr/S2BNfiledata/remu/2020042071580/rema/S2B_AA_2020042071580_1645165811455.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-37 | 야채 절단기 | https://kitchenpro.co.kr/web/product/big/201809/15b46ef84cf5814167ed938c541b971c.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-41 | 살균수 제조장치 | http://www.naoclean.com/user/attachment/202408/1723712604533338.png | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-42 | LED검수대 | https://ckjb.co.kr/data/item/1560939873/7IOB67aA7ISg67CY.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-60 | 손소독기 | https://bnfkorea.net/web/product/big/202611/1af3814f8530ae118127b2b04201dd7c.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-83 | 세탁건조기 | https://images.samsung.com/kdp/goods/2026/02/20/2853e306-8e70-4840-8675-934e0785c2c9.png | ② 부품 조립(사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-84 | 삶기용 세탁기 | https://www.winia.com/common/file/imageView?IMG_PATH=/upload/basic_gallery/EWF03WGS(A)_1-0_20221122120805.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
| ss-87 | 싱크대(영양관리실) | https://ai.esmplus.com/zenissleep/sink3/all/gallery.jpg | ② 부품 조립(같은 종류 제품 사진을 보고 부품표 → 코드 조립 · Blender 그늘 굽기 · 사진 질감 없음) — 3dtodomyen 제작 | 자체 생성물 |
