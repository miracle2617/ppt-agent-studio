/* ==========================================================================
   문서 자동화 · design-packs.js  (자동 생성 — 직접 고치지 말 것)
   60종 PPT 디자인 팩 = epoko77-ai/design-diversity catalog v2 의 track=ppt 전체
   원본: https://github.com/epoko77-ai/design-diversity (MIT — 명세·토큰)
   생성: python3 tools/build-design-packs.py
   ========================================================================== */
window.ATC_DESIGN_PACKS = {
 "version": "design-diversity catalog v2 (2026-11-29)",
 "source": {
  "repo": "https://github.com/epoko77-ai/design-diversity",
  "catalog": "v2 · 2026-11-29",
  "license": "MIT (design specifications·tokens). 원자산·상표는 각 출처 라이선스.",
  "scope": "catalog.json track=ppt 60팩"
 },
 "groups": [
  {
   "id": "exec",
   "label": "경영·전략"
  },
  {
   "id": "consult",
   "label": "컨설팅·IB"
  },
  {
   "id": "ir",
   "label": "IR·재무공시"
  },
  {
   "id": "editorial",
   "label": "에디토리얼·세리프"
  },
  {
   "id": "minimal",
   "label": "미니멀·키노트"
  },
  {
   "id": "data",
   "label": "데이터·인포그래픽"
  },
  {
   "id": "dark",
   "label": "다크·테크"
  },
  {
   "id": "vivid",
   "label": "컬러풀·익스프레시브"
  },
  {
   "id": "public",
   "label": "공공·정책"
  }
 ],
 "default": "ppt-consulting-precision-grid",
 "count": 60,
 "packs": [
  {
   "id": "ppt-consulting-precision-grid",
   "name": "컨설팅 정밀그리드",
   "family": "consulting-grid",
   "group": "consult",
   "summary": "이사회 사전 배포용 전략 보고서 — 12열 그리드, 무채색 본문 위 코발트 한 점, 트래커·익스히빗·각주·워터폴·간트의 컨설팅 문법. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "mono",
    "type": "minimal-sans",
    "layout": "strict-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "6B7280",
    "surface": "F4F5F7",
    "band": "F4F5F7",
    "border": "D1D5DB",
    "accent": "0B5FFF",
    "accent2": "9CA3AF",
    "accentText": "0B5FFF",
    "accentSoft": "DDE9FF",
    "onAccent": "FFFFFF",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · IBM Plex Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-consulting-precision-grid.webp",
   "recommended": true,
   "tier": "standard"
  },
  {
   "id": "ppt-keynote-minimal-fullbleed",
   "name": "Keynote 미니멀 풀블리드",
   "family": "keynote-minimal",
   "group": "minimal",
   "summary": "제품 런칭 키노트 — 검정·흰 무대 교대, 한 장 한 메시지. 시그니처 '빛의 고리'(검은 원판 + 블루 림 + 대기광 + 동심원 + 섬광)가 표지 지평선 → 칩을 감싼 고리 → 기기가 가로지르는 고리 → 파문 → 곡선 끝 섬광 → 은빛 가격 지평선 → 뒤표지의 완성된 고리로 변주된다. 360pt 빅 넘버, 히어로 차트 2장, 블루 한 점. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "mono",
    "type": "minimal-sans",
    "layout": "full-bleed",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "1D1D1F",
    "inkSoft": "86868B",
    "surface": "F1F1F2",
    "band": "F1F1F2",
    "border": "E8E8ED",
    "accent": "0071E3",
    "accent2": "86868B",
    "accentText": "0071E3",
    "accentSoft": "DBEBFB",
    "onAccent": "FFFFFF",
    "onDark": "1D1D1F"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-keynote-minimal-fullbleed.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-editorial-magazine",
   "name": "에디토리얼 매거진",
   "family": "editorial-magazine",
   "group": "editorial",
   "summary": "라이프스타일 브랜드 연간 매거진 — 종이색 지면과 잉크·버밀리언 색면 장의 명암 리듬, 12열 폭 마스트헤드 포스터 표지, Playfair Display·Source Serif 4·Noto Serif KR 세리프 위계와 드롭캡, 시그니처 모티프 '볕과 물결'(버밀리언 해 + 동심원 헤어라인), 히어로 차트, 풀쿼트·캡션·크레디트·폴리오의 잡지 문법. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "mono",
    "type": "serif-editorial",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FBFAF7",
    "bgGrad": null,
    "ink": "1C1B19",
    "inkSoft": "8A8782",
    "surface": "EEEDEA",
    "band": "EEEDEA",
    "border": "C9C5BC",
    "accent": "A8312A",
    "accent2": "1C1B19",
    "accentText": "A8312A",
    "accentSoft": "EFDEDA",
    "onAccent": "FFFFFF",
    "onDark": "1C1B19"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Playfair Display · Source Serif 4 · Noto Serif KR"
   },
   "style": {
    "cover": "rule",
    "chrome": "masthead",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-editorial-magazine.webp",
   "recommended": true,
   "tier": "standard"
  },
  {
   "id": "ppt-neo-brutalism",
   "name": "네오브루탈리즘",
   "family": "neo-brutalism",
   "group": "vivid",
   "summary": "크리에이티브 에이전시 캠페인 제안서 — 3pt 검정 보더와 도형 하드 섀도, 원색 평면 블록, 시그니처 '오프셋 에코'(계단처럼 밀린 거대 타이포), 포스터형 표지·간지와 빽빽한 본문의 교차. 정밀 그리드 위의 의도된 거침. 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "block-grid",
    "space": "dense",
    "motion": "snappy"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "0A0A0A",
    "inkSoft": "4D4D4D",
    "surface": "F0F0F0",
    "band": "F0F0F0",
    "border": "0A0A0A",
    "accent": "FF5A36",
    "accent2": "2D5BFF",
    "accentText": "F25633",
    "accentSoft": "FFE8E3",
    "onAccent": "111111",
    "onDark": "0A0A0A"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo Black · Pretendard Black · Archivo SemiBold"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-neo-brutalism.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-glassmorphism",
   "name": "글래스모피즘",
   "family": "glassmorphism",
   "group": "vivid",
   "summary": "4색 메시 오브 위에 투명도 그라디언트 유리 패널과 하이라이트 테두리를 질서 있게 겹친 소비자 디바이스 제품 비전 발표 템플릿. 시그니처는 겹쳐진 유리 원판 '렌즈 스택', 다크·라이트·메시 세 무대를 교차한다.",
   "axes": {
    "color": "gradient",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "F5F3FF",
    "bgGrad": [
     "7B5BFF",
     "3FA9FF"
    ],
    "ink": "1A1A2E",
    "inkSoft": "3A3A52",
    "surface": "E8E6F2",
    "band": "E8E6F2",
    "border": "B6B7C7",
    "accent": "7B5BFF",
    "accent2": "3FA9FF",
    "accentText": "7B5BFF",
    "accentSoft": "E4DEFF",
    "onAccent": "FFFFFF",
    "onDark": "1A1A2E"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "grad",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-glassmorphism.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-korea-policy-navy",
   "name": "한국 정책보고서 네이비",
   "family": "korea-policy",
   "group": "public",
   "summary": "정부·공공기관 정책 추진계획 브리핑 — 12% 네이비 헤더바와 □ ○ - ※ 개조식 위계는 그대로 두고, 시그니처 '추진 체계 격자'(4대 전략 × 12대 과제 4×3 칸, 대표 과제만 블루)를 표지·간지·목표·과제 정의서·거버넌스·뒤표지에 변주한다. 전면 네이비 표지·뒤표지, 60% 네이비 간지, Thin 거대 숫자 쇼피스 3장(30%·9,800억 원·3.4조 원), 네이비 장과 흰 장의 교차 리듬. 레드·그린은 방향 의미로만. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "dark",
    "type": "minimal-sans",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "5C6470",
    "surface": "E8F1FB",
    "band": "E8F1FB",
    "border": "C5D2E3",
    "accent": "1B66C9",
    "accent2": "0B2C5C",
    "accentText": "1B66C9",
    "accentSoft": "DFEAF7",
    "onAccent": "FFFFFF",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Noto Serif KR Light · Noto Serif KR"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-korea-policy-navy.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-dark-tech",
   "name": "다크모드 테크",
   "family": "dark-tech",
   "group": "dark",
   "summary": "AI 인프라·개발자 플랫폼 기술 발표 — 차콜 마스터, 시안·바이올렛 두 강조색, Geist Mono 라벨. 시그니처 '트레이스 스팬 레일'(실척 스팬 계단)이 표지·TL;DR·간지(발표 전체 트레이스)·인용·마무리(GA 선 수렴)에 변주된다. 250pt 숫자·320pt 간지 번호의 포스터급 장, 시안 색면 간지와 라이트 인용으로 리듬을 준다. 코드 블록·diff·트레이스 워터폴·아키텍처·벤치마크 차트 문법. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "dark",
    "type": "mono",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "snappy"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "0C0D10",
    "bgGrad": null,
    "ink": "E4E6EB",
    "inkSoft": "8A8F9A",
    "surface": "1F2124",
    "band": "1F2124",
    "border": "2A2D35",
    "accent": "3DF5E0",
    "accent2": "9D7BFF",
    "accentText": "3DF5E0",
    "accentSoft": "163B3A",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "mono",
    "body": "mono",
    "label": "Geist · Geist Mono · Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.045
   },
   "thumb": "assets/packs/ppt-dark-tech.webp",
   "recommended": true,
   "tier": "standard"
  },
  {
   "id": "ppt-hand-drawn-sketch",
   "name": "핸드드로운 스케치",
   "family": "hand-drawn",
   "group": "editorial",
   "summary": "워크숍 플레이북·서비스 디자인 리서치 공유용 스케치노트 — 크림 종이와 점 격자 위에 흔들리는 펜 선, 사선 해칭, 머스터드 형광펜, 나눔펜 손글씨 주석을 얹고 본문은 Pretendard로 정돈한다. 시그니처 모티프 '한 번 더 감은 동그라미'(코랄 마커 루프)가 표지·간지·차트·마무리에 변주되고, 종이·칠판·색면 장이 리듬을 만든다. 네이티브 .pptx 템플릿 21장 포함(차트 4종, 다이어그램 9종, 표).",
   "axes": {
    "color": "earth",
    "type": "mixed",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F4ECDC",
    "bgGrad": null,
    "ink": "2B2724",
    "inkSoft": "7A7268",
    "surface": "E8E0D1",
    "band": "E8E0D1",
    "border": "CFC4AC",
    "accent": "E8654A",
    "accent2": "E0A92E",
    "accentText": "D15B43",
    "accentSoft": "F2D9C8",
    "onAccent": "111111",
    "onDark": "2B2724"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Nanum Pen · IBM Plex Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-hand-drawn-sketch.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-data-infographic-heavy",
   "name": "데이터 인포그래픽 헤비",
   "family": "data-infographic",
   "group": "data",
   "summary": "리서치 기관 산업 리포트 — 색이 데이터 인코딩에만 쓰이는 고밀도 인포그래픽. 범주 4색 고정·순서형 블루 명도·전망 해칭, 그림마다 FIG 번호·단위·출처, 점+지시선 주석 체계. 시그니처 '유닛 타일'(와플·카토그램·히트맵·타일 막대)이 표지부터 뒤표지까지 변주된다. 네이티브 .pptx 템플릿 21장(네이티브 차트 7종·20개, 밝은 장·어두운 장 교차).",
   "axes": {
    "color": "vivid-primary",
    "type": "minimal-sans",
    "layout": "block-grid",
    "space": "dense",
    "motion": "subtle"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F7F8FA",
    "bgGrad": null,
    "ink": "1E2229",
    "inkSoft": "6E7480",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "E2E5EA",
    "accent": "2563EB",
    "accent2": "0EA5A4",
    "accentText": "2563EB",
    "accentSoft": "DAE3F8",
    "onAccent": "FFFFFF",
    "onDark": "1E2229"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Geist Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.075
   },
   "thumb": "assets/packs/ppt-data-infographic-heavy.webp",
   "recommended": true,
   "tier": "standard"
  },
  {
   "id": "ppt-monochrome-risk",
   "name": "모노크롬 리스크",
   "family": "monochrome-serious",
   "group": "consult",
   "summary": "금융그룹 리스크위원회 보고 — 색 0개(잉크·회색 4단계·흰색), 24pt 경고 헤드라인과 두꺼운 룰, 흑백 반전 강조, 경고 태그 체계, '한도선 + 45° 해치' 시그니처. 네이티브 .pptx 템플릿 22장 포함.",
   "axes": {
    "color": "mono",
    "type": "heavy-display",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 22,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "0A0A0A",
    "inkSoft": "767676",
    "surface": "E6E6E6",
    "band": "E6E6E6",
    "border": "0A0A0A",
    "accent": "0A0A0A",
    "accent2": "767676",
    "accentText": "0A0A0A",
    "accentSoft": "DDDDDD",
    "onAccent": "FFFFFF",
    "onDark": "0A0A0A"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-monochrome-risk.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-memphis-retro-90s",
   "name": "90s 멤피스 레트로",
   "family": "memphis-retro",
   "group": "vivid",
   "summary": "팝업 페스티벌·컬처 브랜드의 시즌 런칭·파트너 제안용 멤피스 덱 — 크림·잉크 위 원색 5색 충돌, 잉크 외곽선과 블러 0 하드 오프셋 섀도, 지그재그·도트·사선·테라조 조각, 오프셋 이중 인쇄 거대 숫자. 장식은 여백에서 놀고 정보는 12열 그리드에 정확히 붙는다. 시그니처 모티프는 '스퀴글 리본'(표지·간지 3종·조닝 맵 터널·마무리에 변주). 히어로 막대·도넛·누적 막대·가로 막대 네이티브 차트, 조닝 맵·타임라인·퍼널·매트릭스·계단 절차 다이어그램, 등급표 포함 네이티브 .pptx 템플릿 19장.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "asymmetric",
    "space": "dense",
    "motion": "playful"
   },
   "slides": 19,
   "mode": "light",
   "palette": {
    "bg": "F4ECD8",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "76726A",
    "surface": "E7DFCD",
    "band": "E7DFCD",
    "border": "1A1A1A",
    "accent": "FF3B7F",
    "accent2": "00B5C9",
    "accentText": "E63572",
    "accentSoft": "F6D3CC",
    "onAccent": "111111",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo Black · Pretendard Black · Poppins"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-memphis-retro-90s.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-minimal-mono-note",
   "name": "미니멀 모노 노트",
   "family": "minimal-mono-note",
   "group": "minimal",
   "summary": "에디터에 열린 RFC 문서 — 순백 지면, 잉크 하나, 행 번호 거터·## 헤딩·// 주석·+/- diff·[x] 체크박스 문법, 거대 모노 숫자와 커서 모티프. 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "mono",
    "type": "mono",
    "layout": "centered",
    "space": "airy",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "111111",
    "inkSoft": "8A8A8A",
    "surface": "F1F1F1",
    "band": "F1F1F1",
    "border": "111111",
    "accent": "8A8A8A",
    "accent2": "5C5C5C",
    "accentText": "8A8A8A",
    "accentSoft": "EFEFEF",
    "onAccent": "111111",
    "onDark": "111111"
   },
   "font": {
    "head": "mono",
    "body": "mono",
    "label": "Geist Mono · IBM Plex Mono · Pretendard"
   },
   "style": {
    "cover": "paper",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-minimal-mono-note.webp",
   "recommended": true,
   "tier": "standard"
  },
  {
   "id": "ppt-botanical-organic",
   "name": "보태니컬 오가닉",
   "family": "botanical-organic",
   "group": "editorial",
   "summary": "웰니스·친환경 브랜드의 지속가능성(ESG) 보고서 겸 브랜드 소개 — 린넨 베이지·테라코타·모스 어스 톤, 페블·나이테·줄기·아치로 만든 유기 곡선 도형, 한글 세리프 헤드라인과 차분한 데이터(탄소·원료·공급망). 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "earth",
    "type": "serif-editorial",
    "layout": "asymmetric",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F2EAD9",
    "bgGrad": null,
    "ink": "3A352C",
    "inkSoft": "6B6253",
    "surface": "E5D9C3",
    "band": "E5D9C3",
    "border": "7C8B5A",
    "accent": "B5654A",
    "accent2": "7C8B5A",
    "accentText": "B5654A",
    "accentSoft": "E9D7C5",
    "onAccent": "111111",
    "onDark": "3A352C"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Noto Serif KR · Cormorant Garamond · Spectral"
   },
   "style": {
    "cover": "rule",
    "chrome": "masthead",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-botanical-organic.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-vivid-gradient-future",
   "name": "비비드 그라디언트 퓨처",
   "family": "vivid-gradient-future",
   "group": "vivid",
   "summary": "4정점 스펙트럼(바이올렛·마젠타·블루·시안)을 정보의 강도로 쓰는 AI·바이오 스타트업 미래 비전·기술 로드맵 템플릿. 시그니처는 지수 곡선을 따라 굵어지는 '스펙트럼 궤적' 리본이고, 블러·유리 대신 경계가 또렷한 평면 그라디언트 색면과 450pt 이상 거대 숫자로 딥 메시·비비드 무대를 교차한다.",
   "axes": {
    "color": "gradient",
    "type": "heavy-display",
    "layout": "full-bleed",
    "space": "balanced",
    "motion": "snappy"
   },
   "slides": 18,
   "mode": "dark",
   "palette": {
    "bg": "130924",
    "bgGrad": null,
    "ink": "FFFFFF",
    "inkSoft": "C8BFD7",
    "surface": "281F38",
    "band": "281F38",
    "border": "5A4088",
    "accent": "D11D8E",
    "accent2": "2563EB",
    "accentText": "D11D8E",
    "accentSoft": "390D39",
    "onAccent": "FFFFFF",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo · Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-vivid-gradient-future.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-print-first-newspaper",
   "name": "프린트-퍼스트 뉴스페이퍼",
   "family": "newspaper-print",
   "group": "editorial",
   "summary": "가상 일간지의 탐사보도 특별판을 슬라이드로 옮긴 네이티브 템플릿(21장). 뉴스프린트 크림 지면에 잉크 단색, 빨강 한 점. 제호·귀·이중 괘선·다단 칼럼·드롭캡·바이라인·캡션·정정 지면 같은 신문 활자 부속을 그대로 쓰고, 모든 '사진'과 큰 그래픽은 네이티브 자유형 도형의 망점(halftone) 스크린으로 그린다.",
   "axes": {
    "color": "mono",
    "type": "serif-editorial",
    "layout": "block-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F4F1E8",
    "bgGrad": null,
    "ink": "1C1B17",
    "inkSoft": "77756F",
    "surface": "E7E4DB",
    "band": "E7E4DB",
    "border": "1C1B17",
    "accent": "A8231B",
    "accent2": "6E1712",
    "accentText": "A8231B",
    "accentSoft": "E9D4CB",
    "onAccent": "FFFFFF",
    "onDark": "1C1B17"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Playfair Display · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "masthead",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-print-first-newspaper.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-swiss-editorial-bold",
   "name": "스위스 에디토리얼 볼드",
   "family": "swiss-editorial-bold",
   "group": "vivid",
   "summary": "디자인 컨퍼런스 기조·디자인 리서치 발표용 국제주의 타이포그래피 덱 — 12열 모듈 그리드, 화면 밖으로 잘리는 Archivo Black 거대 활자, 웜 화이트·잉크 위 슬라이드당 원색 하나, 장·절 번호 체계와 3pt/1pt 룰. 시그니처 모티프는 '모듈 격자 위 직각 사인 화살표'(포스터 표지·간지·히어로 차트·블루 마무리에 변주). 사인 해부도·계층 단·잉크 서체 견본·날짜 비례 타임라인 포함 네이티브 .pptx 템플릿 21장.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "snappy"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F2F0EB",
    "bgGrad": null,
    "ink": "111111",
    "inkSoft": "767573",
    "surface": "E4E3DE",
    "band": "E4E3DE",
    "border": "111111",
    "accent": "FF4A1C",
    "accent2": "0047FF",
    "accentText": "F2461B",
    "accentSoft": "F4D9CE",
    "onAccent": "111111",
    "onDark": "111111"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo Black · Pretendard Black · Pretendard"
   },
   "style": {
    "cover": "block",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-swiss-editorial-bold.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-bauhaus-geometric",
   "name": "바우하우스 지오메트릭",
   "family": "bauhaus-geometric",
   "group": "vivid",
   "summary": "건축·디자인 학교의 전시 기획안·프로그램 소개용 기하 추상 덱 — 원(파랑)·삼각(노랑)·사각(빨강) 세 기본형과 삼원색만으로 구성하고, 도형 자체가 차트·다이어그램이 된다(원 면적 = 비중, 막대 길이 = 기간, 방 = 기본형 평면). 시그니처 모티프는 '작도된 3원소' — 겹친 면을 남은 원색으로 칠하고 0.75pt 작도선(중심 십자·내접원·45° 축)을 얹은 구성으로, 표지·세 간지·차트·마무리에 변주된다. 도형으로 쓴 숫자 100, 동심원 커리큘럼, 평면도 동선, 색-형 설문 히어로 차트 포함 네이티브 .pptx 템플릿 21장.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F0EDE4",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "74736F",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "1A1A1A",
    "accent": "D62828",
    "accent2": "F4C20D",
    "accentText": "D62828",
    "accentSoft": "ECD1CA",
    "onAccent": "FFFFFF",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Poppins · Pretendard Black · Pretendard"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-bauhaus-geometric.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-expressive-material",
   "name": "익스프레시브 머티리얼",
   "family": "expressive-material",
   "group": "data",
   "summary": "디자인 시스템 런칭 발표 — Material 3 Expressive 토널 4색, 꼭짓점이 장마다 4→6→9→12로 모핑하는 몽글 쿠키 시그니처, 데이터에 비례하는 둥근 기둥·라운드캡 호·웨이브 타임라인. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "mixed",
    "layout": "block-grid",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FEF7FF",
    "bgGrad": null,
    "ink": "1D1B20",
    "inkSoft": "7C777E",
    "surface": "F3EDF7",
    "band": "F3EDF7",
    "border": "CAC4D0",
    "accent": "6750A4",
    "accent2": "7D5260",
    "accentText": "6750A4",
    "accentSoft": "E9E0F2",
    "onAccent": "FFFFFF",
    "onDark": "1D1B20"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · IBM Plex Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-expressive-material.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-luxury-editorial-serif",
   "name": "럭셔리 에디토리얼 세리프",
   "family": "luxury-serif",
   "group": "editorial",
   "summary": "하이엔드 하우스의 컬렉션 브랜드 북 겸 파트너 프레젠테이션 — 가는 디돈(Bodoni Moda)과 한글 명조를 포스터 스케일(표지 168pt·챕터 로마 숫자 380pt·쇼피스 숫자 360pt)로 쓰고, 높은 창에서 비스듬히 떨어지는 빛줄기를 시그니처로 표지·간지(빛의 개수 = 장 번호)·차트 결론 지점·뒤표지에 변주한다. 차콜 7장과 오프화이트 13장이 교차하고, 0.5pt 헤어라인·골드 한 점·프랑스어 캡션·라인시트·콜로폰의 브랜드 북 문법을 지킨다. 니들 막대 히어로 차트·링 도넛·헤어라인 꺾은선·로그 산점도까지 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "mono",
    "type": "serif-editorial",
    "layout": "centered",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FAF8F3",
    "bgGrad": null,
    "ink": "1A1814",
    "inkSoft": "8C887E",
    "surface": "EDEBE6",
    "band": "EDEBE6",
    "border": "A8884E",
    "accent": "A8884E",
    "accent2": "8C887E",
    "accentText": "A0814A",
    "accentSoft": "EFE8DC",
    "onAccent": "111111",
    "onDark": "1A1814"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Bodoni Moda · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "paper",
    "chrome": "minimal",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-luxury-editorial-serif.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-startup-pitch-colorful",
   "name": "스타트업 피치 컬러풀",
   "family": "startup-pitch",
   "group": "vivid",
   "summary": "시리즈 A 투자 피치덱 — 흰 바탕에 5색 팔레트를 챕터 색 체계로 배정하고, 거대 Poppins 숫자·알약 라벨·24시간 다이얼 모티프로 끌고 간다. 인디고 밤 표지와 앰버 아침 마무리, 풀블리드 챕터 간지, 히어로 차트. 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "mixed",
    "layout": "centered",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "15161B",
    "inkSoft": "5D5E66",
    "surface": "F4F6FF",
    "band": "F4F6FF",
    "border": "E5E7F0",
    "accent": "5B5BFF",
    "accent2": "FF5C8A",
    "accentText": "5B5BFF",
    "accentSoft": "E8E8FF",
    "onAccent": "FFFFFF",
    "onDark": "15161B"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Poppins · Pretendard · Poppins run ea = Pretendard same weight"
   },
   "style": {
    "cover": "rule",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-startup-pitch-colorful.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-precision-fintech-deck",
   "name": "Precision Fintech Deck",
   "family": "precision-fintech",
   "group": "minimal",
   "summary": "순백 캔버스와 푸른 회색 면 단차, 단일 인디고 강조 위에 240pt 숫자 타이포와 '트레이스 라인 + 끝점 링' 모티프를 얹은 결제·송금 인프라 분기 실적·제품 업데이트 네이티브 템플릿(20장).",
   "axes": {
    "color": "pastel",
    "type": "minimal-sans",
    "layout": "asymmetric",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "0A2540",
    "inkSoft": "5C6B7E",
    "surface": "F6F9FC",
    "band": "F6F9FC",
    "border": "E3E8EE",
    "accent": "5A55E0",
    "accent2": "7C78F0",
    "accentText": "5A55E0",
    "accentSoft": "E8E7FB",
    "onAccent": "FFFFFF",
    "onDark": "0A2540"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Geist Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-precision-fintech-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-engineered-dark-deck",
   "name": "Engineered Dark Deck",
   "family": "engineered-dark",
   "group": "dark",
   "summary": "거의 검정 차콜 위 코너 글로우 한 점과 헤어라인에 도면·계측 문법(치수선·눈금자·단면 해치·중심선·표제란)을 얹은 하드웨어 엔지니어링 리뷰 덱. 웨이퍼 맵·다이 플로어플랜·패키지 단면·효율 곡선·게이트 판정 게이지까지 20장 네이티브 템플릿.",
   "axes": {
    "color": "dark",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "airy",
    "motion": "snappy"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "0E0E11",
    "bgGrad": null,
    "ink": "9CA3AF",
    "inkSoft": "6B7280",
    "surface": "1B1B1F",
    "band": "1B1B1F",
    "border": "26262C",
    "accent": "8B7BF0",
    "accent2": "3FB8C4",
    "accentText": "8B7BF0",
    "accentSoft": "27243E",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Geist Mono"
   },
   "style": {
    "cover": "ink",
    "chrome": "minimal",
    "tableHead": "ink",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-engineered-dark-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-warm-hospitality-deck",
   "name": "Warm Hospitality Deck",
   "family": "warm-hospitality",
   "group": "vivid",
   "summary": "부티크 리조트 개관·투자 제안서 — 흰 캔버스에 산호 한 색, '아치와 해' 이미지 슬롯과 아치 리플, 아치 막대·반원 권역 링·감정 곡선으로 환대의 미감과 정확한 호텔 수치(ADR·점유율·RevPAR)를 함께 낸다. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "earth",
    "type": "minimal-sans",
    "layout": "full-bleed",
    "space": "airy",
    "motion": "playful"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "2B2B2E",
    "inkSoft": "79767A",
    "surface": "FBF7F4",
    "band": "FBF7F4",
    "border": "EDE8E4",
    "accent": "F4625F",
    "accent2": "FBD9D7",
    "accentText": "E85D5A",
    "accentSoft": "FDE9E9",
    "onAccent": "111111",
    "onDark": "2B2B2E"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Poppins · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-warm-hospitality-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-monochrome-infrastructure-deck",
   "name": "Monochrome Infrastructure Deck",
   "family": "mono-infrastructure",
   "group": "exec",
   "summary": "인프라 펀드 투자자 총회용 모노크롬 네이티브 템플릿(21장) — 순백·순흑·회색 2단계, Geist+Geist Mono, 1pt 도면 헤어라인과 표제란, 데이터를 높이로 쓴 계단 프로파일(표지 스카이라인·히어로 계단 차트), 60% 블랙 슬래브 간지.",
   "axes": {
    "color": "mono",
    "type": "mixed",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "000000",
    "inkSoft": "666666",
    "surface": "F2F2F2",
    "band": "F2F2F2",
    "border": "000000",
    "accent": "666666",
    "accent2": "333333",
    "accentText": "666666",
    "accentSoft": "EAEAEA",
    "onAccent": "FFFFFF",
    "onDark": "000000"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Geist · Geist Mono · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-monochrome-infrastructure-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-expressive-soundwave-deck",
   "name": "Expressive Soundwave Deck",
   "family": "expressive-soundwave",
   "group": "vivid",
   "summary": "음악·오디오 기업의 아티스트·파트너 연간 리포트 — 거의 검정 캔버스 위 듀오톤 색면, 화면을 넘치는 Anton 디스플레이, 데이터로 그린 파형(52주 미러 막대·24시간 라디얼·파형 로드맵)이 시그니처. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "gradient",
    "type": "heavy-display",
    "layout": "block-grid",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "121212",
    "bgGrad": null,
    "ink": "E8E8E8",
    "inkSoft": "8A8A8A",
    "surface": "252525",
    "band": "252525",
    "border": "3A3A3A",
    "accent": "FF6B4A",
    "accent2": "7B3FF2",
    "accentText": "FF6B4A",
    "accentSoft": "41241D",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Anton · Archivo 500-900 · Pretendard Regular-Black"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-expressive-soundwave-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-editorial-product-deck",
   "name": "Editorial Product Deck",
   "family": "editorial-product",
   "group": "editorial",
   "summary": "크림 바탕에 세리프 헤딩과 테라코타 한 색을 쓰는 단일 제품 런칭 브리핑 템플릿(21장). 네이티브 도형 제품 정물, 도면 치수선 모티프, 콜아웃 해부·분해도·공정 곡선, 편집 가능한 네이티브 차트 4종으로 구성한다.",
   "axes": {
    "color": "earth",
    "type": "serif-editorial",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F7F4EE",
    "bgGrad": null,
    "ink": "1F1B16",
    "inkSoft": "7A7164",
    "surface": "FCFAF5",
    "band": "FCFAF5",
    "border": "DAD3C4",
    "accent": "B5503A",
    "accent2": "9B917F",
    "accentText": "B5503A",
    "accentSoft": "EEDDD5",
    "onAccent": "FFFFFF",
    "onDark": "1F1B16"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Source Serif 4 · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-editorial-product-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-cinematic-keynote-deck",
   "name": "Cinematic Keynote Deck",
   "family": "cinematic-keynote",
   "group": "dark",
   "summary": "순흑 무대를 2.39:1 레터박스로 자르고, 그 틈으로 새어 나오는 수평 광선('조리개')을 시그니처로 삼은 비전 키노트 — 타이틀 카드·3막 간지·자막 인용·편집 타임라인·엔드 크레딧의 영화 문법, 앰버 한 점. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "dark",
    "type": "minimal-sans",
    "layout": "full-bleed",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "000000",
    "bgGrad": null,
    "ink": "F5F5F7",
    "inkSoft": "8A8A8E",
    "surface": "161616",
    "band": "161616",
    "border": "262626",
    "accent": "E8B341",
    "accent2": "4A4A4E",
    "accentText": "E8B341",
    "accentSoft": "2E240D",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Manrope · IBM Plex Mono"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-cinematic-keynote-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-confident-color-block-deck",
   "name": "Confident Color-Block Deck",
   "family": "confident-color-block",
   "group": "vivid",
   "summary": "흰 바탕을 오렌지·코발트·딥그린 솔리드 색면으로 비대칭 분할하고 색면 자체를 정보 구획으로 쓰는 브랜드 전략·캠페인 플랜 템플릿(21장). Archivo Black 250~380pt 쇼피스 숫자, 블록이 정사각형으로 풀리는 픽셀 엣지 모티프, 네이티브 차트 6종·다이어그램 5종·표 3종.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "asymmetric",
    "space": "airy",
    "motion": "snappy"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "141414",
    "inkSoft": "6E6E6E",
    "surface": "F1F1F1",
    "band": "F1F1F1",
    "border": "E0E0E0",
    "accent": "F0531C",
    "accent2": "1D4ED8",
    "accentText": "F0531C",
    "accentSoft": "FDE7DF",
    "onAccent": "111111",
    "onDark": "141414"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo · Pretendard"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-confident-color-block-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-strategy-navy-deck",
   "name": "Strategy Navy Deck",
   "family": "strategy-navy",
   "group": "exec",
   "summary": "그룹 지주사 이사회 보고용 중장기 전략 문서 — 흰 바탕에 네이비·비비드 블루 2색, 세리프 결론 문장, 네이비 풀블리드 간지와 우하단 '호라이즌 아크' 모티프, 경제적 이익·자본 배분·의안 문법. 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "mixed",
    "layout": "strict-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "14213D",
    "inkSoft": "5B6472",
    "surface": "F1F4F9",
    "band": "F1F4F9",
    "border": "C7D0DD",
    "accent": "2563EB",
    "accent2": "14213D",
    "accentText": "2563EB",
    "accentSoft": "E0E9FC",
    "onAccent": "FFFFFF",
    "onDark": "14213D"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "PT Serif · Source Serif 4 Light · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-strategy-navy-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-heritage-luxury-deck",
   "name": "Heritage Luxury Deck",
   "family": "heritage-luxury",
   "group": "editorial",
   "summary": "100년 넘은 하우스의 헤리티지 아카이브 겸 파트너 프레젠테이션 — 샴페인 세피아 지면과 다크 세피아 장의 교차, 골드 헤어라인 이중 액자, 중앙 축 대칭, Playfair Display 올드스타일 숫자·Spectral·Noto Serif KR 세리프 위계, 시그니처 모티프 '기요셰 인장'(물결 고리를 겹친 골드 로제트 + 원형 각인 글자), 연도로 매기는 장(1891·1958·2026·2031)과 외곽선으로 각인한 거대 연도, 비례 연대기·가계도·135년 히어로 차트. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "earth",
    "type": "serif-editorial",
    "layout": "centered",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "EDE6D6",
    "bgGrad": null,
    "ink": "3A2E1F",
    "inkSoft": "8A7C63",
    "surface": "F4EFE3",
    "band": "F4EFE3",
    "border": "A8893E",
    "accent": "A8893E",
    "accent2": "C4B79A",
    "accentText": "977B38",
    "accentSoft": "E3D9C1",
    "onAccent": "111111",
    "onDark": "3A2E1F"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Playfair Display · Spectral · Noto Serif KR"
   },
   "style": {
    "cover": "rule",
    "chrome": "minimal",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-heritage-luxury-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-isometric-platform-deck",
   "name": "Isometric Platform Deck",
   "family": "isometric-platform",
   "group": "minimal",
   "summary": "B2B 클라우드·물류 플랫폼의 제품 아키텍처·고객 제안서용 아이소메트릭 다이어그램 덱 — 라이트 쿨그레이 캔버스, 30° 정사 아이소 투영, 코발트 명도 3단계(윗면·좌면·우면), 평면 텍스트와 입체 오브제 분리, 0.6pt 리더선 라벨. 시그니처 모티프는 '솔리드(실재)·와이어프레임(전망·계획·제거분)·코발트 한 점'으로 표지 도시·3단 계단 간지·히어로 차트·계단 프로세스·마무리 도시에 변주. 분해 적층도·시스템 지도·네트워크 평면·아이소 바닥 매트릭스·레일 타임라인·적층 피라미드와 30° 캡을 얹은 네이티브 차트 4종을 담은 .pptx 템플릿 20장.",
   "axes": {
    "color": "mono",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "EEF1F5",
    "bgGrad": null,
    "ink": "1B2330",
    "inkSoft": "5C6679",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "C4C8CE",
    "accent": "3B6FE0",
    "accent2": "2C53AC",
    "accentText": "3B6FE0",
    "accentSoft": "D5DFF2",
    "onAccent": "FFFFFF",
    "onDark": "1B2330"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard (Light · Regular · Medium · SemiBold · Bold) · Geist Mono (Medium · SemiBold)"
   },
   "style": {
    "cover": "paper",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-isometric-platform-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-mckinsey-ghost-deck",
   "name": "MBB Ghost Deck Framework",
   "family": "mbb-ghost",
   "group": "consult",
   "summary": "스토리라인·가설을 먼저 세우는 문제 해결 '고스트 덱' — 순백 캔버스, 완결 문장 액션 타이틀, 무채색 슬레이트 + 잉크 네이비 한 칸. 시그니처 모티프는 '고스트 프레임'(흰 바탕 + 45° 헤어라인 빗금 + 점선 외곽선 = 데이터 도착 전 자리)으로 표지 막대·간지 네이비 필드·차트 가설 막대(네이티브 패턴)·고스트 버블·점선 외곽선 숫자·고스트 장표 레이아웃에 변주. 지배 메시지·스토리라인 맵·가설 판정표·데이터 요청 체크리스트·판정 기준 포함 네이티브 .pptx 템플릿 20장.",
   "axes": {
    "color": "mono",
    "type": "minimal-sans",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "7A828F",
    "surface": "F1F1F1",
    "band": "F1F1F1",
    "border": "C9CDD3",
    "accent": "1F3A5F",
    "accent2": "3D4350",
    "accentText": "1F3A5F",
    "accentSoft": "E0E3E9",
    "onAccent": "FFFFFF",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · IBM Plex Mono · Pretendard (Light · Regular · Medium · SemiBold)"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-mckinsey-ghost-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-blueprint-schematic-deck",
   "name": "Blueprint Schematic Deck",
   "family": "blueprint-schematic",
   "group": "dark",
   "summary": "딥 인디고 도면 시트(이중 테두리·구역 눈금·하단 표제란·0.4in 도트 그리드) 위에 0.75pt 시안 선화로 부지 평면·단면·계통도·단계 평면을 그리는 도시·건축 설계 제안서 템플릿. 시그니처는 구조 그리드 축선과 원형 축 버블이고, 건축식 치수선·레벨 기호·리비전 구름으로 논증한다. 네이티브 차트 5종과 표 4개를 담은 19장 편집 가능 .pptx.",
   "axes": {
    "color": "dark",
    "type": "mono",
    "layout": "strict-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 19,
   "mode": "dark",
   "palette": {
    "bg": "0E1B3D",
    "bgGrad": null,
    "ink": "E8EEF7",
    "inkSoft": "8FA3C8",
    "surface": "222E4E",
    "band": "222E4E",
    "border": "4FC8E8",
    "accent": "4FC8E8",
    "accent2": "3A5DA0",
    "accentText": "4FC8E8",
    "accentSoft": "1B3E5F",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "mono",
    "body": "mono",
    "label": "Pretendard · Geist Mono"
   },
   "style": {
    "cover": "ink",
    "chrome": "hairline",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-blueprint-schematic-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-editorial-infographic-deck",
   "name": "Editorial Infographic Deck",
   "family": "editorial-infographic",
   "group": "editorial",
   "summary": "시사주간지·싱크탱크 그래픽 리포트 — 종이색 지면에 세리프 헤드라인, 잉크 단색 데이터, 장마다 잉크 레드 한 점. 원형 단위 점 아이소타입(1점 = N명)을 시그니처로 리드 숫자·간지·히어로 차트·생키·연표·풀쿼트를 기사 흐름으로 엮는다. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "serif-editorial",
    "layout": "block-grid",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "F6F3EC",
    "bgGrad": null,
    "ink": "1C1A17",
    "inkSoft": "6B655B",
    "surface": "E9E6DF",
    "band": "E9E6DF",
    "border": "C8C2B4",
    "accent": "B22B1F",
    "accent2": "33302A",
    "accentText": "B22B1F",
    "accentSoft": "ECD7CF",
    "onAccent": "FFFFFF",
    "onDark": "1C1A17"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Source Serif 4 · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "masthead",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-editorial-infographic-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-vivid-gradient-infographic-deck",
   "name": "Vivid Gradient Infographic Deck",
   "family": "gradient-infographic",
   "group": "data",
   "summary": "밝은 라일락 화이트 캔버스 위 바이올렛→코랄 듀오톤 그라디언트 한 스케일로 그린 연간 트렌드 리포트 — 잘려 나가는 거대 캡슐과 리플(시그니처), 과거 틴트·기준점 그라디언트·전망 틴트의 데이터 인코딩, 레이더·퍼널·사이클 링·캡슐 캘린더 인포그래픽. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "gradient",
    "type": "heavy-display",
    "layout": "block-grid",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FBFAFE",
    "bgGrad": null,
    "ink": "211B33",
    "inkSoft": "7C7591",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "CFCDD5",
    "accent": "7C3AED",
    "accent2": "FB6F5C",
    "accentText": "7C3AED",
    "accentSoft": "E9DFFC",
    "onAccent": "FFFFFF",
    "onDark": "211B33"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Poppins · Pretendard"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-vivid-gradient-infographic-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-bold-block-infographic-deck",
   "name": "Bold Block Infographic Deck",
   "family": "bold-block-infographic",
   "group": "data",
   "summary": "공공기관·재단 연차 임팩트 리포트 — 흰 바탕에 차콜·앰버·틸 솔리드 색블록이 단위 그리드·퍼널·타일 지도·노치 프로세스의 칸 그 자체가 되는 각진 평면 인포그래픽. 셰브론 노치 인터록이 시그니처. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "block-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "2A2D34",
    "inkSoft": "6B6F76",
    "surface": "F2F2F3",
    "band": "F2F2F3",
    "border": "E2E2E3",
    "accent": "C0392B",
    "accent2": "E8A317",
    "accentText": "C0392B",
    "accentSoft": "F6E3E1",
    "onAccent": "FFFFFF",
    "onDark": "2A2D34"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo · Pretendard"
   },
   "style": {
    "cover": "block",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-bold-block-infographic-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-prismatic-dark-deck",
   "name": "Prismatic Dark Diagram Deck",
   "family": "prismatic-dark",
   "group": "dark",
   "summary": "잉크 네이비-블랙 위에서 백색광이 프리즘을 지나 시안·마젠타·앰버로 갈라지는 '분광 팬'을 시그니처로 쓰는 광학·딥테크 기술 쇼케이스 겸 투자 덱. 굴절각 주석, 스펙트럼 라인, 발광 그라디언트 차트. 네이티브 .pptx 템플릿 19장 포함.",
   "axes": {
    "color": "gradient",
    "type": "minimal-sans",
    "layout": "full-bleed",
    "space": "balanced",
    "motion": "snappy"
   },
   "slides": 19,
   "mode": "dark",
   "palette": {
    "bg": "0B0E1A",
    "bgGrad": null,
    "ink": "E8EAF0",
    "inkSoft": "8A90A6",
    "surface": "1F222D",
    "band": "1F222D",
    "border": "1E2336",
    "accent": "22D3EE",
    "accent2": "D946EF",
    "accentText": "22D3EE",
    "accentSoft": "103544",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Geist Mono"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-prismatic-dark-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-soft-pastel-system-deck",
   "name": "Soft Pastel System Deck",
   "family": "soft-pastel-system",
   "group": "minimal",
   "summary": "헬스케어·육아 앱 사용자 리서치 보고 — 오프화이트 캔버스에 라일락·민트·피치를 반투명하게 겹친 '버블 블룸' 시그니처, 통통한 라운드와 컬러 섀도, Quicksand 큰 숫자와 결론형 제목으로 세운 단단한 위계. 페르소나·24시간 스트립·여정 곡선·퍼널·워터폴·스윔레인 로드맵을 담은 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "pastel",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "balanced",
    "motion": "snappy"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FAF7F4",
    "bgGrad": null,
    "ink": "3A3640",
    "inkSoft": "8A8492",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "57525E",
    "accent": "C9BEEB",
    "accent2": "3FA98C",
    "accentText": "8D85A4",
    "accentSoft": "F3EFF3",
    "onAccent": "111111",
    "onDark": "3A3640"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Quicksand · Nunito Sans · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-soft-pastel-system-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-archival-index-deck",
   "name": "Archival Index Deck",
   "family": "archival-index",
   "group": "editorial",
   "summary": "국립 기록원 디지털화 사업 보고 — 종이빛 베이지와 잉크 브라운 한 색, 세리프 + 타자기풍 등폭, 색인 탭 카드 서랍 모티프, 청구기호·FOL.·FIG. 번호와 솔리드·빗금·윤곽 질감 인코딩의 대장 문법. 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "mono",
    "type": "mixed",
    "layout": "strict-grid",
    "space": "dense",
    "motion": "none"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "EFE9DD",
    "bgGrad": null,
    "ink": "33302A",
    "inkSoft": "7A7468",
    "surface": "F6F2E8",
    "band": "F6F2E8",
    "border": "C9C0AC",
    "accent": "5A5448",
    "accent2": "7A7468",
    "accentText": "5A5448",
    "accentSoft": "DAD4C8",
    "onAccent": "FFFFFF",
    "onDark": "33302A"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Source Serif 4 · Noto Serif KR · IBM Plex Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-archival-index-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-warm-minimal-diagram-deck",
   "name": "Warm Minimal Diagram Deck",
   "family": "warm-minimal-diagram",
   "group": "minimal",
   "summary": "조직 진단·변화 관리 제안서 스타일. 샌드 캔버스에 잉크 브라운 1pt 라인 다이어그램(네트워크·사이클·사다리·궤도형 체계)이 주인공이고, 테라코타는 결론 한 점에만 쓴다. 시그니처는 '궤도 노드'(동심 헤어라인 + 속 빈 원 + 테라코타 점). 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "earth",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "airy",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "F2EBDF",
    "bgGrad": null,
    "ink": "3D3528",
    "inkSoft": "8A8170",
    "surface": "FBF7EF",
    "band": "FBF7EF",
    "border": "3D3528",
    "accent": "C2693F",
    "accent2": "3D3528",
    "accentText": "C2693F",
    "accentSoft": "EBD9C9",
    "onAccent": "111111",
    "onDark": "3D3528"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Work Sans · Pretendard · Georgia"
   },
   "style": {
    "cover": "paper",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.1
   },
   "thumb": "assets/packs/ppt-warm-minimal-diagram-deck.webp",
   "recommended": false,
   "tier": "standard"
  },
  {
   "id": "ppt-bcg-exhibit-deck",
   "name": "BCG 익스히빗 덱",
   "family": "bcg-exhibit",
   "group": "consult",
   "summary": "모든 장이 'EXHIBIT N.N' 증거 번호를 달고 결론 문장으로 시작하는 근거 중심 전략 덱. 무채색 위 녹색",
   "axes": {
    "color": "vivid-primary",
    "type": "minimal-sans",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "1A1A1A",
    "inkSoft": "5B636E",
    "surface": "F2F4F3",
    "band": "F2F4F3",
    "border": "D6DAD8",
    "accent": "177B57",
    "accent2": "9CA3AC",
    "accentText": "177B57",
    "accentSoft": "DFEDE7",
    "onAccent": "FFFFFF",
    "onDark": "1A1A1A"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "IBM Plex Sans · IBM Plex Mono · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-bcg-exhibit-deck.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-bain-results-deck",
   "name": "베인 리절츠 덱",
   "family": "bain-results",
   "group": "consult",
   "summary": "결과 수치가 먼저 말하는 성과 보고 덱 — 화면을 지배하는 베인 레드 거대 숫자(250~300pt), 중앙 단일 축, ▲▼ 델타, Before/After 대칭 패널, 무채 차트 위 레드 한 점. 시그니처는 분기 run-rate로 그린 계단형 '리프트 라인'. 가상 리테일 비용 절감 프로그램 결과 보고 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "minimal-sans",
    "layout": "centered",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "111827",
    "inkSoft": "949BA6",
    "surface": "F4F5F6",
    "band": "F4F5F6",
    "border": "D1D5DB",
    "accent": "CC0000",
    "accent2": "6B7280",
    "accentText": "CC0000",
    "accentSoft": "F8DBDB",
    "onAccent": "FFFFFF",
    "onDark": "111827"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "minimal",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-bain-results-deck.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-goldman-ir-deck",
   "name": "골드만 IR 덱",
   "family": "goldman-ir",
   "group": "consult",
   "summary": "딥 네이비 전면에 골드 0.5pt 헤어라인과 세리프 헤딩, 우정렬 재무 표, 모든 장의 주석·면책 풋라인을 두는 투자은행 IPO 로드쇼·피치북. 밸류에이션 풋볼필드·공모가 밴드 '프라이스 코리도'·피어 비교표·캡 테이블·딜 툼스톤 문법. 네이티브 .pptx 템플릿 22장 포함.",
   "axes": {
    "color": "dark",
    "type": "serif-editorial",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 22,
   "mode": "dark",
   "palette": {
    "bg": "0A1A33",
    "bgGrad": null,
    "ink": "E8E5DE",
    "inkSoft": "9AA6BC",
    "surface": "1F3A5F",
    "band": "1F3A5F",
    "border": "364355",
    "accent": "C8A24B",
    "accent2": "3A5A85",
    "accentText": "C8A24B",
    "accentSoft": "303538",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Source Serif 4 · Pretendard · IBM Plex Mono"
   },
   "style": {
    "cover": "ink",
    "chrome": "hairline",
    "tableHead": "ink",
    "rounded": true,
    "radius": 0.1
   },
   "thumb": "assets/packs/ppt-goldman-ir-deck.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-every-golden-grid-keynote",
   "name": "Every 골든 그리드 키노트",
   "family": "golden-grid",
   "group": "exec",
   "summary": "황금비(1:1.618) 작도가 곧 레이아웃인 네이티브 키노트 템플릿 20장. 표지·간지·목차·마무리는 황금 사각형 분할과 금색 나선으로 화면 전체를 쓰고, 글자 크기(8~233pt 피보나치)·판형(φ⁰~φ³)·공정(2·3·5·8)까지 같은 비율을 따른다. 무채색 + muted gold 한 점, 가상 디자인 스튜디오의 브랜드 리뉴얼 제안 시나리오.",
   "axes": {
    "color": "mono",
    "type": "minimal-sans",
    "layout": "block-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "FAFAF8",
    "bgGrad": null,
    "ink": "161616",
    "inkSoft": "6E6E68",
    "surface": "ECECEA",
    "band": "ECECEA",
    "border": "D8D8D2",
    "accent": "B5A642",
    "accent2": "6E6E68",
    "accentText": "9A8D38",
    "accentSoft": "F0EEDF",
    "onAccent": "111111",
    "onDark": "161616"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-every-golden-grid-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-pattern-bold-poster-keynote",
   "name": "Pattern 볼드 포스터 키노트",
   "family": "bold-poster",
   "group": "vivid",
   "summary": "스포츠·스트리트 브랜드 시즌 런칭 키노트 — 장마다 블루/버밀리언 원색 한 장, Anton 거대 포스터 타이포, 사선 줄무늬·체커·하프톤 도트·지그재그의 '쿼터 패턴 코드'가 섹션을 표시한다. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "heavy-display",
    "layout": "full-bleed",
    "space": "airy",
    "motion": "none"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "1F3DFF",
    "bgGrad": null,
    "ink": "FFFFFF",
    "inkSoft": "A1AEFF",
    "surface": "334EFF",
    "band": "334EFF",
    "border": "4C64FF",
    "accent": "FF4D2E",
    "accent2": "E9ECFF",
    "accentText": "FF9D8C",
    "accentSoft": "4C40D5",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Anton · Archivo 600/700/800 · Pretendard Black/Bold/SemiBold/Medium"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-pattern-bold-poster-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-altezza-ultramodern-keynote",
   "name": "Altezza 울트라모던 키노트",
   "family": "ultramodern-clip",
   "group": "dark",
   "summary": "울트라모던 제품·공간 런칭 키노트 — near-black 위 15° 사선 톤 필드와 1.5pt 민트 엣지, 정밀 각도 표시, 400pt Archivo 숫자와 얇은 대문자 라벨의 극단 대비. 다크·갤러리 화이트·색면 장을 교차하는 네이티브 .pptx 템플릿 19장 포함.",
   "axes": {
    "color": "dark",
    "type": "heavy-display",
    "layout": "asymmetric",
    "space": "dense",
    "motion": "snappy"
   },
   "slides": 19,
   "mode": "dark",
   "palette": {
    "bg": "13141A",
    "bgGrad": null,
    "ink": "F4F4F6",
    "inkSoft": "9A9CA6",
    "surface": "3A3C46",
    "band": "3A3C46",
    "border": "5A5C66",
    "accent": "2EE6A6",
    "accent2": "5A5C66",
    "accentText": "2EE6A6",
    "accentSoft": "183E36",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Archivo · Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-altezza-ultramodern-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-kula-minimalist-keynote",
   "name": "Kula 미니멀리스트 키노트",
   "family": "kula-lookbook",
   "group": "minimal",
   "summary": "따뜻한 샌드 위 둥근 듀오톤 프레임과 시그니처 '숨결 링', 300pt Light 숫자와 도록 캡션으로 짠 웰니스 브랜드 소개·시리즈 A 키노트 네이티브 템플릿(20장, 네이티브 차트 4종·표 3·다이어그램 6종). 더스티 뉴트럴 + dusty clay 한 점.",
   "axes": {
    "color": "earth",
    "type": "minimal-sans",
    "layout": "block-grid",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "light",
   "palette": {
    "bg": "EDE8E0",
    "bgGrad": null,
    "ink": "4A4540",
    "inkSoft": "8C857C",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "D3CABF",
    "accent": "B79B86",
    "accent2": "8C857C",
    "accentText": "927C6B",
    "accentSoft": "E5DDD3",
    "onAccent": "111111",
    "onDark": "4A4540"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Plus Jakarta Sans · Hanken Grotesk · Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-kula-minimalist-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-epoch-premium-keynote",
   "name": "Epoch 프리미엄 키노트",
   "family": "epoch-corporate",
   "group": "exec",
   "summary": "창립 기념·장기 비전 발표용 연대기 키노트 — 딥 슬레이트 위 Newsreader 세리프 헤드라인과 1pt 룰, cool steel 한 점. 시그니처는 에포크 룰러(시대 눈금자)와 거대 윤곽 세리프 숫자이며, 표지·간지·히어로 차트·한 문장·클로징에 변주해 반복한다. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "dark",
    "type": "mixed",
    "layout": "centered",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "1A1E26",
    "bgGrad": null,
    "ink": "E6E8EC",
    "inkSoft": "9298A4",
    "surface": "2C313B",
    "band": "2C313B",
    "border": "43464E",
    "accent": "7FA9C9",
    "accent2": "5C7F9C",
    "accentText": "7FA9C9",
    "accentSoft": "2E3A47",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Newsreader · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "minimal",
    "tableHead": "ink",
    "rounded": true,
    "radius": 0.2
   },
   "thumb": "assets/packs/ppt-epoch-premium-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-folio-portfolio-keynote",
   "name": "Folio 포트폴리오 키노트",
   "family": "folio-portfolio",
   "group": "vivid",
   "summary": "크리에이티브 스튜디오 포트폴리오 겸 크리덴셜 — 블리드되는 직사각 작품 플레이트와 거대 인덱스 번호(120~500pt)의 비대칭 7:5, coral 한 점과 인쇄 교정쇄 재단 표시(crop mark) 시그니처. 케이스 스프레드·작품 그리드·히어로 차트·기간 비례 프로세스를 담은 네이티브 .pptx 템플릿 21장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "minimal-sans",
    "layout": "asymmetric",
    "space": "balanced",
    "motion": "playful"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "F7F7F5",
    "bgGrad": null,
    "ink": "141414",
    "inkSoft": "9A9A9A",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "141414",
    "accent": "FF5C35",
    "accent2": "9A9A9A",
    "accentText": "E65330",
    "accentSoft": "F8E1DA",
    "onAccent": "111111",
    "onDark": "141414"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Plus Jakarta Sans · Pretendard · IBM Plex Mono"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-folio-portfolio-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-dark-luxury-keynote",
   "name": "다크 럭셔리 키노트",
   "family": "dark-luxury-keynote",
   "group": "dark",
   "summary": "하이엔드 하우스의 VIP 언베일링 키노트 — 칠흑 무대 위 네이티브 재질 패널(카본·티타늄·나파·티크·래커·오크), 샴페인 골드 0.5pt 헤어라인과 '골드 스티치 심' 시그니처, Cormorant Garamond 디스플레이와 각인 윤곽 숫자, 절제된 골드 1점 데이터. 네이티브 .pptx 템플릿 20장 포함.",
   "axes": {
    "color": "dark",
    "type": "serif-editorial",
    "layout": "full-bleed",
    "space": "airy",
    "motion": "subtle"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "0B0B0C",
    "bgGrad": null,
    "ink": "EDEAE3",
    "inkSoft": "8E8A82",
    "surface": "1F1F1F",
    "band": "1F1F1F",
    "border": "C9A36A",
    "accent": "C9A36A",
    "accent2": "8E8A82",
    "accentText": "C9A36A",
    "accentSoft": "31291F",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "serif",
    "body": "serif",
    "label": "Cormorant Garamond · Noto Serif KR · Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "masthead",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-dark-luxury-keynote.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-samsung-ir-restrained",
   "name": "삼성전자 IR 절제",
   "family": "samsung-global-ir",
   "group": "ir",
   "summary": "글로벌 대기업 분기 IR 컨퍼런스 콜 덱을 그대로 옮긴 미러 템플릿. 강조는 파랑 #0028A8 한 가지, 흰 본문 상단의 네이비 헤더 그라데이션, 가로 헤어라인 표와 강조열 상자, 회색·파랑 2색 막대 + 흰 점 영업이익 선, 거대 KPI, 다크 네이비 표지·마무리. 가상 회사 한결전자로 바꾼 네이티브 .pptx 템플릿 18장 포함.",
   "axes": {
    "color": "vivid-primary",
    "type": "minimal-sans",
    "layout": "asymmetric-content-driven",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 18,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "010821",
    "inkSoft": "3D4E6F",
    "surface": "F0F0F2",
    "band": "F0F0F2",
    "border": "D8DBE2",
    "accent": "0028A8",
    "accent2": "0D2062",
    "accentText": "0028A8",
    "accentSoft": "DBE1F3",
    "onAccent": "FFFFFF",
    "onDark": "010821"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-samsung-ir-restrained.webp",
   "recommended": true,
   "tier": "premium"
  },
  {
   "id": "ppt-skt-interactive-ai-pyramid",
   "name": "SKT 인터랙티브 AI 피라미드",
   "family": "skt-interactive-report",
   "group": "ir",
   "summary": "통신사 AI 연차보고서(인터랙티브 PDF) 미러 — 상단 4탭 네비, 인디고 #0023C3 단색 사다리, 래디얼 버스트 엠블럼 표지, 3D 3단 피라미드, 6자본 미러 행, 3트랙 깔때기 비전. 가상 기업 온결텔레콤 시나리오의 네이티브 .pptx 템플릿 21장(차트 3종·다이어그램 7종·네이티브 표 12개).",
   "axes": {
    "color": "monochrome-blue",
    "type": "thin-display",
    "layout": "asymmetric-content-driven",
    "space": "balanced-with-whitespace",
    "motion": "subtle"
   },
   "slides": 21,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "000000",
    "inkSoft": "595757",
    "surface": "E4EEFB",
    "band": "E4EEFB",
    "border": "D7D7D7",
    "accent": "0023C3",
    "accent2": "4B8CE6",
    "accentText": "0023C3",
    "accentSoft": "DBE0F7",
    "onAccent": "FFFFFF",
    "onDark": "000000"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Montserrat"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-skt-interactive-ai-pyramid.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-hyundai-cinematic-investor-day",
   "name": "현대차 시네마틱 인베스터데이",
   "family": "hyundai-cinematic",
   "group": "ir",
   "summary": "자동차 그룹 CEO 인베스터 데이처럼 남색 무대 #101838 위에 사이안 #66FFFF 한 색이 발광하는 IR 키노트 템플릿. 좌·우 가장자리의 꼭짓점 발광 셰브런, 제목 아래 수평 렌즈 광선, ∞ 컨셉 다이어그램, 블루→틸 단계 탭이 얹힌 면적·라인 차트, 칸 채움 밸류체인 표, 3+4 번호 카드를 원본 관찰값대로 담은 19장 네이티브 .pptx. 모빌리티·에너지·신사업 투자자 설명회에 맞는다.",
   "axes": {
    "color": "dark",
    "type": "heavy-display",
    "layout": "full-bleed",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 19,
   "mode": "dark",
   "palette": {
    "bg": "101030",
    "bgGrad": null,
    "ink": "FFFFFF",
    "inkSoft": "A8B4C8",
    "surface": "14274A",
    "band": "14274A",
    "border": "1E2A52",
    "accent": "66FFFF",
    "accent2": "0060A8",
    "accentText": "66FFFF",
    "accentSoft": "214059",
    "onAccent": "111111",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "ink",
    "chrome": "bar",
    "tableHead": "ink",
    "rounded": true,
    "radius": 0.09
   },
   "thumb": "assets/packs/ppt-hyundai-cinematic-investor-day.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-naver-integrated-report-award",
   "name": "네이버 통합보고서 어워드",
   "family": "naver-communication-design",
   "group": "ir",
   "summary": "어워드 수상 IT 플랫폼 통합보고서(ESG·지속가능경영) 원본 50쪽을 실측해 옮긴 미러 팩. 거대 영문 표지와 그린 메쉬 페이드 패널, 상단 네비 크롬, 부문 컬러 2x2 데이터 카드, '3천 9백만 명' 식 Mixed-size 숫자. 가상 회사 '누리웨이'로 채운 네이티브 .pptx 템플릿 18장 포함.",
   "axes": {
    "color": "multi-segment-signature",
    "type": "giant-display-sans",
    "layout": "data-card-grid",
    "space": "dual-mode-breath",
    "motion": "subtle"
   },
   "slides": 18,
   "mode": "light",
   "palette": {
    "bg": "FFFFFF",
    "bgGrad": null,
    "ink": "0A0A0A",
    "inkSoft": "7B7B7B",
    "surface": "F5F5F5",
    "band": "F5F5F5",
    "border": "E8E8E8",
    "accent": "03C75A",
    "accent2": "7C5BFF",
    "accentText": "029F48",
    "accentSoft": "DCF7E8",
    "onAccent": "111111",
    "onDark": "0A0A0A"
   },
   "font": {
    "head": "display",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-naver-integrated-report-award.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-kakao-friendly-card-news",
   "name": "카카오 1Q26 보수 IR",
   "family": "kakao-conservative-earnings",
   "group": "ir",
   "summary": "국내 플랫폼 기업 분기 실적발표 원본(15p)을 미러한 보수 IR 템플릿. 회색 캔버스, 좌측 끝 반쪽 알약 타이틀, 직각 막대·직접 라벨, 옐로우 헤더 어닝 표와 현재 분기 빨강 사각, 마지막 막대만 옐로우인 MAU. 네이티브 .pptx 템플릿 18장(v3 미러 슬롯 10 + 원본 문법 확장 8).",
   "axes": {
    "color": "accent-signal",
    "type": "humanist-sans",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 18,
   "mode": "light",
   "palette": {
    "bg": "F2F2F2",
    "bgGrad": null,
    "ink": "000000",
    "inkSoft": "7F7F7F",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "BFBFBF",
    "accent": "FBE100",
    "accent2": "BFBFBF",
    "accentText": "978700",
    "accentSoft": "F3F0D0",
    "onAccent": "111111",
    "onDark": "000000"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "hairline",
    "tableHead": "tint",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-kakao-friendly-card-news.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-motie-slogan-infographic",
   "name": "산업통상부 슬로건 캘리그래피",
   "family": "korea-gov-slogan-deck",
   "group": "public",
   "summary": "한국 정부 부처 업무보고 PPT의 시각 문법 미러 템플릿(문구는 전부 새 가상 문장). 화면을 지배하는 한 줄 슬로건(강조 음절 골드), 인용부호로 감싼 정책방향 인트로, 네이비 풀스크린과 페일블루 본문의 교대, 블루 칩 카드, 한반도·세계지도 핀 인포그래픽, 반원 호 글로우 다이어그램. 차트 없이 문장 속 굵은 숫자로 정량을 말한다. 가상 기관 '산업미래부' 기준 네이티브 .pptx 20장.",
   "axes": {
    "color": "navy-mono-with-gold-cyan-accent",
    "type": "slogan-calligraphy-driven",
    "layout": "asymmetric-card-grid + photo-fullscreen + map-pin-infographic",
    "space": "generous-breathing-slogan-dominant",
    "motion": "none"
   },
   "slides": 20,
   "mode": "dark",
   "palette": {
    "bg": "001838",
    "bgGrad": null,
    "ink": "FFFFFF",
    "inkSoft": "5C6470",
    "surface": "172D4A",
    "band": "172D4A",
    "border": "E0E0E0",
    "accent": "0060C0",
    "accent2": "0080D0",
    "accentText": "1A70C6",
    "accentSoft": "002653",
    "onAccent": "FFFFFF",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Noto Serif KR"
   },
   "style": {
    "cover": "ink",
    "chrome": "minimal",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-motie-slogan-infographic.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-msit-ai-three-powers",
   "name": "과기정통부 정통 정부 라이트",
   "family": "korea-gov-navy-ribbon",
   "group": "public",
   "summary": "과학기술 부처 AI 국가전략 업무계획 발표자료를 그대로 옮긴 미러 템플릿. 옅은 하늘색 배경, 네이비 2줄 '~하겠습니다' 제목, 하단 네이비 '상반기 핵심과제' 리본, 블루→퍼플로 이어진 3대 전략 원, 방사형 거버넌스 다이어그램까지 원본 문법을 가상 기관 '디지털과학부'로 바꿔 담았다. 네이티브 .pptx 템플릿 19장 포함.",
   "axes": {
    "color": "light-navy-pale-blue",
    "type": "pretendard-balanced",
    "layout": "asymmetric-2col-with-ribbon",
    "space": "balanced",
    "motion": "none"
   },
   "slides": 19,
   "mode": "light",
   "palette": {
    "bg": "E7F1FA",
    "bgGrad": null,
    "ink": "1C2848",
    "inkSoft": "3C4860",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "D3DAE6",
    "accent": "002060",
    "accent2": "2277F2",
    "accentText": "002060",
    "accentSoft": "C7D4E4",
    "onAccent": "FFFFFF",
    "onDark": "1C2848"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.08
   },
   "thumb": "assets/packs/ppt-msit-ai-three-powers.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-moef-fiscal-blue",
   "name": "기획재정부 시네마틱 브리핑",
   "family": "korea-gov-cinematic-briefing",
   "group": "public",
   "summary": "재정·경제 부처 합동 업무보고의 문법을 그대로 옮긴 네이티브 템플릿. 다크 네이비 표지·동심원 간지, 검정 헤더바에 노란 키워드, 흰 패널 위 하늘·teal·퍼플 필 헤더, 드롭핀 리본 타임라인·3패널 단색 라인 차트·기회/도전 쌍원·기울어진 메모 배지, 예산 총괄표와 분야별 배분 막대를 담았다. 가상 기관 '재정미래부' 시나리오로 된 .pptx 19장.",
   "axes": {
    "color": "multi",
    "type": "mixed",
    "layout": "hybrid",
    "space": "medium",
    "motion": "minimal"
   },
   "slides": 19,
   "mode": "light",
   "palette": {
    "bg": "F2F3F4",
    "bgGrad": null,
    "ink": "0D1627",
    "inkSoft": "6D737D",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "D1D5DB",
    "accent": "4472C4",
    "accent2": "20988F",
    "accentText": "4472C4",
    "accentSoft": "DAE1ED",
    "onAccent": "FFFFFF",
    "onDark": "0D1627"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Noto Serif KR"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-moef-fiscal-blue.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-mcst-k-culture",
   "name": "문체부 K-컬처 라벤더",
   "family": "korea-gov-kculture-lavender",
   "group": "public",
   "summary": "문화 부처 K-컬처 업무보고 원본을 미러링한 네이티브 .pptx 템플릿 19장. 블루-라벤더 배경의 스윕 곡면·모서리 도트, 라벤더 태그 + 네이비 바 헤더, 네이비·브라운·그레이 탭 카드, 라벤더 베일 간지, 2×2 과제 매트릭스·산업 재정의 트리·미래 음영 라인차트(원본 유일 차트 문법)가 시그니처. 가상 기관 '문화창의부'와 가상 체계명·수치로 채웠다.",
   "axes": {
    "color": "pastel-accent",
    "type": "mixed",
    "layout": "hybrid",
    "space": "medium",
    "motion": "static"
   },
   "slides": 19,
   "mode": "light",
   "palette": {
    "bg": "EEF2F7",
    "bgGrad": [
     "E5ECF4",
     "EEF2F7"
    ],
    "ink": "32355D",
    "inkSoft": "5C5C63",
    "surface": "FFFFFF",
    "band": "FFFFFF",
    "border": "A5A5A5",
    "accent": "022853",
    "accent2": "8F6F56",
    "accentText": "022853",
    "accentSoft": "CDD6E0",
    "onAccent": "FFFFFF",
    "onDark": "32355D"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard"
   },
   "style": {
    "cover": "rule",
    "chrome": "rule",
    "tableHead": "accent",
    "rounded": true,
    "radius": 0.06
   },
   "thumb": "assets/packs/ppt-mcst-k-culture.webp",
   "recommended": false,
   "tier": "premium"
  },
  {
   "id": "ppt-unikorea-peace-coexistence",
   "name": "통일부 한반도 평화공존",
   "family": "korea-gov-peace-coexistence",
   "group": "public",
   "summary": "외교·통일 부처 업무계획 보고 덱(원본 13쪽)을 그대로 옮긴 미러 템플릿. 다크 네이비 #050829 전면, 손글씨 슬로건과 한반도 발광 지도(북 레드·남 블루) 북엔드, 파랑 #105FD2 머리띠 카드·라벨 블록·리본, 제목 키워드 주황·본문 키워드 노랑. 원본처럼 차트·표 없이 카드·지도·라벨 블록으로만 구성. 가상 기관 '평화교류부'로 바꾼 네이티브 .pptx 18장.",
   "axes": {
    "color": "dark",
    "type": "mixed",
    "layout": "strict-grid",
    "space": "balanced",
    "motion": "subtle"
   },
   "slides": 18,
   "mode": "dark",
   "palette": {
    "bg": "050829",
    "bgGrad": null,
    "ink": "FFFFFF",
    "inkSoft": "9697A5",
    "surface": "1C1E3C",
    "band": "1C1E3C",
    "border": "C5D2E3",
    "accent": "105FD2",
    "accent2": "F59751",
    "accentText": "105FD2",
    "accentSoft": "07194B",
    "onAccent": "FFFFFF",
    "onDark": "FFFFFF"
   },
   "font": {
    "head": "sans",
    "body": "sans",
    "label": "Pretendard · Nanum Pen"
   },
   "style": {
    "cover": "ink",
    "chrome": "hairline",
    "tableHead": "ink",
    "rounded": false,
    "radius": 0.0
   },
   "thumb": "assets/packs/ppt-unikorea-peace-coexistence.webp",
   "recommended": false,
   "tier": "premium"
  }
 ]
};
