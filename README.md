# SnapDeck Studio 🎨 — 멀티 에이전트 PPT 스튜디오

> 인스타그램 릴스 `snapdeck_intern`(스냅덱 AI PPT 에이전트) 스타일의 **4개 전문 에이전트 PPT 자동화 스튜디오**.
> 한 줄 요청 → 자료조사 → 글쓰기·요구사항 → 디자인 → 일관성·검수까지 실시간 실행 →
> 슬라이드 그리드에서 직접 편집·부분 수정 → **표·차트·도형·텍스트가 모두 편집되는 네이티브 `.pptx`** 로 내려받습니다.

- **라이브**: https://miracle2617.github.io/ppt-agent-studio/
- **저장소**: https://github.com/miracle2617/ppt-agent-studio
- **정적 웹앱** (의존성 0 · CDN 0 · 서버 없이 동작) + 선택 사항으로 로컬 Python 실행기(`python3 python/app.py`) 제공

---

## 1. 3단 흐름 한눈에

| 단계 | 하는 일 |
|---|---|
| **① 요청·자료** | 프롬프트 한두 문장 + 선택적 첨부 파일(Excel·CSV·PDF·Word·PPT·TXT/MD·사진), 테마 6종 또는 Design-Diversity 60팩, 웹 조사 스위치(BYOK OpenAI 키는 선택 사항) |
| **② 4개 에이전트 실행 & 그리드** | 4개 에이전트 카드가 **실시간 로그**와 함께 차례로 완료 → 전체 슬라이드를 **카드 그리드**로 조망 → 오른쪽에 **요청 완수 점검 체크리스트**와 **출처 목록** |
| **③ 편집 & PPTX** | 슬라이드를 클릭하면 확대 편집기 → 제목·본문·KPI·표를 **인라인 편집**, 1장만 자연어로 **부분 수정**(줄이기·차트·표·레이아웃) 또는 **재생성**, 테마 변경은 내용 유지 + 디자인만 재적용 → **PPTX 내려받기** |

![첫 화면](docs/screenshots/01-home.png)
![에이전트 실행 + 그리드 + 요청 완수 점검](docs/screenshots/04-result-grid.png)

---

## 2. 4대 전문 멀티 에이전트 파이프라인

| # | 에이전트 | 무엇을 하나 |
|---|---|---|
| ① | **자료조사 에이전트** (Research) | 프롬프트에서 주제·목적·비교 대상·키워드·연도를 추출해 **목적별 검색어를 다르게 구성**하고, 정적 페이지에서는 CORS 허용 공개 API(**위키백과 한/영 · Wikidata · Wikinews · Wikimedia Commons · OpenAlex · Crossref · Hacker News · World Bank WDI · DuckDuckGo**, BYOK OpenAI 키 시 `web_search_preview`)를 병렬 조회. 로컬 서버(`python/app.py`)에서는 같은 `/api/search` 로 **구글 뉴스 RSS · GDELT · SEC EDGAR · arXiv · OpenDART(`DART_API_KEY` 선택)** 까지 함께 조회합니다. 첨부 파일 분석(`.pdf` `.pptx` `.docx` `.xlsx` `.csv` `.txt`/`.md` · 사진)을 합쳐 **실제 수치·근거·출처 URL**만 사용하며, **검색 결과 0건인 수치는 절대 지어내지 않습니다.** |
| ② | **글쓰기·요구사항 에이전트** (Writer & Spec) | 프롬프트의 모든 지시사항(주제·목적·청중·장수·필수 포함 항목·지정 목차·비교 대상·조건·톤)을 **체크리스트로 분해**하고 슬라이드 개요·본문에 반영. **프롬프트 목적(비교·캠페인·시장·전략·정책·기술·투자·리뷰)마다 다른 레이아웃 순서와 전용 표·카드·타임라인**을 씁니다. AI 상투어(혁신적인 패러다임·시너지 극대화·정리했다·판단해야 한다 등 30종+)를 전면 금지하고, `—` 남발·원시 인코딩 URL(`%EC%…`)·`…` 말줄임·내부 봇 고지 문구를 본문에서 제거해 **사람이 발표하는 자료 문체**로 다듬은 뒤 `발표 간결성 점검`을 기록합니다 |
| ③ | **디자인 에이전트** (Design) | 스냅덱 스타일(표지 풀 블리드 포인트 컬러 + 메타 배지, 화이트/미색 지면, 상단 KPI 배지, 카드 그리드, 포인트 컬러 차트·비교표) 테마를 적용하고 **슬라이드 목적별 레이아웃을 자동 매칭**. 텍스트가 넘치면 자동 축소→말줄임(넘침 0건) |
| ④ | **일관성 유지·검수 에이전트** (Consistency & QA) | 톤·용어·단위·컬러·폰트 통일성, 텍스트 넘침·요소 겹침·경계 이탈, 프롬프트 지시사항 100% 반영 여부를 항목별로 대조 → **요청 완수 점검(Checklist)** 패널에 ✓/△/✗ 와 근거를 표시 |

