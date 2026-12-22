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
| ① | **자료조사 에이전트** (Research) | 프롬프트에서 주제·비교 대상·키워드를 추출 → **웹검색**(위키백과 한/영 · Wikidata · OpenAlex · Crossref · Hacker News · World Bank WDI, 로컬 서버 실행 시 구글 뉴스 `/api/search`, BYOK OpenAI 키 시 `web_search_preview`) + **첨부 파일 분석**(`.pdf` `.pptx` `.docx` `.xlsx` `.csv` `.txt`/`.md` · 사진) → 실제 수치·근거·출처 URL 확보. **검색 결과 0건인 수치는 절대 지어내지 않습니다.** |
| ② | **글쓰기·요구사항 에이전트** (Writer & Spec) | 프롬프트의 모든 지시사항(주제·목적·청중·장수·필수 포함 항목·지정 목차·비교 대상·조건·톤)을 **체크리스트로 분해**하고 슬라이드 개요·본문에 반영. AI 상투어(혁신적인 패러다임·시너지 극대화·주목할 만하다 등 20종)를 전면 금지하고, 실무자 문체의 **결론형 Action Title** 로 작성 |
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

---

## 4. 네이티브 `.pptx` (직접 편집 가능)

- **의존성 없는 브라우저 OOXML 빌더**(`js/pptx.js`) — PowerPoint·Keynote에서 바로 열립니다.
- 텍스트 = 네이티브 텍스트 상자, 표 = `a:tbl`, 차트 = `c:chart` + **임베디드 `.xlsx` 워크북**(PowerPoint에서 “차트 데이터 편집” 가능), 장식·타임라인 = 네이티브 도형.
- `snapdeck.js` 의 **단일 기하 프리미티브**(인치 단위 13.333×7.5)를 HTML 프리뷰와 `.pptx` 빌더가 함께 사용 → 화면과 다운로드 파일 배치가 동일.
- 슬라이드마다 도형 id 재사용(중복 없음), 빈 문단 보장, `algn="l|ctr|r"`, 6자리 `srgbClr`, ISO/IEC 29500 순서 준수.

### 검증 결과 (이 저장소의 `tests/` 로 재현 가능)

**① OOXML 실물 검증 — `python3 tests/qa_ooxml.py`** (ZIP CRC · ISO/IEC 29500 XSD: pml/dml-main/dml-chart/sml · OPC Content_Types/rels · 슬라이드 도형 감사: 경계 이탈·텍스트 겹침·id 중복·빈 텍스트상자 · `python-pptx` 교차 열기)

시험용 자료로 만든 8개 파일(차트·표·사진 첨부 덱 별도 확인)에서 **위반 0건**, `python-pptx` 열기 OK.

**② UI 종합 검증 — `python3 tests/qa_ui.py`** (Playwright, 데스크톱 1440 + 모바일 390)

- 4개 에이전트 실행, 그리드, 인라인 편집, 자연어 수정, 재생성, 테마 변경, 다운로드, XSS, 첨부 CSV(상반기 합계 316,100), 모바일 390px
- 인터넷 없이 돌리려면 `OFFLINE=1` 을 붙입니다(공개 자료 대신 `tests/mock_web.py` 의 시험용 값 사용).

→ **총 56개 검사 · 통과 56 · 실패 0** (`OFFLINE=1` 기준)

**②-2 회귀 시험 — `python3 tests/qa_regress.py`** (인터넷 불필요)

- 숫자·장수 읽기, 원/달러 구분, 자료에 없는 내용이 들어가지 않는지, 겹치는 슬라이드, 여러 번 올린 첨부, 사진, 차트가 가리키는 엑셀 칸, 편집·실행 취소·이동·자동 저장, 테마 66종 넘침, 로컬 서버

→ **총 44개 검사 · 통과 44 · 실패 0**