### 자료 원칙 (지어내지 않기)
- 수치는 **검색 결과(figures·sections·Wikidata 비교표)** 또는 **첨부 파일 집계값**에서만 가져옵니다.
- 비율·이익률·증감률처럼 **원 수치로부터 직접 계산한 값**은 “계산”이라고 표기합니다.
- 캠페인 실측 성과처럼 공개 자료에서 확인되지 않는 항목은 수치를 지어내지 않고 **데이터 공백으로 표시**하며, 측정 KPI 체계와 사내 데이터 요청 항목으로 대체합니다(예: 스타벅스 캠페인 덱의 “측정 지표” 표).
- 비교 요청(`A vs B`)은 Wikidata 지표를 같은 단위로 짝지어 비교표·차트로 만들고, 같은 지표의 기준 연도가 다르면 리스크 카드에 명시합니다.
- 통화가 다른 값(원·달러)은 **서로 비교하거나 배수를 만들지 않습니다**.
- 평균·비율·점수 열은 더하지 않고, 원본의 합계 줄은 집계에서 뺍니다.
- 자료가 모자라 요청한 장수를 채우지 못하면 같은 내용을 반복하지 않습니다. 직접 채울 칸을 비워 둔 슬라이드를 넣고 점검표에 △로 알립니다.
- 첨부 CSV에 월별 열(1월~6월)이 있으면 **상반기 매출 합계** 같은 계산 열과 월별 합계 추이를 자동으로 만들어 KPI·표·차트에 사용합니다.
- 공개 자료에서 확인되지 않는 항목은 슬라이드 본문에 변명문을 길게 쓰지 않고 배지(`내부 실적 입력 필요`·`공개 자료 기준`)와 각주(`내용 입력 필요`)로만 짧게 표시합니다.

---

## 3. 스냅덱 스타일 UX

### 전체 그리드 뷰 (Grid View)
- 9~10장 슬라이드를 **카드 그리드**로 한눈에 조망. 카드마다 번호·제목·레이아웃 라벨·수정됨 배지.
- 그리드 옆에 **요청 완수 점검**(통과/확인 필요/누락과 근거)과 **출처·자료** 목록(클릭하면 원문으로 이동, 첨부 파일 포함).

### 확대 편집 · 인라인 편집
- 슬라이드 카드를 클릭 → 1280×720 확대 프리뷰. **점선으로 표시된 제목·본문·KPI(라벨/값/설명)·표의 모든 칸**을 누르면 바로 고칠 수 있습니다(contenteditable → blur 시 모델 반영·재배치).
- KPI 값을 “999.9조 원”처럼 고치면 **숫자/단위를 자동 재분리**해 다시 그립니다.
- 바깥을 누르거나 `Enter` 로 저장, `Esc` 로 취소합니다. 바꾼 것이 없으면 원래 글을 그대로 둡니다(화면에서 줄여 보인 글도 원문은 남습니다).

### 실행 취소 · 슬라이드 추가/순서 · 자동 저장
- **실행 취소/다시 실행**: 버튼 또는 `Ctrl+Z` / `Ctrl+Y`. 다시 만들기를 눌러 덱이 바뀐 것도 되돌릴 수 있습니다.
- **슬라이드 추가·복제·앞뒤 이동·삭제**를 편집기 오른쪽에서 합니다.
- 작업 내용은 **이 브라우저 안에만**(IndexedDB) 자동 저장되고, 다시 열면 “이어서 하기”가 나옵니다. API 키는 저장하지 않습니다.
- 첨부 파일은 여러 번 나눠 올려도 모두 남고, 하나씩 뺄 수 있습니다(최대 8개 · 합계 40MB).
- 올린 **사진은 사진 슬라이드**로 들어가고 `.pptx` 에도 그림으로 저장됩니다.
- 표지에 **작성자**를 넣거나 도구 이름 표시를 끌 수 있습니다.

### 1장 자연어 부분 수정 · 1장 재생성
| 입력 예 | 동작 |
|---|---|
| `핵심만 남기고 텍스트 줄여줘` | 인사이트·카드 본문·표 행·차트 항목을 축약(예: “인사이트를 2개·46자 이내로 축약, 표 행을 4개로 축약”) |
| `막대 차트 추가해줘` / `도넛 차트로 바꿔줘` / `라인으로` | 표·KPI·자료의 실제 수치를 차트로 변환(표가 있으면 표에서, 없으면 연구 자료의 시계열/비교 데이터에서) |
| `표로 바꿔줘` | 차트·KPI·카드·타임라인을 비교표 레이아웃으로 변환 |
| `레이아웃 바꿔줘` / `2열로` / `3열로` | 레이아웃 전환(직전 레이아웃으로 되돌리기 포함) · 카드 그리드 열 변경(내용 유지) |
| `제목을 'OO'로 바꿔줘` | 제목만 변경 |
| `내용 보강해줘` | 연구 자료에서 확인된 문장·섹션으로 카드/메시지/인사이트 추가 |
| `이 슬라이드만 다시 생성 ↻` | 같은 슬라이드를 다른 자료 조합으로 재구성. 바꿔 넣을 자료가 없으면 그대로 두고 그렇게 알려 줍니다 |
- 알아듣지 못한 요청은 아무것도 바꾸지 않고 다시 묻습니다.
- 모든 수정은 **슬라이드별 수정 기록**(시간·요청·적용 내용)으로 남습니다. 수정이 끝나면 검수 에이전트가 즉시 체크리스트·기하 검사를 다시 돌립니다.

![편집기 — 표 슬라이드](docs/screenshots/07-editor-table.png)
![편집기 — 막대 차트로 변환](docs/screenshots/08-editor-revised-chart.png)

### 테마 66종 (스냅덱 기본 6 + Design-Diversity 60팩)
- 스냅덱 기본: **버건디 컨설팅**(기본) · 딥 네이비 IR · 모던 에메랄드 · 코발트 에디토리얼 · 웜 오커 스튜디오 · 미니멀 모노
- Design-Diversity PPT 60팩: 9개 카테고리 필터 · 이름/키워드 검색 · 썸네일, 라이트/다크 모두 지원
- 테마를 바꿔도 **슬라이드 내용은 그대로**, 색·서체·표·차트·카드 스타일만 즉시 다시 적용됩니다(그리드·편집기·`.pptx` 모두 같은 토큰 사용).
- 프롬프트에 “네이비로”, “에메랄드”, “모노”처럼 쓰면 자동 감지합니다(드롭다운에서 직접 고르면 그 선택이 우선).

![테마 모달](docs/screenshots/10-theme-modal-packs.png)
![디자인 팩 테마 적용](docs/screenshots/11-pack-theme-grid.png)

### 슬라이드 목적별 레이아웃 10종
`Cover` · `KPI Summary` · `2-Col Card Grid` · `3-Col Card Grid` · `2×2 Card Grid` · `Chart + Insight` · `Comparison Table` · `Timeline / Roadmap` · `Photo` · `Closing Action`

### 6대 발표 포맷 (Step 1 원클릭 칩 + 프롬프트 키워드 자동 감지)
Step 1의 **발표 스타일 칩**(자동 감지 + 6종)을 누르거나 프롬프트에 키워드를 쓰면 해당 포맷으로 구성됩니다. 주제·아이디어 입력칸(또는 프롬프트의 따옴표 안 문장)의 실제 주제가 모든 슬라이드 제목·본문·예시·비유·CTA·발표자 노트에 반영되고, 템플릿의 `[주제]`·`[아이디어]` 자리가 남아 있으면 교체 안내를 띄웁니다.

| 포맷 | 자동 감지 키워드 | 필수 구성 (검수 체크리스트로 대조) |
|---|---|---|
| **① 완벽한 프레젠테이션** (`ted`) | TED 강연 · 완벽한 프레젠테이션 · 시각자료 제안 | 강연 오프닝(제목+질문) → 핵심 메시지 → 구체 예시 → 데이터 근거 → 비유·메타포 → 시각자료 제안 → CTA 마무리 |
| **② 심층 리서치** (`deep_research`) | 심층 리서치 · 사례 연구 · 전문가 인용구 · 참고 문헌 | 핵심 결론 요약 → 실제 통계(없으면 `내부·외부 통계 확인 필요`) → 사례 연구 → 전문가 인용구(실제 문헌·보도 발췌만, 가짜 인물·명언 0) → 적용 예시 → 출처·참고 문헌 |
| **③ 쉬운 설명** (`eli10`) | 초보자용 · 10살 아이 · 쉬운 설명 · 단계별 논리 | 큰 질문/호기심 열기 → 쉬운 설명 → 일상 비유 → 단계별 논리(1→4단계 타임라인) → 쉬운 예시 → 한눈에 정리 → 퀴즈·복습 |
| **④ 투자자용 피치덱** (`pitch`) | 투자자용 · 피치덱 · 수익 모델 · 시장 규모 · 최종 발표 대본 | 표지(아이디어 한 줄 정의, 11장) → 문제 → 해결책 → 시장 규모 TAM/SAM/SOM(추정 입력 슬롯) → 제품 → 수익 모델 → 경쟁 우위 → 재무 예측 3개년(실측/가정 구분) → 팀 소개 → **최종 발표 대본**(시간 배분·핵심 멘트) → 투자 요청 |
| **⑤ 기업용 프레젠테이션** (`corporate`) | 기업용 · 이사회 · SWOT · 경영진 요약 | 경영진 요약 → 트렌드·시장 환경 → 차트·데이터 분석 → 비교·지표 표 → **SWOT 2×2 매트릭스** → 전망·핵심 리스크(지속가능성·존망) → 전략 제안·실행 로드맵 |
| **⑥ 스토리텔링** (`storytelling`) | 스토리텔링 · 후킹 · 갈등 · 여정 · 인사이트 | 후킹 → 갈등 → 여정 → 인사이트 → 변화 → CTA |