**③ 라이브(GitHub Pages) 검증 — `python3 tests/qa_live.py`** (아래는 커밋 `58c8f86` 시점의 기록입니다. 그 뒤 바뀐 내용은 배포 후 다시 돌려야 합니다. 배포된 https://miracle2617.github.io/ppt-agent-studio/ 를 Playwright로 실제 구동)

- GitHub Pages 빌드: `built` · 커밋 `58c8f86` · 라이브 URL **HTTP 200** · 리소스 4xx/5xx 0 · 콘솔/페이지 오류 0
- 데스크톱 1440: 홈 → 스타벅스 9장 실행(4개 에이전트 이벤트 4/4) → 그리드 9장·요청 완수 점검(통과 8·확인 1·누락 0) → 편집기 인라인 제목 편집 → 표 슬라이드 “핵심만 줄여줘→막대 차트” 후 기하 0건 → 테마 모달(6+60) → 디자인 팩 적용(내용 유지) → **.pptx 실제 다운로드**(9장, python-pptx 열기 OK · `qa_ooxml.py` 위반 0건)
- 모바일 390: 홈·삼성전자 vs SK하이닉스 8장 그리드·편집기·테마 모달 모두 가로 스크롤 0(390/390)
- 라이브 스크린샷: `docs/screenshots/live/` (`live-01-home` · `live-02-grid` · `live-03-editor-kpi` · `live-04-editor-revised` · `live-05-theme-modal` · `live-06-pack-theme` · `live-07-mobile-home` · `live-08-mobile-grid` · `live-09-mobile-editor` · `live-10-mobile-theme-modal`)

→ **총 22개 검사 · 통과 22 · 실패 0** (`tests/out/live_report.json`)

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

### 로컬 Python 실행기 (뉴스 검색 API 포함)
```bash
python3 python/app.py --port 8080
# 앱: http://127.0.0.1:8080/   ·  검색 API: http://127.0.0.1:8080/api/search?q=반도체+시장
```
같은 서버가 구글 뉴스 RSS·위키백과·OpenAlex·DuckDuckGo를 대신 조회하는 `/api/search` 를 열어, 앱의 자료조사 에이전트가 **로컬 뉴스**까지 함께 사용합니다.

### 검증 재현
```bash
pip install python-pptx lxml playwright && python3 -m playwright install chromium
python3 tests/export_pptx.py     # 앱을 실제 구동해 .pptx 8종 저장 (tests/out/pptx/)
python3 tests/qa_ooxml.py        # XSD·OPC·도형 감사·python-pptx 교차 열기
python3 tests/qa_ui.py           # UI 56개 검사 + 다운로드 + XSS + 모바일
python3 tests/qa_regress.py      # 회귀 시험 44개 (인터넷 불필요)
python3 tests/shots.py           # docs/screenshots/ 캡처
python3 tests/qa_live.py         # 라이브 GitHub Pages 검증(22개 검사 + live 스크린샷)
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
│  ├─ websearch.js         공개 API 웹검색(위키백과·Wikidata·OpenAlex·Crossref·HN·World Bank·서버 뉴스·OpenAI)
│  ├─ design-packs.js      Design-Diversity 60팩 토큰 · assets/packs/*.webp 썸네일
│  ├─ chartkit.js / xlsx-adv.js / xlsx.js / xlfn.js / zip.js / core.js
│  │                       네이티브 차트 파트 + 임베디드 워크북 · ZIP 라이터
│  ├─ ingest.js / file-read.js / pdf.js / xlsx-read.js / image.js
│  │                       첨부 파일 읽기(PDF·PPTX·DOCX·XLSX·CSV/EUC-KR·텍스트·사진)
├─ python/app.py           로컬 정적 서버 + /api/search (구글 뉴스·위키·OpenAlex·DDG)
├─ assets/                 favicon · 팩 썸네일 60장
├─ tests/                  export_pptx.py · qa_ooxml.py · qa_ui.py · qa_regress.py · mock_web.py · qa_live.py · shots.py · dev_smoke.py
│                          fixtures/지점별_월별_매출_2026.csv · ooxml-schema/(ISO·ECMA XSD) · out/
└─ docs/screenshots/       검증 스크린샷 18장 + live/ 라이브 검증 10장
```

---

## 7. 보안·개인정보

- **CSP 메타 태그**: `default-src 'self'` · `script-src 'self'` · `object-src 'none'` · `frame-src 'none'` · `connect-src` 는 검색 공개 API와 `api.openai.com` 만 허용.
- **XSS 방지**: 프롬프트·파일명·검색 결과·모델 텍스트를 화면에 쓸 때는 항상 `textContent`/`createElement` 로만 기록합니다(`innerHTML` 미사용). 출처 링크는 `https?://` 만 링크로 만듭니다.
- **BYOK**: OpenAI 키는 입력칸(브라우저 메모리)에만 있고 이 앱은 서버·브라우저 저장소·로그에 저장하지 않습니다. 키를 쓰면 OpenAI로 직접 전송됩니다. 키가 없어도 공개 API만으로 전체 기능이 동작합니다.
- **외부 전송**: 프롬프트와 검색어가 위키백과·Wikidata·OpenAlex·Crossref·Hacker News·World Bank·DuckDuckGo에 조회로 나갑니다(공개 정보 조회). 첨부 파일은 브라우저 밖으로 업로드되지 않습니다. **단, OpenAI 키를 넣으면** 요청 문장과 사진이 OpenAI로 전송됩니다.
- **자동 저장**: 만든 덱은 이 브라우저의 IndexedDB에만 저장됩니다. 함께 쓰는 컴퓨터라면 작업 후 브라우저의 사이트 데이터를 지우세요.

---

## 8. 알려진 한계 (솔직하게)

- **실제 MS PowerPoint/Keynote 실행 환경이 없는 샌드박스**에서 검증했습니다. “직접 편집 가능함”은 ISO/IEC 29500 XSD(74개 스키마)·OPC 검사, 네이티브 프리미티브(텍스트·표·`c:chart`+임베디드 xlsx·도형) 구조 검사, `python-pptx` 교차 열기로 확인한 것이며 Office 프로그램으로 열어 본 확인은 아닙니다.
- **BYOK OpenAI 실제 호출은 크레딧이 없어 미검증**입니다. 키를 넣었을 때의 `web_search_preview`·사진 설명 코드 경로는 구현되어 있으나 실호출 결과는 확인하지 못했습니다.
- 공개 API 응답 품질에 따라 수치·섹션이 달라집니다. 예를 들어 “스타벅스 신메뉴 출시 캠페인 성과”처럼 **공개 자료에 없는 실측 수치**는 검색으로 찾을 수 없으므로, 지어내지 않고 “데이터 공백”과 측정 KPI 체계로 대체합니다(체크리스트에 △로 표시).
- 사진은 슬라이드에 그대로 넣습니다. 사진 내용 설명은 BYOK 키가 있을 때만 시도합니다. 스캔 PDF·암호화 PDF·HEIC·구형 `.xls`/`.doc`/`.ppt` 는 지원하지 않습니다.
- GitHub Pages(정적)에서는 로컬 뉴스 서버(`/api/search`)를 쓰지 못해 공개 API만 사용합니다. 구글 뉴스를 쓰려면 `python3 python/app.py` 로 여세요.
- 장수는 3~30장까지 요청할 수 있습니다. 자료가 모자라면 요청보다 적게 만들고 점검표에 알립니다.
- 슬라이드 레이아웃은 10종으로 고정되어 있고, 차트 종류는 세로/가로 막대·라인·도넛·파이를 지원합니다(방사형·산점도 등 미지원).
- 수치 해석은 규칙 기반(문장 패턴·단위 파서)입니다. 문맥이 복잡한 문장에서는 지표 추출이 일부 누락될 수 있으며, 그 경우에도 수치를 새로 만들지 않고 공백으로 둡니다.

---

## 9. 고지 · 라이선스

- **Design-Diversity PPT 60팩**: [epoko77-ai/design-diversity](https://github.com/epoko77-ai/design-diversity) `catalog.json`(v2 · 2026-11-29)의 디자인 명세·토큰과 썸네일을 사용했습니다(원본 MIT, 원자산·상표는 각 출처 라이선스).
- **OOXML 검증 스키마**(`tests/ooxml-schema`): ISO/IEC 29500-4:2016, ECMA-376-2:2021.
- 차트 임베디드 워크북·문서 생성 라이브러리는 모두 이 저장소의 자체 코드(무의존성)입니다.
- 라이선스: MIT (`LICENSE`) · 상세 고지: `NOTICE.md`