### 슬라이드별 발표자 노트 · 발표 지침
- 모든 슬라이드(표지~마무리)에 `notes`(발표 대본)와 `coaching`(권장 시간·강조 포인트·시선/톤·전환 멘트)이 자동 생성됩니다.
- **웹 UI**: 그리드 카드 하단에 노트·지침 요약을 보여주고, 확대 편집기 하단 **‘발표자 노트 · 발표 지침’** 영역에서 두 필드를 직접 인라인 수정하면 모델·그리드·PPTX에 바로 반영됩니다(실행 취소/다시 실행 지원).
- **네이티브 `.pptx`**: 표준 OOXML `ppt/notesMasters/notesMaster1.xml` · `ppt/notesSlides/notesSlideN.xml`(+rels) · `slideN.xml.rels` 연결 · `[Content_Types].xml` 등록. PowerPoint/Keynote 발표자 도구에서 그대로 보이며, `python-pptx`의 `slide.notes_slide.notes_text_frame.text`로도 읽힙니다.

### 프롬프트 목적별 구성 (같은 골격에 단어만 바꾸지 않음)
| 요청 목적 | 슬라이드 전략 순서(요약) | 전용 레이아웃·표현 |
|---|---|---|
| **비교 분석** (`A vs B`) | KPI 비교 → 2기업 프로필 카드 → 비교표 → 규모 차트 → 수익성 차트 → 인사이트 카드 → 타임라인/리스크 → 마무리 | KPI 제목이 결론(`삼성전자 매출 3.4배, SK하이닉스 이익률 3.3배`), `COMPARISON TABLE`·`PROFITABILITY` |
| **캠페인·성과** | KPI 요약(배지 `내부 실적 입력 필요`) → KPI 프레임 카드 → 측정 지표 표 → 추이 차트 → 점검 포인트 카드 → 4주 타임라인 → 리스크 → 마무리 | `KPI FRAMEWORK`·`MEASUREMENT`·`DRIVERS`, 실측 수치 미공개 시 측정 KPI로 대체 |
| **시장·산업 동향** | 시장 신호 카드 3개 → (지표 있으면 KPI/표/차트) → 실행 점검 타임라인 → 리스크/최종 점검 → 참고 자료 → 마무리 | `MARKET SIGNAL`(시장 규모·성장 신호·주요 플레이어), `진입·투자·점검 포인트 확정` |
| **전략·제안** | 전략 프레임 4단계 카드(진단·기회·실행·점검) → KPI → 전략 과제 표 → 실행·점검 타임라인 → 리스크 → 마무리 | `STRATEGY`·`STRATEGY MAP`(과제/목표/실행/점검 지표) |
| **정책·이슈 브리핑** | 정책 쟁점·대응 표 → KPI → 이해관계자별 카드 → 대응 과제·일정 표 → 타임라인 → 인사이트 → 마무리 | `POLICY BRIEF`(쟁점/영향/대응/일정)·`STAKEHOLDERS`·`ACTION` |
| **기술·제품 소개** | 기술 핵심 포인트 카드 3개 → KPI → 개발·출시 로드맵 → 기술 비교·검증 표 → 인사이트 → 리스크 → 마무리 | `TECH OVERVIEW`·`TECH ROADMAP`·`TECH SPEC` |
| **투자·실적 / 리뷰 / 첨부 집계** | 투자: KPI→차트→표→인사이트→카드→일정→리스크 / 첨부: KPI 합계→상위 표→차트→격차 카드→추이→개선안→일정→리스크 | 첨부 `상위 지점 상반기 매출 합계`, `최고 강남점 55,600, 최저 일산점 26,000 · 2.1배` 등 계산값 직접 반영 |

### 발표 문체·간결성 규칙 (자동 적용 + 검수 게이트)
- 푸터는 `주제 · YYYY.MM`, 우측 상단은 작성자(비우면 표시 안 함) — `SnapDeck Studio` 같은 도구 문구를 슬라이드에 남기지 않습니다. 표지·마무리 우하단에 `NN / NN` 쪽 번호.
- 근거 부족은 표지·본문 배지와 각주로만 짧게 표시하고, 변명형·면책형 문장을 본문에 넣지 않습니다.
- 카드 본문 55자 이내, 불릿 평균 34자 이하(최대 40자 이내), 제목 30자 이내를 목표로 자동 압축합니다. `…`/`...` 잘림, `—` 과다 사용(2개 이상), `%EC%` 같은 인코딩 URL을 본문에서 제거·치환합니다.
- 검수 에이전트가 `발표 간결성 점검 — 평균 불릿 N자 · 잘림 0건 · URL 인코딩 0건 · AI 어투 0건` 항목을 체크리스트와 로그에 남기고, 실제 렌더 텍스트(표 셀 포함)의 `…` 여부까지 검사합니다.

---

## 4. 네이티브 `.pptx` (직접 편집 가능)

- **의존성 없는 브라우저 OOXML 빌더**(`js/pptx.js`) — PowerPoint·Keynote에서 바로 열립니다.
- 텍스트 = 네이티브 텍스트 상자, 표 = `a:tbl`, 차트 = `c:chart` + **임베디드 `.xlsx` 워크북**(PowerPoint에서 “차트 데이터 편집” 가능), 장식·타임라인 = 네이티브 도형.
- **발표자 노트 = 네이티브 Notes Slide** (`ppt/notesSlides/notesSlideN.xml` · notesMaster · 슬라이드 rels · Content_Types 등록) — 발표자 노트와 발표 지침이 PowerPoint 발표자 보기에 그대로 표시됩니다.
- `snapdeck.js` 의 **단일 기하 프리미티브**(인치 단위 13.333×7.5)를 HTML 프리뷰와 `.pptx` 빌더가 함께 사용 → 화면과 다운로드 파일 배치가 동일.
- 슬라이드마다 도형 id 재사용(중복 없음), 빈 문단 보장, `algn="l|ctr|r"`, 6자리 `srgbClr`, ISO/IEC 29500 순서 준수.

### 검증 결과 (이 저장소의 `tests/` 로 재현 가능)

**① OOXML 실물 검증 — `python3 tests/qa_ooxml.py`** (ZIP CRC · ISO/IEC 29500 XSD: pml/dml-main/dml-chart/sml · OPC Content_Types/rels · 슬라이드 도형 감사: 경계 이탈·텍스트 겹침·id 중복·빈 텍스트상자 · `python-pptx` 교차 열기)

`tests/out/pptx/` 의 11개 파일(신규 추출 8종 + 다운로드 검증본 3종 · 차트·표·사진 첨부 덱 포함)에서 **위반 0건**, `python-pptx` 열기 OK.

**② UI 종합 검증 — `python3 tests/qa_ui.py`** (Playwright, 데스크톱 1440 + 모바일 390)

- 4개 에이전트 실행, 그리드, 인라인 편집, 자연어 수정, 재생성, 테마 변경, 다운로드, XSS, 첨부 CSV(상반기 합계 316,100), 모바일 390px
- 인터넷 없이 돌리려면 `OFFLINE=1` 을 붙입니다(공개 자료 대신 `tests/mock_web.py` 의 시험용 값 사용).

- 문체·직관화 게이트: 인코딩 URL 0 · 잘림(본문/렌더) 0 · AI 상투어 0 · 긴 불릿·장문 카드 0 · 대시 억제 · 사람 푸터
- 확장 자료원 검증: Wikinews·Wikimedia Commons 연결, 정적 페이지 한계·로컬 서버 채널 고지 로그, CSP에 새 공개 자료원 허용
- 프롬프트 구성 다양성: 시장·전략·정책·기술 4개 주제가 서로 다른 목적별 레이아웃·순서·제목으로 생성되는지 대조(기존 비교·캠페인 포함 6종)
- 첨부 덱·모바일 삼성 vs SK하이닉스 덱 문체 게이트 통과

→ **총 80개 검사 · 통과 80 · 실패 0** (실제 공개 자료 조사 기준, `OFFLINE=1` 시험용 자료에서도 80/80)

**②-2 회귀 시험 — `python3 tests/qa_regress.py`** (인터넷 불필요)

- 숫자·장수 읽기, 원/달러 구분, 자료에 없는 내용이 들어가지 않는지, 겹치는 슬라이드, 여러 번 올린 첨부, 사진, 차트가 가리키는 엑셀 칸, 편집·실행 취소·이동·자동 저장, 테마 66종 넘침, 로컬 서버

- 로컬 서버 자료원: `/api/search` 가 위키백과 외 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART 채널을 실제로 조회 시도하는지 확인

→ **총 45개 검사 · 통과 45 · 실패 0**

**③ 라이브(GitHub Pages) 검증 — `python3 tests/qa_live.py`** (아래는 커밋 `0737661` 배포 후 기록입니다. 배포된 https://miracle2617.github.io/ppt-agent-studio/ 를 Playwright로 실제 구동)

- GitHub Pages 빌드: `built` · 커밋 `0737661` · 라이브 URL **HTTP 200** · 리소스 4xx/5xx 0 · 콘솔/페이지 오류 0
- 데스크톱 1440: 홈(자료원 한계·로컬 서버 안내 표시, CSP에 Wikinews·Commons 허용) → 스타벅스 9장 실행(4개 에이전트 이벤트 4/4) → 그리드 9장·요청 완수 점검(통과 10·확인 1·누락 0) → **발표 간결성 점검 pass**(평균 불릿 25.7자 · 잘림 0 · URL 인코딩 0 · AI 어투 0 · 대시 0) → 사람 푸터 `스타벅스 신메뉴 출시 캠페인 성과 · 2026.12` → 확장 자료원(Wikinews·Wikimedia Commons 연결, 정적 한계 고지 로그) → 편집기 인라인 제목 편집 → 표 슬라이드 “핵심만 줄여줘→막대 차트” 후 기하 0건 → 테마 모달(6+60) → 디자인 팩 적용(내용 유지) → **.pptx 실제 다운로드**(9장, python-pptx 열기 OK)
- 배포본 구성 다양성: **정부의 AI 규제 정책 브리핑 7장**(`POLICY BRIEF`·`STAKEHOLDERS`·`ACTION`·`ROADMAP`·`INSIGHT`, 문체 게이트 pass) / **2026 국내 반도체 시장 동향과 전망 7장**(`MARKET SIGNAL`·`ROADMAP`·`RISK & CHECK`·`CHECK`·`SOURCES`, 문체 게이트 pass) → 캠페인 덱과 서로 다른 레이아웃 순서
- 모바일 390: 홈·삼성전자 vs SK하이닉스 8장 그리드(`KPI Summary–2-Col–Comparison Table–Chart+Insight–2×2–Timeline–Closing`)·편집기·테마 모달 모두 가로 스크롤 0(390/390), 삼성 vs SK하이닉스 덱 문체 게이트 통과(평균 27.4자 · 잘림 0 · AI 어투 0 · 대시 0 · 인코딩 URL 0)
- 라이브 스크린샷: `docs/screenshots/live/` (`live-01-home` · `live-02-grid` · `live-03-editor-kpi` · `live-04-editor-revised` · `live-05-theme-modal` · `live-06-pack-theme` · `live-07-mobile-home` · `live-08-mobile-grid` · `live-09-mobile-editor` · `live-10-mobile-theme-modal` · `live-11-live-policy-diversity` · `live-12-live-market-diversity`)

→ **총 37개 검사 · 통과 37 · 실패 0** (`tests/out/live_report.json`)

**④ 스크린샷** (`docs/screenshots/`, `python3 tests/shots.py` 로 재생성)
`01-home` · `02-home-ready` · `03-agents-running` · `04-result-grid` · `05-grid-and-checklist` · `06-editor-kpi` · `07-editor-table` · `08-editor-revised-chart` · `09-theme-modal` · `10-theme-modal-packs` · `11-pack-theme-grid` · `12-navy-theme-grid` · `12b-dark-pack-grid` · `13-mobile-home` · `14-mobile-grid` · `15-mobile-editor` · `16-attach-home` · `17-attach-result`

---

## 5. 실행 방법

### 정적 (GitHub Pages와 동일)
```bash
python3 -m http.server 8080          # 저장소 루트에서 실행
# 브라우저 → http://127.0.0.1:8080/
```
어떤 정적 호스팅(GitHub Pages 등)에 올려도 그대로 동작합니다. 브라우저 단독에서는 CORS를 허용하는 공개 API만 사용합니다.
- 위키백과(한/영) · Wikidata · OpenAlex · Crossref · Hacker News · World Bank WDI · DuckDuckGo Instant Answer
- OpenAI를 쓸 경우: 고급 → BYOK 키 입력 → `web_search_preview`(Responses API)와 사진 설명(chat completions vision)

### 자료원 접근 범위 (정적 배포 vs 로컬 서버)
| 자료원 | 정적(GitHub Pages) | 로컬 서버(`python/app.py`) | 비고 |
|---|---|---|---|
| 위키백과 한/영 · Wikidata · Wikinews · Wikimedia Commons | ✅ 브라우저 직접(CORS 허용) | ✅ `/api/search` | 목적·키워드별 검색어를 2~6개로 달리해 문서를 모음 |
| OpenAlex · Crossref · Hacker News · World Bank WDI · DuckDuckGo | ✅ 브라우저 직접 | ✅ `/api/search` | |
| OpenAI `web_search_preview` | ✅ BYOK 키 입력 시 | ✅ | 키 없으면 생략 |
| 구글 뉴스 RSS | ❌ | ✅ | 브라우저에서는 CORS로 차단됨 |
| GDELT | ❌ | ✅ | 서버에서 1회/5초 속도 제한 준수, 실패 시 상태만 기록 |
| SEC EDGAR (미국 공시) | ❌ | ✅ | `User-Agent` 필요, 서버에서 대신 조회 |
| arXiv (논문) | ❌ | ✅ | |
| OpenDART (국내 공시) | ❌ | ✅ `DART_API_KEY` 설정 시 | 키가 없으면 채널을 건너뛰고 그 사실을 상태에 표시 |

- 차단된 채널을 성공한 것처럼 꾸미지 않습니다. 정적 배포에서는 각 채널 상태가 빈 결과/오류이유와 함께 `로컬 서버에서만 조회` 안내로 기록되고, UI 입력 영역 아래에 같은 한계를 표시합니다.

### 로컬 Python 실행기 (뉴스·공시·논문 검색 API 포함)
```bash
python3 python/app.py --port 8080
# 앱: http://127.0.0.1:8080/   ·  검색 API: http://127.0.0.1:8080/api/search?q=반도체+시장
# 국내 공시(OpenDART)까지 쓰려면: DART_API_KEY=발급키 python3 python/app.py --port 8080
```
같은 서버가 구글 뉴스 RSS·GDELT·SEC EDGAR·arXiv·OpenDART·위키백과·OpenAlex·DuckDuckGo를 병렬 조회하는 `/api/search` 를 열어, 앱의 자료조사 에이전트가 **뉴스·공시·논문**까지 함께 사용합니다.

### 검증 재현
```bash
pip install python-pptx lxml playwright && python3 -m playwright install chromium
python3 tests/export_pptx.py     # 앱을 실제 구동해 .pptx 8종 저장 (tests/out/pptx/)
python3 tests/qa_ooxml.py        # XSD·OPC·도형 감사·python-pptx 교차 열기
python3 tests/qa_ui.py           # UI 80개 검사(문체 게이트·확장 자료원·구성 다양성 포함) + 다운로드 + XSS + 모바일
OFFLINE=1 python3 tests/qa_ui.py # 인터넷 없이 시험용 mock_web 자료로 같은 80개 검사
python3 tests/qa_regress.py      # 회귀 시험 45개 (인터넷 불필요)
python3 tests/shots.py           # docs/screenshots/ 캡처
python3 tests/qa_live.py         # 라이브 GitHub Pages 검증(37개 검사: 문체 게이트·확장 자료원·구성 다양성 + live 스크린샷 12장)
```

---

## 6. 폴더 구조

```
ppt-agent-studio/
├─ index.html              3단 흐름 UI (① 입력 → ② 에이전트·그리드 → ③ 편집기/모달)
├─ css/app.css             에디토리얼 스튜디오 디자인 · 1440/390 반응형
├─ js/
│  ├─ agents.js            4대 에이전트 파이프라인 · 요구사항 파서 · 슬라이드 생성기
│  │                       · 인라인 편집(setPath) · 자연어 부분 수정 · 재생성 · QA
│  ├─ snapdeck.js          디자인 시스템: 테마 6종+팩 어댑터 · 레이아웃 10종 ·
│  │                       텍스트 계량/자동 축소 · HTML 프리뷰 렌더러 · SVG 차트 · 기하 검사
│  ├─ pptx.js              네이티브 .pptx(OOXML) 빌더 — 표·차트(임베디드 xlsx)·도형·텍스트
│  ├─ app.js               UI 상태·그리드·편집기·테마 모달·다운로드·PPTAPI(자동화 훅)
│  ├─ websearch.js         공개 API 웹검색(위키백과 한/영·Wikidata·Wikinews·Wikimedia Commons·OpenAlex·Crossref·HN·World Bank·서버 통합검색·OpenAI) + 목적별 검색어 생성
│  ├─ design-packs.js      Design-Diversity 60팩 토큰 · assets/packs/*.webp 썸네일
│  ├─ chartkit.js / xlsx-adv.js / xlsx.js / xlfn.js / zip.js / core.js
│  │                       네이티브 차트 파트 + 임베디드 워크북 · ZIP 라이터
│  ├─ ingest.js / file-read.js / pdf.js / xlsx-read.js / image.js
│  │                       첨부 파일 읽기(PDF·PPTX·DOCX·XLSX·CSV/EUC-KR·텍스트·사진)
├─ python/app.py           로컬 정적 서버 + /api/search (구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART(키 선택)·위키·OpenAlex·DDG 병렬 조회)
├─ assets/                 favicon · 팩 썸네일 60장
├─ tests/                  export_pptx.py · qa_ooxml.py · qa_ui.py · qa_regress.py · mock_web.py · qa_live.py · shots.py · dev_smoke.py
│                          fixtures/지점별_월별_매출_2026.csv · ooxml-schema/(ISO·ECMA XSD) · out/
└─ docs/screenshots/       검증 스크린샷 18장 + live/ 라이브 검증 12장
```

---

## 7. 보안·개인정보

- **CSP 메타 태그**: `default-src 'self'` · `script-src 'self'` · `object-src 'none'` · `frame-src 'none'` · `connect-src` 는 검색 공개 API(위키백과·Wikidata·Wikinews·Wikimedia Commons·OpenAlex·Crossref·Hacker News·World Bank·DuckDuckGo)와 `api.openai.com`, 로컬 서버(`http://127.0.0.1:*`/`http://localhost:*`)만 허용.
- **XSS 방지**: 프롬프트·파일명·검색 결과·모델 텍스트를 화면에 쓸 때는 항상 `textContent`/`createElement` 로만 기록합니다(`innerHTML` 미사용). 출처 링크는 `https?://` 만 링크로 만듭니다.
- **BYOK**: OpenAI 키는 입력칸(브라우저 메모리)에만 있고 이 앱은 서버·브라우저 저장소·로그에 저장하지 않습니다. 키를 쓰면 OpenAI로 직접 전송됩니다. 키가 없어도 공개 API만으로 전체 기능이 동작합니다.
- **외부 전송**: 프롬프트와 검색어가 위키백과·Wikidata·Wikinews·Wikimedia Commons·OpenAlex·Crossref·Hacker News·World Bank·DuckDuckGo에 조회로 나갑니다(공개 정보 조회). 로컬 서버를 쓸 때는 같은 검색어가 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART로도 전송되며, `DART_API_KEY`는 서버 환경변수로만 읽습니다. 첨부 파일은 브라우저 밖으로 업로드되지 않습니다. **단, OpenAI 키를 넣으면** 요청 문장과 사진이 OpenAI로 전송됩니다.
- **자동 저장**: 만든 덱은 이 브라우저의 IndexedDB에만 저장됩니다. 함께 쓰는 컴퓨터라면 작업 후 브라우저의 사이트 데이터를 지우세요.

---

## 8. 알려진 한계 (솔직하게)

- **실제 MS PowerPoint/Keynote 실행 환경이 없는 샌드박스**에서 검증했습니다. “직접 편집 가능함”은 ISO/IEC 29500 XSD(74개 스키마)·OPC 검사, 네이티브 프리미티브(텍스트·표·`c:chart`+임베디드 xlsx·도형) 구조 검사, `python-pptx` 교차 열기로 확인한 것이며 Office 프로그램으로 열어 본 확인은 아닙니다.
- **BYOK OpenAI 실제 호출은 크레딧이 없어 미검증**입니다. 키를 넣었을 때의 `web_search_preview`·사진 설명 코드 경로는 구현되어 있으나 실호출 결과는 확인하지 못했습니다.
- 공개 API 응답 품질에 따라 수치·섹션이 달라집니다. 예를 들어 “스타벅스 신메뉴 출시 캠페인 성과”처럼 **공개 자료에 없는 실측 수치**는 검색으로 찾을 수 없으므로, 지어내지 않고 “데이터 공백”과 측정 KPI 체계로 대체합니다(체크리스트에 △로 표시).
- 사진은 슬라이드에 그대로 넣습니다. 사진 내용 설명은 BYOK 키가 있을 때만 시도합니다. 스캔 PDF·암호화 PDF·HEIC·구형 `.xls`/`.doc`/`.ppt` 는 지원하지 않습니다.
- **자료원 제한(솔직하게)**: GitHub Pages 정적 배포는 브라우저 CORS·API 키 제약으로 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART를 직접 호출할 수 없습니다(실제 브라우저에서 CORS 차단 확인). 이 채널들은 `python3 python/app.py --port 8080` 로컬 서버의 `/api/search` 를 통해서만 조회되며, 정적 배포에서는 성공으로 표시하지 않고 로그·UI에 한계를 알립니다. OpenDART는 `DART_API_KEY` 환경변수가 있을 때만 켜지고, GDELT는 1회/5초 제한으로 일시 실패(429)할 수 있어 실패 시 상태만 기록합니다. World Bank WDI는 GDP·물가·수출 등 거시 지표 중심이라 “반도체 시장”처럼 산업별 세부 수치는 검색 결과 자체가 드물 수 있으며, 그 경우 수치를 지어내지 않고 정성 프레임/공백 표시로 대체합니다.
- 장수는 3~30장까지 요청할 수 있습니다. 자료가 모자라면 요청보다 적게 만들고 점검표에 알립니다.
- 슬라이드 레이아웃은 10종으로 고정되어 있고, 차트 종류는 세로/가로 막대·라인·도넛·파이를 지원합니다(방사형·산점도 등 미지원).
- 수치 해석은 규칙 기반(문장 패턴·단위 파서)입니다. 문맥이 복잡한 문장에서는 지표 추출이 일부 누락될 수 있으며, 그 경우에도 수치를 새로 만들지 않고 공백으로 둡니다.

---

## 9. 고지 · 라이선스

- **Design-Diversity PPT 60팩**: [epoko77-ai/design-diversity](https://github.com/epoko77-ai/design-diversity) `catalog.json`(v2 · 2026-11-29)의 디자인 명세·토큰과 썸네일을 사용했습니다(원본 MIT, 원자산·상표는 각 출처 라이선스).
- **OOXML 검증 스키마**(`tests/ooxml-schema`): ISO/IEC 29500-4:2016, ECMA-376-2:2021.
- 차트 임베디드 워크북·문서 생성 라이브러리는 모두 이 저장소의 자체 코드(무의존성)입니다.
- 라이선스: MIT (`LICENSE`) · 상세 고지: `NOTICE.md`
