/* ==========================================================================
   SNAPDECK STUDIO · agents.js
   4대 전문 멀티 에이전트 파이프라인 (자료조사 → 글쓰기·요구사항 → 디자인 → 검수)

   · 자료조사(Research): 주제·비교 대상·키워드 추출 → 공개 API 웹검색(위키백과
     한/영·Wikidata·OpenAlex·Crossref·Hacker News·World Bank WDI, 로컬 서버
     뉴스, BYOK OpenAI web_search_preview) + 첨부 파일 분석 → 실제 수치·출처만 사용.
     검색 0건인 수치는 절대 지어내지 않는다(부족하면 정성 프레임으로 대체하고 표시).
   · 글쓰기·요구사항(Writer & Spec): 프롬프트의 모든 지시사항을 체크리스트로
     분해하고, 결론형 Action Title·실무자 문체로 슬라이드 개요·본문을 작성한다.
   · 디자인(Design): 스냅덱 테마·레이아웃 자동 매칭, 텍스트 넘침 자동 축소.
   · 검수(Consistency & QA): 톤·용어·단위·컬러·폰트 통일성, 넘침·겹침, 요청 완수
     항목별 대조(체크리스트) → 결과에 그대로 표시.
   · 부분 수정: 슬라이드 1장 자연어 수정(줄이기·차트·표·레이아웃 전환)과
     1장 재생성, 인라인 편집(setPath).
   ========================================================================== */
(function (global) {
  'use strict';
  var SDS = (global.SDS = global.SDS || {});
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;
  var SD = SDS.snapdeck;

  var AGENTS = [
    { id: 'research', no: '01', name: '자료조사 에이전트', en: 'Research Agent', desc: '주제·비교 대상·키워드 추출 → 웹검색·첨부 분석 → 실제 수치와 출처 URL 확보' },
    { id: 'writer', no: '02', name: '글쓰기·요구사항 에이전트', en: 'Writer & Spec Agent', desc: '프롬프트의 모든 지시사항을 체크리스트로 분해해 슬라이드 개요·본문에 반영' },
    { id: 'design', no: '03', name: '디자인 에이전트', en: 'Design Agent', desc: '스냅덱 테마·레이아웃 자동 매칭, 텍스트 넘침·요소 겹침 방지' },
    { id: 'qa', no: '04', name: '일관성 유지·검수 에이전트', en: 'Consistency & QA Agent', desc: '톤·용어·단위·컬러·폰트 통일성 검사, 요청 완수 항목별 대조' }
  ];

  /* ---------------------------------------------------------------- 유틸 */
  function s(v) { return String(v === null || v === undefined ? '' : v); }
  function trim(v) { return s(v).replace(/\s+/g, ' ').trim(); }
  function cut(t, n) { return SD.util.cut(t, n); }
  function paren(t) { return t ? ' (' + t + ')' : ''; }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function josa(word, withBatchim, without) {
    var last = String(word || '').slice(-1);
    var c = last.charCodeAt(0);
    if (/[0-9]/.test(last)) return /[013678]/.test(last) ? withBatchim : without;
    if (/[a-z]/i.test(last)) return /[lmnr]/i.test(last) ? withBatchim : without;
    if (!(c >= 0xAC00 && c <= 0xD7A3)) return without;
    return ((c - 0xAC00) % 28) ? withBatchim : without;
  }
  /** 이름 + 조사. ga('애플') → '애플이' */
  function ga(w) { return w + josa(w, '이', '가'); }
  function wa(w) { return w + josa(w, '과', '와'); }
  function ro(w) { var c = String(w).slice(-1); return w + (/[178]/.test(c) ? '로' : josa(w, '으로', '로')); }
  function neun(w) { return w + josa(w, '은', '는'); }
  /** '표'를 따로 쓴 경우만 참 — 발표·목표·대표·표지 같은 말에는 반응하지 않는다 */
  function asksTable(t) {
    return /테이블|비교표|정리표|도표|일람표/.test(t) || /(?:^|[^가-힣])표(?=$|[^가-힣]|로|를|도|가|와|랑|나|만|형|\s)(?!시|현|준|면)/.test(t);
  }
  function numOf(v) { return Number(String(v === null || v === undefined ? '' : v).replace(/,/g, '')); }
  function fmt(n, digits) {
    if (!isFinite(n)) return s(n);
    var d = digits === undefined ? (Math.abs(n) >= 100 ? 0 : (Math.abs(n) >= 10 ? 1 : 2)) : digits;
    return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: d });
  }
  function ratioTxt(a, b) {
    if (!isFinite(a) || !isFinite(b) || b <= 0 || a <= 0) return '';
    var r = a / b;
    return (r >= 10 ? Math.round(r) : Math.round(r * 10) / 10) + '배';
  }
  function today() {
    var d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), dot: d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() };
  }
  function uniqBy(list, key) {
    var seen = {}, out = [];
    (list || []).forEach(function (x) {
      var k = key(x);
      if (!k || seen[k]) return;
      seen[k] = 1; out.push(x);
    });
    return out;
  }

  /* ============================================ 발표 문체 · 핵심 선별 유틸
     AI 티 나는 서술형 문장을 발표자가 바로 읽을 수 있는 짧은 명사형·구형 문장으로
     다듬는다. 위키백과 연혁·잡학 문장은 걸러내고, 잘림(…) 없이 문장·어절 경계에서
     압축한다. */
  var TRIVIA_RE = /(의원|고용부|고용노동부|노동부|노동조합|파업|스트라이크|strike|union|소송|재판|의혹|논란|비판|사건|사고|인수하|인수하여|획득했|발매|명칭으로|자랑하고|동업자|철수하게|당분간|각주|참고\s*문헌|외부\s*링크|경제위기|부도|해체|대통령|정치|오리지널|파이크\s*플레이스|호점|주소는|참여정부|국정\s*과제|거쳤|출생|학력|대학교|임명|취임|사퇴|퇴임|원자|분자|취업규칙|급여규칙|라이선스|맥심스|상어|여론\s*조사|설문\s*조사|시가총액을\s*기록한\s*최초|직경|주괴|결정\s*주괴|재료의\s*거동|박막|도핑|용융|전기도금|필름|화학적\s*방법|알루미나|전기전자공학자협회|대량\s*생산\s*공정|지속\s*가능한\s*성장을\s*위해|시너지\s*극대화|혁신적인\s*패러다임|무한한\s*가능성|핵심\s*역량을\s*강화|변화의\s*물결|글로벌\s*리더로\s*도약|차별화된\s*가치를\s*제공|고객\s*중심\s*경영|전략적\s*시너지|분할\s*상장|상장|동년)/i;
  var BUSINESS_RE = /(매출|영업이익|순이익|영업이익률|순이익률|매장|점포|지점|고객|회원|멤버십|리워드|앱|캠페인|신메뉴|출시|판매|전환|재구매|점유율|시장|성장|확대|운영|보유|공급|투자|수출|생산|직원|실적|브랜드)/;

  function prepSentence(raw) {
    var t = trim(raw).replace(/[“”"]/g, '');
    if (!t) return '';
    t = t.replace(/\[[^\]]{0,24}\]/g, '');
    /* 괄호 설명 제거(연도 괄호는 유지) */
    t = t.replace(/\((?!\d{4}\))[^)]{1,80}\)/g, '');
    /* 첫 문장만 — 마침표 뒤 공백이 없어도 분리 */
    t = t.split(/(?<=[.!?。])(?:\s+|(?=[가-힣A-Za-z]))/)[0];
    return t.replace(/\s+/g, ' ').replace(/[.!?。]\s*$/, '').trim();
  }
  function isEnglishHeavy(t) {
    var x = String(t || '');
    var h = (x.match(/[가-힣]/g) || []).length;
    var e = (x.match(/[A-Za-z]/g) || []).length;
    return e > 24 && h < e * 0.35;
  }
  function isTriviaSentence(t) {
    var x = trim(t);
    if (!x || x.length < 10) return true;
    if (x.length > 155) return true;
    if (TRIVIA_RE.test(x)) return true;
    if (/["“”]/.test(x) && /(19\d\d|20[01]\d)\s*년/.test(x)) return true;
    var m = x.match(/^(19\d\d|20\d\d)\s*년/);
    if (m && Number(m[1]) < 2020 && /(했다|하였다|했으며|하였으며|열었|설립|개점|창립|태어|시작)/.test(x)) return true;
    if (/(19\d\d|20[01]\d)\s*년/.test(x) && /(설립|최초|개점|창립|출발|태어|인수|발매|명칭|선보|열었|시작했|시작한)/.test(x)) return true;
    return false;
  }
  function metricRewrite(t) {
    /* "OO는 전국에 2,100개가 넘는 매장을 운영" → "OO, 매장 2,100개 운영" */
    var m = t.match(/^(?:(?:19|20)\d\d년\s*(?:기준)?\s*)?([가-힣A-Za-z0-9][가-힣A-Za-z0-9\s]{1,18}?)(?:는|은)\s*(?:전국에\s*|국내에\s*|약\s*)?([0-9][0-9,.]*\s*(?:개|곳|명|건|대))?(?:\s*가?\s*넘는|\s*이상(?:의|인)?|\s*가까이)?\s*(매장|점포|지점|회원|고객|직원)(?:을|를)\s*(운영|보유|두고|확보)/);
    if (m && m[2]) {
      var subj = trim(m[1]).replace(/(?:는|은)$/, '');
      return subj + ', ' + m[3] + ' ' + m[2].replace(/\s+/g, '') + ' ' + m[4];
    }
    return t;
  }
  function cleanClause(p) {
    var t = trim(p);
    t = t.replace(/^(과거|당시|또한|그리고|이후|현재)\s+/, '');
    t = t.replace(/(\d{4})년에는/g, '$1년');
    t = t.replace(/(매출|영업이익|순이익|영업이익률|순이익률|매장\s*수|직원\s*수|점유율|성장률|고객\s*수|회원\s*수|수출|투자)(?:은|는|이|가)/g, '$1');
    t = t.replace(/(?:전국에|국내에|해외에)\s+/g, '');
    t = t.replace(/(^|\s)(?:약|총)\s+/g, '$1');
    t = t.replace(/([0-9][0-9,.]*\s*(?:개|곳))\s*가?\s*넘는/g, '$1');
    t = t.replace(/매장\s*수\s*([0-9][0-9,.]*\s*(?:개|곳))(?:를|을)?\s*돌파/g, '매장 $1 돌파');
    t = t.replace(/([0-9][0-9,.]*\s*(?:개|곳))\s*(?:를|을)\s*돌파/g, '$1 돌파');
    t = t.replace(/\s*(?:이|가)\s*되었다$/, '').replace(/\s*되었다$/, '');
    t = t.replace(/[\s,·]+$/, '');
    return trim(t);
  }
  function humanizeSentence(raw) {
    var t = trim(raw);
    if (!t) return '';
    t = t.replace(/(?:하고|해|되어|되고)\s+있다$/, ' 중');
    t = t.replace(/(?:하고|해|되어|되고)\s+있는대$/, ' 중');
    t = t.replace(/(?:하고|해|되어|되고)\s+있는데$/, ' 중');
    t = t.replace(/(?:하고|해|되어|되고)\s+있으며$/, ' 중이며');
    t = t.replace(/\s*하고\s+자\s+한다$/, '');
    t = t.replace(/\s*(?:한|인)\s+것으로\s+(?:나타났다|알려졌다|보인다|확인됐다|드러났다)$/, '');
    t = t.replace(/\s*(?:수준|정도)(?:으로|로)\s+(?:알려졌다|추정된다|보인다|확인됐다)$/, '');
    t = t.replace(/\s*할\s+필요가\s+있다$/, '');
    t = t.replace(/\s*전제로\s+정리(?:한다|했다|함)?$/, '');
    t = t.replace(/\s*등으로\s+나타났다$/, '');
    t = t.replace(/\s*정리한다$/, ' 정리').replace(/\s*정리했다$/, ' 정리');
    t = t.replace(/\s*[—–]\s*/g, ' · ').replace(/\s*·\s*·\s*/g, ' · ');
    t = t.replace(/하였다$/, '함').replace(/했다$/, '함');
    t = t.replace(/\s*(?:이|가)\s*되었다$/, '').replace(/\s*되었다$/, '');
    t = t.replace(/\s*등$/, '');
    t = t.replace(/[\s,·]+$/, '');
    return trim(t);
  }
  function scoreClause(p) {
    var t = trim(p), sc = 0;
    if (/[0-9]/.test(t)) sc += 2;
    if (/\d{4}년/.test(t)) sc += 3;
    if (BUSINESS_RE.test(t)) sc += 2;
    if (/(세계|국내|글로벌)\s*\d+위|(\d+위)/.test(t)) sc += 1;
    if (/(현재|최근|202[3-9]년|돌파|확대|성장)/.test(t)) sc += 1;
    if (/(과거|당시|이전|초기)/.test(t)) sc -= 2;
    return sc;
  }
  function hardTrim(t, maxLen) {
    t = trim(t);
    if (t.length <= maxLen) return t;
    var words = t.split(' ');
    while (words.length > 1 && words.join(' ').length > maxLen) words.pop();
    var out = words.join(' ').replace(/[\s,·]+$/, '');
    /* 어절 끝의 조사만 정리(명사 어미는 건드리지 않도록 1음절 이/가 제외) */
    out = out.replace(/(?:은|는|을|를|의|에|에서|으로|로|와|과|까지|부터|보다)$/, '');
    if (/(?:하|되|있|없|않|같)$/.test(out)) { var w2 = out.split(' '); if (w2.length > 1) w2.pop(); out = w2.join(' '); }
    out = out.replace(/\([^)]*$/, '').replace(/\s+(?:또|및|등|그리고|또는|그러나|하지만)$/, '');
    out = out.replace(/[\s,·]+$/, '');
    if (out.length > maxLen) out = out.slice(0, maxLen).replace(/[\s,·]+$/, '');
    return out.length >= 8 ? out : '';
  }
  function presentBullet(raw, maxLen, strict) {
    maxLen = maxLen || 34;
    var t0 = prepSentence(raw);
    if (!t0 || isEnglishHeavy(t0) || isTriviaSentence(t0)) return '';
    var t = humanizeSentence(metricRewrite(t0));
    if (!t) return '';
    if (t.length <= maxLen && !(t.length > 32 && /(하며|하면서|제치고)/.test(t))) return t;
    /* 1) 쉼표 절 중 수치·핵심 절만 골라 압축 — “1,100”의 숫자 쉼표는 나누지 않는다 */
    var parts = t.split(/(?:,\s+|\s+,\s*|,\s*(?=[가-힣A-Za-z]))/).filter(Boolean);
    if (parts.length > 1) {
      /* 여러 해가 섞이면 가장 최근 연도의 절만 남긴다 */
      var maxYear = 0;
      parts.forEach(function (p) { var my = p.match(/(?:19|20)\d\d/); if (my) maxYear = Math.max(maxYear, Number(my[0])); });
      if (maxYear) parts = parts.filter(function (p) { var my = p.match(/(?:19|20)\d\d/); return !my || Number(my[0]) === maxYear; });
      var keep = [];
      parts.forEach(function (p) {
        var low = /(과거|역사|당시|이전|초기)/.test(p);
        if (/^(?:19|20)\d\d년?\s*\d{0,2}월?$/.test(trim(p))) return;
        if (/[0-9]/.test(p) && !low) keep.push(cleanClause(p));
      });
      if (!keep.length) keep = [cleanClause(parts[parts.length - 1])];
      var acc = '';
      for (var i = 0; i < keep.length; i++) {
        if (!keep[i]) continue;
        var next = acc ? acc + ', ' + keep[i] : keep[i];
        if (next.length <= maxLen) acc = next;
        else if (!acc) { acc = keep[i]; break; }
        else break;
      }
      if (acc && acc.length <= maxLen && acc.length >= 8) return acc;
      if (acc && acc.length > maxLen) t = acc; else t = keep.join(', ');
      if (t.length <= maxLen) return t;
    }
    /* 2) 연결 어미에서 분리해 정보량 많은 절 선택 */
    var segs = t.split(/(?:하며|하면서|했고|이고|이며|제치고)\s*/).map(trim).filter(Boolean);
    if (segs.length > 1) {
      var bestSeg = '', bestSc = -99;
      segs.forEach(function (sg) { var sc = scoreClause(sg); if (sc > bestSc) { bestSc = sc; bestSeg = sg; } });
      if (bestSeg) {
        var b2 = cleanClause(bestSeg);
        if (b2.length <= maxLen) {
          segs.forEach(function (sg) {
            if (sg === bestSeg) return;
            var mm = sg.match(/(?:(?:세계|국내|글로벌)\s*)?\d+위(?:\s*시장)?/);
            if (mm) {
              var extra = cleanClause(mm[0]);
              if ((b2 + ', ' + extra).length <= maxLen) b2 = b2 + ', ' + extra;
            }
          });
          if (b2.length >= 8) return b2;
        }
        if (b2.length <= maxLen) return b2;
        t = b2;
      }
    }
    /* 3) 절 경계 → 어절 경계 압축 (말줄임표 없음) — 서술어가 있는 절을 우선 선택 */
    var clauses = t.split(/(?<!\d),\s+|\s+·\s+|,\s+(?=[가-힣A-Za-z])/).map(trim).filter(Boolean);
    if (clauses.length > 1) {
      var bestC = '', bestSc2 = -99;
      clauses.forEach(function (c, ci) {
        var cc = cleanClause(c);
        if (!cc || cc.length < 12 || cc.length > maxLen) return;
        var sc2 = 0;
        if (/(?:다|함|중|있다|없다|한다|된다|이다|높다|낮다|크다|작다|많다|적다|않다|어렵다|쉽다|가능|불가능|필요|기록|돌파|달성|운영|제공|사용|출시|개발|생산|판매|투자|확대|성장|감소|증가|유지|추진|계획|견뎠|통과|가진|갖춘)(?:\s|$)/.test(cc)) sc2 += 3;
        if (/[0-9]/.test(cc)) sc2 += 2;
        if (BUSINESS_RE.test(cc)) sc2 += 1;
        if (ci === clauses.length - 1) sc2 += 1;
        if (sc2 > bestSc2) { bestSc2 = sc2; bestC = cc; }
      });
      if (bestC && bestSc2 >= 4) return bestC;
    }
    var first = clauses[0] || '';
    if (first && first.length >= 12 && first.length <= maxLen && /(?:다|함|중|있다|없다|한다|된다|이다|높다|낮다|크다|작다|많다|적다|않다|어렵다|쉽다|가능|필요|운영|출시|개발|생산|판매|투자|확대|성장|돌파|달성|기록)(?:\s|$)/.test(cleanClause(first))) return cleanClause(first);
    if (strict) return '';
    return hardTrim(cleanClause(t), maxLen);
  }
  function condenseText(raw, maxLen) {
    maxLen = maxLen || 44;
    var t = prepSentence(raw);
    if (!t) return '';
    if (isEnglishHeavy(t)) return '';
    var h = humanizeSentence(metricRewrite(t));
    if (h.length <= maxLen) return h;
    var b = presentBullet(raw, maxLen);
    if (b) return b;
    return hardTrim(h, maxLen);
  }
  function clipText(t, maxLen) {
    var x = trim(t).replace(/…+/g, '').replace(/\.\.\.+/g, '').trim();
    if (x.length <= maxLen) return x;
    return hardTrim(x, maxLen) || x.slice(0, maxLen).trim();
  }
  function sentenceScore(text, spec, heading) {
    var t = trim(text);
    if (!t || t.length < 12) return -99;
    if (isEnglishHeavy(t)) return -99;
    if (isTriviaSentence(t)) return -99;
    var pid = spec && spec.purpose ? spec.purpose.id : '';
    /* 목적별 핵심어가 없는 문장은 발표 자료에서 뺀다 (정의·잡학·무관 기사 차단) */
    if (pid === 'market' && !/(시장|규모|성장|점유율|전망|수출|수입|투자|매출|판매|생산|경쟁|산업|동향|확대|돌파|전년|증가|감소|달러|조\s*원|억\s*달러)/.test(t)) return -99;
    if (pid === 'policy' && !/(규제|정책|법안|법률|정부|의회|시행|의무|지원|세제|가이드라인|기관|감독|발표|인공지능|AI|디지털|플랫폼|개인정보|안전|규제하는)/i.test(t)) return -99;
    if (pid === 'tech' && !/(기술|제품|배터리|성능|충전|전해질|출시|개발|생산|적용|효율|용량|안전|가격|투자|연구|시장|점유율|특허|모델|칩|에너지|전지)/.test(t)) return -99;
    if (pid === 'campaign' && !/(매장|고객|회원|멤버십|리워드|앱|신메뉴|캠페인|판매|프로모션|브랜드|매출|영업이익|순이익|시장|점유율|성장|돌파|확대|출시|제품|서비스|구독|가격|운영)/.test(t)) return -99;
    var sc = 0;
    var br = spec ? brandOf(spec) : '';
    if (br && t.indexOf(br) >= 0) sc += 2;
    if (/[0-9][0-9,.]*\s*(%|％|조|억|만|원|달러|개|곳|명|건|대|톤|배|포인트)/.test(t)) sc += 2;
    if (BUSINESS_RE.test(t)) sc += 2;
    if (pid === 'campaign' && /(매장|고객|회원|멤버십|리워드|앱|신메뉴|캠페인|판매|프로모션|브랜드)/.test(t)) sc += 2;
    if (pid === 'market' && /(규모|성장|점유율|전망|수출|수입|동향|산업)/.test(t)) sc += 2;
    if (pid === 'policy' && /(규제|정책|법안|시행|의무|정부)/.test(t)) sc += 2;
    if (pid === 'tech' && /(기술|제품|성능|출시|개발|전지|배터리)/.test(t)) sc += 2;
    if (/(현재|202[3-9]년|최근|올해|운영|돌파|확대|성장)/.test(t)) sc += 1;
    if (heading && /(역사|연혁|논란|비판|사건|사고|각주|재팬|일본)/.test(heading)) sc -= 5;
    if (/(하였다|했다|하였으며|되었으며|되었고)/.test(t)) sc -= 1;
    var years = t.match(/(19\d\d|20\d\d)년/g) || [];
    if (years.length) {
      var maxY = Math.max.apply(null, years.map(function (y) { return Number(y.replace(/[^0-9]/g, '')); }));
      if (maxY < 2020) sc -= 6;
    }
    return sc;
  }

  /* ------------------------------------------------- 출처 이름 정리(인코딩 URL 금지) */
  function decodePart(x) {
    try { return decodeURIComponent(x); } catch (e) { return String(x || '').replace(/%[0-9A-Fa-f]{2}/g, ''); }
  }
  function prettyUrl(url) {
    if (!url || !/^https?:/i.test(url)) return null;
    try {
      var u = new URL(url);
      var host = u.hostname.replace(/^www\./, '');
      var seg = decodePart(u.pathname.split('/').filter(Boolean).pop() || '').replace(/_/g, ' ');
      return { host: host, seg: seg };
    } catch (e) { return null; }
  }
  function providerLabel(provider, url) {
    var p = trim(provider);
    if (/위키백과/.test(p)) return '위키백과';
    if (/wikidata|위키데이터/i.test(p)) return 'Wikidata';
    if (/openalex/i.test(p)) return 'OpenAlex';
    if (/crossref/i.test(p)) return 'Crossref';
    if (/hacker/i.test(p)) return 'Hacker News';
    if (/world bank|월드/i.test(p)) return 'World Bank';
    if (/openai/i.test(p)) return 'OpenAI 웹검색';
    if (!p) {
      var pu = prettyUrl(url);
      if (pu) {
        if (/wikipedia\.org/.test(pu.host)) return '위키백과';
        if (/wikidata\.org/.test(pu.host)) return 'Wikidata';
        return pu.host;
      }
    }
    return p || '자료';
  }
  function sourceLabel(item, year) {
    item = item || {};
    var prov = providerLabel(item.provider, item.url);
    var pu = prettyUrl(item.url);
    var name = trim(item.page || item.title || (pu && pu.seg) || '');
    name = name.replace(/\s*[(\[][^)\]{0,20}[)\]]\s*$/, '').replace(/…+$/, '').trim();
    if (name.length > 18) name = hardTrim(name, 18) || name.slice(0, 18).trim();
    var out = prov + (name && name !== prov ? ' · ' + name : '');
    var y = String(year || '').replace(/[^0-9]/g, '');
    if (y.length >= 4) out += ' (' + y.slice(0, 4) + ')';
    return out;
  }
  function sanitizeSourceText(t) {
    var x = trim(t);
    if (!x) return '';
    x = x.replace(/\S*%(?:[0-9A-Fa-f]{2})\S*/g, '');
    x = x.replace(/https?:\/\/[^\s)]+/g, function (u) { var p = prettyUrl(u); return p ? (p.seg || p.host) : ''; });
    x = x.replace(/\b(?:ko|en|www)\.wikipedia\.org\/wiki\/?/g, '위키백과 ');
    x = x.replace(/\bwww\.wikidata\.org\/(?:wiki|entity)\/?/g, 'Wikidata ');
    x = x.replace(/\b(?:ko|en)\.wikipedia\.org\b/g, '위키백과');
    x = x.replace(/\bwww\.wikidata\.org\b/g, 'Wikidata');
    x = x.replace(/\s*·\s*·/g, ' · ').replace(/\s*·\s*$/g, '').replace(/^\s*·\s*/g, '');
    return trim(x.replace(/\s+/g, ' '));
  }

  /* ============================================ 발표 간결성 감사 · 자동 다듬기 */
  var AI_TONE_LIST = ['정리했다', '정리한다', '한 장으로 정리', '한 장에 정리', '핵심 맥락을 정리', '판단해야 한다', '전제로 정리', '확인되지 않음', '지어내지 않', '지어내지 않았', '수치를 지어내', '것으로 나타났다', '것으로 보인다', '할 필요가 있다', '시사하는 바가 크다', '요청하신'];
  function copyAudit(slides) {
    var bullets = [], cardsBody = [], bodies = [], titles = [], allParts = [];
    function pushB(x) { x = trim(x); if (x) bullets.push(x); }
    function pushAll(x) { x = trim(x); if (x) allParts.push(x); }
    (slides || []).forEach(function (sl) {
      pushAll(sl.title); pushAll(sl.subtitle); pushAll(sl.source); pushAll(sl.eyebrow); pushAll(sl.caption); pushAll(sl.insightTitle); titles.push(trim(sl.title));
      (sl.bullets || []).forEach(function (b) { pushB(b); pushAll(b); });
      (sl.insights || []).forEach(function (b) { pushB(b); pushAll(b); });
      (sl.kpis || []).forEach(function (k) { pushAll(k.label); pushAll(k.note); });
      (sl.cards || []).forEach(function (c) {
        pushAll(c.tag); pushAll(c.title); pushAll(c.foot); pushAll(c.body);
        if (c.body) cardsBody.push(trim(c.body));
        (c.bullets || []).forEach(function (b) { pushB(b); pushAll(b); });
      });
      (sl.timeline || []).forEach(function (t) { pushAll(t.when); pushAll(t.title); pushAll(t.body); if (t.body) bodies.push(trim(t.body)); });
      (sl.actions || []).forEach(function (a) { pushAll(a.title); pushAll(a.body); if (a.body) bodies.push(trim(a.body)); });
      if (sl.chart) { pushAll(sl.chart.title); pushAll(sl.chart.unitNote); (sl.chart.series || []).forEach(function (se) { pushAll(se.name); }); }
      if (sl.callout) { pushAll(sl.callout.label); }
      if (sl.table) {
        pushAll(sl.table.note);
        (sl.table.headers || []).forEach(function (h) { pushAll(h); });
        (sl.table.rows || []).forEach(function (r) { (r || []).forEach(function (c) { pushAll(c); }); });
      }
    });
    var all = allParts.join(' ');
    var encoded = (all.match(/%[0-9A-Fa-f]{2}/g) || []).length;
    var trunc = (all.match(/\.\.\.|…/g) || []).length;
    var aiHits = [];
    AI_TONE_LIST.forEach(function (ph) { if (all.indexOf(ph) >= 0) aiHits.push(ph); });
    var longBullets = bullets.filter(function (b) { return b.length > 40; });
    var longCards = cardsBody.filter(function (b) { return b.length > 60; });
    var longBodies = bodies.filter(function (b) { return b.length > 46; });
    var longTitles = titles.filter(function (t) { return t.length > 32; });
    var dashCount = (all.match(/—/g) || []).length;
    var avg = bullets.length ? Math.round(bullets.reduce(function (a, b) { return a + b.length; }, 0) / bullets.length * 10) / 10 : 0;
    var maxBullet = bullets.reduce(function (m, b) { return Math.max(m, b.length); }, 0);
    return {
      avgBullet: avg, maxBullet: maxBullet, bulletCount: bullets.length,
      longBullets: longBullets, longCards: longCards, longBodies: longBodies, longTitles: longTitles,
      encoded: encoded, trunc: trunc, aiHits: aiHits, ai: aiHits.length, dashes: dashCount,
      ok: encoded === 0 && trunc === 0 && aiHits.length === 0 && longBullets.length === 0 && longCards.length === 0 && longBodies.length === 0 && dashCount <= 1
    };
  }

  function polishTitle(raw, maxLen) {
    var t = trim(raw).replace(/…+/g, '').replace(/\.\.\.+/g, '');
    if (!t) return '';
    t = t.replace(/\s*[—–]\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    t = t.replace(/\s*핵심 맥락을 정리했다$/, '').replace(/\s*한 장으로 정리했다$/, '').replace(/\s*한 장에 정리했다$/, '').replace(/\s*정리했다$/, '').replace(/\s*정리한다$/, '');
    t = t.replace(/\s*판단해야 한다$/, '').trim();
    return clipText(t, maxLen || 30);
  }
  function polishDeck(deck, spec) {
    if (!deck || !deck.slides) return deck;
    deck.slides.forEach(function (sl) {
      if (sl.title) sl.title = polishTitle(sl.title, 30);
      if (sl.subtitle) sl.subtitle = sanitizeSourceText(sl.subtitle).replace(/\s*[—–]\s*/g, ' · ');
      if (sl.source) sl.source = clipText(sanitizeSourceText(sl.source), 88);
      if (sl.badge) sl.badge = clipText(sanitizeSourceText(sl.badge), 22);
      if (sl.eyebrow) sl.eyebrow = sanitizeSourceText(sl.eyebrow);
      if (sl.bullets && sl.bullets.length) {
        var nb = [];
        sl.bullets.forEach(function (b) { var p = presentBullet(b, 36) || clipText(sanitizeSourceText(b), 36); if (p && nb.indexOf(p) < 0) nb.push(p); });
        sl.bullets = nb.slice(0, 3);
      }
      if (sl.insights && sl.insights.length) {
        var ni = [];
        sl.insights.forEach(function (b) { var p = presentBullet(b, 36) || clipText(sanitizeSourceText(b), 36); if (p && ni.indexOf(p) < 0) ni.push(p); });
        sl.insights = ni.slice(0, sl.type === 'table' ? 2 : 3);
      }
      if (sl.kpis) sl.kpis.forEach(function (k) {
        if (k.label) k.label = clipText(sanitizeSourceText(k.label), 28);
        if (k.note) k.note = clipText(sanitizeSourceText(k.note), 30);
      });
      if (sl.cards) sl.cards.forEach(function (c) {
        if (c.tag) c.tag = clipText(sanitizeSourceText(c.tag), 20);
        if (c.title) c.title = clipText(polishTitle(c.title, 22), 22);
        if (c.body) { var cb = sanitizeSourceText(c.body); if (cb.length > 55) cb = condenseText(cb, 55) || cb; c.body = clipText(cb, 55); }
        if (c.bullets) c.bullets = c.bullets.map(function (b) { return presentBullet(b, 36) || clipText(sanitizeSourceText(b), 36); }).filter(Boolean).slice(0, 3);
        if (c.foot) c.foot = clipText(sanitizeSourceText(c.foot), 34);
        if (c.metric) c.metric = clipText(String(c.metric), 12);
      });
      if (sl.timeline) sl.timeline.forEach(function (t) {
        if (t.when) t.when = clipText(sanitizeSourceText(t.when), 16);
        if (t.title) t.title = clipText(polishTitle(t.title, 18), 18);
        if (t.body) { var tb0 = sanitizeSourceText(t.body); if (tb0.length > 42) tb0 = condenseText(tb0, 42) || tb0; t.body = clipText(tb0, 42); }
      });
      if (sl.actions) sl.actions.forEach(function (a) {
        if (a.title) a.title = clipText(polishTitle(a.title, 18), 18);
        if (a.body) { var ab0 = sanitizeSourceText(a.body); if (ab0.length > 42) ab0 = condenseText(ab0, 42) || ab0; a.body = clipText(ab0, 42); }
      });
      if (sl.chart) {
        if (sl.chart.title) sl.chart.title = polishTitle(sl.chart.title, 34);
        if (sl.chart.unitNote) sl.chart.unitNote = clipText(sanitizeSourceText(sl.chart.unitNote), 70);
        if (sl.chart.cats) sl.chart.cats = sl.chart.cats.map(function (c) { return clipText(sanitizeSourceText(String(c)), 14); });
        if (sl.chart.series) sl.chart.series.forEach(function (se) { if (se.name) se.name = clipText(String(se.name), 18); });
      }
      if (sl.callout) {
        if (sl.callout.value) sl.callout.value = sanitizeSourceText(String(sl.callout.value));
        if (sl.callout.label) sl.callout.label = clipText(sanitizeSourceText(sl.callout.label), 34);
      }
      if (sl.table) {
        if (sl.table.headers) sl.table.headers = sl.table.headers.map(function (h) { return clipText(sanitizeSourceText(String(h)), 16); });
        if (sl.table.rows) sl.table.rows = sl.table.rows.map(function (r) { return (r || []).map(function (c) { return clipText(sanitizeSourceText(String(c === null || c === undefined ? '' : c)), 26); }); });
        if (sl.table.note) sl.table.note = clipText(sanitizeSourceText(sl.table.note), 90);
      }
    });
    if (deck.footer) deck.footer = sanitizeSourceText(deck.footer).replace(/SnapDeck Studio[^·]*/g, '').replace(/\s*·\s*$/g, '');
    return deck;
  }

  var NOISE_PAGE = /(비판|논란|사건|사고|역사|연혁|목록|분류|인물|전기|선거|정치인|취업|급여|노동조합|소송)/;
  function isNoiseSection(x) { return !x || NOISE_PAGE.test(x.page || '') || /역사|연혁|논란|비판|재팬|일본|오리지널|각주|상어/i.test(x.heading || ''); }
  function bestSentenceFromSection(x, spec, maxLen) {
    if (isNoiseSection(x)) return null;
    var cands = [x.lead].concat(x.bullets || []);
    var lim = maxLen || 55;
    function evalPass(strict) {
      var best = '', bestSc = -99;
      cands.forEach(function (raw) {
        var sc = sentenceScore(raw, spec, x.heading || '');
        if (sc < 2) return;
        var b = presentBullet(raw, lim, strict);
        if (!b || b.length < 12) return;
        if (isTriviaSentence(b)) return;
        sc += Math.max(0, 10 - Math.abs(b.length - 26)) * 0.1;
        if (sc > bestSc) { bestSc = sc; best = b; }
      });
      return best ? { text: best, score: bestSc } : null;
    }
    return evalPass(true);
  }
  function fallbackCardTitle(text) {
    var t = String(text || '');
    if (/(매출|영업이익|순이익|실적)/.test(t)) return '실적';
    if (/(매장|점포|지점)/.test(t)) return /(돌파|확대|성장)/.test(t) ? '매장 확대' : '매장 현황';
    if (/(점유율|시장)/.test(t)) return '시장 위상';
    if (/(멤버십|리워드|앱|회원)/.test(t)) return '멤버십';
    if (/(신메뉴|제품|출시|메뉴)/.test(t)) return '제품';
    return '주요 지표';
  }
  /* ----------------------------------------------------- 금액·수치 파서 */
  /** 한국어 금액 → 숫자. '3조 2천억' · '3천5백억' · '-7.73조' · '1,200만' 을 모두 읽는다. 금액이 아니면 null */
  function koAmount(str) {
    var t = String(str || '').replace(/,/g, '').replace(/\s+/g, '');
    var m = t.match(/([-−△]?)((?:[0-9]+(?:\.[0-9]+)?(?:천|백|십)?)+(?:조|억|만)(?:(?:[0-9]+(?:\.[0-9]+)?(?:천|백|십)?)+(?:억|만))*(?:[0-9]+(?![0-9.]*[%％년월]))?)/);
    if (!m) return null;
    var BIG = { '조': 1e12, '억': 1e8, '만': 1e4 }, SMALL = { '천': 1000, '백': 100, '십': 10 };
    var total = 0, part = 0, re = /([0-9]+(?:\.[0-9]+)?)|(천|백|십)|(조|억|만)/g, x, last = null;
    while ((x = re.exec(m[2]))) {
      if (x[1]) { if (last !== null) part += last; last = Number(x[1]); }
      else if (x[2]) { part += (last === null ? 1 : last) * SMALL[x[2]]; last = null; }
      else { total += (part + (last === null ? 0 : last)) * BIG[x[3]]; part = 0; last = null; }
    }
    total += part + (last === null ? 0 : last);
    return m[1] ? -total : total;
  }
  function amountToJo(str) {
    var v = koAmount(str);
    return v === null ? null : v / 1e12;
  }
  function currencyOf(t) {
    var m = String(t || '').match(/(달러|엔화|엔(?![가-힣])|유로|위안|파운드)/);
    return m ? (m[1] === '엔화' ? '엔' : m[1]) : '원';
  }
  /** 같은 기준값(base)·통화(cur)끼리만 비교할 수 있게 함께 돌려준다 */
  function moneyValue(base, cur) {
    var a = Math.abs(base);
    var sc = a >= 1e12 ? [1e12, '조 '] : (a >= 1e8 ? [1e8, '억 '] : (a >= 1e4 ? [1e4, '만 '] : [1, '']));
    return { n: Math.round(base / sc[0] * 100) / 100, unit: sc[1] + cur, kind: 'money', base: base, cur: cur, scale: sc[0] };
  }
  function numFromValue(str) {
    var t0 = trim(str);
    if (!t0) return null;
    function mk(n, unit, kind) { return isFinite(n) ? { n: n, unit: unit, kind: kind, base: n, cur: unit } : null; }
    var sign = /^[^0-9]*[-−△]\s*[0-9]/.test(t0) ? -1 : 1;
    var pct = t0.match(/([0-9][0-9,.]*)\s*(%|％|퍼센트)/);
    if (pct) return mk(sign * numOf(pct[1]), '%', 'pct');
    /* '13만 명'처럼 돈이 아닌 큰 수 */
    var cntBig = t0.match(/[0-9천백십조억만,.\s]*(?:조|억|만)\s*[0-9천백십,.]*\s*(명|개|건|대|톤|곳)(?![가-힣])/);
    if (cntBig) { var cv = koAmount(t0); if (cv !== null) return mk(cv, cntBig[1], 'count'); }
    if (/[0-9천백십]\s*(조|억|만)/.test(t0)) { var v = koAmount(t0); if (v !== null) return moneyValue(v, currencyOf(t0)); }
    var won = t0.match(/([0-9][0-9,.]*)\s*(원|달러|유로|위안|엔(?![가-힣]))/);
    if (won) return moneyValue(sign * numOf(won[1]), currencyOf(won[0]));
    var cnt = t0.match(/([0-9][0-9,.]*)\s*(명|개|건|대|톤|배|포인트|곳)/);
    if (cnt) return mk(sign * numOf(cnt[1]), cnt[2], 'count');
    var yr = t0.match(/^(\d{4})\s*년/);
    if (yr) return mk(Number(yr[1]), '년', 'year');
    var only = t0.match(/^[-−△]?\s*([0-9][0-9,.]*)$/);
    if (only) return mk(sign * numOf(only[1]), '', 'count');
    return null;
  }
  /** 두 값을 같은 단위로 맞춘다. 통화·단위가 다르면 null (비교하지 않는다) */
  function alignPair(a, b) {
    if (!a || !b || a.kind === 'year' || b.kind === 'year') return null;
    if (a.kind !== b.kind || a.cur !== b.cur) return null;
    if (a.kind !== 'money') return [a, b];
    var big = Math.abs(a.base) >= Math.abs(b.base) ? a : b;
    return [a, b].map(function (v) {
      return { n: Math.round(v.base / big.scale * 100) / 100, unit: big.unit, kind: 'money', base: v.base, cur: v.cur, scale: big.scale };
    });
  }
  /** KPI 표시용: "333.61조 원" → {value:"333.61조", unit:"원"} */
  function splitQty(str) {
    var t = trim(str);
    var m = t.match(/^(.+?)\s*((?:원|달러|%|％|개|명|건|대|톤|배|포인트|년|분|회|곳))$/);
    if (m && m[1]) return { value: m[1].trim(), unit: m[2].trim() };
    return { value: t, unit: '' };
  }
  function qtyParts(raw) {
    var sp = splitQty(raw);
    return { value: sp.value, unit: sp.unit };
  }

  /* ============================================================ ① SPEC */
  var STOP_TAIL = /(만들어\s*줘|만들어\s*주세요|만들어\s*줄래|제작해\s*줘|제작해\s*주세요|작성해\s*줘|작성해\s*주세요|정리해\s*줘|정리해\s*주세요|뽑아\s*줘|생성해\s*줘|만들어|부탁\s*드립니다|해\s*주세요|해줘|주세요|줘)$/;
  var FORMAT_WORD = /(파워포인트|프레젠테이션|발표\s*자료|발표자료|슬라이드|ppt|pptx|덱|보고서|보고\s*자료)$/i;

  function cleanTopic(raw) {
    var t = trim(raw);
    /* 따옴표로 감싼 주제·아이디어가 있으면 그것을 주제로 쓴다 */
    var qt = t.match(/["“'‘「『]([^"”'’」』\[\]]{1,40})["”'’」』]/);
    if (qt && trim(qt[1]).length >= 2 && !/^(?:만들어|부탁|주세요|네|아니)/.test(trim(qt[1]))) return trim(qt[1]);
    /* 첫 문장(핵심 요청)만 사용 — 뒤 문장은 조건/지시 */
    var first = t.split(/\n|(?<=[.!?])\s/)[0].replace(/[.。!?]\s*$/, '');
    t = first;
    t = t.replace(/^\s*(?:첨부(?:한|된|해\s*준)?|올린|아래의|이)\s+/, '');
    t = t.replace(/^(?:초보자용|기업용|공식\s*기업용|심층\s*리서치로|스토리텔링\s*구조로|TED\s*강연\s*스타일로)\s*/i, '');
    for (var i = 0; i < 4; i++) {
      t = t.replace(/(?:을|를|의)?\s*(?:\d+\s*(?:장|페이지|슬라이드|컷|p\.?))\s*(?:짜리|분량)?/gi, ' ');
      t = t.replace(/^\s*(?:총|약)?\s*/,'');
      t = t.replace(STOP_TAIL, '').replace(/[\s,·]+$/, '');
      t = t.replace(/(?:으로|로)?\s*$/,'');
      var before = t;
      t = t.replace(/(?:\s+(?:보고서|보고\s*자료|성과\s*보고|실적\s*보고|보고|발표자료|발표\s*자료|자료|문서|제안서|기획서|프레젠테이션|슬라이드|덱))\s*$/i, '');
      t = t.replace(/\s*(?:ppt|pptx|파워포인트)\s*$/i, '');
      t = t.replace(/\s+\d+\s*(?:장|페이지|슬라이드|컷)\s*$/i, '');
      t = t.replace(/\s*자료(?:로|를|의|은|는)?\s*/g, ' ');
      t = t.replace(/\s*(?:에\s*대한|에\s*관한|관한)\s*/g, ' ');
      t = t.replace(/\s*(?:전체|공식|기업용|초보자용)\s*/gi, ' ');
      t = t.replace(/\s*(?:ppt|pptx|프레젠테이션)\s*(?:를|을|의|로|은|는)?\s*/gi, ' ');
      t = t.replace(/\s*슬라이드별(?:로)?\s*/gi, ' ');
      t = t.replace(/\s*(?:TED\s*강연처럼|TED처럼)\s*/gi, ' ');
      t = t.replace(/\s*(?:을|를|의|은|는)\s*$/, '');
      t = t.replace(/^\s*[\"'“”‘’「」『』]+|[\"'“”‘’「」『』]+\s*$/g, '');
      t = trim(t);
      if (t === before) break;
    }
    /* 비교 표현 끝의 '비교' 제거(별도 필드로 보관) */
    t = t.replace(/\s*(?:비교\s*분석|비교|차이\s*점?|차이)\s*$/,'').trim();
    return t || trim(raw).slice(0, 40);
  }

  /* ================================================== 6대 발표 포맷 */
  var FORMATS = [
    { id: 'ted', label: '완벽한 프레젠테이션', sub: 'TED 강연형', badge: 'TED 강연', sample: '인공지능 교육',
      desc: '오프닝 질문 → 핵심 메시지 → 예시 → 데이터 → 비유 → 시각자료 → CTA',
      template: function (t) { return '"' + t + '"에 대한 전체 PPT를 슬라이드별로 만들어줘. 제목, 핵심, 예시, 데이터, 비유, 시각자료 제안과 CTA 마무리까지 넣어줘. TED강연처럼 구성해줘'; },
      test: /(TED\s*강연|TED|강연처럼|강연\s*구성|시각\s*자료\s*제안|완벽한\s*프레젠테이션)/i },
    { id: 'deep_research', label: '심층 리서치', sub: '통계·사례·인용·출처', badge: '심층 리서치', sample: '인공지능 교육',
      desc: '핵심 결론 → 실제 통계 → 사례 연구 → 인용구 → 적용 예시 → 출처',
      template: function (t) { return '심층 리서치로 "' + t + '"에 대한 PPT를 만들어 줘. 실제 통계, 사례 연구, 전문가 인용구, 예시를 넣고 신뢰할 수 있는 출처와 참고 문헌까지 포함해 설득력 있게 구성해 줘'; },
      test: /(심층\s*리서치|심층\s*조사|사례\s*연구|전문가\s*인용|인용구|참고\s*문헌|설득력\s*있게)/ },
    { id: 'eli10', label: '쉬운 설명', sub: '10살 눈높이', badge: '쉬운 설명', sample: '인공지능 교육',
      desc: '큰 질문 → 쉬운 설명 → 일상 비유 → 단계별 논리 → 예시 → 정리·퀴즈',
      template: function (t) { return '초보자용 "' + t + '" PPT를 만들어줘. 복잡한 개념을 쉬운 설명, 비유, 단계별 논리로 풀어 10살 아이도 이해할 만큼 명확하게 구성해 줘'; },
      test: /(초보자용|초보자|10살|열\s*살|아이도\s*이해|쉬운\s*설명|쉽게\s*설명|단계별\s*논리)/ },
    { id: 'pitch', label: '투자자용 피치덱', sub: '문제→해결→시장→재무', badge: 'IR PITCH', sample: '반려동물 원격 진료 구독 플랫폼',
      desc: '표지 → 문제 → 해결 → 시장 → 제품 → 수익 → 경쟁 → 재무 → 팀 → 대본',
      template: function (t) { return '내 비즈니스 "' + t + '"의 투자자용 피치덱을 만들어 줘. 문제, 해결책, 시장 규모, 제품, 수익 모델, 경쟁 우위, 재무 예측, 팀 소개와 최종 발표 대본까지 포함해 줘'; },
      test: /(투자자용|피치덱|피치\s*덱|피치(?:\s|$)|수익\s*모델|시장\s*규모|경쟁\s*우위|재무\s*예측|팀\s*소개|최종\s*발표\s*대본)/ },
    { id: 'corporate', label: '기업용 프레젠테이션', sub: '이사회 보고·SWOT', badge: '이사회 보고', sample: '인공지능 교육',
      desc: '경영진 요약 → 트렌드 → 데이터 → 지표 표 → SWOT → 리스크 → 로드맵',
      template: function (t) { return '"' + t + '"에 대한 공식 기업용 PPT를 만들어 줘. 전문적인 어조로 차트, 표, SWOT 분석, 트렌드, 전망과 데이터 기반 제안까지 넣어 이사회 보고용으로 구상해 줘'; },
      test: /(기업용|이사회|SWOT|경영진\s*요약|공식\s*기업|전문적인\s*어조|지속가능성|존망|데이터\s*기반\s*제안)/i },
    { id: 'storytelling', label: '스토리텔링', sub: '후킹→갈등→여정→인사이트→CTA', badge: '스토리텔링', sample: '인공지능 교육',
      desc: '후킹 → 갈등 → 여정 → 인사이트 → 변화 → CTA',
      template: function (t) { return '후킹, 갈등, 여정, 인사이트, 변화 CTA 구조로 "' + t + '" PPT를 감성적이고 설득력 있게 만들어 줘'; },
      test: /(스토리텔링|후킹|갈등|여정|인사이트|감성적|변화\s*CTA)/ }
  ];
  var FORMAT_BY_ID = {};
  FORMATS.forEach(function (f) { FORMAT_BY_ID[f.id] = f; });
  function formatInfo(id) { return FORMAT_BY_ID[id] || null; }
  function detectFormat(raw) {
    var t = s(raw);
    if (!t) return null;
    var best = null, bestSc = 0;
    FORMATS.forEach(function (f) {
      var m = t.match(new RegExp(f.test.source, 'gi'));
      var sc = m ? m.length : 0;
      if (f.id === 'ted' && /TED/i.test(t)) sc += 6;
      if (f.id === 'deep_research' && /심층\s*리서치/.test(t)) sc += 4;
      if (f.id === 'eli10' && /초보자용|10살/.test(t)) sc += 4;
      if (f.id === 'pitch' && /투자자용|피치덱/.test(t)) sc += 4;
      if (f.id === 'corporate' && /기업용|이사회|SWOT/i.test(t)) sc += 4;
      if (f.id === 'storytelling' && /스토리텔링|후킹/.test(t)) sc += 4;
      if (sc > bestSc) { bestSc = sc; best = f; }
    });
    return best;
  }
  function hasTopicPlaceholder(raw) { return /\[(주제|아이디어)\]/.test(s(raw)); }
  function fillFormatPrompt(id, topic) {
    var f = formatInfo(id);
    if (!f) return '';
    var t = trim(topic).replace(/^\[(주제|아이디어)\]$/, '');
    return f.template(t || f.sample || '인공지능 교육');
  }

  var KO_NUM = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10 };
  var MIN_SLIDES = 3, MAX_SLIDES = 30;
  /** 사용자가 적은 장수 그대로 (없으면 0) */
  function requestedCount(raw) {
    var m = raw.match(/(\d+)\s*(?:장|페이지|슬라이드|컷)(?!점)/) || raw.match(/(?:총|약|딱)\s*(\d+)\s*(?:$|[.,\n])/);
    if (m) return parseInt(m[1], 10);
    var k = raw.match(/(?:^|\s)(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:장|페이지)(?![가-힣]*점)/);
    return k ? KO_NUM[k[1]] : 0;
  }
  function parseSlideCount(raw) {
    var n = requestedCount(raw);
    if (!n) return 9;
    return Math.max(MIN_SLIDES, Math.min(MAX_SLIDES, n));
  }

  function detectIntent(raw, topic, compare) {
    var t = raw;
    if (compare.length >= 2 || /비교|차이|대비|경쟁(?!사)/.test(t)) return { id: 'compare', label: '비교 분석 보고' };
    if (/성과|캠페인|마케팅|프로모션|출시|런칭|판촉/.test(t)) return { id: 'campaign', label: '캠페인·성과 보고' };
    if (/정책|규제|법안|법률|정부|공공|이슈|브리핑|대책|지원금|세제|의무화|가이드라인|개정안/.test(t)) return { id: 'policy', label: '정책·이슈 브리핑' };
    if (/기술|제품|플랫폼|솔루션|아키텍처|스펙|신제품|모델|로봇|배터리|앱\s*개발|소프트웨어|\bAI\b/i.test(t)) return { id: 'tech', label: '기술·제품 소개' };
    if (/투자|ir\b|실적|재무|기업\s*가치|밸류|배당/.test(t.toLowerCase())) return { id: 'invest', label: '투자·실적 보고' };
    if (/전략|제안서|제안|기획서|사업\s*계획|로드맵|개선안|실행\s*계획|진출/.test(t)) return { id: 'strategy', label: '전략·제안 보고' };
    if (/시장|산업|동향|트렌드|추세|전망|현황/.test(t)) return { id: 'market', label: '시장·산업 동향 보고' };
    if (/리뷰|회고|프로젝트\s*결과|진행\s*현황/.test(t)) return { id: 'review', label: '프로젝트 리뷰' };
    if (/요약|정리|브리핑/.test(t)) return { id: 'summary', label: '핵심 요약' };
    return { id: 'general', label: '전략 보고' };
  }

  function detectAudience(raw) {
    if (/임원|경영진|대표|CEO|CTO|CFO|이사회|투자자/.test(raw)) return { id: 'exec', label: '임원·경영진' };
    if (/고객|소비자|고객사|파트너/.test(raw)) return { id: 'customer', label: '고객·파트너' };
    if (/팀|실무|담당자|내부\s*공유/.test(raw)) return { id: 'team', label: '내부 실무팀' };
    return { id: 'leader', label: '의사결정자·실무 리더' };
  }

  function detectTone(raw) {
    if (/간결|짧게|핵심만|군더더기/.test(raw)) return '간결·핵심 중심';
    if (/캐주얼|친근|편하게|쉽게/.test(raw)) return '친근·쉬운 설명';
    if (/격식|공식|포멀/.test(raw)) return '격식체·공식 보고';
    return '실무 보고체 · 단정적 결론 중심';
  }

  function extractMustInclude(raw, topic) {
    var out = [];
    function add(x) {
      x = trim(x).replace(/^[\-•·*①-⑩\d.)\]]+\s*/, '').replace(/^['"“”]|['"“”]$/g, '');
      x = x.replace(/(?:을|를|은|는)?\s*(?:반드시|꼭|필히)?\s*(?:포함(?:해|하여|해서)?|넣어(?:줘|주세요)|추가해(?:줘|주세요)|언급해(?:줘|주세요)|다뤄(?:줘|주세요)).*$/, '').trim();
      x = x.replace(/\s*(?:중심으로|중심|중점적으로|중점|강조해서|강조해|위주로|위주)\s*$/, '').trim();
      x = x.replace(/^(?:그리고|또|및|와|과)\s+/, '').replace(/^['"“”]|['"“”]$/g, '').trim();
      if (x.length < 2 || x.length > 26) return;
      if (/^(PPT|ppt|슬라이드|장|페이지|보고서|만들어|작성)$/.test(x)) return;
      if (out.some(function (o) { return o.keyword === x; })) return;
      out.push({ keyword: x, raw: x });
    }
    /* '~ 포함/넣어/필수' 구절 앞의 목록 */
    var m = raw.match(/([^.\n]{2,160}?)\s*(?:을|를|은|는)?\s*(?:반드시|꼭|필히)?\s*(?:포함(?:해|하여|해서|한|된)?|넣어(?:줘|주세요)|추가해(?:줘|주세요))/);
    if (m) {
      m[1].split(/\s*(?:,|·|\/|그리고|및|\n)\s*/).forEach(function (part) {
        var p = part.replace(/^.*?(?:에\s*)?(?:대한|관한)\s*/, '');
        if (p.length > 1) add(p);
      });
    }
    /* '필수' / '꼭' 뒤의 항목 */
    var m2 = raw.match(/(?:필수(?:로)?|반드시|꼭)\s*[:：]?\s*([^.\n]{2,120})/);
    if (m2) m2[1].split(/\s*(?:,|·|\/|및)\s*/).forEach(add);
    /* '~ 중심/강조/중점' */
    var m3 = raw.match(/([가-힣A-Za-z0-9\s]{2,24}?)\s*(?:을|를)?\s*(?:중심(?:으로)?|중점(?:으로|적)?|강조(?:해서|해)?|위주로)/g);
    if (m3) m3.slice(0, 3).forEach(function (seg) { add(seg); });
    return out.slice(0, 6);
  }

  function extractOutline(raw) {
    var out = [];
    var numberLines = raw.split(/\n/).map(function (l) { return trim(l); }).filter(function (l) { return /^(\d+[.)]|[①-⑩]|[-•*])\s*\S/.test(l); });
    if (numberLines.length >= 2) {
      numberLines.forEach(function (l) { out.push(trim(l.replace(/^(\d+[.)]|[①-⑩]|[-•*])\s*/, ''))); });
      return out.filter(function (x) { return x.length >= 2 && x.length <= 28; }).slice(0, 7);
    }
    var inline = raw.match(/(?:목차|순서|구성|차례)\s*[:：]\s*([^.\n]{3,160})/);
    if (inline) {
      return inline[1].split(/\s*(?:→|->|,|·|\/|및|그다음|다음으로)\s*/).map(function (x) { return trim(x); })
        .filter(function (x) { return x.length >= 2 && x.length <= 28; }).slice(0, 7);
    }
    return out;
  }

  function extractConditions(raw, slideCount) {
    var out = [];
    var cleaned = raw.replace(/\d+\s*(?:장|페이지|슬라이드|컷)/g, ' ').replace(/20\d\d\s*년/g, ' ');
    var re = /(예산|기간|일정|기한|마감|채널|타깃|타겟|담당|주\s*1회|월\s*1회|\d+\s*(?:개월|주일|주차|일|명|개|회|%|％|억|만원|천만원|원))/g;
    var m;
    while ((m = re.exec(cleaned)) && out.length < 4) {
      var start = Math.max(0, m.index - 10), end = Math.min(cleaned.length, m.index + 20);
      var seg = trim(cleaned.slice(start, end)).replace(/^[\s,·]+|[\s,·]+$/g, '');
      if (seg.length >= 2 && !out.some(function (o) { return o.indexOf(seg.slice(0, 8)) >= 0; })) out.push(seg);
    }
    return out;
  }

  function detectTheme(raw) {
    if (/버건디|와인|버건드/.test(raw)) return 'burgundy';
    if (/딥\s*네이비|네이비|\bir\b/i.test(raw)) return 'navy';
    if (/에메랄드|그린/.test(raw)) return 'emerald';
    if (/코발트|블루/.test(raw)) return 'cobalt';
    if (/오커|브라운|따뜻한/.test(raw)) return 'ochre';
    if (/모노|흑백|미니멀/.test(raw)) return 'mono';
    return '';
  }

  function parseSpec(prompt, formatId) {
    var raw = trim(prompt);
    var topic = cleanTopic(raw);
    var fmt = (formatId && formatId !== 'auto') ? formatInfo(formatId) : null;
    if (!fmt) fmt = detectFormat(raw);
    var compare = [];
    if (ATC.websearch && ATC.websearch.splitTargets) {
      compare = (ATC.websearch.splitTargets(raw, { title: topic }) || []).slice(0, 4);
    }
    if (!compare.length) {
      var m = raw.match(/([가-힣A-Za-z0-9][^\s,·\/]{1,14})\s*(?:vs\.?|VS\.?|와|과)\s*([가-힣A-Za-z0-9][^\s,·\/]{1,14})\s*(?:비교|차이|대비)/);
      if (m) compare = [m[1].replace(/(?:와|과)$/, ''), m[2].replace(/(?:와|과)$/, '')];
    }
    var slideCount = parseSlideCount(raw);
    var purpose = detectIntent(raw, topic, compare);
    var audience = detectAudience(raw);
    var tone = detectTone(raw);
    var yr = raw.match(/(20\d\d)\s*년/);
    var year = yr ? yr[1] : '';
    var mustInclude = extractMustInclude(raw, topic);
    if (fmt) {
      /* 6대 포맷 템플릿에 이미 들어 있는 섹션 이름은 '필수 포함 항목'으로 중복 계산하지 않는다 */
      var fmtWords = /^(제목|핵심|예시|예시\s*연구|데이터|비유|비유\s*메타포|시각\s*자료|시각\s*자료\s*제안|CTA|CTA\s*마무리|마무리|문제|해결책|해결|시장\s*규모|제품|수익\s*모델|경쟁\s*우위|재무\s*예측|팀\s*소개|발표\s*대본|최종\s*발표\s*대본|SWOT|SWOT\s*분석|트렌드|전망|통계|실제\s*통계|사례\s*연구|전문가\s*인용구|인용구|참고\s*문헌|출처|후킹|갈등|여정|인사이트|변화|변화\s*CTA|쉬운\s*설명|일상\s*비유|단계별\s*논리|논리|퀴즈|복습|한눈에\s*정리)/;
      mustInclude = mustInclude.filter(function (m) {
        var k = trim(m.keyword).replace(/\s*까지$/, '').replace(/\s*(?:와|과)\s+.*$/, '');
        return !fmtWords.test(m.keyword) && !fmtWords.test(k) && !/시각\s*자료\s*제안|CTA\s*마무리|발표\s*대본까지|참고\s*문헌까지/.test(m.keyword);
      });
    }
    var outline = extractOutline(raw);
    var conditions = extractConditions(raw, slideCount);
    var title = topic;
    if (compare.length >= 2 && !/vs|VS/.test(title)) title = compare.join(' vs ') + ' 비교';
    if (purpose.id === 'compare' && compare.length >= 2 && /비교\s*$/.test(title)) title = title.replace(/\s*비교\s*$/, '') + ' 비교';
    return {
      raw: raw, topic: topic, title: title, compare: compare, slideCount: slideCount, requestedCount: requestedCount(raw),
      purpose: purpose, audience: audience, tone: tone, year: year,
      mustInclude: mustInclude, outline: outline, conditions: conditions,
      themeHint: detectTheme(raw),
      format: fmt ? { id: fmt.id, label: fmt.label, sub: fmt.sub, badge: fmt.badge } : null,
      topicPlaceholder: hasTopicPlaceholder(raw),
      wantsChart: /차트|그래프|시각화/.test(raw),
      wantsTable: asksTable(raw),
      wantsTimeline: /일정|로드맵|타임라인|단계별|추진\s*계획/.test(raw)
    };
  }

  /* ===================================================== ① RESEARCH AGENT */
  function extractKeywords(topic) {
    var stop = /^(그리고|또는|대한|관한|위한|통한|있는|없는|하는|되는|통해|대해|vs|VS|비교|분석|보고|보고서|자료|현황|동향|전망|전략|제안|사례|요약|정리|소개|개요|핵심|주요|최신|신규|새로운)$/;
    return trim(topic).split(/\s+/).map(function (w) { return w.replace(/[.,!?()\[\]"'“”‘’]/g, ''); })
      .filter(function (w) { return w.length >= 2 && !stop.test(w); }).slice(0, 6);
  }

  /* 웹검색용 안전 제목 — '성과/결과/효과'의 '과'에서 검색어가 갈리지 않게 뺀다 */
  function searchSafeTitle(topic) {
    return trim(topic.replace(/(성과|결과|효과)(?=\s|$)/g, ' ').replace(/\s+/g, ' ')) || trim(topic);
  }
  function brandOf(specOrTopic) {
    var t = typeof specOrTopic === 'string' ? specOrTopic : ((specOrTopic && specOrTopic.topic) || '');
    var generic = /^(신메뉴|출시|캠페인|성과|보고|보고서|전략|방안|개선|분석|동향|트렌드|추세|전망|현황|시장|산업|리뷰|요약|정리|비교|및|그리고|주요|기업|업계|경쟁|경쟁사|최신|최근|뉴스|국내|글로벌|세계|국제|한국|미국|중국|일본|우리나라|정부|정부의|정책|규제|브리핑|발표|발표자료|소개|제안|제안서|기획|기획서|계획|실행|진출|사례|핵심|신규|차세대|미래|기술|제품|아이템|조사|리서치|데이터|통계|규모|비중|실적|이슈|대책|지원|운영)$/;
    var words = trim(t).split(/\s+/).filter(function (w) {
      var x = w.replace(/[.,!?()"'“”‘’]/g, '').replace(/(?:의|은|는|이|가|을|를|에|에서|으로|로|와|과)$/, '');
      return x.length >= 2 && !/^(?:19|20)\d\d\s*년?$/.test(x) && !/^\d+$/.test(x) && !generic.test(x);
    });
    if (words.length) return words[0].replace(/[.,!?]$/, '');
    var fallback = trim(t).replace(/^(?:19|20)\d\d\s*년?\s*/, '').split(/\s+/)[0];
    return fallback || trim(t).slice(0, 12);
  }
  function entityTitle(topic, purpose) {
    return brandOf(topic);
  }

  function mergeWeb(a, b) {
    if (!a) return b || null;
    if (!b) return a;
    var out = {
      mode: a.mode, topic: a.topic, queries: (a.queries || []).concat(b.queries || []),
      items: uniqBy((a.items || []).concat(b.items || []), function (x) { return x.url || x.title; }).slice(0, 24),
      figures: uniqBy((a.figures || []).concat(b.figures || []), function (x) { return x.label; }).slice(0, 24),
      sections: uniqBy((a.sections || []).concat(b.sections || []), function (x) { return (x.page || '') + '::' + (x.heading || ''); }).slice(0, 14),
      stats: (a.stats || []).concat(b.stats || []),
      targets: (a.targets && a.targets.length ? a.targets : b.targets) || [],
      compare: a.compare || b.compare || null,
      providers: [].concat(a.providers || [], b.providers || []),
      errors: (a.errors || []).concat(b.errors || []),
      attempted: !!(a.attempted || b.attempted)
    };
    /* provider 요약 병합 */
    var pm = {};
    out.providers.forEach(function (p) {
      var k = p.label;
      if (!pm[k]) pm[k] = { id: p.id, label: p.label, ok: p.ok, count: 0, ms: 0, status: p.status, error: p.error };
      pm[k].count += p.count || 0;
      if ((p.status === 'ok' || p.count > 0)) { pm[k].status = 'ok'; pm[k].ok = true; }
      if (pm[k].count > 0) pm[k].error = '';
    });
    out.providers = Object.keys(pm).map(function (k) { return pm[k]; });
    return out;
  }

  function sourcesOf(web, attachments) {
    var out = [];
    (web && web.items || []).forEach(function (it) {
      if (!it || !it.url) return;
      out.push({ title: cut(it.title || it.url, 70), url: it.url, provider: it.provider || '웹', date: it.date || '' });
    });
    (web && web.figures || []).forEach(function (f) {
      if (f && f.url) out.push({ title: cut(f.source || f.provider || '자료', 70), url: f.url, provider: f.provider || '웹', date: '' });
    });
    (web && web.sections || []).forEach(function (x) {
      if (x && x.url) out.push({ title: cut(x.page || x.heading || '자료', 70), url: x.url, provider: x.provider || '웹', date: '' });
    });
    out = uniqBy(out, function (x) { return x.url; });
    (attachments && attachments.files || []).forEach(function (f) {
      out.push({ title: f.name, url: '첨부 파일', provider: '첨부파일', date: '' });
    });
    return out.slice(0, 20);
  }

  /* --------------------------------------------------- 첨부 파일 분석 */
  function parseCellNum(v) {
    var t = String(v === null || v === undefined ? '' : v).trim().replace(/[₩$원,%％\s]/g, '');
    /* 회계 표기: (1,234) · △1,234 · −1,234 는 음수다 */
    var neg = /^\(.+\)$/.test(t) || /^[△−-]/.test(t);
    t = t.replace(/[()△−]/g, '').replace(/^[-+]/, '');
    if (!t || !/^[0-9]+(\.[0-9]+)?$/.test(t)) return null;
    var n = Number(t);
    return isFinite(n) ? (neg ? -n : n) : null;
  }
  var MONTH_RE = /^(\d{1,2}월|월|\d{1,2}분기|Q[1-4]|20\d\d년?|\d{4}[-.\/]\d{1,2})/i;

  var TOTAL_ROW_RE = /^(합계|총계|소계|총합|누계|계|평균|total|sum|average|subtotal|grandtotal)$/i;
  /* 더하면 안 되는 열: 연도·번호·코드 */
  var ID_COL_RE = /^(연도|년도|년|번호|순번|no\.?|id|코드|.*(?:코드|번호)|사번|학번)$/i;
  /* 합계 대신 평균으로 봐야 하는 열: 비율·점수·단가 */
  var RATE_COL_RE = /(률|율|비중|점수|평점|평균|단가|%|％|온도)\s*(?:\(.*\))?$/;
  /** 줄 하나가 기간(월·분기·연도)인 표인지 */
  function isPeriod(v) { return /^(\d{1,2}월|\d{1,2}분기|Q[1-4]|(?:19|20)\d\d년?(?:\s*\d{1,2}(?:월|분기))?|(?:19|20)\d\d[-.\/]\d{1,2}(?:[-.\/]\d{1,2})?)$/i.test(trim(v)); }
  function bestTable(att) {
    var list = (att && att.tables) || [];
    return list.filter(function (t) { return !!t.summary; })[0] || list[0] || null;
  }

  function analyzeAttachments(parsed) {
    var out = { files: [], tables: [], docs: [], images: [], stats: [], bullets: [], hasContent: false };
    if (!parsed) return out;
    out.files = (parsed.files || []).map(function (f) { return { name: f.name, kind: f.kind, ok: f.ok, note: f.note || '', error: f.error || '' }; });
    (parsed.images || []).forEach(function (img) {
      if (img) out.images.push({ name: img.name, width: img.width, height: img.height, dataUrl: img.dataUrl });
    });
    (parsed.tables || []).forEach(function (t, idx) {
      var headers = (t.headers || []).map(function (h, hi) { return trim(h) || ('열' + (hi + 1)); });
      var rows = (t.rows || []).filter(function (r) { return r && r.some(function (c) { return trim(c) !== ''; }); })
        .map(function (r) { return r.map(function (c) { return trim(c); }); });
      /* '합계·평균' 줄이 섞여 있으면 두 번 더해진다 → 집계에서 뺀다 */
      var before = rows.length;
      var dataRows = rows.filter(function (r) {
        var firstText = r.filter(function (c) { return c !== '' && parseCellNum(c) === null; })[0] || '';
        return !TOTAL_ROW_RE.test(firstText.replace(/\s+/g, ''));
      });
      if (dataRows.length) rows = dataRows;
      if (rows.length < before) out.bullets.push((t.source || t.name || '표') + '의 합계·평균 줄 ' + (before - rows.length) + '개는 중복 계산을 막으려고 집계에서 제외했다');
      if (headers.length < 2 || rows.length < 1) return;
      var numCols = [];
      headers.forEach(function (h, ci) {
        var vals = rows.map(function (r) { return parseCellNum(r[ci]); });
        var ok = vals.filter(function (v) { return v !== null; });
        if (!ID_COL_RE.test(h) && vals.length && ok.length >= Math.max(Math.min(2, vals.length), Math.ceil(vals.length * 0.6))) numCols.push({ ci: ci, name: h, values: vals });
      });
      var catCol = 0;
      for (var ci = 0; ci < headers.length; ci++) {
        if (!numCols.some(function (n) { return n.ci === ci; }) && !(ID_COL_RE.test(headers[ci]) && !rows.every(function (r) { return isPeriod(r[ci]); }) && ci < headers.length - 1)) { catCol = ci; break; }
      }
      var tbl = { index: idx, name: t.name, source: t.source || String(t.name || '').split(' · ')[0], sheet: t.sheet || '', headers: headers, rows: rows, numCols: numCols, catCol: catCol, catName: headers[catCol] || '구분' };
      tbl.timeRows = rows.length >= 3 && rows.filter(function (r) { return isPeriod(r[catCol]); }).length >= Math.ceil(rows.length * 0.8);
      /* 월/분기 열 이름이 있으면 시계열 추이 + 행별 합계 컬럼을 만든다 */
      var monthCols = numCols.filter(function (n) { return MONTH_RE.test(n.name); });
      if (monthCols.length >= 3) {
        tbl.monthCols = monthCols.map(function (n) { return n.ci; });
        tbl.trend = {
          cats: monthCols.map(function (n) { return n.name.replace(/\s*실적$|매출$/,''); }),
          values: monthCols.map(function (n) { return n.values.reduce(function (a, v) { return a + (v || 0); }, 0); }),
          label: /분기|Q[1-4]/i.test(monthCols[0].name) ? '분기별' : (/^(19|20)\d\d년?$/.test(monthCols[0].name) ? '연도별' : '월별')
        };
        var isHalf = monthCols.length === 6 && /^0?1월/.test(monthCols[0].name) && /^0?6월/.test(monthCols[5].name);
        var baseM = (String(t.name || '') + ' ' + String(t.source || '')).match(/(매출|판매|비용|생산|수출|이용|가입|실적)/);
        var totalName = (isHalf ? '상반기 ' : (monthCols.length === 12 && /^0?1월/.test(monthCols[0].name) ? '연간 ' : '')) + (baseM ? baseM[1] + ' ' : '') + '합계';
        var totalVals = rows.map(function (r, ri) {
          return monthCols.reduce(function (a, c) { return a + (c.values[ri] || 0); }, 0);
        });
        tbl.computedTotal = { ci: -1, name: totalName, values: totalVals };
      }
      /* 주요 수치 컬럼 선택: 계산 합계 > 금액/수량성 이름 > 가장 큰 합계 */
      var primary = null;
      var prefRe = /(매출|금액|합계|총계|수량|판매|점수|건수|비용|이익|인원|값|실적)/;
      if (tbl.computedTotal) primary = tbl.computedTotal;
      numCols.forEach(function (n) { if (!primary && prefRe.test(n.name)) primary = n; });
      if (!primary && numCols.length) {
        primary = numCols.slice().sort(function (a, b) {
          var sa = Math.abs(a.values.reduce(function (x, v) { return x + (v || 0); }, 0));
          var sb = Math.abs(b.values.reduce(function (x, v) { return x + (v || 0); }, 0));
          return sb - sa;
        })[0];
      }
      if (primary) {
        tbl.primary = primary.ci;
        var isRate = primary.ci >= 0 && (RATE_COL_RE.test(primary.name) || rows.filter(function (r) { return /[%％]\s*$/.test(r[primary.ci]); }).length > rows.length / 2);
        var vals = primary.values.filter(function (v) { return v !== null; });
        var sum = vals.reduce(function (a, b) { return a + b; }, 0);
        var avg = vals.length ? sum / vals.length : 0;
        var maxV = Math.max.apply(null, vals), minV = Math.min.apply(null, vals);
        var maxIdx = primary.values.indexOf(maxV), minIdx = primary.values.indexOf(minV);
        var catName = headers[catCol] || '구분';
        var rowName = function (i) { return (rows[i] && rows[i][catCol]) || ('행 ' + (i + 1)); };
        tbl.summary = { sum: sum, avg: avg, max: maxV, min: minV, maxRow: rowName(maxIdx), minRow: rowName(minIdx), count: vals.length, primaryName: primary.name, catName: catName, isRate: isRate };
        if (!isRate) out.stats.push({ label: primary.name + (tbl.computedTotal ? '' : ' 합계'), value: fmt(sum, 0), note: tbl.source + ' · ' + catName + ' ' + vals.length + '개 합계' });
        out.stats.push({ label: catName + '당 평균', value: fmt(avg, 1), note: primary.name + ' 기준 · ' + vals.length + '개 평균' });
        out.stats.push({ label: primary.name + ' 최고', value: fmt(maxV, 0), note: rowName(maxIdx) + ' · 최저 ' + rowName(minIdx) + ' (' + fmt(minV, 0) + ')' });
        out.bullets.push(catName + ' 기준 ' + primary.name + ' 최고는 ' + rowName(maxIdx) + '(' + fmt(maxV, isRate ? 1 : 0) + '), 최저는 ' + rowName(minIdx) + '(' + fmt(minV, isRate ? 1 : 0) + ')');
        if (minV > 0 && maxV > minV) out.bullets.push('최고-최저 격차는 ' + ratioTxt(maxV, minV) + (tbl.timeRows ? ' — ' + rowName(minIdx) + '에 낮아진 원인을 확인한다' : ' — ' + rowName(maxIdx) + '의 방식 중 ' + rowName(minIdx) + '에 옮길 수 있는 것을 확인한다'));
      }
      out.tables.push(tbl);
    });
    out.docSections = [];
    (parsed.docs || []).forEach(function (doc) {
      docToSections(doc).forEach(function (x) { out.docSections.push(x); });
      var text = trim(doc.text || (doc.paragraphs || []).map(function (p) { return p.text || p; }).join(' '));
      var sentences = text.split(/(?<=[.!?。])\s+|\n+/).map(trim).filter(function (x) { return x.length >= 16 && x.length <= 220; });
      var numeric = sentences.filter(function (x) { return /[0-9][0-9,.]*\s*(%|％|조|억|만|원|달러|개|명|건|대|톤|배|포인트)/.test(x); });
      numeric.slice(0, 4).forEach(function (sent) {
        var mv = sent.match(/([0-9][0-9,.]*\s*(?:%|％|조|억|만|원|달러|개|명|건|대|톤|배|포인트))/);
        if (mv) out.stats.push({ label: cut(sent.replace(mv[0], '').replace(/\s+/g, ' '), 46), value: mv[1], note: (doc.name || '문서') + ' 발췌' });
      });
      out.docs.push({ name: doc.name || '문서', paragraphs: Math.min(99, (doc.paragraphs || []).length), numeric: numeric.length, lead: cut(numeric[0] || sentences[0] || '', 160), source: doc.source || doc.name });
    });
    out.hasContent = !!(out.tables.length || out.docs.length || out.images.length);
    return out;
  }

  /** 올린 문서를 소제목 단위 근거로 바꾼다 — 웹 자료와 같은 모양이라 카드·핵심 문장에 그대로 쓰인다 */
  function docToSections(doc) {
    var name = doc.name || '첨부 문서';
    var groups = [], cur = null;
    (doc.paragraphs || []).forEach(function (p) {
      var t = trim(p.text || p);
      if (!t) return;
      var isHead = !!p.level && t.length <= 60;
      if (isHead) { cur = { heading: t, sents: [] }; groups.push(cur); return; }
      if (!cur) { cur = { heading: '', sents: [] }; groups.push(cur); }
      t.split(/(?<=[.!?。])\s+/).forEach(function (sent) { sent = trim(sent); if (sent.length >= 6) cur.sents.push(sent); });
    });
    groups = groups.filter(function (g) { return g.sents.length; });
    /* 소제목이 없는 글은 세 문장씩 묶는다 */
    if (groups.length === 1 && groups[0].sents.length > 3) {
      var all = groups[0].sents, h = groups[0].heading; groups = [];
      for (var i = 0; i < all.length && groups.length < 24; i += 3) groups.push({ heading: i === 0 ? h : '', sents: all.slice(i, i + 3) });
    }
    return groups.slice(0, 24).map(function (g) {
      var hasNum = g.sents.some(function (x) { return /[0-9]/.test(x); });
      return {
        heading: cut(g.heading || g.sents[0], 28), lead: cut(g.sents.slice(0, 3).join(' '), 190),
        bullets: g.sents.slice(3, 6).map(function (x) { return cut(x, 150); }),
        page: name, url: '', provider: '첨부 ' + cut(name, 24), hasNumber: hasNum, fromDoc: true
      };
    });
  }

  async function visionDescribe(img, key) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 30000);
    var res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: '이 이미지의 핵심 내용을 한국어 두 문장으로 정리해 주세요. 숫자가 보이면 그대로 적어 주세요. 추측은 쓰지 마세요.' },
            { type: 'image_url', image_url: { url: img.dataUrl } }
          ]
        }]
      })
    });
    if (!res.ok) { clearTimeout(timer); throw new Error('HTTP ' + res.status); }
    var d = await res.json();
    clearTimeout(timer);
    return trim(((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || ''));
  }

  async function researchAgent(spec, attachmentsParsed, opts, emit) {
    var t0 = Date.now();
    emit('agent-start', { agent: 'research' });
    function log(text, tone) { emit('agent-log', { agent: 'research', text: text, tone: tone || '' }); }

    var keywords = extractKeywords(spec.topic);
    var targets = spec.compare && spec.compare.length >= 2 ? spec.compare : [];
    log('프롬프트 분석 — 주제 "' + spec.topic + '" · 비교 대상 ' + (targets.length ? targets.join(' vs ') : '없음') + ' · 키워드 ' + (keywords.join(', ') || '-'));
    if (spec.year) log('기준 연도: ' + spec.year + '년');

    /* 첨부를 먼저 읽어, 첨부 수치만으로 충분한 요청인지 판단한다 */
    var attPre = analyzeAttachments(attachmentsParsed);
    var hasNumericAtt = attPre.tables.some(function (t) { return !!t.summary; });
    var hasDocAtt = !!(attPre.docSections && attPre.docSections.length);
    var wantsResearch = /(시장|산업|동향|전망|트렌드|비교|경쟁|기업|브랜드|조사|검색|최신|뉴스)/.test(spec.raw) || (spec.format && spec.format.id === 'deep_research');
    var doWeb = opts.useWeb !== false && ATC.websearch && (!(hasNumericAtt || hasDocAtt) || wantsResearch);

    /* ---- 웹검색 ---- */
    var web = null;
    var entityTitles = [];
    if (doWeb) {
      var searchTitle = searchSafeTitle(spec.topic);
      var entity = targets.length >= 2 ? '' : entityTitle(spec.topic, spec.purpose);
      log('웹검색 채널: 위키백과(한/영) · Wikidata · Wikinews · Wikimedia Commons · OpenAlex · Crossref · Hacker News · World Bank WDI' +
        (opts.apiKey ? ' · OpenAI web_search_preview(BYOK)' : '') + ' · 로컬 서버(있으면: 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART)');
      log('정적 GitHub Pages에서는 CORS·키 제한으로 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART를 직접 호출하지 않고, 로컬 서버(python3 python/app.py --port 8080)에서만 통합 조회합니다', 'info');
      log('검색어: "' + searchTitle + '"' + (entity && entity !== searchTitle ? ' + 개체 검색 "' + entity + '"' : ''));
      var onProg = function (ev) {
        if (ev.stage === 'queries' && ev.queries && ev.queries.length) {
          log('질의 확정: ' + ev.queries.map(function (q) { return q.q; }).join(' / '));
        }
      };
      try {
        var planObj = { title: searchTitle, purpose: spec.purpose, keywords: keywords, compare: targets, topic: spec.topic, year: spec.year };
        var det0 = ATC.websearch.buildQueries(spec.raw, planObj);
        var coreQ = s(det0.topic || '').toLowerCase();
        var entInCore = entity && coreQ && (coreQ.indexOf(entity.toLowerCase()) >= 0 || entity.toLowerCase().indexOf(coreQ) >= 0);
        var searchJobs = [ATC.websearch.collect(spec.raw, planObj, { key: opts.apiKey, onProgress: onProg })];
        if (entity && entity !== searchTitle && !entInCore) searchJobs.push(ATC.websearch.collect(entity, { title: entity, purpose: spec.purpose, keywords: keywords }, {}));
        var res = await Promise.all(searchJobs.map(function (p) { return p.catch(function (e) { return null; }); }));
        var entityRes = res[1] || null;
        web = mergeWeb(res[0], entityRes);
        if (web) {
          var relItems = (entityRes && entityRes.items) || (web.items || []);
          entityTitles = uniqBy(relItems.filter(function (it) { return /위키백과|Wikidata/.test(it.provider || ''); }).map(function (it) { return it.title; }), function (x) { return x; }).slice(0, 8);
          if (entity) web = filterWebRelevant(web, entity, entityTitles);
        }
      } catch (e) {
        log('웹검색 실패: ' + (e.message || e) + ' — 공개 자료 없이 첨부·프레임으로 진행합니다.', 'warn');
        web = null;
      }
      if (web && web.providers && web.providers.length) {
        web.providers.forEach(function (p) {
          if (p.status === 'ok' && p.count > 0) log('  · ' + p.label + ' — ' + p.count + '건' + (p.ms ? ' (' + Math.round(p.ms) + 'ms)' : ''));
          else if (p.status === 'fail') log('  · ' + p.label + ' — 실패' + (p.error ? ': ' + cut(p.error, 60) : ''), 'warn');
        });
        var srcCount = 0, seen = {};
        (web.items || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
        (web.figures || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
        (web.sections || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
        srcCount = Object.keys(seen).length;
        log('웹검색 결과 — 출처 ' + srcCount + '건 · 수치 ' + (web.figures || []).length + '건 · 본문 섹션 ' + (web.sections || []).length + '개' +
          (web.compare ? ' · 비교 지표 ' + web.compare.rows.length + '개(' + web.compare.targets.join(' vs ') + ')' : '') + ' · ' + web.mode, 'ok');
        if (web.compare) {
          log('비교표 데이터: ' + web.compare.rows.map(function (r) { return r.metric + ' ' + r.values.join(' vs '); }).join(' · '));
        }
      } else {
        log('검색 결과 0건 — 수치를 지어내지 않고, 확인된 내용만 사용합니다.', 'warn');
      }
    } else if (opts.useWeb === false) {
      log('웹검색 건너뜀 (설정 꺼짐) — 첨부 파일과 요청 프레임만 사용합니다.');
    } else if (hasDocAtt && !hasNumericAtt) {
      log('첨부 문서 내용으로 만들기 — 공개 웹검색은 생략합니다. (시장·동향·비교 등을 요청하면 함께 찾습니다)');
    } else if (hasNumericAtt) {
      log('첨부 자료의 실제 수치가 충분해 공개 웹검색은 생략 — 첨부 집계값만 사용합니다.');
    }

    /* ---- 첨부 파일 ---- */
    var att = attPre;
    if (att.files.length) {
      att.files.forEach(function (f) {
        if (f.ok) log('첨부 분석 — ' + f.name + ' (' + (f.kind || 'file') + ')' + (f.note ? ' · ' + f.note : ''));
        else log('첨부 읽기 실패 — ' + f.name + ': ' + (f.error || '알 수 없는 오류'), 'warn');
      });
      if (att.tables.length) {
        log('표 ' + att.tables.length + '개 추출 — ' + att.tables.map(function (t) { return t.headers.length + '열×' + t.rows.length + '행'; }).join(', '));
      }
      att.bullets.forEach(function (b) { log('  · ' + b); });
      if (hasDocAtt) log('첨부 문서에서 근거 문단 ' + att.docSections.length + '개를 뽑았습니다', 'ok');
      if (att.stats.length) log('첨부에서 실제 수치 ' + att.stats.length + '건 확보 (합계·평균·최고 등 계산값)', 'ok');
    }
    if (att.images.length) {
      for (var i = 0; i < Math.min(att.images.length, 3); i++) {
        var img = att.images[i];
        if (opts.apiKey) {
          try {
            var desc = await visionDescribe(img, opts.apiKey);
            img.caption = desc;
            log('사진 분석 — ' + img.name + ': ' + cut(desc, 80), 'ok');
          } catch (e) {
            log('사진 분석 실패 — ' + img.name + ' (' + img.width + '×' + img.height + ') · ' + cut(e.message || e, 50), 'warn');
          }
        } else {
          log('사진 확인 — ' + img.name + ' (' + img.width + '×' + img.height + 'px) · BYOK OpenAI 키가 있으면 이미지 내용을 설명합니다.');
        }
      }
    }

    /* ---- 수치·출처 정리 ---- */
    /* World Bank 지표도 근거로 쓴다 (찾아 놓고 버려지던 자료) */
    if (web && spec.purpose.id === 'market' && (web.stats || []).length) {
      web.figures = (web.figures || []).concat(web.stats.map(function (x) {
        return { label: x.label + (x.year ? ' (' + x.year + ')' : '') + ' — ' + x.value, value: x.value, source: x.source, url: x.url, provider: x.source || 'World Bank' };
      }));
    }
    if (web && web.figures) web.figures = web.figures.filter(function (f) { return figureRelevant(f, spec); });
    var figures = ((web && web.figures) || []).slice();
    var sources = sourcesOf(web, att);
    var gaps = [];
    var numericFigures = figures.filter(function (f) { return numFromValue(f.value) !== null; });
    if (opts.useWeb !== false && web && web.attempted && !numericFigures.length && !att.stats.length && !hasDocAtt) {
      gaps.push('공개 수치 0건 · 정성 근거와 프레임으로 작성');
    }
    if (spec.purpose.id === 'campaign' && !hasNumericAtt && !/(캠페인|신메뉴).{0,12}(성과|매출|판매|전환)/.test(figures.map(function (f) { return f.label; }).join(' '))) {
      gaps.push('캠페인 실측 수치 미공개 · 측정 KPI로 대체 · 사내 데이터 입력 필요');
    }
    log('자료 정리 완료 — 출처 URL ' + sources.filter(function (x) { return /^https?:/.test(x.url); }).length + '개 · 수치 ' + (numericFigures.length + att.stats.length) + '건' +
      (gaps.length ? ' · 공백 ' + gaps.length + '건' : ''), 'ok');

    var ms = Date.now() - t0;
    var result = {
      topic: spec.topic, keywords: keywords, queries: web ? web.queries : [],
      web: web, compare: web ? web.compare : null, targets: web ? web.targets : [],
      entityTitles: entityTitles,
      figures: figures, sections: (att.docSections || []).concat((web && web.sections) || []), items: (web && web.items) || [],
      attachments: att, stats: att.stats, sources: sources, gaps: gaps, tookMs: ms
    };
    emit('agent-done', {
      agent: 'research', ms: ms,
      summary: '출처 ' + sources.length + '개 · 수치 ' + numericFigures.length + '건' + (att.stats.length ? ' + 첨부 수치 ' + att.stats.length + '건' : '') +
        (result.compare ? ' · 비교 지표 ' + result.compare.rows.length + '개' : '') + (gaps.length ? ' · 공백 ' + gaps.length : '')
    });
    return result;
  }

  /* ================================================== ② WRITER & SPEC AGENT */
  function entityAllowed(research, brand) {
    var list = [brand || ''].concat((research && research.entityTitles) || []);
    return uniqBy(list.filter(function (x) { return x && x.length >= 2; }).map(function (x) { return x.toLowerCase(); }), function (x) { return x; });
  }
  function lowerSafe(v) { return trim(v).toLowerCase(); }
  function sourceAllowed(src, allowed) {
    if (!allowed || !allowed.length) return true;
    var t = lowerSafe(src);
    if (!t) return false;
    for (var i = 0; i < allowed.length; i++) {
      var a = allowed[i];
      if (!a) continue;
      if (t.indexOf(a) >= 0 || (t.length >= 2 && a.indexOf(t) >= 0)) return true;
    }
    return false;
  }
  function filterWebRelevant(web, brand, entityTitles) {
    if (!web) return web;
    var allowed = uniqBy([brand || ''].concat(entityTitles || []).filter(function (x) { return x && x.length >= 2; }).map(function (x) { return x.toLowerCase(); }), function (x) { return x; });
    var out = Object.assign({}, web);
    var b = lowerSafe(brand);
    out.sections = (web.sections || []).filter(function (x) { return sourceAllowed(x.page, allowed); });
    out.figures = (web.figures || []).filter(function (f) { return sourceAllowed(f.source, allowed) || (b && lowerSafe(f.label).indexOf(b) >= 0); });
    out.items = (web.items || []).filter(function (it) { return sourceAllowed(it.title, allowed) || (b && lowerSafe((it.snippet || '') + ' ' + (it.title || '')).indexOf(b) >= 0); });
    out.targets = web.targets || [];
    out.compare = web.compare || null;
    return out;
  }

  /** 문장 하나에서 지표-금액 쌍을 모두 뽑는다 (한 문장에 매출·순이익이 함께 있어도 둘 다) */
  function metricCandidatesFromText(text) {
    var out = [];
    var AMT = '([0-9][0-9,.]*\\s*(?:조|억|만|천)?(?:\\s*[0-9][0-9,.]*\\s*(?:천|백|십)?\\s*(?:억|만|천))?\\s*(?:원|달러))';
    var defs = [
      { metric: '매출', re: new RegExp('(매출)[^0-9]{0,14}' + AMT) },
      { metric: '영업이익', re: new RegExp('(영업이익)[^0-9]{0,14}' + AMT) },
      { metric: '순이익', re: new RegExp('(순이익)[^0-9]{0,14}' + AMT) },
      { metric: '자산', re: new RegExp('(?:자산\\s*총액|자산)[^0-9]{0,14}' + AMT) },
      { metric: '매장 수', re: /([0-9][0-9,.]*\s*(?:개|곳))[^0-9]{0,10}(?:매장|점포|지점)/ },
      { metric: '매장 수', re: /(?:매장\s*수|매장|점포|지점)[^0-9]{0,16}([0-9][0-9,.]*\s*(?:개|곳))/ },
      { metric: '직원 수', re: /(?:직원|임직원)[^0-9]{0,12}([0-9][0-9,.]*\s*명)/ },
      { metric: '점유율', re: /(?:점유율)[^0-9]{0,14}([0-9.]+\s*(?:%|％))/ }
    ];
    var seen = {};
    defs.forEach(function (def) {
      var g = new RegExp(def.re.source, 'g');
      var m = g.exec(text);
      if (!m) return;
      var amt = (def.metric === '매출' || def.metric === '영업이익' || def.metric === '순이익' || def.metric === '자산') ? m[2] : m[1];
      if (!amt) return;
      amt = trim(amt);
      if (seen[def.metric]) return;
      seen[def.metric] = 1;
      var before = text.slice(0, m.index + m[0].length);
      var years = before.match(/(19\d\d|20\d\d)\s*년/g);
      var year = years && years.length ? years[years.length - 1].replace(/[^0-9]/g, '') : '';
      out.push({ metric: def.metric, amount: amt, year: year });
    });
    return out;
  }

  function pctName(sent, idx) {
    var pre = sent.slice(Math.max(0, idx - 16), idx);
    var tags = [['DRAM', /DRAM/i], ['HBM', /HBM/i], ['낸드', /낸드|NAND/i], ['파운드리', /파운드리/], ['메모리', /메모리/], ['반도체 시장', /반도체\s*시장|세계\s*반도체|전\s*세계\s*반도체/], ['수출', /수출/]];
    for (var i = 0; i < tags.length; i++) if (tags[i][1].test(pre)) return tags[i][0];
    var m = pre.match(/([가-힣A-Za-z]{2,8})\s*(?:시장\s*)?$/);
    return m ? m[1] : '';
  }
  function pctPointsFromResearch(research, spec) {
    var brand = brandOf(spec);
    var allowed = entityAllowed(research, brand);
    var b = lowerSafe(brand);
    var texts = [];
    ((research.web && research.web.figures) || []).forEach(function (f) {
      if (sourceAllowed(f.source, allowed) || (b && lowerSafe(f.label).indexOf(b) >= 0)) texts.push({ t: f.label, s: f.source, p: f.provider, u: f.url });
    });
    (research.sections || []).forEach(function (x) {
      if (!sourceAllowed(x.page, allowed)) return;
      texts.push({ t: [x.lead].concat(x.bullets || []).join(' '), s: x.page, p: x.provider || '위키백과', u: x.url });
    });
    (research.items || []).forEach(function (it) {
      if (!/위키백과/.test(it.provider || '') || !sourceAllowed(it.title, allowed)) return;
      if (it.snippet) texts.push({ t: it.snippet, s: it.title, p: it.provider, u: it.url });
    });
    var out = [];
    function push(name, value, src) {
      if (!isFinite(value) || value <= 0 || value > 100) return;
      if (out.some(function (x) { return Math.abs(x.value - value) < 0.05; })) return;
      out.push({ name: name || '점유율', value: Math.round(value * 10) / 10, source: src.s || '', provider: src.p || '위키백과', url: src.u || '' });
    }
    texts.forEach(function (src) {
      String(src.t || '').split(/(?<=[.!?。])\s+|\n+/).forEach(function (sent) {
        if (!/점유율|비중/.test(sent)) return;
        var m, re1 = /([0-9]+(?:\.[0-9]+)?)\s*%\s*의?\s*(?:점유율|비중)/g;
        while ((m = re1.exec(sent))) push(pctName(sent, m.index), Number(m[1]), src);
        var re2 = /(?:점유율|비중)[^0-9]{0,12}([0-9]+(?:\.[0-9]+)?)\s*%/g;
        while ((m = re2.exec(sent))) push(pctName(sent, m.index), Number(m[1]), src);
      });
    });
    return out.slice(0, 6);
  }

  function metricKpisFromWeb(research, spec) {
    var brand = brandOf(spec);
    var allowed = entityAllowed(research, brand);
    var b = lowerSafe(brand);
    var cands = [];
    function scanSentence(sent, srcInfo) {
      sent = trim(sent);
      if (sent.length < 8) return;
      var okSrc = sourceAllowed(srcInfo.source, allowed) || (b && lowerSafe(sent).indexOf(b) >= 0);
      if (!okSrc) return;
      metricCandidatesFromText(sent).forEach(function (c) {
        var nv = numFromValue(c.amount);
        if (!nv) return;
        if (c.metric === '매장 수' && nv.n < 10) return;
        if (c.metric === '직원 수' && nv.n < 10) return;
        cands.push({ metric: c.metric, amount: c.amount, year: c.year || '', provider: srcInfo.provider || '', source: srcInfo.source || '', url: srcInfo.url || '', sentence: sent });
      });
    }
    /* 1) 검색 수치(figures) — 문장 단위 */
    ((research.web && research.web.figures) || []).forEach(function (f) {
      String(f.label || '').split(/(?<=[.!?。])\s+|\n+/).forEach(function (sent) {
        scanSentence(sent, { source: f.source, provider: f.provider, url: f.url });
      });
    });
    /* 2) 위키백과 본문 섹션 — 수치 문장 */
    (research.sections || []).forEach(function (x) {
      var txt = [x.lead].concat(x.bullets || []).join(' ');
      txt.split(/(?<=[.!?。])\s+|\n+/).forEach(function (sent) {
        if (/[0-9]/.test(sent)) scanSentence(sent, { source: x.page || '', provider: x.provider || '위키백과', url: x.url || '' });
      });
    });
    /* 3) 위키백과 항목 리드 */
    (research.items || []).forEach(function (it) {
      if (!/위키백과/.test(it.provider || '')) return;
      String(it.snippet || '').split(/(?<=[.!?。])\s+/).forEach(function (sent) {
        if (/[0-9]/.test(sent)) scanSentence(sent, { source: it.title || '', provider: it.provider || '위키백과', url: it.url || '' });
      });
    });
    /* 같은 지표는 기준 연도가 가장 최근인 것 우선 */
    var byMetric = {};
    cands.forEach(function (c) {
      var prev = byMetric[c.metric];
      if (!prev || (Number(c.year) || 0) > (Number(prev.year) || 0)) byMetric[c.metric] = c;
    });
    var order = ['매출', '영업이익', '순이익', '매장 수', '직원 수', '점유율', '자산'];
    var kpis = [];
    order.forEach(function (mt) {
      var c = byMetric[mt];
      if (!c || kpis.length >= 4) return;
      var q = splitQty(c.amount);
      kpis.push({
        label: (brand ? brand + ' ' : '') + mt + (c.year ? ' (' + c.year + ')' : ''),
        value: q.value, unit: q.unit,
        note: sourceLabel({ provider: c.provider, title: c.source, url: c.url }, c.year)
      });
    });
    /* 점유율·비중 수치가 여러 개면 카드로 보탠다 */
    if (kpis.length < 4) {
      pctPointsFromResearch(research, spec).forEach(function (pt) {
        if (kpis.length >= 4) return;
        if (byMetric['점유율'] && Math.abs(numOf(byMetric['점유율'].amount) - pt.value) < 0.05) return;
        if (kpis.some(function (k) { return Math.abs(numOf(k.value) - pt.value) < 0.05 && (k.unit === '%' || k.unit === '％'); })) return;
        kpis.push({
          label: (pt.name && pt.name !== '점유율' ? pt.name + ' ' : '') + '점유율',
          value: fmt(pt.value, 1).replace(/,/g, ''), unit: '%',
          note: sourceLabel({ provider: pt.provider, title: pt.source, url: pt.url })
        });
      });
    }
    return kpis;
  }

  function keyStatements(research, spec, max, maxLen) {
    var bMax = maxLen || 36;
    /* 발표용 핵심 문장 선별 — 연혁·잡학·영문 위주 문장은 버리고, 현재·규모·성과
       키워드와 수치가 있는 문장을 골라 1줄 불릿(짧은 구)으로 다듬는다. */
    var topicHead = brandOf(spec);
    var allowed = entityAllowed(research, topicHead);
    var cands = [];
    function addCand(text, src, heading) {
      var t = trim(text);
      if (!t) return;
      if (topicHead && sourceAllowed(src, allowed) === false) return;
      if (NOISE_PAGE.test(src || '')) return;
      var sc = sentenceScore(t, spec, heading || '');
      if (heading && topicHead && heading.indexOf(topicHead) >= 0) sc += 1;
      if (heading && /매장|멤버십|리워드|loyalty|마케팅|채널|시장|사업|개요/i.test(heading)) sc += 1;
      if (sc < 4) return;
      cands.push({ raw: t, sc: sc });
    }
    (research.sections || []).forEach(function (x) {
      addCand(x.lead, x.page || x.provider || '', x.heading);
      (x.bullets || []).forEach(function (b) { addCand(b, x.page || x.provider || '', x.heading); });
    });
    ((research.web && research.web.figures) || research.figures || []).forEach(function (f) {
      String(f.label || '').split(/(?<=[.!?。])\s+|\n+/).forEach(function (sent) { addCand(sent, f.source || f.provider || '', ''); });
    });
    (research.items || []).forEach(function (it) {
      if (!/위키백과/.test(it.provider || '') || !it.snippet) return;
      String(it.snippet).split(/(?<=[.!?。])\s+/).forEach(function (sent) { addCand(sent, it.title || '', ''); });
    });
    (research.attachments && research.attachments.bullets || []).forEach(function (b) {
      cands.push({ raw: b, sc: 10 });
    });
    cands.sort(function (a, b) { return b.sc - a.sc; });
    var out = [];
    function tryPass(strict) {
      cands.forEach(function (c) {
        if (out.length >= max) return;
        var b = presentBullet(c.raw, bMax, strict);
        if (!b || b.length < 12) return;
        if (/^(?:즉|또한|그러나|하지만|한편|다만)\s/.test(b)) return;
        if (/^(?:19|20)\d\d년?(?:\s*\d{1,2}월)?$/.test(b)) return;
        if (/(?:사이|경우|때문|통해서|대한|위한|관한|하면서|하며|이고|이며)$/.test(b)) return;
        if (out.some(function (o) { return o.slice(0, 10) === b.slice(0, 10); })) return;
        out.push(b);
      });
    }
    tryPass(true);
    if (!out.length) tryPass(false);
    return out.slice(0, max);
  }

  /* ---------------------------------------------------- 비교 분석 정리 */
  function compareAnalysis(research) {
    var cmp = research.compare;
    if (!cmp || !cmp.rows || cmp.rows.length < 2 || !cmp.targets || cmp.targets.length < 2) return null;
    var targets = cmp.targets.slice(0, 4);
    var rows = cmp.rows;
    function metricRow(name) {
      for (var i = 0; i < rows.length; i++) if (rows[i].metric === name) return rows[i];
      return null;
    }
    function nv(metric, ti) {
      var r = metricRow(metric); if (!r) return null;
      /* 단위(조/억)를 맞추고, 통화가 다르면(원 vs 달러) 비교하지 않는다 */
      var p = alignPair(numFromValue(r.values[0]), numFromValue(r.values[1]));
      return p ? p[ti] : null;
    }
    var rev = [nv('매출', 0), nv('매출', 1)], op = [nv('영업이익', 0), nv('영업이익', 1)], net = [nv('순이익', 0), nv('순이익', 1)];
    var emp = [nv('직원 수', 0), nv('직원 수', 1)];
    var margins = null;
    if (rev[0] && rev[1] && op[0] && op[1] && rev[0].cur === op[0].cur && rev[1].cur === op[1].cur && rev[0].base > 0 && rev[1].base > 0) {
      margins = {
        op: [op[0].base / rev[0].base * 100, op[1].base / rev[1].base * 100],
        net: net[0] && net[1] && net[0].cur === rev[0].cur && net[1].cur === rev[1].cur ? [net[0].base / rev[0].base * 100, net[1].base / rev[1].base * 100] : null
      };
    }
    /* 실제 자료에 적힌 기준 연도만 쓴다 (없으면 '연도 미표기') */
    var years = [];
    rows.forEach(function (r) {
      (r.from || []).forEach(function (x) { var y = (String(x).match(/\((20\d\d)\)/) || [])[1]; if (y && years.indexOf(y) < 0) years.push(y); });
    });
    years.sort();
    var yearText = !years.length ? '연도 미표기' : (years.length === 1 ? years[0] + '년' : years[0] + '~' + years[years.length - 1] + '년');
    return { years: years, yearText: yearText, targets: targets, rows: rows, metricRow: metricRow, nv: nv, rev: rev, op: op, net: net, emp: emp, margins: margins, year: (rows[0].from && (rows[0].from[0].match(/(20\d\d)/) || [])[1]) || '' };
  }

  /* ---------------------------------------------------- 시계열 스캔(매장 수 등) */
  function scanYearSeries(research, kwRe, spec) {
    var brand = spec && spec.topic ? brandOf(spec) : '';
    var allowed = entityAllowed(research, brand);
    var blob = [];
    (research.sections || []).forEach(function (x) {
      if (brand && allowed.length && !sourceAllowed(x.page, allowed)) return;
      blob.push(x.lead); (x.bullets || []).forEach(function (b) { blob.push(b); });
    });
    (research.figures || []).forEach(function (f) {
      if (brand && allowed.length && !sourceAllowed(f.source, allowed) && lowerSafe(f.label).indexOf(lowerSafe(brand)) < 0) return;
      blob.push(f.label);
    });
    (research.items || []).forEach(function (it) {
      if (!/위키백과/.test(it.provider || '')) return;
      if (brand && allowed.length && !sourceAllowed(it.title, allowed)) return;
      if (it.snippet) blob.push(it.snippet);
    });
    var points = {};
    blob.forEach(function (txt) {
      var sents = String(txt || '').split(/(?<=[.!?。])\s+|\n+/);
      sents.forEach(function (sent) {
        if (!/[0-9][0-9,.]*\s*(?:개|곳)/.test(sent)) return;
        var years = [], m, reY = /(19\d\d|20\d\d)\s*년/g;
        while ((m = reY.exec(sent))) years.push({ y: Number(m[1]), idx: m.index, end: m.index + m[0].length });
        years.forEach(function (yr, yi) {
          var seg = sent.slice(yr.end, yi + 1 < years.length ? years[yi + 1].idx : sent.length);
          var re = /([0-9][0-9,.]*)\s*(?:개|곳)/g, mm, best = null;
          while ((mm = re.exec(seg))) {
            var around = seg.slice(Math.max(0, mm.index - 16), Math.min(seg.length, mm.index + mm[0].length + 14));
            if (kwRe.test(around)) {
              var n = numOf(mm[1]);
              if (isFinite(n) && n >= 5 && (!best || n > best)) best = n;
            }
          }
          if (best !== null) { if (!points[yr.y] || best > points[yr.y]) points[yr.y] = best; }
        });
      });
    });
    var ys = Object.keys(points).map(Number).sort(function (a, b) { return a - b; });
    if (ys.length < 3) return null;
    return { cats: ys.map(function (y) { return y + '년'; }), values: ys.map(function (y) { return points[y]; }) };
  }

  /* ---------------------------------------------------- 차트 데이터 빌더 */
  function chartFromCompare(an, which) {
    if (!an) return null;
    var names = an.targets.slice(0, 2);
    var pal = null;
    if (which === 'margin' && an.margins) {
      var series = [{ name: '영업이익률', values: an.margins.op.map(function (v) { return Math.round(v * 10) / 10; }) }];
      if (an.margins.net) series.push({ name: '순이익률', values: an.margins.net.map(function (v) { return Math.round(v * 10) / 10; }) });
      return {
        type: 'col', cats: names, series: series, numFmt: '0.0"%"',
        unitNote: '단위: % · 계산: 이익 ÷ 매출 (' + an.yearText + ', Wikidata)',
        title: '영업이익률·순이익률 비교',
        callout: { value: Math.round(Math.max.apply(null, an.margins.op) * 10) / 10 + '%', label: '최고 영업이익률 · ' + names[an.margins.op[0] >= an.margins.op[1] ? 0 : 1] + ' (계산)' }
      };
    }
    /* 기본: 같은 단위의 지표 2개 이상 */
    var picks = [];
    ['매출', '영업이익', '순이익'].forEach(function (mt) {
      var r = an.metricRow(mt); if (!r) return;
      var p = alignPair(numFromValue(r.values[0]), numFromValue(r.values[1]));
      if (p) picks.push({ metric: mt, unit: p[0].unit, pair: p, values: [p[0].n, p[1].n] });
    });
    /* 매출은 조, 이익은 억이면 큰 단위로 통일해 한 그래프에 넣는다 */
    if (picks.length > 1 && picks.every(function (p) { return p.pair[0].kind === 'money' && p.pair[0].cur === picks[0].pair[0].cur; })) {
      var top = picks.map(function (p) { return p.pair[0]; }).sort(function (a, b) { return b.scale - a.scale; })[0];
      picks.forEach(function (p) { p.unit = top.unit; p.values = p.pair.map(function (v) { return Math.round(v.base / top.scale * 100) / 100; }); });
    }
    if (picks.length < 2) {
      picks = [];
      an.rows.forEach(function (r) {
        if (['설립', '본사'].indexOf(r.metric) >= 0) return;
        var p = alignPair(numFromValue(r.values[0]), numFromValue(r.values[1]));
        if (p) picks.push({ metric: r.metric, unit: p[0].unit, values: [p[0].n, p[1].n] });
      });
    }
    if (picks.length < 2) return null;
    var unit = picks[0].unit;
    var sameUnit = picks.filter(function (p) { return p.unit === unit; }).slice(0, 4);
    if (sameUnit.length < 2) return null;
    var cats = sameUnit.map(function (p) { return p.metric; });
    return {
      type: 'col', cats: cats, numFmt: /^조/.test(unit) ? '#,##0.0' : '#,##0',
      series: [
        { name: names[0], values: sameUnit.map(function (p) { return p.values[0]; }) },
        { name: names[1], values: sameUnit.map(function (p) { return p.values[1]; }) }
      ],
      unitNote: '단위: ' + unit + ' · 출처: Wikidata (' + an.yearText + ')',
      title: cats.join('·') + ' 비교',
      callout: null
    };
  }

  function chartFromAttachment(tbl) {
    if (!tbl || !tbl.primary && !(tbl.numCols && tbl.numCols.length)) return null;
    var cols = (tbl.numCols || []).slice(0, 2);
    var primary, rest;
    if (tbl.computedTotal) {
      primary = tbl.computedTotal;
      rest = [primary];
    } else {
      if (!cols.length) return null;
      primary = tbl.primary !== undefined ? cols.filter(function (c) { return c.ci === tbl.primary; })[0] || cols[0] : cols[0];
      rest = [primary].concat(cols.filter(function (c) { return c.ci !== primary.ci; }).slice(0, 1));
    }
    /* 상위 8개 행 (주요 수치 기준) */
    var idxs = tbl.rows.map(function (_, i) { return i; });
    if (primary.values.some(function (v) { return v !== null; })) {
      idxs.sort(function (a, b) { return (primary.values[b] || 0) - (primary.values[a] || 0); });
    }
    idxs = idxs.slice(0, 8);
    var cats = idxs.map(function (i) { return cut(tbl.rows[i][tbl.catCol] || ('행' + (i + 1)), 10); });
    var series = rest.map(function (c) {
      return { name: cut(c.name, 14), values: idxs.map(function (i) { return c.values[i] === null ? 0 : c.values[i]; }) };
    });
    return {
      type: cats.length > 5 ? 'bar' : 'col', cats: cats, series: series, numFmt: '#,##0',
      unitNote: '출처: 첨부 파일 ' + tbl.source + (tbl.sheet ? ' · ' + tbl.sheet : '') + (cats.length < tbl.rows.length ? ' · 상위 ' : ' · 전체 ') + cats.length + '개',
      title: (tbl.catName || '구분') + '별 ' + primary.name + ' 비교',
      callout: tbl.summary ? { value: fmt(tbl.summary.max, 0), label: '최고 ' + tbl.summary.primaryName + ' · ' + tbl.summary.maxRow } : null
    };
  }

  function chartFromAttachmentTrend(tbl) {
    if (!tbl || !tbl.trend) return null;
    var tr = tbl.trend;
    var v = tr.values;
    var first = v[0] || 0, last = v[v.length - 1] || 0;
    var chg = first > 0 ? (last / first - 1) * 100 : 0;
    return {
      type: 'line', cats: tr.cats, series: [{ name: (tr.cats[0] || '1월') + '~' + (tr.cats[tr.cats.length - 1] || '') + ' 합계', values: v }], numFmt: '#,##0',
      unitNote: '출처: 첨부 파일 ' + tbl.source + ' · 월별 합계 (원본 단위)',
      title: '월별 ' + tbl.catName + ' 합계 ' + (chg >= 0 ? '+' : '') + fmt(chg, 1) + '%',
      callout: { value: (chg >= 0 ? '+' : '') + fmt(chg, 1) + '%', label: tr.cats[0] + '→' + tr.cats[tr.cats.length - 1] + ' 합계 변화 (' + fmt(first, 0) + '→' + fmt(last, 0) + ')' }
    };
  }

  function chartFromWebFigures(research) {
    /* Wikidata 형식 "항목 (연도) — 값" 처럼 짧은 라벨에서 같은 단위 2개 이상 묶기 */
    var groups = {};
    ((research.web && research.web.figures) || []).forEach(function (f) {
      var m = trim(f.label).match(/^(.{1,18}?)(?:\s*\((\d{4})\))?\s*—\s*(.+)$/);
      if (!m) return;
      var nv = numFromValue(m[3]);
      if (!nv || nv.kind === 'year' || nv.n === 0) return;
      var g = nv.unit || '값';
      if (!groups[g]) groups[g] = [];
      if (!groups[g].some(function (x) { return x.name === m[1]; })) groups[g].push({ name: cut(m[1], 12), n: nv.n, year: m[2] || '', url: f.url || '', provider: f.provider || '' });
    });
    var best = null;
    Object.keys(groups).forEach(function (g) {
      var list = groups[g].filter(function (x) { return isFinite(x.n); }).slice(0, 6);
      if (list.length >= 2 && g.indexOf('원') >= 0 && (!best || list.length > best.list.length)) best = { unit: g, list: list };
    });
    if (!best) return null;
    return {
      type: 'col', cats: best.list.map(function (x) { return x.name; }), series: [{ name: best.list[0].name, values: best.list.map(function (x) { return x.n; }) }],
      numFmt: /^조/.test(best.unit) ? '#,##0.0' : '#,##0', unitNote: '단위: ' + best.unit + ' · 출처: Wikidata · ' + (best.list[0].provider || ''),
      title: '공개 지표 비교 (' + best.unit + ')', callout: null
    };
  }

  function chartFromStoreSeries(research, spec) {
    var ser = scanYearSeries(research, /(매장|점포|지점)/, spec);
    if (!ser) return null;
    var growth = ser.values[0] > 0 ? ratioTxt(ser.values[ser.values.length - 1], ser.values[0]) : '';
    var brand = brandOf(spec);
    return {
      type: 'line', cats: ser.cats, series: [{ name: '매장 수(개)', values: ser.values }], numFmt: '#,##0',
      unitNote: '단위: 개 · 출처: 위키백과 ' + brand + ' 문서 (연도별 매장 수)',
      title: brand + ' 매장 수 추이',
      callout: { value: fmt(ser.values[ser.values.length - 1], 0) + '개', label: ser.cats[ser.cats.length - 1] + ' 기준' + (growth ? ' · 첫 기록 대비 ' + growth : '') }
    };
  }

  function chartFromPctSeries(research, spec) {
    var pts = pctPointsFromResearch(research, spec);
    if (pts.length < 2) return null;
    pts = pts.slice(0, 5);
    var top = pts.slice().sort(function (a, b) { return b.value - a.value; })[0];
    return {
      type: 'col', cats: pts.map(function (p) { return cut(p.name, 10); }),
      series: [{ name: '점유율(%)', values: pts.map(function (p) { return p.value; }) }], numFmt: '0.0"%"',
      unitNote: '단위: % · 출처: ' + (pts[0].provider || '위키백과') + ' ' + (pts[0].source || '') + ' (점유율·비중 언급 수치)',
      title: '주요 점유율 비교',
      callout: { value: fmt(top.value, 1) + '%', label: top.name + ' 점유율 · ' + (pts[0].source || '위키백과') }
    };
  }

  function dataChartFor(research, spec, which) {
    var an = compareAnalysis(research);
    if (an) return which === 'margin' ? chartFromCompare(an, 'margin') : chartFromCompare(an, 'scale');
    var att = research.attachments;
    if (att && att.tables.length) {
      if (which === 'trend') {
        for (var i = 0; i < att.tables.length; i++) { var t = chartFromAttachmentTrend(att.tables[i]); if (t) return t; }
        return null;
      }
      for (var j = 0; j < att.tables.length; j++) {
        if (att.tables[j].primary !== undefined) return chartFromAttachment(att.tables[j]);
      }
    }
    if (which === 'trend') return null;
    return chartFromStoreSeries(research, spec) || chartFromWebFigures(research) || chartFromPctSeries(research, spec);
  }

  function figureRelevant(f, spec) {
    var t = trim((f && f.label || '') + ' ' + (f && f.value || ''));
    if (!t) return false;
    if (isTriviaSentence(t)) return false;
    var pid = spec && spec.purpose && spec.purpose.id;
    if (pid === 'market') return /(World Bank|GDP|물가|금리|환율|무역|수출|수입|인구)/.test(t) || (/(시장|규모|성장|점유율|전망|투자|매출|판매|생산|산업|동향|증가|감소|달러|조\\s*원|억\\s*달러)/.test(t) && !/(직경|주괴|재료|결함|원자|분자|공정|취업규칙|급여규칙)/.test(t));
    if (pid === 'policy') return /(규제|정책|법안|법률|정부|의회|시행|의무|지원|세제|가이드라인|기관|감독|발표|인공지능|AI|디지털|플랫폼|개인정보|안전)/i.test(t);
    if (pid === 'tech') return /(기술|제품|배터리|성능|충전|전해질|출시|개발|생산|적용|효율|용량|안전|가격|투자|연구|시장|점유율|특허|모델|칩|에너지|전지)/.test(t);
    if (pid === 'campaign') return /(매장|고객|회원|멤버십|리워드|앱|신메뉴|캠페인|판매|프로모션|브랜드|매출|영업이익|순이익|시장|점유율|성장|돌파|확대|출시|제품|서비스|구독|가격|운영)/.test(t);
    return true;
  }

  /* ---------------------------------------------------- 개요·인사이트 문장 */
  function targetFacts(an, ti, research) {
    var t = an.targets[ti];
    var bits = [];
    var r = an.metricRow('설립'), hq = an.metricRow('본사'), emp = an.metricRow('직원 수');
    if (r && r.values[ti] && r.values[ti] !== '—') bits.push(r.values[ti] + ' 설립');
    if (hq && hq.values[ti] && hq.values[ti] !== '—') bits.push(hq.values[ti] + ' 본사');
    var lead = '';
    (research.sections || []).some(function (x) {
      if ((x.page || '').indexOf(t) >= 0 && x.heading && !/역사|연혁|논란|각주/.test(x.heading) && trim(x.lead).length >= 20) {
        var b = presentBullet(x.lead, 55);
        if (b) { lead = b; return true; }
      }
      return false;
    });
    return { head: bits.join(' · '), lead: lead, emp: (emp && emp.values[ti]) ? emp.values[ti] : '' };
  }

  function artifactDrivenCardSet(spec, research) {
    var an = compareAnalysis(research);
    var cards = [];
    if (an) {
      an.targets.slice(0, 2).forEach(function (t, ti) {
        var rev = an.metricRow('매출'), op = an.metricRow('영업이익');
        var tf = targetFacts(an, ti, research);
        var line = tf.head;
        if (rev && op && rev.values[ti] && op.values[ti] && rev.values[ti] !== '—' && op.values[ti] !== '—') {
          line = (line ? line + '. ' : '') + '매출 ' + rev.values[ti] + ' · 영업이익 ' + op.values[ti];
        } else {
          if (tf.emp) line = (line ? line + ' · ' : '') + '직원 ' + String(tf.emp).replace(/\s*명$/, '') + '명';
          if (tf.lead) line = (line ? line + '. ' : '') + tf.lead;
        }
        cards.push({
          tag: 'TARGET ' + pad2(ti + 1), title: t,
          body: clipText(line || tf.lead || (t + ' 주요 사업'), 55),
          foot: '출처: Wikidata · 위키백과'
        });
      });
      return cards;
    }
    var secs = (research.sections || []);
    var topicHead = brandOf(spec);
    var picked = [];
    secs.forEach(function (x) {
      if (isNoiseSection(x)) return;
      var b = bestSentenceFromSection(x, spec, 55);
      if (!b) return;
      var sc = b.score + (x.page && topicHead && x.page.indexOf(topicHead) >= 0 ? 3 : 0);
      if (spec.purpose.id === 'campaign' && /코리아|매장|멤버십|리워드|loyalty|마케팅|채널|시장|제품/i.test(x.heading || '')) sc += 2;
      if (sc < 4) return;
      picked.push({ x: x, text: b.text, sc: sc });
    });
    picked.sort(function (a, b) { return b.sc - a.sc; });
    picked.forEach(function (p) {
      if (cards.length >= 2) return;
      if (cards.some(function (c) { return c.body === p.text; })) return;
      cards.push({
        tag: clipText((p.x.page || '자료') + ' · ' + (p.x.heading || '내용'), 20),
        title: clipText(fallbackCardTitle(p.text), 22), body: clipText(p.text, 55),
        foot: sourceLabel({ provider: p.x.provider, title: p.x.page, url: p.x.url })
      });
    });
    if (cards.length < 2) {
      keyStatements(research, spec, 6).forEach(function (t) {
        if (cards.length >= 2) return;
        if (cards.some(function (c) { return c.body === t; })) return;
        cards.push({ tag: '공개 자료', title: fallbackCardTitle(t), body: clipText(t, 55), foot: '출처: 위키백과 · 공개 자료' });
      });
    }
    return cards.slice(0, 2);
  }

  /* --------------------------------------- 목적별 전용 슬라이드 빌더 */
  /* 같은 골격에 단어만 바꾸지 않는다 — 목적마다 다른 레이아웃·표·카드·순서를 쓴다 */
  function mkMarketTrends(spec, research) {
    var brand = brandOf(spec);
    var st = keyStatements(research, spec, 3, 46);
    var defs = [
      ['MARKET', '시장 규모', brand + ' 시장 규모와 성장률을 먼저 확인한다.'],
      ['GROWTH', '성장 신호', '최근 성장률과 수요 변화가 큰 영역을 점검한다.'],
      ['PLAYER', '주요 플레이어', '점유율·투자·제품 발표로 경쟁 구도를 비교한다.']
    ];
    var cards = defs.map(function (d, i) {
      return { tag: d[0], title: d[1], body: clipText(st[i] || d[2], 55), foot: st[i] ? '공개 자료' : '' };
    });
    return { type: 'cards', cols: 3, eyebrow: 'MARKET SIGNAL', title: clipText(brand + ' 시장 신호 3가지', 26), cards: cards };
  }

  function mkStrategyFrame(spec, research) {
    var st = keyStatements(research, spec, 4, 46);
    var defs = [
      ['01 · 진단', '현재 위치', spec.topic + '의 현재 성과와 제약을 한 줄로 정리.'],
      ['02 · 기회', '핵심 과제', '성과 격차가 큰 영역을 우선 과제로 좁힌다.'],
      ['03 · 실행', '실행 순서', '효과·비용·기간 기준으로 1~3순위 실행안을 정한다.'],
      ['04 · 점검', '성과 기준', '과제별 목표치와 점검 주기·담당을 지정한다.']
    ];
    var cards = defs.map(function (d, i) {
      return { tag: d[0], no: i + 1, title: d[1], body: clipText(st[i] || d[2], 55) };
    });
    return { type: 'cards', cols: 2, eyebrow: 'STRATEGY', title: '전략 프레임 4단계', cards: cards };
  }

  function mkStrategyTable(spec, research) {
    var st = keyStatements(research, spec, 2);
    var rows = [
      ['과제 1', '핵심 격차 해소', '우선 실행안 적용', '목표 수치·주간 점검'],
      ['과제 2', '채널·고객 확대', '담당·예산 배분', '전환율·재방문율'],
      ['과제 3', '운영 효율화', '프로세스 표준화', '비용·처리 시간']
    ];
    return {
      type: 'table', eyebrow: 'STRATEGY MAP', title: '전략 과제와 점검 지표',
      table: { headers: ['과제', '목표', '실행', '점검 지표'], rows: rows, weights: [0.9, 1.3, 1.5, 1.4], note: '보고 골격 (' + spec.purpose.label + ')' },
      insights: st.length ? st.slice(0, 2) : ['과제마다 목표·실행·점검 지표를 한 줄로 고정'], insightTitle: '해석'
    };
  }

  function mkPolicyBrief(spec, research) {
    var st = keyStatements(research, spec, 3);
    var rows = [
      ['쟁점', '규제 범위와 적용 대상', '공개 자료·보도', '입장 정리'],
      ['영향', '업계·이용자 영향과 비용', '지표·사례 비교', '영향 범위 표시'],
      ['대응', '단기·중기 대응 방향', '실행 가능성 검토', '담당·일정'],
      ['일정', '도입 시점과 유예 기간', '법령·발표 시점', '점검 계획']
    ];
    return {
      type: 'table', eyebrow: 'POLICY BRIEF', title: '정책 쟁점과 대응',
      table: { headers: ['구분', '핵심 내용', '근거', '다음 행동'], rows: rows, weights: [0.8, 1.7, 1.2, 1.1], note: '공개 자료 기준 · 발표 전 원문 확인' },
      insights: st.slice(0, 2), insightTitle: '핵심 메시지'
    };
  }

  function mkPolicyStakeholders(spec, research) {
    var cards = [
      { tag: 'WHO 01', title: '규제·감독기관', body: '발표 일정과 적용 기준을 먼저 확인하고 문의 창구를 정한다.' },
      { tag: 'WHO 02', title: '업계·기업', body: '의무 사항과 준수 비용을 정리해 대응 우선순위를 정한다.' },
      { tag: 'WHO 03', title: '이용자·국민', body: '달라지는 점과 혜택·불이익을 쉬운 말로 안내한다.' }
    ];
    return { type: 'cards', cols: 3, eyebrow: 'STAKEHOLDERS', title: '이해관계자별 영향과 대응', cards: cards };
  }

  function mkPolicyActionTable(spec, research) {
    var st = keyStatements(research, spec, 2);
    var rows = [
      ['단기', '현행 기준 확인·영향 점검', '담당 부서 지정', '2주 내 점검표'],
      ['중기', '대응안 마련·의견 수렴', '기관·업계 협의', '1개월 내 초안'],
      ['상시', '이행 점검·변경 사항 추적', '분기 리뷰', '점검 보고']
    ];
    return {
      type: 'table', eyebrow: 'ACTION', title: '대응 과제와 일정',
      table: { headers: ['시점', '대응 과제', '협의 대상', '산출물'], rows: rows, weights: [0.7, 1.7, 1.2, 1.1], note: '공개 자료 기준 · 발표 전 원문 확인' },
      insights: st.slice(0, 2), insightTitle: '핵심 메시지'
    };
  }

  function mkTechSpecTable(spec, research) {
    var st = keyStatements(research, spec, 2);
    var rows = [
      ['핵심 기능', '기존 대안 대비 성능·효율', '벤치마크·파일럿', '성능 지표'],
      ['차별점', '비용·크기·편의성 비교', '경쟁 기술 대조', '비교표'],
      ['적용 분야', '첫 적용 고객·산업', '현장 테스트', '적용 사례'],
      ['리스크', '양산·규제·공급망', '전문가 검토', '대응 계획']
    ];
    return {
      type: 'table', eyebrow: 'TECH SPEC', title: '기술 비교와 검증 항목',
      table: { headers: ['구분', '확인 내용', '검증 방법', '산출물'], rows: rows, weights: [0.9, 1.6, 1.3, 1.0], note: '기술·제품 소개 보고 골격' },
      insights: st.slice(0, 2), insightTitle: '핵심 메시지'
    };
  }

  function mkTechFeatureCards(spec, research) {
    var st = keyStatements(research, spec, 3, 46);
    var defs = [
      ['CORE', '핵심 기술', '핵심 기능과 작동 원리를 한 문장으로 정리.'],
      ['DIFF', '차별점', '기존 제품과 비교한 성능·비용·편의성 차이.'],
      ['USE', '적용 영역', '먼저 적용할 고객·산업과 기대 효과.']
    ];
    var cards = defs.map(function (d, i) {
      return { tag: d[0], title: d[1], body: clipText(st[i] || d[2], 55), foot: st[i] ? '공개 자료' : '' };
    });
    return { type: 'cards', cols: 3, eyebrow: 'TECH OVERVIEW', title: '기술 핵심 포인트 3가지', cards: cards };
  }

  function mkTechRoadmap(spec, research) {
    var items = [
      { when: '1단계 · 검증', title: '핵심 성능 검증', body: '벤치마크와 파일럿으로 성능·안정성을 확인.' },
      { when: '2단계 · 파일럿', title: '적용 현장 테스트', body: '고객 환경에서 사용성과 운영 비용을 측정.' },
      { when: '3단계 · 출시', title: '제품 출시', body: '가격·채널·메시지를 정하고 출시를 준비.' },
      { when: '4단계 · 확장', title: '확장·고도화', body: '피드백을 반영해 기능과 적용 산업을 넓힌다.' }
    ];
    return { type: 'timeline', eyebrow: 'TECH ROADMAP', title: '기술 개발·출시 로드맵', timeline: items };
  }

  function buildPool(spec, research) {
    var an = compareAnalysis(research);
    var att = research.attachments;
    var hasAttNumeric = !!(att && att.tables.some(function (t) { return !!t.summary; }));
    var purpose = spec.purpose.id;
    var pool = [];
    if (an) {
      pool = [
        mkKpiCompare(spec, research, an),
        mkCards2Profiles(spec, research),
        mkCompareTable(spec, research, an),
        mkChartSlide(spec, research, 'scale'),
        mkChartSlide(spec, research, 'margin'),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (hasAttNumeric) {
      pool = [
        mkKpiGeneral(spec, research),
        mkAttachmentTable(spec, research),
        mkChartSlide(spec, research, ''),
        mkAttachmentInsightCards(spec, research),
        mkChartSlide(spec, research, 'trend'),
        mkAttachmentImprovement(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'campaign') {
      pool = [
        mkKpiGeneral(spec, research),
        mkCampaignFramework(spec, research),
        mkMeasureTable(spec, research),
        mkChartSlide(spec, research, ''),
        mkCardsFromSections(spec, research, 0, 2),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'market') {
      pool = [
        mkMarketTrends(spec, research),
        mkKpiGeneral(spec, research),
        mkChartSlide(spec, research, ''),
        mkMeasureTable(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'strategy') {
      pool = [
        mkStrategyFrame(spec, research),
        mkKpiGeneral(spec, research),
        mkStrategyTable(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkChartSlide(spec, research, ''),
        mkTimeline(spec, research),
        mkInsightCards(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'policy') {
      pool = [
        mkPolicyBrief(spec, research),
        mkKpiGeneral(spec, research),
        mkPolicyStakeholders(spec, research),
        mkPolicyActionTable(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkTimeline(spec, research),
        mkInsightCards(spec, research),
        mkRisksCards(spec, research),
        mkSourcesCards(spec, research)
      ];
    } else if (purpose === 'tech') {
      pool = [
        mkTechFeatureCards(spec, research),
        mkKpiGeneral(spec, research),
        mkTechRoadmap(spec, research),
        mkTechSpecTable(spec, research),
        mkChartSlide(spec, research, ''),
        mkInsightCards(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'invest') {
      pool = [
        mkKpiGeneral(spec, research),
        mkChartSlide(spec, research, ''),
        mkMeasureTable(spec, research),
        mkInsightCards(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    } else if (purpose === 'review') {
      pool = [
        mkKpiGeneral(spec, research),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkMeasureTable(spec, research),
        mkChartSlide(spec, research, ''),
        mkRisksCards(spec, research)
      ];
    } else {
      pool = [
        mkKpiGeneral(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkChartSlide(spec, research, ''),
        mkInsightCards(spec, research),
        mkMeasureTable(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ];
    }
    pool = pool.filter(Boolean);
    /* 명시 요청(표·차트·일정)이 있으면 해당 슬라이드를 앞쪽으로 끌어올린다 */
    function bringTo(fn, pred, idx) {
      var at = -1;
      for (var i = 0; i < pool.length; i++) if (pred(pool[i])) { at = i; break; }
      if (at < 0) return;
      var item = pool.splice(at, 1)[0];
      pool.splice(Math.min(Math.max(1, idx), pool.length), 0, item);
    }
    if (spec.wantsTimeline) bringTo('timeline', function (x) { return x.type === 'timeline'; }, 1);
    if (spec.wantsTable) bringTo('table', function (x) { return x.type === 'table'; }, 1);
    if (spec.wantsChart) bringTo('chart', function (x) { return x.type === 'chart'; }, 2);
    if (an && /수익성|이익률|마진|수익/.test(spec.raw)) bringTo('margin', function (x) { return x.type === 'chart' && x.eyebrow === 'PROFITABILITY'; }, 2);
    return pool;
  }

  /* ---------------------------------------------------- 슬라이드 생성기 */
  function mkCover(spec, research) {
    var an = compareAnalysis(research);
    var sub = '';
    if (an) sub = an.targets.slice(0, 2).join(' vs ') + ' · 매출·영업이익·수익성·인력 비교';
    else if (research.attachments && research.attachments.tables.length) sub = (research.attachments.files[0] ? research.attachments.files[0].name + ' 자료 · ' : '') + '핵심 인사이트와 실행안';
    else if (spec.purpose.id === 'campaign') sub = 'KPI 4단계와 4주 점검 로드맵';
    else if (spec.purpose.id === 'market') sub = '시장 규모·성장 신호·주요 플레이어';
    else if (spec.purpose.id === 'strategy') sub = '현황 진단부터 실행 과제·점검 지표까지';
    else if (spec.purpose.id === 'policy') sub = '쟁점·영향·대응 방향 브리핑';
    else if (spec.purpose.id === 'tech') sub = '핵심 기술·차별점·적용 로드맵';
    else if (spec.purpose.id === 'invest') sub = '실적·수익성·투자 포인트';
    else if (spec.purpose.id === 'review') sub = '성과 요약과 다음 실행안';
    else sub = spec.audience.label + '을 위한 ' + spec.purpose.label + (research.figures && research.figures.length ? ' · 공개 자료·출처 기반' : ' · 요청 기준 정리');
    var yr = spec.year || today().y;
    return { type: 'cover', eyebrow: yr + ' ' + spec.purpose.label, badge: spec.purpose.label, title: spec.title, subtitle: clipText(sub, 70) };
  }

  function mkKpiCompare(spec, research, an) {
    if (!an) return null;
    var kpis = [];
    ['매출', '영업이익'].forEach(function (mt) {
      var r = an.metricRow(mt);
      if (!r) return;
      var pr = alignPair(numFromValue(r.values[0]), numFromValue(r.values[1]));
      var v0 = pr && pr[0], v1 = pr && pr[1];
      var yr = (r.from && (r.from[0].match(/(20\d\d)/) || [])[1]) || '';
      an.targets.slice(0, 2).forEach(function (t, ti) {
        if (kpis.length >= 4) return;
        var q = splitQty(r.values[ti]);
        var other = ti === 0 ? 1 : 0;
        var rel = '';
        if (v0 && v1) {
          var own = ti === 0 ? v0 : v1, oth = ti === 0 ? v1 : v0;
          var hi = Math.max(own.n, oth.n), lo = Math.min(own.n, oth.n);
          if (hi / Math.max(1e-9, lo) >= 1.15) rel = own.n >= oth.n ? (an.targets[other] + ' 대비 ' + ratioTxt(own.n, oth.n)) : (an.targets[other] + '의 ' + Math.round(own.n / oth.n * 100) + '%');
        }
        kpis.push({
          label: clipText(t + ' ' + mt + (yr ? ' (' + yr + ')' : ''), 26),
          value: q.value, unit: q.unit,
          note: clipText('Wikidata' + (yr ? ' ' + yr : '') + (rel ? ' · ' + rel : ''), 30)
        });
      });
    });
    if (kpis.length < 3) return null;
    var bullets = [];
    var revR = an.metricRow('매출'), opR = an.metricRow('영업이익'), netR = an.metricRow('순이익'), empR = an.metricRow('직원 수');
    function hiLo(pair) { return pair[0] >= pair[1] ? [0, 1] : [1, 0]; }
    function times(a, b) { var t = ratioTxt(a, b); return t && t !== '1배' ? t : ''; }
    var revT = '', mT = '', bigRev = '', bigM = '';
    if (revR && an.rev[0] && an.rev[1]) {
      var rh = hiLo([an.rev[0].n, an.rev[1].n]);
      bigRev = an.targets[rh[0]];
      revT = times(an.rev[rh[0]].n, an.rev[rh[1]].n);
      if (revT) bullets.push(ga(bigRev) + ' ' + revT + ' 크다 · 매출 ' + revR.values[rh[0]]);
      else bullets.push('매출 ' + an.targets[0] + ' ' + revR.values[0] + ' vs ' + an.targets[1] + ' ' + revR.values[1]);
    } else if (revR) bullets.push('매출 ' + an.targets[0] + ' ' + revR.values[0] + ' vs ' + an.targets[1] + ' ' + revR.values[1]);
    if (an.margins) {
      var mh = hiLo(an.margins.op);
      bigM = an.targets[mh[0]];
      mT = times(an.margins.op[mh[0]], an.margins.op[mh[1]]);
      if (mT) bullets.push('영업이익률 ' + fmt(an.margins.op[mh[0]], 1) + '% · ' + an.targets[mh[1]] + '보다 ' + mT + ' 높다');
      else bullets.push('영업이익률 ' + an.targets[0] + ' ' + fmt(an.margins.op[0], 1) + '% vs ' + an.targets[1] + ' ' + fmt(an.margins.op[1], 1) + '%');
    }
    if (netR && an.net[0] && an.net[1]) {
      var close = Math.max(an.net[0].n, an.net[1].n) / Math.max(1e-9, Math.min(an.net[0].n, an.net[1].n)) < 1.15;
      bullets.push('순이익 ' + netR.values[0] + ' vs ' + netR.values[1] + (close ? ', 거의 비슷' : ''));
    } else if (empR && an.emp[0] && an.emp[1]) {
      var eh = hiLo([an.emp[0].n, an.emp[1].n]);
      bullets.push('직원 수 ' + empR.values[eh[0]] + ' vs ' + empR.values[eh[1]]);
    }
    if (bullets.length < 3) bullets.push('기준: ' + an.yearText + ' · 출처: Wikidata');
    var head = '';
    if (bigRev && revT && bigM && mT) {
      head = bigRev === bigM
        ? bigRev + ' 매출 ' + revT + ' · 이익률도 ' + mT
        : bigRev + ' 매출 ' + revT + ', ' + bigM + ' 이익률 ' + mT;
    } else if (bigRev && revT) {
      head = bigRev + ' 매출 ' + revT + (bigM ? ', ' + bigM + ' 수익성 우위' : '');
    } else if (bigM && mT) {
      head = bigM + ' 이익률 ' + mT + ' 우위';
    } else if (an.margins) {
      head = an.targets[0] + ' vs ' + an.targets[1] + ' 수익 구조';
    } else {
      head = an.targets[0] + ' vs ' + an.targets[1] + ' 핵심 지표';
    }
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: clipText(head, 30),
      kpis: kpis.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: '출처: Wikidata (' + an.yearText + ') · 이익률 직접 계산'
    };
  }

  function mkKpiGeneral(spec, research) {
    var an = compareAnalysis(research);
    if (an) return mkKpiCompare(spec, research, an);
    var att = research.attachments;
    var kpis = [];
    var bullets = [];
    var sources = [];
    if (att && att.stats.length && att.tables.length && att.tables.some(function (t) { return t.summary; })) {
      att.tables.forEach(function (t) {
        if (!t.summary || kpis.length >= 4) return;
        var sm = t.summary;
        if (!sm.isRate) kpis.push({ label: clipText(t.computedTotal ? sm.primaryName : sm.primaryName + ' 합계', 24), value: fmt(sm.sum, 0), unit: '', note: clipText(t.source + ' · ' + sm.catName + ' ' + sm.count + '개 합계', 30) });
        if (kpis.length < 4) kpis.push({ label: clipText(sm.catName + '당 평균', 24), value: fmt(sm.avg, 1), unit: '', note: clipText(sm.primaryName + ' 기준 · ' + sm.count + '개 평균', 30) });
        if (kpis.length < 4) kpis.push({ label: clipText(sm.primaryName + ' 최고', 24), value: smf(sm, sm.max), unit: '', note: clipText(sm.maxRow, 30) });
        if (kpis.length < 4) kpis.push({ label: clipText(sm.primaryName + ' 최저', 24), value: smf(sm, sm.min), unit: '', note: clipText(sm.minRow, 30) });
        sources.push('출처: 첨부 파일 ' + t.source);
      });
      att.tables.forEach(function (t) {
        if (t.trend && t.trend.values && t.trend.values.length >= 2) {
          var first = t.trend.values[0], last = t.trend.values[t.trend.values.length - 1];
          if (first > 0) bullets.push(t.trend.cats[0] + '→' + t.trend.cats[t.trend.cats.length - 1] + ' 합계 ' + fmt(first, 0) + '→' + fmt(last, 0) + ' (' + (last >= first ? '+' : '') + fmt((last / first - 1) * 100, 1) + '%)');
        }
      });
      (att.bullets || []).slice(0, 3).forEach(function (b) { var x = presentBullet(b, 36); if (x) bullets.push(x); });
    }
    if (kpis.length < 3) {
      var wk = metricKpisFromWeb(research, spec);
      if (wk.length >= 3) return mkKpiFromWeb(spec, research, wk);
    }
    if (kpis.length < 3) return null;
    var tbK = bestTable(att); if (tbK && !tbK.summary) tbK = null;
    var kTitle;
    if (tbK) {
      var smK = tbK.summary;
      kTitle = tbK.computedTotal
        ? smK.primaryName + ' 1위 ' + smK.maxRow + ', 최하위 ' + smK.minRow
        : smK.primaryName + ' 최고 ' + smK.maxRow + ' · 평균 ' + fmt(smK.avg, 1);
    } else kTitle = spec.title + ' 핵심 수치';
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: clipText(kTitle, 30),
      kpis: kpis.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: clipText(sources.join(' · '), 90)
    };
  }

  function gapTxt(sm) { var r = ratioTxt(sm.max, sm.min); return r ? ' — ' + r + ' 차이' : ''; }
  /** 숫자 자리수: 비율·점수는 소수 첫째 자리까지 */
  function smf(sm, v) { return fmt(v, sm.isRate ? 1 : 0); }

  function mkKpiFromWeb(spec, research, wk) {
    var brand = brandOf(spec);
    var bullets = keyStatements(research, spec, 3);
    if (!bullets.length) bullets = [brand + ' 공개 지표 ' + wk.length + '건'];
    var title = spec.purpose.id === 'campaign' ? brand + ' 주요 규모 지표' : brand + ' 핵심 지표';
    var srcTop = (research.sources || []).filter(function (x) { return /^https?:/.test(x.url) && /^(위키백과|Wikidata|OpenAI 웹검색|뉴스|GDELT|SEC EDGAR|Wikinews)/.test(providerLabel(x.provider, x.url)); });
    var wikiKo = srcTop.filter(function (x) { return /위키백과/.test(providerLabel(x.provider, x.url)) && x.title && String(x.title).indexOf(brand) >= 0; })[0];
    var wikiAny = srcTop.filter(function (x) { return /위키백과/.test(providerLabel(x.provider, x.url)); })[0];
    var wdAny = srcTop.filter(function (x) { return /Wikidata/.test(providerLabel(x.provider, x.url)); })[0];
    var picked = [];
    if (wikiKo || wikiAny) picked.push(wikiKo || wikiAny);
    if (wdAny && wdAny !== picked[0]) picked.push(wdAny);
    if (!picked.length) picked = srcTop.slice(0, 1);
    var srcTxt = picked.slice(0, 2).map(function (x) { return sourceLabel(x); }).join(' / ') || '위키백과 · Wikidata';
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: clipText(title, 30),
      kpis: wk.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: clipText('출처: ' + srcTxt, 88),
      badge: (research.gaps && research.gaps.length) ? '내부 실적 입력 필요' : '공개 자료 기준'
    };
  }

  function mkCards2Profiles(spec, research) {
    var cards = artifactDrivenCardSet(spec, research);
    if (!cards || cards.length < 2) return null;
    var an = compareAnalysis(research);
    var title = '';
    if (an) title = an.targets.slice(0, 2).join('·') + ' 사업 프로필';
    else {
      var t1 = cards[0].title || '자료', t2 = cards[1].title || '핵심';
      title = t1 === t2 ? t1 + ' 핵심 내용' : t1 + '·' + t2;
    }
    return { type: 'cards', cols: 2, eyebrow: an ? 'COMPANY PROFILE' : 'CONTEXT', title: clipText(title, 26), cards: cards };
  }

  function mkCompareTable(spec, research, an) {
    if (!an) return null;
    var rows = [];
    var seen = {};
    an.rows.forEach(function (r) {
      if (rows.length >= 6) return;
      var vals = r.values.slice(0, 2);
      if (['매출', '영업이익', '순이익', '직원 수', '설립', '본사', '자산 총액'].indexOf(r.metric) < 0) return;
      var winner = '-';
      var pr = alignPair(numFromValue(vals[0]), numFromValue(vals[1]));
      var v0 = pr && pr[0], v1 = pr && pr[1];
      if (v0 && v1 && r.metric !== '설립' && r.metric !== '본사' && v0.kind !== 'year' && v1.kind !== 'year' && v0.n !== v1.n) {
        var rr = Math.max(v0.n, v1.n) / Math.max(1e-9, Math.min(v0.n, v1.n));
        winner = rr < 1.15 ? '거의 동일' : ((v0.n > v1.n ? an.targets[0] : an.targets[1]) + ' (' + ratioTxt(Math.max(v0.n, v1.n), Math.min(v0.n, v1.n)) + ')');
      }
      rows.push([r.metric, vals[0] || '-', vals[1] || '-', winner]);
      seen[r.metric] = 1;
      if (r.metric === '순이익' && an.margins && !seen['영업이익률'] && rows.length < 6) {
        var op0 = an.margins.op[0], op1 = an.margins.op[1];
        var mr = Math.max(op0, op1) / Math.max(1e-9, Math.min(op0, op1));
        var mw = mr < 1.15 ? '거의 동일' : ((op0 > op1 ? an.targets[0] : an.targets[1]) + ' (' + ratioTxt(Math.max(op0, op1), Math.min(op0, op1)) + ')');
        rows.push(['영업이익률 (계산)', fmt(op0, 1) + '%', fmt(op1, 1) + '%', mw]);
        seen['영업이익률'] = 1;
      }
    });
    if (rows.length < 2) return null;
    var insights = [];
    if (an.rev[0] && an.rev[1]) {
      var rb = an.rev[0].n >= an.rev[1].n ? 0 : 1;
      var rt = ratioTxt(an.rev[rb].n, an.rev[1 - rb].n), et = '';
      if (an.emp[0] && an.emp[1]) et = ratioTxt(Math.max(an.emp[0].n, an.emp[1].n), Math.min(an.emp[0].n, an.emp[1].n));
      insights.push('매출 ' + (rt || '-') + (et ? ' · 직원 수 ' + et : '') + ' 차이');
    }
    if (an.margins) {
      var mhi = an.margins.op[0] >= an.margins.op[1] ? 0 : 1;
      insights.push('영업이익률 ' + an.targets[mhi] + ' ' + fmt(an.margins.op[mhi], 1) + '%로 우위');
    }
    var bigRev = an.rev[0] && an.rev[1] ? (an.rev[0].n >= an.rev[1].n ? an.targets[0] : an.targets[1]) : '';
    var bigM = an.margins ? (an.margins.op[0] >= an.margins.op[1] ? an.targets[0] : an.targets[1]) : '';
    var title;
    if (bigRev && bigM) title = bigRev === bigM ? '규모·수익성 모두 ' + bigRev + ' 우위' : '규모는 ' + bigRev + ', 수익성은 ' + bigM;
    else if (bigRev) title = bigRev + ' 규모 우위';
    else if (bigM) title = bigM + ' 수익성 우위';
    else title = '핵심 지표 ' + rows.length + '개 비교';
    return {
      type: 'table', eyebrow: 'COMPARISON TABLE', title: clipText(title, 28),
      table: { headers: ['지표', an.targets[0], an.targets[1], '우위'], rows: rows, weights: [1.35, 1.0, 1.0, 1.25], note: '출처: Wikidata · 이익률 직접 계산 (' + an.yearText + ' 기준)' },
      insights: insights, insightTitle: '해석',
      source: '출처: Wikidata (' + an.yearText + ') · ' + an.targets.slice(0, 2).join(', ')
    };
  }

  function mkChartSlide(spec, research, which) {
    var ch = dataChartFor(research, spec, which);
    if (!ch) return null;
    var an = compareAnalysis(research);
    var insights = [];
    var callout = ch.callout || null;
    var title = ch.title || '핵심 지표';
    var badge = '';
    function times(a, b) { var t = ratioTxt(a, b); return t && t !== '1배' ? t : ''; }
    if (an) {
      if (which === 'margin' && an.margins) {
        var hi = an.margins.op[0] >= an.margins.op[1] ? 0 : 1, lo = 1 - hi;
        var mr = times(an.margins.op[hi], an.margins.op[lo]);
        insights.push(an.targets[hi] + ' 영업이익률 ' + fmt(an.margins.op[hi], 1) + '%' + (mr ? ' · ' + an.targets[lo] + '보다 ' + mr : ' vs ' + an.targets[lo] + ' ' + fmt(an.margins.op[lo], 1) + '%'));
        var per = an.op[hi] && an.rev[hi] && an.rev[hi].base ? an.op[hi].base / an.rev[hi].base * 1e4 : an.margins.op[hi] * 100;
        insights.push('1조 매출당 영업이익: ' + an.targets[hi] + ' ' + fmt(per, 0) + '억 원');
        if (an.margins.net) insights.push('순이익률 ' + fmt(an.margins.net[hi], 1) + '% vs ' + fmt(an.margins.net[lo], 1) + '%');
        title = mr ? (an.targets[hi] + ' 이익률, ' + an.targets[lo] + '의 ' + mr) : '영업이익률·순이익률 비교';
        if (callout && mr) callout = { value: mr, label: an.targets[hi] + ' 영업이익률 ÷ ' + an.targets[lo] + ' (' + an.yearText + ')' };
      } else if (an.rev[0] && an.rev[1]) {
        var b1 = an.rev[0].n >= an.rev[1].n ? 0 : 1, b2 = 1 - b1, revT = times(an.rev[b1].n, an.rev[b2].n);
        insights.push('매출 격차 ' + fmt(Math.abs(an.rev[0].n - an.rev[1].n), 1) + an.rev[0].unit + (revT ? ', ' + an.targets[b1] + '의 ' + revT : ''));
        if (an.op[0] && an.op[1]) {
          var orop = Math.max(an.op[0].n, an.op[1].n) / Math.max(1e-9, Math.min(an.op[0].n, an.op[1].n));
          insights.push('영업이익 ' + fmt(an.op[0].n, 2) + an.op[0].unit + ' vs ' + fmt(an.op[1].n, 2) + an.op[1].unit + (orop < 1.15 ? ', 비슷한 규모' : ''));
        }
        if (an.net[0] && an.net[1]) {
          var nrop = Math.max(an.net[0].n, an.net[1].n) / Math.max(1e-9, Math.min(an.net[0].n, an.net[1].n));
          insights.push('순이익 ' + fmt(an.net[0].n, 2) + an.net[0].unit + ' vs ' + fmt(an.net[1].n, 2) + an.net[1].unit + (nrop < 1.15 ? ', 비슷한 수준' : ''));
        }
        if (revT) callout = { value: revT, label: an.targets[b1] + ' 매출 ÷ ' + an.targets[b2] + ' 매출 (' + an.yearText + ')' };
        title = revT ? (an.targets[b1] + ' 매출, ' + an.targets[b2] + '의 ' + revT) : '매출 규모 비교';
      }
    } else if (research.attachments && research.attachments.tables.length) {
      var tbA = research.attachments.tables.filter(function (t) { return !!t.summary; })[0];
      if (tbA) {
        var sm = tbA.summary, rr = ratioTxt(sm.max, sm.min);
        insights.push('최고 ' + sm.maxRow + ' ' + smf(sm, sm.max) + ' · 최저 ' + sm.minRow + ' ' + smf(sm, sm.min));
        insights.push('평균 ' + fmt(sm.avg, 1) + (rr ? ' · 최고-최저 ' + rr : ''));
        if (tbA.trend && tbA.trend.values && tbA.trend.values.length >= 2) {
          var f0 = tbA.trend.values[0], f1 = tbA.trend.values[tbA.trend.values.length - 1];
          if (f0 > 0) insights.push(tbA.trend.cats[0] + '→' + tbA.trend.cats[tbA.trend.cats.length - 1] + ' 합계 ' + fmt(f0, 0) + '→' + fmt(f1, 0) + ' (' + (f1 >= f0 ? '+' : '') + fmt((f1 / f0 - 1) * 100, 1) + '%)');
        }
      }
      if (!insights.length) insights.push('첨부 자료에서 직접 집계');
      title = which === 'trend' ? ch.title : (ch.title || '첨부 자료 집계');
    } else if (spec.purpose.id === 'campaign' && /매장 수/.test((ch.series[0] || {}).name || '')) {
      var ser = ch.cats || [], vals = (ch.series[0] || {}).values || [];
      var firstV = vals[0], lastV = vals[vals.length - 1];
      insights.push((ser[0] || '첫 기록') + '→' + (ser[ser.length - 1] || '최근') + ' 매장 ' + fmt(firstV, 0) + '개→' + fmt(lastV, 0) + '개');
      insights.push('매장 수가 신메뉴 캠페인의 도달 상한');
      title = '매장 ' + fmt(lastV, 0) + '개, 도달 기반 확대';
      badge = '공개 자료 기준';
    } else {
      var st = keyStatements(research, spec, 3);
      insights = st.slice(0, 3);
      if (ch.cats && ch.cats.length >= 2 && ch.series && ch.series[0]) {
        var pairs = ch.cats.map(function (c, i) { return { c: c, v: ch.series[0].values[i] }; }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
        if (!insights.length) insights.push(pairs.map(function (p) { return p.c + ' ' + fmt(p.v, 1); }).join(' · '));
        if (insights.length < 2 && pairs.length >= 2) insights.push('최고 ' + pairs[0].c + ' ' + fmt(pairs[0].v, 1) + ' · 최저 ' + pairs[pairs.length - 1].c + ' ' + fmt(pairs[pairs.length - 1].v, 1));
        if (/점유율/.test(title)) title = pairs[0].c + ' ' + fmt(pairs[0].v, 1) + '%, 가장 높아';
      }
      if (!insights.length) insights.push('공개 자료에서 확인된 수치만 그래프에 담았다');
    }
    var out = {
      type: 'chart', eyebrow: which === 'margin' ? 'PROFITABILITY' : (which === 'trend' ? 'TREND' : 'DATA'), title: clipText(title, 34),
      chart: ch, insights: insights.slice(0, 3), insightTitle: which === 'margin' ? '수익성 인사이트' : '인사이트',
      callout: callout || undefined,
      source: ch.unitNote || ''
    };
    if (badge) out.badge = badge;
    return out;
  }

  function mkCardsFromSections(spec, research, offset, count) {
    var an = compareAnalysis(research);
    if (an) return null;
    var topicHead = brandOf(spec);
    var picked = [];
    (research.sections || []).forEach(function (x) {
      if (isNoiseSection(x)) return;
      var b = bestSentenceFromSection(x, spec, 55);
      if (!b) return;
      var sc = b.score + (x.page && topicHead && x.page.indexOf(topicHead) >= 0 ? 3 : 0);
      if (spec.purpose.id === 'campaign' && /코리아|매장|멤버십|리워드|loyalty|마케팅|채널|시장|제품/i.test(x.heading || '')) sc += 2;
      if (x.fromDoc) sc += 4;
      if (sc < 4) return;
      picked.push({ x: x, text: b.text, sc: sc });
    });
    picked.sort(function (a, b) { return b.sc - a.sc; });
    var uniq = [];
    picked.forEach(function (p) {
      if (uniq.some(function (u) { return u.text === p.text || (u.x.heading === p.x.heading && u.x.page === p.x.page); })) return;
      uniq.push(p);
    });
    var chosen = uniq.slice(offset || 0, (offset || 0) + (count || 2));
    if (chosen.length < 2) return null;
    var cards = chosen.map(function (p, i) {
      return {
        tag: clipText((p.x.page || '자료') + ' · ' + (p.x.heading || '섹션'), 20),
        title: clipText(fallbackCardTitle(p.text) || p.x.heading || ('자료 ' + (i + 1)), 22),
        body: clipText(p.text, 55),
        foot: clipText('출처: ' + sourceLabel({ provider: p.x.provider, title: p.x.page, url: p.x.url }), 34)
      };
    });
    var t1 = cards[0].title, t2 = cards[1].title;
    var title = (offset || 0) === 0
      ? (t1 === t2 ? t1 + ' 핵심 내용' : t1 + '·' + t2)
      : (t2 === t1 ? t1 + ' 추가' : t1 + '·' + t2);
    return { type: 'cards', cols: 2, eyebrow: 'EVIDENCE', title: clipText(title, 26), cards: cards };
  }

  function mkCampaignFramework(spec, research) {
    var cards = [
      { tag: 'REACH', no: 1, title: '도달 (Reach)', body: '신메뉴를 본 사람 수. 매장·앱·SNS 노출을 합산하고 중복을 제거.' },
      { tag: 'ENGAGEMENT', no: 2, title: '참여 (Engagement)', body: '좋아요·댓글·저장·공유와 이벤트 참여율. 도달 대비 참여로 채널 효율 비교.' },
      { tag: 'CONVERSION', no: 3, title: '전환 (Conversion)', body: '신메뉴 판매량과 신규 고객 비중. 멤버십·업셀링 기여를 분리해 확인.' },
      { tag: 'RETENTION', no: 4, title: '재방문 (Retention)', body: '첫 구매 후 4주 내 재구매율. 캠페인 지속 성과의 최종 지표.' }
    ];
    return { type: 'cards', cols: 2, eyebrow: 'KPI FRAMEWORK', title: '도달·참여·전환·재방문 4단계 지표', cards: cards };
  }

  function mkMeasureTable(spec, research) {
    var brand = brandOf(spec);
    var isCampaign = spec.purpose.id === 'campaign';
    var rows, headers, title, note;
    if (isCampaign) {
      headers = ['구분', 'KPI', '산출식', '데이터 출처'];
      rows = [
        ['도달', '도달 수·노출 수', '매장 POP + 앱 푸시 + SNS 노출', 'SNS 인사이트 · 멤버십 앱'],
        ['참여', '참여율', '(좋아요+댓글+저장+공유) ÷ 도달', 'SNS 인사이트 · 이벤트 로그'],
        ['전환', '신메뉴 판매량', '판매 수량 · 신메뉴 매출 비중', 'POS · 멤버십 주문 데이터'],
        ['재방문', '재구매율', '4주 내 재구매 고객 ÷ 신메뉴 구매 고객', '멤버십 · 앱 주문 이력'],
        ['효율', '객단가·업셀링', '신메뉴 포함 주문 객단가 ÷ 직전 4주', 'POS']
      ];
      title = '측정 지표와 데이터 출처';
      note = '출처: 위키백과 · Wikidata';
    } else if (spec.purpose.id === 'market') {
      headers = ['구분', '확인 내용', '수치', '출처'];
      rows = ((research.web && research.web.figures) || []).slice(0, 5).map(function (f) {
        return [clipText(providerLabel(f.provider, f.url), 10), clipText(String(f.label || '').split(/\s*—/)[0], 22), f.value, clipText(sourceLabel({ provider: f.provider, title: f.source, url: f.url }), 26)];
      });
      if (!rows.length) return null;
      title = brand + ' 공개 지표 ' + rows.length + '건';
      note = '출처: 위키백과 · Wikidata · 공개 자료 기준';
    } else {
      headers = ['단계', '핵심 질문', '확인 방법', '산출물'];
      rows = [
        ['현황', '지금 어디에 있는가', '공개 지표·첨부 자료 집계', '기준선(Baseline) 수치'],
        ['원인', '왜 이 결과가 나왔는가', '지표 분해·비교 대상 대조', '원인 가설 3개'],
        ['선택', '무엇을 먼저 할 것인가', '효과·비용·기간 비교', '우선순위 1~3'],
        ['점검', '성과를 어떻게 확인하는가', 'KPI·점검 주기·담당 지정', '실행·점검 일정']
      ];
      title = '현황·원인·선택·점검 4단계';
      note = '보고 골격 (' + spec.purpose.label + ')';
    }
    var insights = [];
    if (isCampaign) {
      insights = ['도달·참여·전환·재방문 실측값을 사내 데이터로 채워 점검', '재구매율과 객단가가 캠페인 지속 성과를 가른다'];
    } else {
      insights = keyStatements(research, spec, 2);
      if (!insights.length) insights = ['공개 수치 없이 정성 프레임으로 구성'];
    }
    var out = {
      type: 'table', eyebrow: isCampaign ? 'MEASUREMENT' : 'FRAME', title: clipText(title, 28),
      table: { headers: headers, rows: rows, weights: [0.8, 1.4, 2.0, 1.5], note: note },
      insights: insights.slice(0, 2), insightTitle: '해석',
      source: isCampaign ? '출처: 위키백과 · Wikidata' : '출처: ' + (sourceLabel(research.sources && research.sources[0]) || '위키백과')
    };
    if (isCampaign) out.badge = '내부 실적 입력 필요';
    return out;
  }

  function mkInsightCards(spec, research) {
    var an = compareAnalysis(research);
    if (an) {
      var cards = [];
      if (an.rev[0] && an.rev[1]) {
        cards.push({
          tag: 'SCALE', title: '규모 ' + ratioTxt(an.rev[0].n, an.rev[1].n) + ' 차이',
          body: '매출 ' + fmt(an.rev[0].n, 2) + an.rev[0].unit + ' vs ' + fmt(an.rev[1].n, 2) + an.rev[1].unit + (an.emp[0] && an.emp[1] ? ', 직원 수 ' + ratioTxt(an.emp[0].n, an.emp[1].n) + ' 차이' : ''),
          foot: 'Wikidata ' + an.yearText
        });
      }
      if (an.margins) {
        var hi = an.margins.op[0] >= an.margins.op[1] ? 0 : 1;
        cards.push({
          tag: 'PROFITABILITY', title: '수익성, ' + an.targets[hi] + ' 우위',
          body: '영업이익률 ' + fmt(an.margins.op[hi], 1) + '% vs ' + fmt(an.margins.op[1 - hi], 1) + '%' + (an.margins.op[hi] > 30 ? '. 고수익 구조로 업황에 민감' : ''),
          foot: '계산: 영업이익 ÷ 매출'
        });
      }
      if (an.rev[0] && an.rev[1] && an.margins) {
        var bigRev = an.rev[0].n >= an.rev[1].n ? an.targets[0] : an.targets[1];
        var bigM = an.margins.op[0] >= an.margins.op[1] ? an.targets[0] : an.targets[1];
        cards.push({
          tag: 'IMPLICATION', title: bigRev === bigM ? '규모와 수익성 모두 강하다' : '강점이 다르면 협력 축도 다르다',
          body: bigRev === bigM ? bigRev + '의 규모·수익성을 벤치마킹하고 추가 지표로 검증' : '규모는 ' + bigRev + ', 수익성은 ' + bigM + '에서 벤치마킹',
          foot: '기준: ' + an.yearText
        });
      }
      if (cards.length >= 2) {
        var t = an.rev[0] && an.rev[1] && an.margins
          ? ('규모의 ' + (an.rev[0].n >= an.rev[1].n ? an.targets[0] : an.targets[1]) + ', 수익성의 ' + (an.margins.op[0] >= an.margins.op[1] ? an.targets[0] : an.targets[1]))
          : (an.targets[0] + '·' + an.targets[1] + ' 핵심 시사점');
        return { type: 'cards', cols: cards.length >= 3 ? 3 : 2, eyebrow: 'INSIGHT', title: clipText(t, 26), cards: cards.slice(0, 3) };
      }
      return null;
    }
    if ((bestTable(research.attachments) || {}).summary) return mkAttachmentInsightCards(spec, research);
    if (spec.purpose.id === 'campaign') {
      var cards3 = [
        { tag: 'TARGET', title: '타깃 도달', body: '도달이 낮으면 채널 믹스와 빈도부터 점검. 매장 수·앱 활성 사용자가 도달의 상한.' },
        { tag: 'CONVERSION', title: '전환 설계', body: '시즌 한정·별 적립·업셀링 전환 경로를 분리해 판매 기여 확인.' },
        { tag: 'RETENTION', title: '재방문 유도', body: '4주 내 재방문이 캠페인 지속 성과를 결정. 재구매 고객에 다음 신메뉴 연결.' }
      ];
      return { type: 'cards', cols: 3, eyebrow: 'DRIVERS', title: '도달·전환·재방문 점검 포인트', cards: cards3 };
    }
    var used = [], outCards = [];
    (research.sections || []).forEach(function (x) {
      if (outCards.length >= 3) return;
      if (/역사|연혁|논란|비판|각주/i.test(x.heading || '')) return;
      var b = bestSentenceFromSection(x, spec, 55);
      if (!b || used.indexOf(b.text) >= 0) return;
      used.push(b.text);
      outCards.push({ tag: clipText(x.heading || ('포인트 ' + (outCards.length + 1)), 16), title: clipText(fallbackCardTitle(b.text) || x.heading || '핵심', 22), body: clipText(b.text, 55), foot: sourceLabel({ provider: x.provider, title: x.page, url: x.url }) });
    });
    if (outCards.length < 2) {
      keyStatements(research, spec, 4).forEach(function (t) {
        if (outCards.length >= 3 || used.indexOf(t) >= 0) return;
        used.push(t);
        outCards.push({ tag: 'FACT ' + pad2(outCards.length + 1), title: fallbackCardTitle(t), body: clipText(t, 55), foot: '공개 자료' });
      });
    }
    if (outCards.length < 2) return null;
    return { type: 'cards', cols: outCards.length >= 3 ? 3 : 2, eyebrow: 'INSIGHT', title: clipText(spec.title + ' 핵심 포인트', 26), cards: outCards.slice(0, 3) };
  }

  function mkRisksCards(spec, research) {
    var cards = [];
    if (spec.purpose.id === 'campaign') {
      cards = [
        { tag: 'RISK 01', title: '품절·재고 불균형', body: '품절이 입소문 구간에 겹치면 도달이 전환으로 이어지지 않는다. 재고 기준과 대체 안내를 먼저 정한다.' },
        { tag: 'RISK 02', title: '채널 피로·메시지 중복', body: '앱 푸시·SNS·매장 POP가 같은 메시지를 반복하면 참여율이 떨어진다. 채널별 역할을 인지·전환·재방문으로 나눈다.' },
        { tag: 'RISK 03', title: '가격 저항과 기대 관리', body: '가격이 높으면 첫 구매가 멈춘다. 멤버십 혜택·사이즈 선택지로 첫 경험 장벽을 낮춘다.' }
      ];
    } else if (compareAnalysis(research)) {
      var an = compareAnalysis(research);
      cards = [
        { tag: 'CAVEAT 01', title: '기준 연도·환율 차이', body: '지표마다 기준 연도가 다르면 비교가 왜곡된다. 기준일을 맞추고 필요하면 주석을 단다.' },
        { tag: 'CAVEAT 02', title: '단일 출처 의존', body: 'Wikidata·위키백과 수치는 편집 시점에 따라 달라진다. 공시·IR 원문으로 교차 확인한다.' },
        { tag: 'CAVEAT 03', title: '지표로 보이지 않는 것', body: an.targets.slice(0, 2).join('·') + ' 비교는 규모·수익성에 한정된다. 기술 경쟁력·고객 충성도는 정성 평가가 필요하다.' }
      ];
    } else if (research.attachments && research.attachments.tables.length) {
      var unit = unitOf(research);
      cards = [
        { tag: 'RISK 01', title: '집계 기준 오류', body: '첨부 자료의 누락 행·단위 혼재를 먼저 점검한다. 합계와 원본을 대조해 기준을 고정한다.' },
        { tag: 'RISK 02', title: '표본 편중', body: unit + '별 차이가 계속되는 것인지 일시적인 것인지 이전 기간 자료로 확인한다.' },
        { tag: 'RISK 03', title: '실행 없는 보고', body: '개선안마다 담당·기한·점검 지표를 붙여 다음 회의에서 검증한다.' }
      ];
    } else {
      cards = [
        { tag: 'RISK 01', title: '데이터 공백', body: '공개 자료에서 확인되지 않은 수치는 사내 데이터로 채워 검증한다.' },
        { tag: 'RISK 02', title: '출처 시점 차이', body: '자료마다 기준 연도가 다를 수 있다. 수치를 쓸 때 출처와 연도를 함께 확인한다.' },
        { tag: 'RISK 03', title: '일반론으로 흐르는 위험', body: '결론마다 할 일과 점검 지표를 붙여 발표 후 바로 일정에 옮긴다.' }
      ];
    }
    return { type: 'cards', cols: 3, eyebrow: 'RISK & CHECK', title: '실행 전 확인할 리스크 3가지', cards: cards };
  }

  function mkTimeline(spec, research) {
    var items = [];
    var title = '';
    if (spec.purpose.id === 'campaign') {
      items = [
        { when: 'D-7 · 준비', title: 'KPI 기준 확정', body: '4개 KPI 목표치와 데이터 출처(POS·멤버십·SNS)를 합의.' },
        { when: '1주 차 · 도달', title: '인지·도달 점검', body: '채널별 노출·도달을 집계해 반응이 높은 채널에 집중.' },
        { when: '2~4주 차 · 전환', title: '판매·재구매 점검', body: '판매량·객단가·재구매율을 주간 점검하고 혜택을 조정.' },
        { when: '4주 차 · 리뷰', title: '확장·수정 결정', body: '4개 KPI를 기준선과 비교해 시즌 연장·채널 재배분을 결정.' }
      ];
      title = '출시 후 4주 점검 일정';
    } else if (compareAnalysis(research)) {
      items = [
        { when: '1단계 · 1주', title: '지표 기준 통일', body: '비교 지표의 기준 연도·단위를 고정하고 Wikidata·공시로 교차 확인.' },
        { when: '2단계 · 2주', title: '추가 지표 확보', body: '점유율·투자액·고객 지표를 보태 규모·수익성 외 경쟁력까지 확인.' },
        { when: '3단계 · 3~4주', title: '시나리오 비교', body: '각사 강점에 맞춰 협력·투자·벤치마킹 시나리오를 정리.' },
        { when: '4단계 · 5주', title: '의사결정 연결', body: '비교 결과를 담당·기한이 있는 실행 과제로 옮긴다.' }
      ];
      title = '4단계 실행 로드맵';
    } else if (research.attachments && research.attachments.tables.length) {
      items = [
        { when: '1단계', title: '기준선 고정', body: '첨부 자료의 합계·평균·최고·최저를 기준선으로 저장하고 이상치를 확인.' },
        { when: '2단계', title: '원인 확인', body: unitOf(research) + '별 차이가 난 원인을 담당자와 함께 확인.' },
        { when: '3단계', title: '개선안 실행', body: '원인별 할 일을 정하고 담당과 기한을 붙인다.' },
        { when: '4단계', title: '같은 표로 재점검', body: '다음 기간 자료를 같은 방식으로 집계해 격차가 줄었는지 확인.' }
      ];
      title = '기준선부터 목표 재설정까지';
    } else {
      items = [
        { when: 'STEP 01', title: '현황 정리', body: '공개 자료와 첨부에서 확인된 수치·출처를 기준선으로 정리.' },
        { when: 'STEP 02', title: '원인 진단', body: '지표를 분해해 핵심 원인 가설을 세우고 비교 대상과 대조.' },
        { when: 'STEP 03', title: '실행 과제', body: '효과·비용·기간 기준으로 우선순위 1~3을 정해 담당·기한을 붙인다.' },
        { when: 'STEP 04', title: '점검·확장', body: '같은 지표로 일정 주기마다 점검하고 확장·수정 여부를 결정.' }
      ];
      title = '실행·점검 4단계 일정';
    }
    return { type: 'timeline', eyebrow: 'ROADMAP', title: clipText(title, 28), timeline: items };
  }

  function unitOf(research) { var t = bestTable(research.attachments); return (t && t.catName) || '항목'; }

  function mkAttachmentTable(spec, research, only) {
    var att = research.attachments;
    if (!att || !att.tables.length) return null;
    var tb = only || att.tables.reduce(function (a, b) { return ((b.summary ? 1 : 0) + b.rows.length) > ((a.summary ? 1 : 0) + a.rows.length) ? b : a; }, att.tables[0]);
    var headers, rows, weights;
    if (tb.computedTotal && tb.monthCols && tb.monthCols.length) {
      var lastMonths = tb.monthCols.slice(-3);
      headers = [tb.catName, tb.computedTotal.name].concat(lastMonths.map(function (ci) { return tb.headers[ci]; }));
      var order = tb.rows.map(function (_, i) { return i; }).sort(function (a, b) { return (tb.computedTotal.values[b] || 0) - (tb.computedTotal.values[a] || 0); }).slice(0, 6);
      rows = order.map(function (i) {
        return [cut(tb.rows[i][tb.catCol], 12), fmt(tb.computedTotal.values[i], 0)].concat(lastMonths.map(function (ci) { return cut(tb.rows[i][ci] || '', 12); }));
      });
      weights = [1.15, 1.1, 1, 1, 1];
    } else {
      var colIdx = [tb.catCol].concat(tb.headers.map(function (_, i) { return i; }).filter(function (i) { return i !== tb.catCol; })).slice(0, 5);
      if (tb.primary >= 0 && colIdx.indexOf(tb.primary) < 0) colIdx[colIdx.length - 1] = tb.primary;
      headers = colIdx.map(function (i) { return tb.headers[i]; });
      var rsrc = tb.rows.slice();
      if (tb.summary && !tb.timeRows && tb.primary >= 0) rsrc.sort(function (a, b) { return (parseCellNum(b[tb.primary]) || 0) - (parseCellNum(a[tb.primary]) || 0); });
      rows = rsrc.slice(0, 6).map(function (r) { return colIdx.map(function (i) { return r[i]; }); }).map(function (r) { return headers.map(function (_, i) { return cut(r[i] || '', 16); }); });
      weights = [1.3].concat(new Array(Math.max(0, headers.length - 1)).fill(1));
    }
    if (rows.length < 2) return null;
    var insights = [];
    if (tb.summary) {
      var sm = tb.summary, rr = ratioTxt(sm.max, sm.min);
      if (!sm.isRate) insights.push('전체 합계 ' + fmt(sm.sum, 0) + ' · 평균 ' + fmt(sm.avg, 1));
      else insights.push('평균 ' + fmt(sm.avg, 1) + ' · 최고 ' + sm.maxRow + ' ' + smf(sm, sm.max));
      insights.push('최고 ' + sm.maxRow + ' ' + smf(sm, sm.max) + ', 최저 ' + sm.minRow + ' ' + smf(sm, sm.min) + (rr ? ' · ' + rr : ''));
    }
    var title = tb.summary && !tb.timeRows
      ? '상위 ' + tb.catName + ' ' + tb.summary.primaryName
      : (tb.trend ? tb.source + ' 월별 ' + (tb.summary ? tb.summary.primaryName : '추이') : tb.source + ' 자료 요약');
    return {
      type: 'table', eyebrow: 'DATA TABLE', title: clipText(title, 28),
      table: { headers: headers, rows: rows, weights: weights, note: clipText('첨부 파일 원본 ' + tb.rows.length + '행 중 ' + rows.length + '행 발췌 · 단위는 원본 기준' + (tb.computedTotal ? ' · ' + tb.computedTotal.name + '은 월별 값으로 계산' : ''), 88) },
      insights: insights.slice(0, 3), insightTitle: '해석',
      source: '출처: 첨부 파일 ' + tb.source + (tb.sheet ? ' · ' + tb.sheet : '')
    };
  }

  function mkAttachmentInsightCards(spec, research, only) {
    var tb = only || bestTable(research.attachments);
    if (!tb || !tb.summary) return null;
    var sm = tb.summary, r = ratioTxt(sm.max, sm.min), ra = ratioTxt(sm.max, sm.avg);
    var last;
    if (tb.trend) {
      var tv = tb.trend.values, c0 = tb.trend.cats[0], c1 = tb.trend.cats[tb.trend.cats.length - 1];
      var chg = tv[0] > 0 ? (tv[tv.length - 1] / tv[0] - 1) * 100 : null;
      last = { tag: 'TREND', title: '추이 ' + (chg === null ? fmt(tv[0], 0) + '→' + fmt(tv[tv.length - 1], 0) : (chg >= 0 ? '+' : '') + fmt(chg, 1) + '%'),
        body: clipText(c0 + '→' + c1 + ' 합계 ' + fmt(tv[0], 0) + '→' + fmt(tv[tv.length - 1], 0) + '. ' + (tv[tv.length - 1] >= tv[0] ? '늘어난 요인을 확인해 이어 간다.' : '줄어든 요인을 먼저 확인한다.'), 55), foot: '첨부 집계' };
    } else {
      last = { tag: 'AVERAGE', title: '평균 ' + fmt(sm.avg, 1), body: clipText(sm.count + '개 ' + tb.catName + ' 평균. 평균보다 낮은 ' + tb.catName + '은 ' + belowAvg(tb) + '개.', 55), foot: tb.source };
    }
    var title = tb.timeRows
      ? sm.primaryName + ' 최고 ' + sm.maxRow + ' · 최저 ' + sm.minRow
      : '최고 ' + sm.maxRow + ', 최저 ' + sm.minRow + (r ? ' · ' + r + ' 격차' : '');
    return {
      type: 'cards', cols: 3, eyebrow: 'INSIGHT', title: clipText(title, 28),
      cards: [
        { tag: 'TOP', title: '최고 ' + sm.maxRow, body: clipText(sm.primaryName + ' ' + smf(sm, sm.max) + (ra ? ', 평균의 ' + ra + ' 수준' : '') + '. ' + (tb.timeRows ? '이때 무엇이 달랐는지 확인한다.' : '잘된 이유를 확인해 다른 ' + tb.catName + '에 적용한다.'), 55), foot: clipText(tb.source, 30) },
        { tag: 'LOW', title: '최저 ' + sm.minRow, body: clipText(sm.primaryName + ' ' + smf(sm, sm.min) + (r ? ', 최고 대비 ' + r + ' 차이' : '') + '. 낮은 원인을 먼저 확인한다.', 55), foot: clipText(tb.source, 30) },
        last
      ]
    };
  }
  function belowAvg(tb) {
    var vals = tb.computedTotal ? tb.computedTotal.values : tb.rows.map(function (r) { return parseCellNum(r[tb.primary]); });
    return vals.filter(function (v) { return v !== null && v < tb.summary.avg; }).length;
  }

  function mkAttachmentImprovement(spec, research) {
    var tb = bestTable(research.attachments);
    if (!tb || !tb.summary) return null;
    var sm = tb.summary, unit = tb.catName;
    var cards = tb.timeRows ? [
      { tag: 'PLAN 01', title: '높았던 시기 원인 확인', body: clipText(sm.maxRow + '에 ' + sm.primaryName + '이 가장 높았던 이유를 정리해 다시 쓸 방법을 고른다.', 55), foot: '근거: 최고 ' + smf(sm, sm.max) },
      { tag: 'PLAN 02', title: '낮았던 시기 대비', body: clipText(sm.minRow + '에 낮아진 원인을 확인하고 같은 상황이 오기 전에 할 일을 정한다.', 55), foot: '근거: 최저 ' + smf(sm, sm.min) },
      { tag: 'PLAN 03', title: '같은 표로 추이 관리', body: clipText('다음 기간도 같은 표에 이어 적어 평균(' + fmt(sm.avg, 1) + ')과 비교한다.', 55), foot: '첨부 데이터 기준' }
    ] : [
      { tag: 'PLAN 01', title: clipText('상위 ' + unit + ' 방식 확인', 18), body: clipText(sm.maxRow + '의 방식 중 다른 ' + unit + '에도 쓸 수 있는 것을 목록으로 만든다.', 55), foot: clipText('근거: ' + sm.primaryName + ' 최고 ' + smf(sm, sm.max), 34) },
      { tag: 'PLAN 02', title: clipText('하위 ' + unit + ' 집중 지원', 18), body: clipText(sm.minRow + '의 원인을 확인하고 지원한다. 1차 목표는 평균(' + fmt(sm.avg, 1) + ')이다.', 55), foot: clipText('근거: 최저 ' + smf(sm, sm.min), 34) },
      { tag: 'PLAN 03', title: '격차 점검', body: '같은 지표로 다시 집계해 최고·최저 격차가 줄었는지 확인한다.', foot: '첨부 데이터 기준' }
    ];
    var head = (spec.raw || '').match(/(상반기|하반기|[1-4]\s*분기|다음\s*(?:달|분기|해)|내년)\s*(?=개선|실행|계획|전략|목표)/);
    return { type: 'cards', cols: 3, eyebrow: 'ACTION PLAN', title: clipText((head ? head[1] + ' ' : '') + '개선안 3가지', 28), cards: cards };
  }

  /* 사진 슬라이드 — 올린 사진을 그대로 싣는다 */
  function mkPhotoSlides(spec, research) {
    return ((research.attachments && research.attachments.images) || []).slice(0, 6).filter(function (im) { return im && im.dataUrl; }).map(function (im, i) {
      return {
        type: 'photo', eyebrow: 'PHOTO ' + pad2(i + 1), title: cut('사진 ' + (i + 1) + ' — ' + String(im.name || '첨부 사진').replace(/\.[a-z0-9]+$/i, ''), 46),
        image: { name: im.name, width: im.width, height: im.height, dataUrl: im.dataUrl },
        caption: im.caption || '', source: '출처: 첨부 사진 ' + (im.name || '')
      };
    });
  }

  /* ---- 같은 내용 반복 막기 */
  function bodyKeys(sl) {
    var norm = function (t) { return String(t || '').replace(/\s+/g, '').slice(0, 36); };
    if (sl.type === 'photo') return [String((sl.image || {}).dataUrl || '').slice(-200)];
    if (sl.cards) return sl.cards.map(function (c) { return norm(c.body || c.title); });
    if (sl.timeline) return sl.timeline.map(function (t) { return norm(t.body); });
    if (sl.table) return (sl.table.rows || []).map(function (r) { return norm(r.join('|')); });
    if (sl.chart) return [JSON.stringify([sl.chart.cats, (sl.chart.series || []).map(function (x) { return x.values; })])];
    if (sl.kpis) return sl.kpis.map(function (k) { return norm(k.label + k.value); });
    return [norm(sl.title)];
  }
  /** 두 슬라이드의 본문이 절반 이상(strict면 절반 초과) 같은가 */
  function sameContent(a, b, strict) {
    if (a.type !== b.type) return false;
    var ka = bodyKeys(a), kb = bodyKeys(b);
    if (!ka.length || !kb.length) return false;
    var hit = ka.filter(function (k) { return k && kb.some(function (o) { return o === k || (o.length >= 10 && k.length >= 10 && (o.indexOf(k.replace(/…$/, '')) === 0 || k.indexOf(o.replace(/…$/, '')) === 0)); }); }).length, base = Math.min(ka.length, kb.length);
    return strict ? hit > base / 2 : hit >= base / 2;
  }
  function duplicatePairs(slides) {
    var out = [];
    slides.forEach(function (a, i) {
      if (a.type === 'cover' || a.type === 'closing') return;
      for (var j = i + 1; j < slides.length; j++) if (sameContent(a, slides[j], true)) out.push([i + 1, j + 1]);
    });
    return out;
  }

  function mkFillerSlides(spec, research) {
    var list = [
      mkRisksCards(spec, research),
      mkTimeline(spec, research),
      mkInsightCards(spec, research)
    ];
    /* 첨부 표가 여러 개면 표마다 한 장씩 */
    ((research.attachments && research.attachments.tables) || []).forEach(function (t) {
      list.push(mkAttachmentTable(spec, research, t));
      if (t.summary) list.push(mkAttachmentInsightCards(spec, research, t));
    });
    /* 문서·웹 자료의 소제목 묶음 */
    for (var o = 0; o < Math.min((research.sections || []).length, 60); o += 2) list.push(mkCardsFromSections(spec, research, o, 2));
    list.push(mkMeasureTable(spec, research), mkOutcomeChecklist(spec, research), mkSourcesCards(spec, research));
    return list.filter(Boolean);
  }

  /* 자료가 없을 때 쓰는 질문 슬라이드 — 장마다 묻는 것이 다르다 */
  function mkQuestionSlides(spec) {
    var Q = [
      ['배경', '왜 지금 이 일을 하는지 먼저 밝힌다', [['지금 상황', '현재 상태를 숫자나 사실로 적는다.'], ['불편한 점', '누가 어떤 어려움을 겪는지 적는다.'], ['미루면 생기는 일', '하지 않을 때의 손해를 적는다.']]],
      ['목표', '끝났을 때의 모습을 한 문장으로 정한다', [['바라는 결과', '무엇이 달라져야 하는지 적는다.'], ['확인할 숫자', '성공을 판단할 숫자와 목표값을 적는다.'], ['하지 않을 것', '이번에 다루지 않을 범위를 적는다.']]],
      ['대상', '누구를 위한 일인지 좁힌다', [['주요 대상', '가장 먼저 도울 사람을 적는다.'], ['필요한 것', '그 사람이 가장 원하는 것을 적는다.'], ['만나는 곳', '그 사람을 어디서 만날 수 있는지 적는다.']]],
      ['내용', '무엇을 할지 세 가지로 묶는다', [['첫째 할 일', '가장 효과가 큰 일을 적는다.'], ['둘째 할 일', '첫째를 도와주는 일을 적는다.'], ['셋째 할 일', '나중에 이어 갈 일을 적는다.']]],
      ['방법', '어떤 순서로 진행할지 정한다', [['준비', '시작 전에 갖춰야 할 것을 적는다.'], ['진행', '매주 할 일을 적는다.'], ['마무리', '끝난 뒤 정리할 것을 적는다.']]],
      ['사람', '누가 무엇을 맡는지 정한다', [['책임자', '최종 결정을 할 사람을 적는다.'], ['실무 담당', '일을 직접 할 사람을 적는다.'], ['도와줄 곳', '협조가 필요한 부서를 적는다.']]],
      ['비용', '필요한 돈과 시간을 밝힌다', [['필요한 비용', '항목별 금액을 적는다.'], ['필요한 시간', '담당자별로 드는 시간을 적는다.'], ['줄일 방법', '이미 있는 것을 쓸 수 있는지 적는다.']]],
      ['기대 효과', '얻는 것을 숫자로 약속한다', [['바로 좋아지는 것', '한 달 안에 보일 변화를 적는다.'], ['나중에 좋아지는 것', '석 달 뒤의 변화를 적는다.'], ['확인 방법', '언제 무엇으로 잴지 적는다.']]],
      ['비슷한 사례', '먼저 해 본 곳에서 배운다', [['잘된 사례', '참고할 곳과 그 이유를 적는다.'], ['안된 사례', '피해야 할 점을 적는다.'], ['우리에게 맞게', '그대로 쓸 수 없는 부분을 적는다.']]],
      ['예상 질문', '듣는 사람이 물을 것을 미리 답한다', [['비용 질문', '왜 이만큼 드는지 답을 적는다.'], ['효과 질문', '효과를 믿을 근거를 적는다.'], ['일정 질문', '늦어지면 어떻게 할지 적는다.']]]
    ];
    return Q.map(function (q) {
      return { type: 'cards', cols: 3, eyebrow: 'TO FILL', title: cut(q[0] + ' — ' + q[1], 46), needsInput: true,
        cards: q[2].map(function (c, i) { return { tag: '질문 ' + pad2(i + 1), title: c[0], body: c[1], foot: '내용 입력 필요' }; }) };
    });
  }

  function mkOutcomeChecklist(spec, research) {
    var webSrc = (research.sources || []).filter(function (x) { return /^https?:/.test(x.url); }).length;
    var cards = [
      { tag: 'DATA', title: '무엇을 근거로 삼나', body: clipText('웹 출처 ' + webSrc + '개, 수치 ' + ((research.web && research.web.figures) || []).length + '건, 첨부 ' + (research.attachments.files.length) + '건 반영. 빠진 수치는 담당자에게 확인.', 55) },
      { tag: 'MESSAGE', title: '결론이 한 문장으로 말되나', body: '제목만 읽어도 결론이 이어지는지 확인한다.' },
      { tag: 'NEXT', title: '발표 후 무엇이 남나', body: '결정할 일은 마무리 슬라이드에 모아 담당·기한을 회의에서 채운다.' }
    ];
    return { type: 'cards', cols: 3, eyebrow: 'CHECK', title: '보고 전 최종 점검', cards: cards };
  }

  function mkSourcesCards(spec, research) {
    var srcs = (research.sources || []).slice(0, 6);
    if (srcs.length < 2) return null;
    var cards = srcs.slice(0, 3).map(function (x, i) {
      var lab = sourceLabel(x);
      var title = clipText(String(x.title || '').replace(/…+/g, ''), 26) || lab;
      return {
        tag: clipText(providerLabel(x.provider, x.url), 14) + ' ' + pad2(i + 1),
        title: title,
        body: clipText(lab + (x.date ? ' · ' + x.date : ''), 55),
        foot: ''
      };
    });
    return { type: 'cards', cols: 3, eyebrow: 'SOURCES', title: '참고 자료', cards: cards };
  }

  function mkClosing(spec, research) {
    var actions = [];
    if (spec.purpose.id === 'campaign') {
      actions = [
        { title: '데이터 확보', body: 'POS·멤버십·SNS 담당자를 정해 4개 KPI 실측값을 수집.' },
        { title: 'KPI 기준 확정', body: '4개 KPI 목표치와 기준선을 합의해 측정표에 반영.' },
        { title: '4주 리뷰 일정', body: '출시 4주 차 점검 회의와 리포트 양식을 캘린더에 고정.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '데이터·KPI·점검 주기 확정', subtitle: '측정 체계를 먼저 정하면 4주 뒤 성과 리뷰가 숫자로 끝난다.', actions: actions };
    }
    var an = compareAnalysis(research);
    if (an) {
      actions = [
        { title: '지표 기준 통일', body: '기준 연도와 단위를 고정하고 차이가 큰 지표에는 주석을 단다.' },
        { title: '추가 지표 확보', body: '점유율·투자액·고객 지표로 규모·수익성 외 경쟁력까지 확인.' },
        { title: '의사결정 연결', body: '협력·투자·벤치마킹 중 쓸 판단을 정하고 실행 과제를 붙인다.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '비교 이후 실행 과제', subtitle: an.targets.slice(0, 2).join('·') + ' 비교를 실행 항목으로 옮긴다.', actions: actions };
    }
    if (research.attachments && research.attachments.tables.length) {
      var sm = bestTable(research.attachments).summary || null;
      var baseLine = sm ? ((sm.isRate ? '' : '합계 ' + fmt(sm.sum, 0) + '·') + '평균 ' + fmt(sm.avg, 1)) : '첨부 표의 값';
      actions = [
        { title: '기준선 고정', body: clipText(baseLine + '을 기준선으로 저장하고 원본 대조.', 42) },
        { title: '개선안 실행', body: '상위·하위 격차를 줄일 개선안을 고르고 담당·시작일을 정한다.' },
        { title: '점검 일정', body: '같은 표로 다시 집계할 날짜를 정하고 목표를 조정.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '기준선·개선안·점검 일정 확정', subtitle: '첨부 자료의 실제 수치를 기준선으로 삼아 계속 추적한다.', actions: actions };
    }
    if (spec.purpose.id === 'policy') {
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '대응 방향·담당·일정 확정', subtitle: '쟁점별 대응을 담당과 일정에 묶어 바로 실행한다.', actions: [
        { title: '쟁점별 대응', body: '가장 영향이 큰 쟁점부터 대응안을 정한다.' },
        { title: '이해관계자 협의', body: '기관·업계·이용자와 협의할 사항 정리' },
        { title: '점검 일정', body: '발표·시행 시점에 맞춰 재점검 날짜를 정한다.' }
      ] };
    }
    if (spec.purpose.id === 'tech') {
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '검증·출시·확장 일정 확정', subtitle: '기술 검증 결과를 출시와 확장 결정으로 연결한다.', actions: [
        { title: '기술 검증', body: '핵심 성능 지표와 검증 기준을 확정한다.' },
        { title: '출시 일정', body: '파일럿·출시 날짜와 담당을 정한다.' },
        { title: '확장 지표', body: '적용 고객 수와 성능 지표로 확장 여부를 판단.' }
      ] };
    }
    if (spec.purpose.id === 'strategy') {
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '실행 과제·담당·점검 지표 확정', subtitle: '전략 과제를 담당·기한이 있는 실행 항목으로 옮긴다.', actions: [
        { title: '우선순위 확정', body: '과제 1~3의 순서와 범위를 확정한다.' },
        { title: '담당·기한', body: '과제마다 담당과 마감일을 정한다.' },
        { title: '점검 지표', body: '과제별 목표 수치와 점검 주기를 지정.' }
      ] };
    }
    if (spec.purpose.id === 'market') {
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '진입·투자·점검 포인트 확정', subtitle: '시장 신호를 실행 판단과 점검 지표로 연결한다.', actions: [
        { title: '기회 영역 선택', body: '성장 신호가 큰 영역을 우선순위로 정한다.' },
        { title: '투자·진입 판단', body: '규모·경쟁 구도를 보고 진입 방식을 정한다.' },
        { title: '점검 지표', body: '시장 점유율·성장률을 주기적으로 추적.' }
      ] };
    }
    actions = [
      { title: '데이터 확보', body: '빠진 수치를 담당자에게 요청해 빈칸을 채운다.' },
      { title: '우선순위 확정', body: '실행 과제 1~3의 담당과 기한을 정해 다음 회의에서 확인.' },
      { title: '점검 지표 지정', body: '같은 지표로 일정 주기마다 점검하고 확장·수정 여부를 결정.' }
    ];
    return { type: 'closing', eyebrow: 'NEXT STEP', title: '실행 과제·점검 지표 확정', subtitle: spec.title + ' 보고를 실행 항목으로 마무리한다.', actions: actions };
  }

  /* ---------------------------------------------------- 줄·개수 보정 */
  function weaveMustInclude(slides, spec, research) {
    if (!spec.mustInclude || !spec.mustInclude.length) return;
    spec.mustInclude.forEach(function (item, k) {
      var phrase = item.keyword;
      var present = slides.some(function (sl) { return SD.slideText(sl).indexOf(phrase) >= 0; });
      if (present) return;
      var hit = sectionFor(phrase, research, true);
      var body = hit ? (bestSentenceFromSection(hit, spec, 55) || {}).text || condenseText(hit.lead, 42) : '';
      if (!body) body = phraseBody(phrase, spec);
      item.placeholder = !hit;
      for (var i = 0; i < slides.length; i++) {
        var sl = slides[i];
        if (sl.type === 'cards' && sl.cards && sl.cards.length < 4) {
          sl.cards.push({ tag: '요청 항목', no: sl.cards.length + 1, title: phrase, body: clipText(body, 55), foot: hit ? sourceLabel({ provider: hit.provider, title: hit.page, url: hit.url }) : '내용 입력 필요' });
          sl.cols = sl.cards.length >= 3 ? (sl.cards.length === 4 ? 2 : 3) : 2;
          return;
        }
      }
      for (var j = 0; j < slides.length; j++) {
        var s2 = slides[j];
        if (s2.type === 'kpi' && s2.bullets && s2.bullets.length < 4) {
          s2.bullets.push(mustBullet(phrase, body));
          return;
        }
        if (s2.type === 'chart' && s2.insights && s2.insights.length < 3) {
          s2.insights.push(mustBullet(phrase, body));
          return;
        }
        if (s2.type === 'table' && s2.insights && s2.insights.length < 3) {
          s2.insights.push(mustBullet(phrase, body));
          return;
        }
      }
      var cl = slides[slides.length - 1];
      if (cl && cl.type === 'closing' && cl.actions) {
        cl.actions.push({ title: phrase, body: clipText(body, 42) });
        cl.actions = cl.actions.slice(0, 4);
      }
    });
  }
  function mustBullet(phrase, body) {
    var b = phrase + ' · ' + body;
    if (b.length <= 36) return b;
    var p2 = phrase + ' 반영';
    return p2.length <= 36 ? p2 : clipText(phrase, 36);
  }
  function phraseBody(phrase, spec) {
    if (/(일정|기간|개월|주|분기|로드맵|타임라인)/.test(phrase)) return '실행 단계와 점검 일정에 반영, 담당·기한 명시';
    if (/(예산|비용|원|억|만)/.test(phrase)) return '항목별 비용과 우선순위에 반영해 실행안 조정';
    if (/(채널|sns|인스타|네이버|유튜브|앱|매장|오프라인)/i.test(phrase)) return '실행 항목에 포함해 채널별 역할과 지표 정리';
    return '보고서 핵심 요구사항으로 결론과 실행안에 반영';
  }
  /** 항목 이름과 가장 관련 있는 자료 문단. strict 면 핵심어가 실제로 들어 있어야 한다 */
  function sectionFor(item, research, strict) {
    var words = String(item || '').split(/[\s·,/()]+/).map(function (w) { return w.replace(/(?:은|는|이|가|을|를|의|과|와|및)$/, ''); }).filter(function (w) { return w.length >= 2 && !/^(현황|분석|개요|소개|내용|정리|방안|계획|결과|포함)$/.test(w); });
    var best = null, bs = 0;
    (research.sections || []).forEach(function (x) {
      var sc = 0;
      words.forEach(function (w) { if ((x.heading || '').indexOf(w) >= 0) sc += 3; else if ((x.lead || '').indexOf(w) >= 0) sc += 1; });
      if (sc > bs) { bs = sc; best = x; }
    });
    return best && (!strict || bs >= Math.min(3, words.length)) ? best : null;
  }

  /** 문장 앞부분의 주어만 떼어 카드 제목으로 쓴다: '전체 예산은 1억…' → '전체 예산' */
  function subjectOf(sent, i) {
    var m = String(sent).match(/^(.{2,18}?)(?:에서는|에는|부터|까지|은|는|이|가|에|도)\s/);
    return m ? m[1] : '확인한 내용 ' + (i + 1);
  }
  function figureIn(sent) {
    var m = String(sent).match(/(?:\d[\d,.]*\s*(?:조|억|천|백|십|만)+\s*)+(?:\d[\d,.]*\s*(?:천|만)?\s*)*(?:원|달러|명|개|건)|\d[\d,.]*\s*(?:%|％|원|달러|명|개|건|배|주|개월|일|분|시간|회|곳)/);
    return m ? trim(m[0]) : '';
  }

  function outlineSlide(item, idx, spec, research, used) {
    function fresh(sl) { return sl && !(used || []).some(function (u) { return sameContent(sl, u); }); }
    var an = compareAnalysis(research);
    var isChart = /(현황|추이|동향|시장|규모|지표|데이터|실적)/.test(item);
    var isTable = (/(비교|경쟁|차이|지표)/.test(item) || asksTable(item)) && !isChart;
    var isPlan = /(일정|로드맵|계획|실행|추진|전략|제언|개선)/.test(item);
    var itemText = clipText(item, 26);
    var direct = sectionFor(item, research, true);
    if (direct && !an) {
      var sents = [direct.lead].concat(direct.bullets || []).join(' ').split(/(?<=[.!?。])\s+/).map(trim).filter(function (x) { return x.length >= 6; }).slice(0, 3);
      if (sents.length >= 2) {
        var ds = { type: 'cards', cols: sents.length, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: itemText,
          cards: sents.map(function (x, i) {
            var body = condenseText(x, 55) || clipText(x, 55);
            if (body.indexOf('38%가 첫 달에') < 0 && x.indexOf('38%가 첫 달에') >= 0) body = clipText(x, 55);
            if (body.indexOf('1억 2천만 원') < 0 && x.indexOf('1억 2천만 원') >= 0) body = clipText(x, 55);
            return { tag: '확인 ' + pad2(i + 1), title: clipText(subjectOf(x, i), 20), metric: clipText(figureIn(x), 12), body: body, foot: sourceLabel({ provider: direct.provider, title: direct.page, url: direct.url }) };
          }) };
        if (fresh(ds)) return ds;
      }
    }
    var tl = isPlan ? mkTimeline(spec, research) : null;
    if (fresh(tl)) { tl.eyebrow = 'OUTLINE ' + pad2(idx + 1); tl.title = itemText; return tl; }
    if (isTable && an) {
      var tb = mkCompareTable(spec, research, an);
      if (fresh(tb)) { tb.eyebrow = 'OUTLINE ' + pad2(idx + 1); tb.title = clipText(itemText + ' 비교', 28); return tb; }
    }
    if (isChart) {
      var ch = mkChartSlide(spec, research, '');
      if (fresh(ch)) { ch.eyebrow = 'OUTLINE ' + pad2(idx + 1); ch.title = itemText; return ch; }
    }
    var cards = artifactDrivenCardSet(spec, research);
    if (cards && cards.length >= 2) {
      var cs = { type: 'cards', cols: 2, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: itemText, cards: cards };
      if (fresh(cs)) return cs;
    }
    var alt = mkFillerSlides(spec, research).filter(function (x) { return x.type === 'cards' && x.eyebrow === 'EVIDENCE' && fresh(x); })[0];
    if (alt) { alt.eyebrow = 'OUTLINE ' + pad2(idx + 1); alt.title = itemText; return alt; }
    var sec = direct;
    var secBody = sec ? (bestSentenceFromSection(sec, spec, 55) || {}).text || condenseText(sec.lead, 55) : '';
    return {
      type: 'cards', cols: 2, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: itemText, needsInput: !sec,
      cards: [
        { tag: '관점', title: clipText(itemText, 18), body: secBody || clipText(itemText + ' 핵심 현황과 근거', 55), foot: sec ? sourceLabel({ provider: sec.provider, title: sec.page, url: sec.url }) : '요청 목차' },
        { tag: '실행', title: '확인할 질문', body: '수치·원인·담당을 한 줄씩 정리해 다음 항목으로 연결', foot: '요청 목차' }
      ]
    };
  }

  /* ================================================== 6대 발표 포맷 덱 빌더 */
  function fcut(t, n) {
    t = trim(t).replace(/[—–]/g, '·').replace(/%[0-9A-Fa-f]{2}/g, ' ');
    if (!n || t.length <= n) return t;
    return hardTrim(t, n) || t.slice(0, n).trim();
  }
  function fnote(t) {
    return trim(t).replace(/[—–]/g, '·').replace(/\.{3,}|…/g, '').replace(/%[0-9A-Fa-f]{2}/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  function FC(tag, title, body, foot) {
    var c = { tag: fcut(tag, 16), title: fcut(title, 22), body: fcut(body, 52) };
    if (foot) c.foot = fcut(foot, 30);
    return c;
  }
  function FBL(t) { return fcut(t, 34); }

  function formatCtx(spec, research) {
    var ctx = { kpis: [], kpiSlide: null, chartSlide: null, facts: [], sources: [], webSources: [], figures: [], sections: research.sections || [], att: research.attachments || {} };
    try { ctx.kpiSlide = mkKpiGeneral(spec, research); } catch (e1) { ctx.kpiSlide = null; }
    if (ctx.kpiSlide && ctx.kpiSlide.kpis && ctx.kpiSlide.kpis.length) ctx.kpis = ctx.kpiSlide.kpis.slice(0, 4);
    if (!ctx.kpis.length) { try { ctx.kpis = metricKpisFromWeb(research, spec).slice(0, 4); } catch (e2) { ctx.kpis = []; } }
    try { ctx.chartSlide = mkChartSlide(spec, research, ''); } catch (e3) { ctx.chartSlide = null; }
    try { ctx.facts = (keyStatements(research, spec, 8, 34) || []).map(function (x) { return fcut(x, 34); }).filter(Boolean); } catch (e4) { ctx.facts = []; }
    ctx.sources = (research.sources || []).filter(function (x) { return x && (x.title || x.url); });
    ctx.webSources = ctx.sources.filter(function (x) { return /^https?:/.test(x.url || ''); });
    var figs = (research.figures || []).concat((research.web && research.web.figures) || []);
    ctx.figures = figs.filter(function (f, i, arr) { return f && f.label && arr.findIndex(function (o) { return o && o.label === f.label; }) === i; });
    ctx.missingStats = !(ctx.kpis.length >= 2 || ctx.chartSlide || ctx.figures.length);
    return ctx;
  }
  function fSectionLines(ctx, max, len) {
    var out = [];
    function push(raw) {
      var t = prepSentence(raw);
      if (!t || isEnglishHeavy(t)) return;
      var h = fcut(humanizeSentence(t), len || 46);
      if (h && h.length >= 10 && out.indexOf(h) < 0) out.push(h);
    }
    (ctx.sections || []).forEach(function (x) {
      if (out.length >= max) return;
      push(x.lead);
      (x.bullets || []).forEach(function (b) { if (out.length < max) push(b); });
    });
    ((ctx.att && ctx.att.bullets) || []).forEach(function (b) { if (out.length < max) push(b); });
    return out.slice(0, max);
  }
  function fExcerpts(ctx, spec, max, len) {
    var out = fSectionLines(ctx, max, len);
    if (out.length < max) {
      ctx.facts.forEach(function (f) { if (out.length < max && out.indexOf(f) < 0) out.push(f); });
    }
    return out.slice(0, max);
  }
  function fStatLines(ctx, max) {
    var out = [];
    ctx.figures.forEach(function (f) {
      if (out.length >= max) return;
      var raw = String(f.label || '');
      var parts = raw.split(/\s*[—–]\s*/);
      var lab = fcut(parts[0] || raw, 26);
      var val = fcut(String(f.value || (parts[1] || '')), 14);
      var t = (val && lab.indexOf(val) < 0) ? (lab + ' ' + val) : lab;
      t = fcut(t, 34);
      if (t && t.length >= 8 && out.indexOf(t) < 0) out.push(t);
    });
    if (!out.length) ctx.facts.slice(0, max).forEach(function (f) { if (out.indexOf(f) < 0) out.push(f); });
    return out.slice(0, max);
  }
  function fKpiSlide(spec, ctx, eyebrow, title, role) {
    /* KPI 레이아웃은 카드 3장 이상일 때만 유지된다(2장 이하는 표·차트로 대신) */
    if (ctx.kpis.length < 3) return null;
    var tp = spec.topic || spec.title || '주제';
    var bullets = ctx.facts.slice(0, 3);
    if (!bullets.length) bullets = [FBL(tp + ' 공개 지표 ' + ctx.kpis.length + '건')];
    var slide = {
      type: 'kpi', eyebrow: fcut(eyebrow, 50), title: fcut(title, 30), role: role,
      kpis: ctx.kpis.map(function (k) { return { label: fcut(k.label, 26), value: String(k.value), unit: String(k.unit || ''), note: fcut(k.note || '', 28) }; }),
      bullets: bullets.map(FBL), insightTitle: '핵심 메시지',
      source: ctx.kpiSlide && ctx.kpiSlide.source ? fcut(ctx.kpiSlide.source, 86) : ''
    };
    if (ctx.kpiSlide && ctx.kpiSlide.badge) slide.badge = ctx.kpiSlide.badge;
    return slide;
  }
  function fChartSlide(ctx, eyebrow, title, role) {
    if (!ctx.chartSlide) return null;
    var c = JSON.parse(JSON.stringify(Object.assign({}, ctx.chartSlide, { image: undefined })));
    c.eyebrow = fcut(eyebrow, 50); c.title = fcut(title, 30); c.role = role;
    return c;
  }
  function fPad(slides, N, extras) {
    var closing = slides.pop();
    var i = 0;
    while (slides.length < N - 1 && extras.length) {
      var k = extras[i % extras.length];
      var round = Math.floor(i / extras.length);
      slides.push(k(round));
      i += 1;
    }
    if (slides.length > N - 1) slides = slides.slice(0, N - 1);
    slides.push(closing);
    return slides;
  }
  function fCover(spec, role, eyebrow, badge, subtitle) {
    return { type: 'cover', role: role, eyebrow: fcut(eyebrow, 50), badge: fcut(badge, 22), title: fcut(spec.title || spec.topic, 30), subtitle: fcut(subtitle, 70) };
  }
  function fClosing(spec, role, eyebrow, title, subtitle, actions) {
    return { type: 'closing', role: role, eyebrow: fcut(eyebrow, 50), title: fcut(title, 30), subtitle: fcut(subtitle, 70),
      actions: actions.map(function (a) { return { title: fcut(a[0], 18), body: fcut(a[1], 42) }; }) };
  }
  function fPlaceholderCards(spec, role, eyebrow, title, tag, body) {
    var tp = fcut(spec.topic || '주제', 22);
    return { type: 'cards', role: role, cols: 3, eyebrow: fcut(eyebrow, 50), title: fcut(title, 30), needsInput: true,
      cards: [
        FC(tag || 'SLOT', '확인 필요', body || (tp + ' 관련 자료는 내부·외부 확인 필요'), '자료 확인 필요'),
        FC('SLOT', '입력할 내용', '담당과 출처, 기준일을 정해 한 줄씩 채운다.', '내용 입력 필요'),
        FC('SLOT', '다음 단계', '확인된 자료만 남기고 다시 발표한다.', '내용 입력 필요')
      ] };
  }

  /* ---------------------------------------------------- ① TED 강연형 */
  function tedDeck(spec, research, ctx, N) {
    var tp = fcut(spec.topic || '주제', 22);
    var slides = [];
    slides.push(fCover(spec, 'opening', 'TED TALK · OPENING', 'TED 강연', '지금 우리에게 ' + tp + '은 왜 중요할까요?'));
    var ex = fExcerpts(ctx, spec, 3, 46);
    var big = [
      FC('BIG IDEA', '한 문장으로', '한 문장으로 말하면, ' + tp + '는 오늘의 선택을 바꾸는 질문이다.', '핵심 메시지'),
      FC('WHY NOW', '왜 지금인가', '왜 지금인가: ' + tp + '를 미루면 기회비용이 커진다.', '강연 메시지'),
      FC('TAKEAWAY', '기억할 한 줄', tp + ', 작은 시작이 큰 변화를 만든다.', '한 줄 메시지')
    ];
    slides.push({ type: 'cards', role: 'bigidea', cols: 3, eyebrow: 'TED · BIG IDEA', title: fcut('핵심 메시지 · ' + tp, 30), cards: big });
    var exTitles = ['현장의 장면', '숫자로 본 장면', '사람의 변화'];
    var exCards = [0, 1, 2].map(function (i) {
      var t = ex[i];
      if (t) return FC('EXAMPLE ' + pad2(i + 1), exTitles[i], t, '공개 자료 발췌');
      return FC('EXAMPLE ' + pad2(i + 1), exTitles[i], tp + '의 구체 사례를 한 장면으로 적는다.', '사례 입력 필요');
    });
    slides.push({ type: 'cards', role: 'example', cols: 3, eyebrow: 'TED · EXAMPLE', title: fcut('구체 예시 · ' + tp, 30), cards: exCards, needsInput: !ex.length });
    var data = fKpiSlide(spec, ctx, 'TED · DATA', '데이터 근거 · ' + tp, 'data') || fChartSlide(ctx, 'TED · DATA', '데이터 근거 · ' + tp, 'data');
    if (!data) {
      data = { type: 'cards', role: 'data', cols: 3, eyebrow: 'TED · DATA', title: fcut('데이터 근거 · ' + tp, 30), needsInput: true,
        cards: [
          FC('DATA', '확인된 통계 없음', tp + '의 공개 통계는 내부·외부 통계 확인 필요', '통계 확인 필요'),
          FC('DATA', '찾을 수치', '규모와 변화율, 이용자 수를 정해 조사한다.', '조사 항목'),
          FC('DATA', '근거 붙이기', '모든 숫자 옆에 출처와 기준 연도를 적는다.', '출처 표기')
        ] };
    }
    slides.push(data);
    var meta = [
      FC('METAPHOR', '한 가지 비유', neun(tp) + ' 지도를 새로 그리는 일과 같다.'),
      FC('WHY IT WORKS', '왜 통하나', '익숙한 경험에 빗대면 낯선 개념도 한 번에 들어온다.'),
      FC('ON STAGE', '강연에서 쓰는 법', '비유를 먼저 던지고 ' + tp + '의 실제 모습을 이어서 보여준다.')
    ];
    slides.push({ type: 'cards', role: 'metaphor', cols: 3, eyebrow: 'TED · METAPHOR', title: fcut('비유·메타포 · ' + tp, 30), cards: meta });
    var visual = [
      FC('PHOTO', '사진 한 장', '현장 인물 중심 사진 1장으로 ' + tp + '의 순간을 먼저 보여준다.', '시각자료 제안'),
      FC('GRAPH', '그래프 하나', '핵심 수치 하나만 남긴 막대그래프와 작은 출처 표기.', '시각자료 제안'),
      FC('DIAGRAM', '도식 하나', '원인에서 변화와 결과로 이어지는 3칸 도식을 쓴다.', '시각자료 제안')
    ];
    slides.push({ type: 'cards', role: 'visual', cols: 3, eyebrow: 'TED · VISUAL', title: fcut('시각자료 제안 · ' + tp, 30), cards: visual });
    var closing = fClosing(spec, 'cta', 'TED · CTA', '오늘의 CTA · ' + tp, '작게 시작해도 좋다. ' + tp + '의 첫걸음을 오늘 정하자.', [
      ['1분 멈춤', tp + '에 대해 지금 떠오른 한 가지를 적어 본다.'],
      ['한 사람과 대화', '가까운 한 사람에게 오늘 배운 점을 한 문장으로 말한다.'],
      ['이번 주 한 걸음', tp + '를 생활에서 한 번 시도하고 결과를 남긴다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        var pre = r ? '추가 관점 ' + (r + 1) + ': ' : '';
        return { type: 'cards', role: 'turn', cols: 3, eyebrow: 'TED · TURN', title: fcut('청중에게 묻는 질문 · ' + tp, 30), cards: [
          FC('QUESTION 01', '지금 떠오르는 것', pre + tp + '를 듣고 가장 먼저 떠오른 장면은 무엇인가?', '청중 질문'),
          FC('QUESTION 02', '한 가지 바꾼다면', tp + '에서 내가 가장 먼저 바꾸고 싶은 것은 무엇인가?', '청중 질문'),
          FC('QUESTION 03', '오늘의 한 걸음', '오늘 집에 가서 ' + tp + '를 위해 할 수 있는 일은 무엇인가?', '청중 질문')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'recap', cols: 3, eyebrow: 'TED · RECAP', title: fcut('강연 요약 · ' + tp, 30), cards: [
          FC('ONE', '하나', tp + '의 핵심은 한 문장으로 기억한다.', '강연 요약'),
          FC('TWO', '둘', '구체 예시와 숫자로 그 문장을 뒷받침한다.', '강연 요약'),
          FC('THREE', '셋', '오늘의 작은 실천 하나로 강연을 닫는다.', '강연 요약')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'story', cols: 3, eyebrow: 'TED · STORY', title: fcut('이야기 한 장면 · ' + tp, 30), cards: [
          FC('SCENE 01', '첫 장면', tp + '를 처음 마주한 순간을 짧게 묘사한다.', '이야기 구성'),
          FC('SCENE 02', '전환 장면', '생각이 바뀐 순간을 한 문장으로 보여준다.', '이야기 구성'),
          FC('SCENE 03', '닫는 장면', '청중이 자기 이야기를 떠올릴 질문으로 닫는다.', '이야기 구성')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  /* ---------------------------------------------------- ② 심층 리서치형 */
  function deepResearchDeck(spec, research, ctx, N) {
    var tp = fcut(spec.topic || '주제', 24);
    var slides = [];
    slides.push(fCover(spec, 'opening', 'DEEP RESEARCH', '심층 리서치', '실제 통계와 사례, 검증 가능한 문헌으로 읽는 ' + tp));
    var ex = fExcerpts(ctx, spec, 6, 46);
    var facts = ctx.facts.slice(0, 3);
    var concl = [0, 1, 2].map(function (i) {
      var t = facts[i] || ex[i];
      return FC('CONCLUSION ' + pad2(i + 1), ['첫째 결론', '둘째 결론', '셋째 결론'][i], t || (tp + '의 핵심 결론을 근거와 함께 적는다.'), t ? '공개 자료 기반' : '결론 입력 필요');
    });
    slides.push({ type: 'cards', role: 'conclusion', cols: 3, eyebrow: 'DEEP RESEARCH · CONCLUSION', title: fcut('핵심 결론 요약 · ' + tp, 30), cards: concl, needsInput: !facts.length && !ex.length });
    var stats = fKpiSlide(spec, ctx, 'DEEP RESEARCH · STATS', '실제 통계 · ' + tp, 'stats') || fChartSlide(ctx, 'DEEP RESEARCH · STATS', '실제 통계 · ' + tp, 'stats');
    if (!stats) {
      var lines = fStatLines(ctx, 4);
      if (lines.length >= 2) {
        var rows = lines.slice(0, 4).map(function (x, i) {
          var f = ctx.figures[i] || {};
          return [fcut(providerLabel(f.provider, f.url) || '자료', 10), x, fcut(f.source || '공개 자료', 14)];
        });
        stats = { type: 'table', role: 'stats', eyebrow: 'DEEP RESEARCH · STATS', title: fcut('실제 통계 · ' + tp, 30),
          table: { headers: ['구분', '확인된 수치', '출처'], rows: rows, weights: [1, 2.2, 1.3] },
          insights: [FBL('공개 API에서 확보된 수치만 사용'), FBL('기준 연도와 출처를 함께 표기')], insightTitle: '통계 해석' };
      } else {
        stats = { type: 'cards', role: 'stats', cols: 3, eyebrow: 'DEEP RESEARCH · STATS', title: fcut('실제 통계 · ' + tp, 30), needsInput: true,
          cards: [
            FC('STATS', '공개 통계 없음', tp + '의 실제 통계는 내부·외부 통계 확인 필요', '통계 확인 필요'),
            FC('STATS', '수집할 수치', '시장 규모와 성장률, 이용률을 정해 비교한다.', '조사 항목'),
            FC('STATS', '표기 원칙', '숫자마다 출처와 기준 연도를 작게 단다.', '출처 표기')
          ] };
      }
    }
    slides.push(stats);
    var quotes = [];
    (ctx.sections || []).forEach(function (x) {
      var sents = String([x.lead].concat(x.bullets || []).join(' ')).split(/(?<=[.!?。])\s+/).map(trim).filter(function (t) { return t.length >= 16 && t.length <= 140; });
      sents.forEach(function (t) {
        if (quotes.length >= 3) return;
        if (quotes.some(function (q) { return q.text.slice(0, 16) === t.slice(0, 16); })) return;
        quotes.push({ text: t, src: x.page || '', provider: x.provider || '위키백과', url: x.url || '' });
      });
    });
    (research.items || []).forEach(function (it) {
      if (quotes.length >= 3 || !it.snippet) return;
      String(it.snippet).split(/(?<=[.!?。])\s+/).forEach(function (t) {
        if (quotes.length >= 3) return;
        t = trim(t);
        if (t.length < 16 || t.length > 140) return;
        if (quotes.some(function (q) { return q.text.slice(0, 16) === t.slice(0, 16); })) return;
        quotes.push({ text: t, src: it.title || '', provider: it.provider || '위키백과', url: it.url || '' });
      });
    });
    /* 사례 연구는 결론·인용구와 같은 문장을 반복하지 않는다 */
    var avoid = facts.slice();
    quotes.forEach(function (q) { avoid.push(q.text); });
    var avoidKeys = avoid.map(function (a) { return String(a || '').replace(/\s+/g, '').slice(0, 18); }).filter(Boolean);
    function overlapsAvoid(t) {
      var k = String(t || '').replace(/\s+/g, '').slice(0, 18);
      if (!k) return true;
      return avoidKeys.some(function (k2) { return k === k2 || k2.indexOf(k) === 0 || k.indexOf(k2) === 0; });
    }
    var casePool = ex.filter(function (t) { return !overlapsAvoid(t); });
    var caseFacts = ctx.facts.slice(3, 6).filter(function (t) { return !overlapsAvoid(t); });
    var cases = [0, 1, 2].map(function (i) {
      var t = casePool[i] || caseFacts[i];
      return FC('CASE ' + pad2(i + 1), ['사례 01', '사례 02', '사례 03'][i], t || (tp + '의 대표 사례를 조사해 적는다.'), t ? '문헌·자료 발췌' : '사례 입력 필요');
    });
    slides.push({ type: 'cards', role: 'case', cols: 3, eyebrow: 'DEEP RESEARCH · CASE STUDY', title: fcut('사례 연구 · ' + tp, 30), cards: cases, needsInput: !casePool.length && !caseFacts.length });
    var qCards;
    if (quotes.length) {
      qCards = quotes.slice(0, 3).map(function (q, i) {
        var lab = providerLabel(q.provider, q.url);
        return FC('QUOTE ' + pad2(i + 1), (lab + ' · ' + q.src).slice(0, 22), q.text, sourceLabel({ provider: q.provider, title: q.src, url: q.url }));
      });
    } else {
      qCards = [
        FC('QUOTE 01', '수집된 인용 없음', '검증 가능한 문헌·보도 발췌가 아직 없다. 내부·외부 자료 확인 필요', '원문 확인 필요'),
        FC('QUOTE 02', '인용 원칙', '실제 인물과 원문 출처가 확인된 문장만 싣는다.', '인용 원칙'),
        FC('QUOTE 03', '확인 방법', '1차 문헌과 공식 보도자료에서 원문을 직접 확인한다.', '확인 절차')
      ];
    }
    slides.push({ type: 'cards', role: 'quotes', cols: 3, eyebrow: 'DEEP RESEARCH · QUOTES', title: fcut('전문가 인용구 · ' + tp, 30), cards: qCards, needsInput: !quotes.length,
      source: fcut('주제: ' + spec.topic + ' · 검증된 문헌·보도 발췌만 수록', 86) });
    var apply = [
      FC('APPLY 01', '정책·제도', tp + '를 제도와 기준에 어떻게 반영할지 적는다.', '적용 예시'),
      FC('APPLY 02', '현장 실행', '현장에서 바로 해 볼 수 있는 한 가지를 정한다.', '적용 예시'),
      FC('APPLY 03', '성과 측정', '무엇을 어떤 숫자로 확인할지 지표를 정한다.', '적용 예시')
    ];
    slides.push({ type: 'cards', role: 'apply', cols: 3, eyebrow: 'DEEP RESEARCH · APPLY', title: fcut('적용 예시 · ' + tp, 30), cards: apply });
    var srcCards = ctx.sources.slice(0, 4).map(function (x, i) {
      var lab = providerLabel(x.provider, x.url);
      var pu = prettyUrl(x.url);
      return { tag: fcut(lab + ' ' + pad2(i + 1), 16), title: fcut(String(x.title || lab).replace(/…+/g, ''), 22), body: fcut(sourceLabel(x), 50), foot: fcut(pu ? pu.host : lab, 30) };
    });
    if (!srcCards.length) {
      srcCards = [
        FC('SOURCE', '공개 출처 없음', '확인된 공개 문헌·통계 출처가 없다. 내부·외부 통계 확인 필요', '출처 확인 필요'),
        FC('SOURCE', '추가 조사', '정부 통계와 학술 논문, 공식 보도자료부터 찾는다.', '조사 항목'),
        FC('SOURCE', '기록 방법', '제목과 발행 연도, 링크를 함께 남긴다.', '기록 원칙')
      ];
    } else if (srcCards.length < 4) {
      srcCards.push(FC('SOURCE', '추가 참고 문헌', '같은 주제의 후속 연구와 공식 통계를 덧붙인다.', '참고 문헌'));
    }
    slides.push({ type: 'cards', role: 'sources', cols: srcCards.length >= 3 ? 2 : srcCards.length, eyebrow: 'DEEP RESEARCH · SOURCES', title: fcut('출처·참고 문헌 · ' + tp, 30), cards: srcCards.slice(0, 4), needsInput: !ctx.sources.length,
      source: fcut('주제: ' + spec.topic + ' · 확인된 공개 출처 ' + ctx.webSources.length + '개', 86) });
    var closing = fClosing(spec, 'closing', 'DEEP RESEARCH · CTA', '결론과 다음 단계 · ' + tp, '근거를 더 모으고 확인된 사실로 결정한다. ' + tp + '의 검증을 이어 가자.', [
      ['1차 출처 확인', '인용한 수치와 문장의 원문을 직접 확인한다.'],
      ['통계 최신화', '기준 연도가 오래된 지표는 최신 값으로 바꾼다.'],
      ['검토 회의', '확인된 근거만 남기고 결정 사항을 정한다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        var pre = r ? '추가 점검 ' + (r + 1) + ': ' : '';
        return { type: 'cards', role: 'method', cols: 3, eyebrow: 'DEEP RESEARCH · METHOD', title: fcut('연구 방법과 한계 · ' + tp, 30), needsInput: ctx.missingStats, cards: [
          FC('METHOD', '분석 범위', pre + tp + ' 관련 공개 자료와 첨부 자료를 함께 검토한다.', '분석 범위'),
          FC('GAP', '데이터 공백', ctx.missingStats ? '공개 수치가 부족해 내부·외부 통계 확인 필요' : '기준 연도와 측정 방식이 다른 수치는 따로 표기한다.', '데이터 공백'),
          FC('CHECK', '검증 방법', '1차 출처 원문과 교차 검증으로 사실을 확인한다.', '검증 방법')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'glossary', cols: 3, eyebrow: 'DEEP RESEARCH · GLOSSARY', title: fcut('핵심 용어 정리 · ' + tp, 30), cards: [
          FC('TERM 01', '용어 하나', tp + '에서 반복되는 핵심 용어를 쉬운 말로 푼다.', '용어 정리'),
          FC('TERM 02', '용어 둘', '자료마다 다르게 쓰는 표현은 이 발표의 정의를 밝힌다.', '용어 정리'),
          FC('TERM 03', '용어 셋', '단위와 기준 연도를 같은 규칙으로 맞춘다.', '용어 정리')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  /* ---------------------------------------------------- ③ 초보자·10살 눈높이 */
  function eli10Deck(spec, research, ctx, N) {
    var tp = fcut(spec.topic || '주제', 24);
    var slides = [];
    slides.push(fCover(spec, 'question', 'ELI10 · BIG QUESTION', '쉬운 설명', tp + ', 도대체 뭐예요? 10살도 이해할 수 있게 풀어 봅시다.'));
    var ex = fExcerpts(ctx, spec, 3, 46);
    slides.push({ type: 'cards', role: 'explain', cols: 3, eyebrow: 'ELI10 · EASY EXPLAIN', title: fcut('쉬운 설명 · ' + tp, 30), cards: [
      FC('한 줄', '한 문장으로', ex[0] || ('"' + tp + '", 어렵게 들려도 핵심은 한 가지다.'), '쉬운 말로'),
      FC('쉬운 말', '어려운 말 풀기', '어려운 용어는 일상 단어로 바꿔 말한다.', '용어 풀어쓰기'),
      FC('왜 배울까', '왜 배울까', tp + '를 알면 생활에서 더 나은 선택을 할 수 있다.', '이유')
    ] });
    slides.push({ type: 'cards', role: 'metaphor', cols: 3, eyebrow: 'ELI10 · METAPHOR', title: fcut('일상 비유 · ' + tp, 30), cards: [
      FC('비유 01', '운동처럼', neun(tp) + ' 운동을 배우는 것과 같다. 순서대로 익히면 된다.', '일상 비유'),
      FC('비유 02', '왜 통하나', '새로운 것도 아는 것에 빗대면 금방 이해된다.', '일상 비유'),
      FC('비유 03', '요리처럼', neun(tp) + ' 요리와 같다. 재료를 알아야 맛을 낸다.', '일상 비유')
    ] });
    slides.push({ type: 'timeline', role: 'steps', eyebrow: 'ELI10 · STEP BY STEP', title: fcut('단계별 논리 · ' + tp, 30), timeline: [
      { when: '1단계', title: '먼저 알아보기', body: fcut(tp + '가 무엇인지 한 줄로 적는다.', 42) },
      { when: '2단계', title: '왜 중요한지', body: '생활에서 어떤 일이 달라지는지 생각해 본다.' },
      { when: '3단계', title: '예로 확인', body: fcut('가까운 예 하나를 골라 ' + tp + '에 대입해 본다.', 42) },
      { when: '4단계', title: '내 말로 설명', body: '친구에게 10살도 알아듣게 설명해 본다.' }
    ] });
    var exs = ex.length ? ex : [tp + '의 가장 가까운 예를 하나 고른다.'];
    slides.push({ type: 'cards', role: 'example', cols: 3, eyebrow: 'ELI10 · EXAMPLE', title: fcut('쉬운 예시 · ' + tp, 30), cards: [
      FC('예시 01', '학교에서', exs[0] || ('학교에서 ' + tp + '를 배운다면 어떤 점이 달라질까?'), '쉬운 예시'),
      FC('예시 02', '집에서', exs[1] || (tp + '는 집에서도 쉽게 찾아볼 수 있다.'), '쉬운 예시'),
      FC('예시 03', '놀이에서', exs[2] || ('놀이를 하듯 ' + tp + '를 한 번 따라 해 본다.'), '쉬운 예시')
    ] });
    slides.push({ type: 'cards', role: 'recap', cols: 3, eyebrow: 'ELI10 · RECAP', title: fcut('한눈에 정리 · ' + tp, 30), cards: [
      FC('하나', '첫째', tp + '는 한 문장으로 말할 수 있다.', '한눈에 정리'),
      FC('둘', '둘째', '비유와 예시로 보면 훨씬 쉬워진다.', '한눈에 정리'),
      FC('셋', '셋째', '단계별로 따라 하면 누구나 이해한다.', '한눈에 정리')
    ] });
    slides.push({ type: 'cards', role: 'quiz', cols: 3, eyebrow: 'ELI10 · QUIZ', title: fcut('퀴즈·복습 · ' + tp, 30), cards: [
      FC('QUIZ 01', '무엇일까요?', '오늘 배운 한 문장으로 답해 본다.', '퀴즈'),
      FC('QUIZ 02', '왜 중요할까요?', '생활에서 달라지는 점을 하나 말해 본다.', '퀴즈'),
      FC('QUIZ 03', '예를 들면?', '가까운 예 하나를 골라 말해 본다.', '퀴즈')
    ] });
    var closing = fClosing(spec, 'cta', 'ELI10 · CTA', '오늘 해 볼 것 · ' + tp, neun(tp) + ' 이제는 내 말로 설명할 수 있다.', [
      ['한 문장으로 말하기', '오늘 배운 것을 한 문장으로 적어 본다.'],
      ['가족에게 설명하기', '10살 동생에게 설명하듯 쉽게 말해 본다.'],
      ['한 가지 찾아보기', tp + '와 관련된 예를 하나 찾아 본다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        return { type: 'cards', role: 'myth', cols: 3, eyebrow: 'ELI10 · MYTH', title: fcut('흔한 오해 · ' + tp, 30), cards: [
          FC('오해 01', '어렵다는 오해', '어려운 말을 쓰면 더 어렵게 느껴질 뿐이다.', '바로잡기'),
          FC('오해 02', '외울 일이다?', '외우기보다 비유로 이해하면 오래 남는다.', '바로잡기'),
          FC('오해 03', '나와 먼 일?', tp + '는 생활 가까이에 있다.', '바로잡기')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'more', cols: 3, eyebrow: 'ELI10 · MORE', title: fcut('더 알아보기 · ' + tp, 30), cards: [
          FC('NEXT 01', '한 걸음 더', tp + '의 더 자세한 내용을 함께 찾아본다.', '더 알아보기'),
          FC('NEXT 02', '궁금한 점', '오늘 나온 궁금한 점을 하나 적어 둔다.', '더 알아보기'),
          FC('NEXT 03', '내일 할 일', '내일 다시 한 번 내 말로 설명해 본다.', '더 알아보기')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  /* ---------------------------------------------------- ④ 투자자용 피치덱 */
  function pitchDeck(spec, research, ctx, N) {
    var idea = fcut(spec.topic || '아이디어', 24);
    var slides = [];
    slides.push(fCover(spec, 'cover', 'PITCH · COVER', 'IR PITCH', '한 줄 정의: ' + idea + '로 고객의 문제를 푼다.'));
    function cards(role, eyebrow, title, items) {
      return { type: 'cards', role: role, cols: 3, eyebrow: fcut(eyebrow, 50), title: fcut(title, 30), cards: items.map(function (it) { return FC(it[0], it[1], it[2], it[3]); }) };
    }
    slides.push(cards('problem', 'PITCH · PROBLEM', '문제 · ' + idea, [
      ['PROBLEM 01', '고객의 불편', fcut('누가 어떤 순간에 불편을 겪는지 ' + idea + ' 기준으로 적는다.', 52), '고객 인터뷰 필요'],
      ['PROBLEM 02', '지금의 대안', '기존 방법이 왜 충분하지 않은지 한 줄로 말한다.', '검증 필요'],
      ['PROBLEM 03', '남는 비용', '방치하면 커지는 시간과 비용을 숫자로 적는다.', '추정치 입력 필요']
    ]));
    slides.push(cards('solution', 'PITCH · SOLUTION', '해결책 · ' + idea, [
      ['SOLUTION 01', '어떻게 푸나', fcut(idea + '로 한 번에 해결하는 방법을 한 문장으로 적는다.', 52), '핵심 해법'],
      ['SOLUTION 02', '달라지는 점', '고객이 쓰기 전과 후에 달라지는 점을 적는다.', '가치 제안'],
      ['SOLUTION 03', '첫 고객', '가장 먼저 쓸 고객 한 집단을 좁혀 적는다.', '초기 타깃']
    ]));
    slides.push({ type: 'table', role: 'market', eyebrow: 'PITCH · MARKET', title: fcut('시장 규모 · ' + idea, 30),
      table: { headers: ['구분', '정의', '규모 입력', '근거'], weights: [0.8, 1.5, 1.2, 1.3],
        rows: [['TAM', '전체 시장', '입력 필요', '시장 조사'], ['SAM', '접근 가능 시장', '입력 필요', '채널·지역'], ['SOM', '초기 목표 점유', '입력 필요', '3년 목표']],
        note: '확인된 시장 수치가 없어 추정 입력 슬롯으로 둔다' },
      insights: [FBL('TAM·SAM·SOM 수치는 추정 입력 슬롯'), FBL(fcut(idea + ' 시장 규모는 출처와 함께 입력', 34))], insightTitle: '시장 규모 해석' });
    slides.push(cards('product', 'PITCH · PRODUCT', '제품 · ' + idea, [
      ['PRODUCT 01', '핵심 기능', fcut(idea + '를 가장 단순하게 보여주는 기능부터 적는다.', 52), '제품 정의'],
      ['PRODUCT 02', '사용자 경험', '고객이 처음 쓰는 순간의 흐름을 세 단계로 적는다.', '사용 흐름'],
      ['PRODUCT 03', '차별 포인트', '다른 서비스와 비교해 더 나은 점을 한 줄로 적는다.', '차별화']
    ]));
    slides.push(cards('model', 'PITCH · BUSINESS MODEL', '수익 모델 · ' + idea, [
      ['MODEL 01', '구독 수익', '월 구독료와 결제 방식을 정한다. 가격은 검증 후 확정.', '가격 입력 필요'],
      ['MODEL 02', '부가 수익', '데이터와 제휴 등 추가 수익원을 적는다.', '수익원'],
      ['MODEL 03', '단위 경제', 'LTV와 CAC, 회수 기간을 적는다.', '가정 입력 필요']
    ]));
    slides.push(cards('moat', 'PITCH · MOAT', '경쟁 우위 · ' + idea, [
      ['MOAT 01', '데이터·네트워크', fcut(idea + '를 쓰는 고객이 늘수록 쌓이는 자산을 적는다.', 52), '경쟁 우위'],
      ['MOAT 02', '전환 비용', '고객이 다른 곳으로 옮기기 어려운 이유를 적는다.', '경쟁 우위'],
      ['MOAT 03', '규제·제휴', '허가와 제휴로 만든 진입 장벽을 적는다.', '경쟁 우위']
    ]));
    slides.push({ type: 'table', role: 'financials', eyebrow: 'PITCH · FINANCIALS', title: fcut('재무 예측 · ' + idea, 30),
      table: { headers: ['항목', '1년 차', '2년 차', '3년 차', '구분'], weights: [1.2, 1, 1, 1, 0.8],
        rows: [['매출', '입력 필요', '입력 필요', '입력 필요', '가정'], ['고객 수', '입력 필요', '입력 필요', '입력 필요', '가정'], ['영업이익', '입력 필요', '입력 필요', '입력 필요', '가정'], ['현금 소진', '입력 필요', '입력 필요', '입력 필요', '가정']],
        note: '실측과 가정을 구분하고 가정 근거를 각주로 단다' },
      insights: [FBL('실측 수치는 실적 확정 후 교체'), FBL('보수·기본·공격 3안으로 제시')], insightTitle: '재무 가정' });
    slides.push(cards('team', 'PITCH · TEAM', '팀 소개 · ' + idea, [
      ['TEAM 01', '대표·창업자', '이름과 경력, 담당 역할을 한 줄씩 적는다.', '팀 정보 입력 필요'],
      ['TEAM 02', '핵심 기술', '기술 책임자의 경력과 역할을 적는다.', '팀 정보 입력 필요'],
      ['TEAM 03', '운영·성장', '운영과 성장을 맡을 사람과 역할을 적는다.', '팀 정보 입력 필요']
    ]));
    slides.push({ type: 'timeline', role: 'script', eyebrow: 'PITCH · FINAL SCRIPT', title: fcut('최종 발표 대본 · ' + idea, 30), timeline: [
      { when: '0:00 문제', title: '문제 제기', body: fcut('"' + idea + '"가 필요한 장면을 한 줄로 말한다.', 42) },
      { when: '0:45 해결', title: '해결책 제시', body: '어떻게 푸는지 한 문장으로 말한다.' },
      { when: '1:30 시장', title: '시장과 수익', body: 'TAM에서 SOM까지 좁히고 수익 모델을 밝힌다.' },
      { when: '2:30 요청', title: '요청과 마무리', body: '필요한 투자금과 18개월 목표를 말한다.' }
    ] });
    var closing = fClosing(spec, 'closing', 'PITCH · ASK', '투자 요청 · ' + idea, '필요 자금과 18개월 마일스톤을 한 장으로 요약한다.', [
      ['요청 금액', '필요한 투자금과 사용 기간을 적는다.'],
      ['자금 사용처', '제품과 팀, 마케팅 비중을 나눠 적는다.'],
      ['마일스톤', '18개월 안에 달성할 목표를 하나 적는다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        return { type: 'cards', role: 'competition', cols: 3, eyebrow: 'PITCH · COMPETITION', title: fcut('경쟁 환경 · ' + idea, 30), cards: [
          FC('COMPETE 01', '직접 경쟁', '같은 문제를 푸는 경쟁 서비스를 적는다.', '조사 필요'),
          FC('COMPETE 02', '간접 대안', '고객이 지금 대신 쓰는 방법을 적는다.', '조사 필요'),
          FC('COMPETE 03', '우리 위치', fcut(idea + '만의 자리를 한 문장으로 적는다.', 52), '포지셔닝')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'risk', cols: 3, eyebrow: 'PITCH · RISK', title: fcut('핵심 리스크 · ' + idea, 30), cards: [
          FC('RISK 01', '시장 리스크', '고객 수요가 예상보다 작을 때의 대응을 적는다.', '대응안'),
          FC('RISK 02', '실행 리스크', '기술과 운영에서 막힐 지점을 적는다.', '대응안'),
          FC('RISK 03', '규제 리스크', '허가와 규제 변화를 어떻게 관리할지 적는다.', '대응안')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  /* ---------------------------------------------------- ⑤ 기업용·이사회 보고 */
  function corporateDeck(spec, research, ctx, N) {
    var tp = fcut(spec.topic || '주제', 22);
    var slides = [];
    slides.push(fCover(spec, 'cover', 'CORPORATE · BOARD REPORT', '이사회 보고', '이사회 보고용 공식 검토 자료 · ' + tp));
    var summary = fKpiSlide(spec, ctx, 'EXECUTIVE SUMMARY', '경영진 요약 · ' + tp, 'summary');
    if (!summary) {
      summary = { type: 'cards', role: 'summary', cols: 3, eyebrow: 'EXECUTIVE SUMMARY', title: fcut('경영진 요약 · ' + tp, 30), needsInput: true, cards: [
        FC('SUMMARY 01', '핵심 결론', tp + ' 관련 핵심 결론을 숫자와 함께 적는다.', '결론 입력 필요'),
        FC('SUMMARY 02', '우선순위', '의사결정이 필요한 항목을 세 가지로 묶는다.', '우선순위'),
        FC('SUMMARY 03', '요청 사항', '이사회 승인과 지원이 필요한 사항을 적는다.', '요청 사항')
      ] };
    }
    slides.push(summary);
    var ex = fExcerpts(ctx, spec, 6, 46);
    slides.push({ type: 'cards', role: 'trend', cols: 3, eyebrow: 'MARKET TREND', title: fcut('트렌드·시장 환경 · ' + tp, 30), cards: [
      FC('TREND 01', '시장 흐름', ex[0] || (tp + ' 시장의 주요 흐름을 한 줄로 적는다.'), ex[0] ? '공개 자료 발췌' : '시장 자료 확인'),
      FC('TREND 02', '고객 변화', ex[1] || '고객의 요구와 구매 방식 변화를 적는다.', '시장 자료 확인'),
      FC('TREND 03', '기술·규제', ex[2] || '기술과 규제 변화가 만드는 영향을 적는다.', '시장 자료 확인')
    ] });
    var data = fChartSlide(ctx, 'DATA ANALYSIS', '데이터 분석 · ' + tp, 'data');
    if (!data && ctx.kpis.length >= 2) {
      data = fKpiSlide(spec, ctx, 'DATA ANALYSIS', '데이터 분석 · ' + tp, 'data');
    }
    if (!data) {
      data = { type: 'cards', role: 'data', cols: 3, eyebrow: 'DATA ANALYSIS', title: fcut('데이터 분석 · ' + tp, 30), needsInput: true, cards: [
        FC('DATA', '차트 데이터 없음', tp + '의 공개 수치가 부족해 차트 데이터 확인 필요', '데이터 확인 필요'),
        FC('DATA', '담을 지표', '매출과 성장률, 점유율을 정해 비교한다.', '지표 선정'),
        FC('DATA', '출처 표기', '기준 연도와 출처를 차트 옆에 적는다.', '출처 표기')
      ] };
    }
    slides.push(data);
    var tblRows, tblNeeds = false;
    if (ctx.kpis.length >= 2) {
      tblRows = ctx.kpis.slice(0, 4).map(function (k, i) {
        return [pad2(i + 1), fcut(k.label, 14), fcut(String(k.value) + (k.unit ? ' ' + k.unit : ''), 14), fcut(k.note || '공개 자료', 16)];
      });
    } else {
      tblNeeds = true;
      tblRows = [['01', '매출', '입력 필요', '재무 공시'], ['02', '영업이익', '입력 필요', '재무 공시'], ['03', '성장률', '입력 필요', '시장 자료'], ['04', '점유율', '입력 필요', '시장 자료']];
    }
    slides.push({ type: 'table', role: 'kpi_table', eyebrow: 'KPI TABLE', title: fcut('비교·지표 표 · ' + tp, 30), needsInput: tblNeeds,
      table: { headers: ['번호', '지표', '수치', '출처'], rows: tblRows, weights: [0.6, 1.5, 1.2, 1.4], note: tblNeeds ? '확인된 수치가 없어 입력 슬롯으로 둔다' : '공개 자료와 첨부 집계 기준' },
      insights: [FBL(tblNeeds ? '지표 수치는 담당 부서 확인 필요' : '지표마다 기준 연도와 출처를 맞춘다'), FBL('비교 대상과 단위를 표에 명시')], insightTitle: '지표 해석' });
    slides.push({ type: 'cards', role: 'swot', cols: 2, eyebrow: 'SWOT MATRIX', title: 'SWOT 분석 · 2×2 매트릭스', cards: [
      FC('S 강점', '강점 (Strength)', tp + '의 보유 자원과 잘하는 일을 적는다.', '내부 자료 확인'),
      FC('W 약점', '약점 (Weakness)', '구조적 한계와 개선할 점을 적는다.', '내부 자료 확인'),
      FC('O 기회', '기회 (Opportunity)', '시장 변화와 고객 요구에서 기회를 찾는다.', '시장 자료 확인'),
      FC('T 위협', '위협 (Threat)', '경쟁과 규제, 대체재가 만드는 부담을 적는다.', '시장 자료 확인')
    ], needsInput: true, source: fcut('주제: ' + spec.topic + ' · 내부 진단과 시장 자료로 각 칸을 채운다', 86) });
    slides.push({ type: 'cards', role: 'risk', cols: 3, eyebrow: 'OUTLOOK & RISK', title: fcut('전망·핵심 리스크 · ' + tp, 30), cards: [
      FC('OUTLOOK', '전망', tp + '의 중기 전망과 기회 요인을 적는다.', '전망'),
      FC('RISK', '핵심 리스크', '실적을 흔들 수 있는 위험을 먼저 적는다.', '리스크'),
      FC('SURVIVAL', '지속가능성·존망', tp + '의 지속가능성과 존망 리스크를 점검한다.', '존망 리스크')
    ] });
    slides.push({ type: 'timeline', role: 'roadmap', eyebrow: 'ROADMAP', title: fcut('전략 제안·실행 로드맵 · ' + tp, 30), timeline: [
      { when: '1분기', title: '진단·기준선', body: fcut(tp + ' 지표 기준선을 확정하고 담당을 정한다.', 42) },
      { when: '2분기', title: '핵심 과제 실행', body: '우선순위 1~2 과제를 실행하고 예산을 배정한다.' },
      { when: '3분기', title: '성과 검증', body: '목표 대비 실적을 점검하고 과제를 조정한다.' },
      { when: '4분기', title: '확장·재점검', body: '성과가 확인된 과제를 확장하고 내년 계획을 세운다.' }
    ] });
    var closing = fClosing(spec, 'closing', 'BOARD · DECISION', '이사회 결정 요청 · ' + tp, '오늘 논의할 결정 사항과 후속 점검 일정을 한 장에 모은다.', [
      ['승인 요청', '이번 안건의 승인 범위와 조건을 적는다.'],
      ['담당·예산', '과제별 담당 임원과 예산을 정한다.'],
      ['점검 일정', '분기별 점검 회의 일정을 확정한다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        return { type: 'cards', role: 'budget', cols: 3, eyebrow: 'CORPORATE · BUDGET', title: fcut('실행 예산·인력 · ' + tp, 30), needsInput: true, cards: [
          FC('BUDGET', '소요 예산', '과제별 예산을 항목으로 나눠 적는다.', '예산 입력 필요'),
          FC('PEOPLE', '필요 인력', '담당 조직과 인원을 적는다.', '인력 입력 필요'),
          FC('CHECK', '점검 지표', '예산 집행률과 성과 지표를 함께 본다.', '점검 지표')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'scenario', cols: 3, eyebrow: 'CORPORATE · SCENARIO', title: fcut('시나리오 분석 · ' + tp, 30), cards: [
          FC('BASE', '기본 시나리오', tp + '가 지금 흐름대로 움직일 때를 본다.', '시나리오'),
          FC('UPSIDE', '상향 시나리오', '성장이 빨라질 때의 기회와 준비를 적는다.', '시나리오'),
          FC('DOWNSIDE', '하향 시나리오', '둔화될 때 지킬 최소 기준을 적는다.', '시나리오')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  /* ---------------------------------------------------- ⑥ 스토리텔링 */
  function storytellingDeck(spec, research, ctx, N) {
    var tp = fcut(spec.topic || '주제', 24);
    var slides = [];
    slides.push(fCover(spec, 'hook', 'STORY · HOOK', '스토리텔링', '그날, ' + tp + ' 앞에서 사람들은 잠시 멈춰 섰다.'));
    slides.push({ type: 'cards', role: 'conflict', cols: 3, eyebrow: 'STORY · CONFLICT', title: fcut('갈등 · ' + tp, 30), cards: [
      FC('CONFLICT 01', '겉으로 보이는 문제', tp + '를 둘러싸고 드러난 갈등을 적는다.', '갈등'),
      FC('CONFLICT 02', '진짜 원인', '사람들이 쉽게 지나치는 진짜 원인을 찾는다.', '갈등'),
      FC('CONFLICT 03', '커지는 부담', '시간이 지나며 커지는 부담을 보여준다.', '갈등')
    ] });
    slides.push({ type: 'timeline', role: 'journey', eyebrow: 'STORY · JOURNEY', title: fcut('여정 · ' + tp, 30), timeline: [
      { when: '발단', title: '낯선 시작', body: fcut(tp + '를 처음 마주한 순간을 적는다.', 42) },
      { when: '위기', title: '벽에 부딪히다', body: '생각대로 되지 않던 고비를 적는다.' },
      { when: '전환', title: '관점이 바뀌다', body: '한 가지 계기로 생각이 바뀐 순간을 적는다.' },
      { when: '해결', title: '새로운 장', body: '작은 변화가 이어진 결과를 적는다.' }
    ] });
    slides.push({ type: 'cards', role: 'insight', cols: 3, eyebrow: 'STORY · INSIGHT', title: fcut('인사이트 · ' + tp, 30), cards: [
      FC('INSIGHT 01', '깨달음', tp + '에 대해 새롭게 알게 된 점을 적는다.', '인사이트'),
      FC('INSIGHT 02', '숨은 진실', '사람들이 놓쳤던 진실을 한 줄로 적는다.', '인사이트'),
      FC('INSIGHT 03', '새 관점', '다시 볼 수 있는 관점을 제안한다.', '인사이트')
    ] });
    slides.push({ type: 'cards', role: 'transformation', cols: 3, eyebrow: 'STORY · TRANSFORMATION', title: fcut('변화 · ' + tp, 30), cards: [
      FC('BEFORE', '변화 전', tp + ' 이전의 모습을 짧게 적는다.', '변화'),
      FC('AFTER', '변화 후', '무엇이 달라졌는지 구체적으로 적는다.', '변화'),
      FC('NEXT', '남은 과제', '다음 이야기로 이어질 숙제를 적는다.', '변화')
    ] });
    var closing = fClosing(spec, 'cta', 'STORY · CTA', '변화의 시작 · ' + tp, neun(tp) + '의 이야기는 오늘부터 다음 장으로 이어진다.', [
      ['첫 장면 정하기', tp + '와의 첫 장면을 오늘 적어 본다.'],
      ['한 사람에게 말하기', '오늘의 이야기를 가까운 사람에게 들려준다.'],
      ['다음 장 시작하기', '작은 행동 하나로 다음 장을 열어 본다.']
    ]);
    slides.push(closing);
    var extras = [
      function (r) {
        var ex = fExcerpts(ctx, spec, 3, 46);
        return { type: 'cards', role: 'evidence', cols: 3, eyebrow: 'STORY · EVIDENCE', title: fcut('이야기를 받치는 근거 · ' + tp, 30), needsInput: !ex.length, cards: [
          FC('EVIDENCE 01', '사실 하나', ex[0] || (tp + ' 관련 확인된 사실을 한 줄로 적는다.'), ex[0] ? '공개 자료 발췌' : '근거 입력 필요'),
          FC('EVIDENCE 02', '숫자 하나', ex[1] || '이야기를 뒷받침할 숫자를 하나 고른다.', ex[1] ? '공개 자료 발췌' : '근거 입력 필요'),
          FC('EVIDENCE 03', '목소리 하나', ex[2] || '현장의 목소리나 사례를 한 줄로 적는다.', ex[2] ? '공개 자료 발췌' : '근거 입력 필요')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'scene', cols: 3, eyebrow: 'STORY · SCENE', title: fcut('장면 묘사 · ' + tp, 30), cards: [
          FC('SCENE 01', '눈앞의 장면', '청중이 그림을 그릴 수 있게 시간과 장소를 적는다.', '장면 묘사'),
          FC('SCENE 02', '인물의 감정', '그 장면에서 느낀 감정을 한 단어로 적는다.', '장면 묘사'),
          FC('SCENE 03', '변화의 순간', '감정이 바뀌는 순간을 한 문장으로 적는다.', '장면 묘사')
        ] };
      },
      function (r) {
        return { type: 'cards', role: 'question', cols: 3, eyebrow: 'STORY · QUESTION', title: fcut('청중에게 던지는 질문 · ' + tp, 30), cards: [
          FC('ASK 01', '기억나는 장면', tp + ' 이야기에서 가장 먼저 떠오른 장면은 무엇인가?', '청중 질문'),
          FC('ASK 02', '나의 경험', '비슷한 경험을 겪었던 순간을 떠올려 본다.', '청중 질문'),
          FC('ASK 03', '다음 행동', '이야기를 듣고 무엇을 해 보고 싶은가?', '청중 질문')
        ] };
      }
    ];
    return fPad(slides, N, extras);
  }

  function formatDeck(spec, research, log) {
    var fmt = spec.format;
    if (!fmt) return null;
    var ctx = formatCtx(spec, research);
    var minN = { ted: 8, deep_research: 8, eli10: 8, pitch: 11, corporate: 9, storytelling: 6 }[fmt.id] || 8;
    var N = Math.max(minN, spec.requestedCount ? spec.slideCount : Math.max(spec.slideCount, minN));
    if (spec.requestedCount && spec.requestedCount < minN) {
      if (log) log(fmt.label + ' 필수 구성을 채우려고 요청 ' + spec.requestedCount + '장에서 ' + minN + '장으로 늘렸습니다', 'warn');
    }
    N = Math.min(MAX_SLIDES, N);
    spec.slideCount = N;
    var slides;
    if (fmt.id === 'ted') slides = tedDeck(spec, research, ctx, N);
    else if (fmt.id === 'deep_research') slides = deepResearchDeck(spec, research, ctx, N);
    else if (fmt.id === 'eli10') slides = eli10Deck(spec, research, ctx, N);
    else if (fmt.id === 'pitch') slides = pitchDeck(spec, research, ctx, N);
    else if (fmt.id === 'corporate') slides = corporateDeck(spec, research, ctx, N);
    else slides = storytellingDeck(spec, research, ctx, N);
    /* 모든 슬라이드에 실제 주제 텍스트가 한 번은 드러나게 한다 */
    slides.forEach(function (sl) {
      if (spec.topic && SD.slideText(sl).indexOf(spec.topic) < 0) {
        if (sl.type === 'cover' || sl.type === 'closing') sl.subtitle = fcut((sl.subtitle ? sl.subtitle + ' · ' : '') + spec.topic, 86);
        else sl.source = fcut('주제: ' + spec.topic + (sl.source ? ' · ' + sl.source : ''), 88);
      }
    });
    if (log) log('발표 포맷 적용 — ' + fmt.label + ' (' + fmt.sub + ') · ' + slides.length + '장 · 필수 ' + minN + '구성 반영');
    return slides;
  }

  /* ================================================== 발표자 노트 · 전달 지침 */
  function slideKeyLine(sl) {
    if (sl.type === 'cards' && sl.cards && sl.cards[0]) return sl.cards[0].title + ', ' + sl.cards[0].body;
    if (sl.type === 'kpi' && sl.kpis && sl.kpis[0]) return sl.kpis[0].label + ' ' + sl.kpis[0].value + (sl.kpis[0].unit ? ' ' + sl.kpis[0].unit : '');
    if (sl.type === 'table') return (sl.insights && sl.insights[0]) || (sl.table && sl.table.note) || ((sl.table && sl.table.rows && sl.table.rows[0]) || []).join(', ');
    if (sl.type === 'timeline' && sl.timeline && sl.timeline[0]) return sl.timeline[0].title + ', ' + sl.timeline[0].body;
    if (sl.type === 'chart') return (sl.insights && sl.insights[0]) || (sl.chart && sl.chart.title) || sl.title;
    if (sl.type === 'closing' && sl.actions && sl.actions[0]) return sl.actions[0].title + ', ' + sl.actions[0].body;
    return sl.subtitle || sl.title || '';
  }
  var FMT_TONE = {
    ted: '차분하고 진심 어린 강연 톤. 문장 끝을 천천히 내린다.',
    deep_research: '객관적이고 단정한 연구 발표 톤. 숫자와 출처를 또박또박 읽는다.',
    eli10: '밝고 친근한 설명 톤. 어려운 말은 쉬운 말로 바꿔 말한다.',
    pitch: '자신감 있는 투자 유치 톤. 짧게 끊고 핵심 숫자를 강조한다.',
    corporate: '격식 있는 보고 톤. 결론부터 말하고 근거를 붙인다.',
    storytelling: '감성적이고 몰입감 있는 이야기 톤. 장면을 그리듯 말한다.'
  };
  var FMT_TOTAL_SEC = { ted: 720, deep_research: 900, eli10: 420, pitch: 300, corporate: 900, storytelling: 480 };
  function composeNotes(sl, spec, fmtId, idx, total) {
    var tp = spec.topic || spec.title || '';
    var key = slideKeyLine(sl);
    var notes = '';
    if (fmtId === 'ted') {
      if (idx === 0) notes = '여러분, 안녕하세요. 오늘 강연의 주제는 ' + tp + '입니다. ' + (sl.subtitle || '') + ' 이 질문 하나를 붙잡고 다음 장면으로 넘어가겠습니다.';
      else if (sl.type === 'closing') notes = '오늘 ' + tp + '에 대해 제가 드리고 싶은 말은 하나입니다. ' + key + '. 작은 실천 하나를 지금 정해 보시길 바랍니다. 감사합니다.';
      else notes = '이번 장면은 ' + sl.title + '입니다. ' + key + '. ' + tp + '를 이 관점에서 다시 보면 무엇이 달라질까요? 잠깐 호흡을 고르고 다음으로 넘어가겠습니다.';
    } else if (fmtId === 'deep_research') {
      if (idx === 0) notes = '오늘 발표는 ' + tp + '를 실제 통계와 사례, 검증 가능한 문헌으로 살펴보겠습니다. 출처를 함께 밝히며 근거 중심으로 말씀드립니다.';
      else if (sl.type === 'closing') notes = '이상으로 ' + tp + ' 심층 리서치를 마칩니다. ' + key + '. 확인된 근거를 바탕으로 다음 단계를 정하시길 바랍니다.';
      else notes = '다음은 ' + sl.title + '입니다. ' + key + '. ' + tp + '에 대해 확인된 자료만 사용했고, 출처와 기준 연도를 함께 표기했습니다.';
    } else if (fmtId === 'eli10') {
      if (idx === 0) notes = '자, 오늘은 ' + tp + '에 대해 아주 쉽게 이야기해 볼게요. 어렵게 생각하지 말고 10살 친구에게 설명하듯 시작해 봅시다.';
      else if (sl.type === 'closing') notes = '오늘 ' + tp + '에 대해 배운 것을 한 문장으로 말해 볼까요? ' + key + '. 이제 여러분도 설명할 수 있어요.';
      else notes = '이번에는 ' + sl.title + '를 같이 풀어 볼게요. ' + key + '. ' + tp + '도 이렇게 보면 어렵지 않아요.';
    } else if (fmtId === 'pitch') {
      if (idx === 0) notes = '투자자 여러분, 안녕하세요. 오늘 소개할 비즈니스는 ' + tp + '입니다. ' + (sl.subtitle || '') + ' 짧고 선명하게 말씀드리겠습니다.';
      else if (sl.type === 'closing') notes = '이상으로 ' + tp + ' 피치를 마칩니다. ' + key + '. 함께 만들어 갈 기회를 요청드립니다. 감사합니다.';
      else notes = '다음은 ' + sl.title + '입니다. ' + key + '. ' + tp + '가 왜 지금 투자받아야 하는지에 집중해 말씀드립니다.';
    } else if (fmtId === 'corporate') {
      if (idx === 0) notes = '이사회 보고를 시작하겠습니다. 오늘 안건은 ' + tp + '입니다. 보고는 결론과 근거, 요청 사항 순으로 말씀드리겠습니다.';
      else if (sl.type === 'closing') notes = '이상으로 ' + tp + ' 보고를 마칩니다. ' + key + '. 오늘 결정해 주실 사항을 정리해 말씀드렸습니다.';
      else notes = '다음은 ' + sl.title + ' 보고입니다. ' + key + '. ' + tp + ' 기준으로 확인된 데이터와 출처를 중심으로 말씀드립니다.';
    } else if (fmtId === 'storytelling') {
      if (idx === 0) notes = '이야기를 하나 시작하겠습니다. 주제는 ' + tp + '입니다. ' + (sl.subtitle || '') + ' 잠시 이 장면 속으로 들어와 보시죠.';
      else if (sl.type === 'closing') notes = '이야기의 끝에서 우리는 ' + tp + '를 다시 보게 됩니다. ' + key + '. 이제 여러분의 다음 장을 시작해 보시길 바랍니다.';
      else notes = '이야기가 ' + sl.title + '로 이어집니다. ' + key + '. ' + tp + '를 향한 감정의 흐름을 따라와 주세요.';
    } else {
      if (idx === 0) notes = '안녕하세요. 오늘 발표는 ' + tp + '에 대해 말씀드리겠습니다.';
      else if (sl.type === 'closing') notes = '마지막으로 ' + sl.title + '입니다. ' + key + '. 이상으로 ' + tp + ' 발표를 마칩니다.';
      else notes = '이번 장은 ' + sl.title + '입니다. ' + key + '. 이어서 다음 내용으로 넘어가겠습니다.';
    }
    notes = fnote(notes);
    if (tp && notes.indexOf(tp) < 0) notes += ' 오늘 주제는 ' + tp + '입니다.';
    return notes;
  }
  function composeCoach(sl, spec, fmtId, idx, total, nextTitle) {
    var totalSec = fmtId && FMT_TOTAL_SEC[fmtId] ? FMT_TOTAL_SEC[fmtId] : Math.max(180, total * 40);
    var sec = Math.max(15, Math.round(totalSec / total / 5) * 5);
    var key = slideKeyLine(sl);
    var tone = (fmtId && FMT_TONE[fmtId]) || '차분하고 단정한 보고 톤. 핵심 문장을 또박또박 전한다.';
    var trans = nextTitle ? ' 다음은 "' + fcut(nextTitle, 24) + '"입니다.' : ' 발표를 마칩니다.';
    return fnote('권장 ' + sec + '초 · 강조: ' + fcut(key, 44) + ' · 시선·톤: ' + tone + ' · 전환:' + trans);
  }
  function annotateNotes(slides, spec, fmtId) {
    slides.forEach(function (sl, i) {
      var next = slides[i + 1] ? slides[i + 1].title : '';
      if (!trim(sl.notes)) sl.notes = composeNotes(sl, spec, fmtId, i, slides.length);
      else sl.notes = fnote(sl.notes);
      if (!trim(sl.coaching)) sl.coaching = composeCoach(sl, spec, fmtId, i, slides.length, next);
      else sl.coaching = fnote(sl.coaching);
    });
    return slides;
  }
  var FORMAT_REQ = {
    ted: [
      { role: 'opening', label: '강연 오프닝(제목+질문)' }, { role: 'bigidea', label: '핵심 메시지' }, { role: 'example', label: '구체 예시' },
      { role: 'data', label: '데이터 근거' }, { role: 'metaphor', label: '비유·메타포' }, { role: 'visual', label: '시각자료 제안' }, { role: 'cta', label: 'CTA 마무리' }
    ],
    deep_research: [
      { role: 'conclusion', label: '핵심 결론 요약' }, { role: 'stats', label: '실제 통계' }, { role: 'case', label: '사례 연구' },
      { role: 'quotes', label: '전문가 인용구' }, { role: 'apply', label: '적용 예시' }, { role: 'sources', label: '출처·참고 문헌' }
    ],
    eli10: [
      { role: 'question', label: '큰 질문·호기심 열기' }, { role: 'explain', label: '쉬운 설명' }, { role: 'metaphor', label: '일상 비유' },
      { role: 'steps', label: '단계별 논리 4단계' }, { role: 'example', label: '쉬운 예시' }, { role: 'recap', label: '한눈에 정리' }, { role: 'quiz', label: '퀴즈·복습' }
    ],
    pitch: [
      { role: 'cover', label: '표지(아이디어 한 줄 정의)' }, { role: 'problem', label: '문제' }, { role: 'solution', label: '해결책' }, { role: 'market', label: '시장 규모 TAM/SAM/SOM' },
      { role: 'product', label: '제품' }, { role: 'model', label: '수익 모델' }, { role: 'moat', label: '경쟁 우위' }, { role: 'financials', label: '재무 예측 3개년' },
      { role: 'team', label: '팀 소개' }, { role: 'script', label: '최종 발표 대본' }
    ],
    corporate: [
      { role: 'summary', label: '경영진 요약' }, { role: 'trend', label: '트렌드·시장 환경' }, { role: 'data', label: '차트·데이터 분석' },
      { role: 'kpi_table', label: '비교·지표 표' }, { role: 'swot', label: 'SWOT 2×2 매트릭스' }, { role: 'risk', label: '전망·핵심 리스크' }, { role: 'roadmap', label: '전략 제안·실행 로드맵' }
    ],
    storytelling: [
      { role: 'hook', label: '후킹' }, { role: 'conflict', label: '갈등' }, { role: 'journey', label: '여정' }, { role: 'insight', label: '인사이트' },
      { role: 'transformation', label: '변화' }, { role: 'cta', label: 'CTA' }
    ]
  };

  function writerAgent(spec, research, emit) {
    var t0 = Date.now();
    emit('agent-start', { agent: 'writer' });
    function log(text, tone) { emit('agent-log', { agent: 'writer', text: text, tone: tone || '' }); }

    /* 요구사항 체크리스트 분해 */
    var reqs = [];
    reqs.push('핵심 주제: "' + spec.topic + '"');
    reqs.push('슬라이드 장수: ' + (spec.requestedCount || spec.slideCount) + '장' + (spec.requestedCount && spec.requestedCount !== spec.slideCount ? ' (한 번에 ' + MIN_SLIDES + '~' + MAX_SLIDES + '장까지 만들 수 있어 ' + spec.slideCount + '장으로 조정)' : ''));
    if (spec.compare.length >= 2) reqs.push('비교 대상: ' + spec.compare.join(' vs '));
    reqs.push('목적: ' + spec.purpose.label + ' · 청중: ' + spec.audience.label + ' · 톤: ' + spec.tone);
    spec.mustInclude.forEach(function (m) { reqs.push('필수 포함: ' + m.keyword); });
    spec.outline.forEach(function (o, i) { reqs.push('지정 목차 ' + (i + 1) + ': ' + o); });
    spec.conditions.forEach(function (c) { reqs.push('조건: ' + c); });
    if (spec.wantsChart) reqs.push('차트 포함');
    if (spec.wantsTable) reqs.push('표 포함');
    if (spec.wantsTimeline) reqs.push('일정·로드맵 포함');
    if (spec.format) reqs.push('발표 포맷: ' + spec.format.label + ' (' + spec.format.sub + ')');
    log('요구사항 분해 — ' + reqs.length + '개 항목 체크리스트 생성');
    reqs.forEach(function (r) { log('  · ' + r); });

    /* 6대 발표 포맷 — 전용 구조 빌더 + 슬라이드별 발표자 노트·전달 지침 */
    if (spec.format) {
      var fSlides = formatDeck(spec, research, log);
      if (spec.mustInclude && spec.mustInclude.length) weaveMustInclude(fSlides, spec, research);
      annotateNotes(fSlides, spec, spec.format.id);
      var fCover = fSlides[0];
      var fDeck = {
        title: spec.title, subtitle: fCover.subtitle, topic: spec.topic, purpose: spec.purpose, audience: spec.audience,
        tone: spec.tone, year: spec.year || String(today().y), date: today().dot, author: spec.author || '',
        branding: spec.branding !== false, footer: clipText(spec.title, 38) + ' · ' + today().y + '.' + pad2(today().m),
        themeId: spec.themeId || 'burgundy', slides: fSlides, sources: research.sources, spec: spec, format: spec.format, createdAt: Date.now()
      };
      polishDeck(fDeck, spec);
      fSlides.forEach(function (sl) {
        if (!sl.notes) sl.notes = composeNotes(sl, spec, spec.format.id, 0, fSlides.length);
        if (!sl.coaching) sl.coaching = composeCoach(sl, spec, spec.format.id, 0, fSlides.length, '');
      });
      var csF = copyAudit(fSlides);
      log('슬라이드 개요 완성 — ' + spec.format.label + ' ' + fSlides.length + '장 · 발표자 노트 ' + fSlides.length + '장');
      fSlides.forEach(function (sl, i) { log('  ' + pad2(i + 1) + ' [' + layoutLabelOf(sl) + '] ' + cut(sl.title, 42)); });
      log('문체 점검 — AI 상투어 ' + countCliché(fSlides).length + '건 · 발표자 노트·지침 ' + fSlides.length + '/' + fSlides.length + '장', 'ok');
      log('발표 간결성 점검 — 평균 불릿 ' + csF.avgBullet + '자 · 잘림 ' + csF.trunc + '건 · URL 인코딩 ' + csF.encoded + '건 · AI 어투 ' + csF.ai + '건', csF.ok ? 'ok' : 'warn');
      var msF = Date.now() - t0;
      emit('agent-done', { agent: 'writer', ms: msF, summary: fSlides.length + '장 ' + spec.format.label + ' 구성 · 발표자 노트 ' + fSlides.length + '장 · 발표 간결성 점검 ' + (csF.ok ? '통과' : '확인') });
      return fDeck;
    }

    var N = spec.slideCount;
    var cover = mkCover(spec, research);
    var closing = mkClosing(spec, research);
    /* 장수를 따로 말하지 않았는데 목차가 더 많으면 목차에 맞춰 늘린다 */
    if (!spec.requestedCount && spec.outline.length + 2 > N) { N = Math.min(MAX_SLIDES, spec.outline.length + 2); spec.slideCount = N; }
    var contentCount = Math.max(1, N - 2);

    var pool = buildPool(spec, research);

    var photos = mkPhotoSlides(spec, research);
    if (photos.length) pool.splice(Math.min(2, pool.length), 0, photos[0]);
    pool = pool.concat(photos.slice(1));

    /* 지정 목차가 있으면 목차 슬라이드를 앞에 배치 */
    var outlineSlides = [];
    if (spec.outline && spec.outline.length) {
      spec.outline.forEach(function (item, i) { outlineSlides.push(outlineSlide(item, i, spec, research, outlineSlides)); });
      log('지정 목차 ' + spec.outline.length + '개 — 항목별 슬라이드로 반영');
    }

    var content = [];
    /* 이미 넣은 슬라이드와 내용이 겹치면 넣지 않는다 */
    function addFresh(x) {
      if (content.length < contentCount && !content.some(function (c) { return sameContent(x, c); })) content.push(x);
    }
    if (outlineSlides.length) {
      /* 목차가 있으면: kpi 1장(있으면) + 목차 슬라이드 + 나머지 풀 */
      var kpiFirst = pool.filter(function (x) { return x.type === 'kpi'; })[0];
      if (kpiFirst && outlineSlides.length < contentCount) content.push(kpiFirst);
      outlineSlides.forEach(function (x) { content.push(x); });
      pool.forEach(function (x) { if (x !== kpiFirst) addFresh(x); });
    } else {
      pool.forEach(addFresh);
    }
    /* 부족하면 아직 안 쓴 자료로 채운다. 같은 말을 반복해 장수를 맞추지는 않는다 */
    if (content.length < contentCount) mkFillerSlides(spec, research).forEach(addFresh);
    /* 장수를 직접 말했으면, 사람이 채울 질문 슬라이드를 넣는다 (서로 다른 내용 · 점검표에 '채워야 할 칸'으로 표시) */
    if (content.length < contentCount && spec.requestedCount) {
      var before = content.length;
      mkQuestionSlides(spec).forEach(addFresh);
      if (content.length > before) log('자료가 부족한 ' + (content.length - before) + '장은 직접 채울 질문 슬라이드로 넣었습니다', 'warn');
    }
    if (content.length < contentCount) {
      spec.shortReason = '자료가 부족해 ' + (contentCount - content.length) + '장을 줄였다. 자료를 첨부하거나 웹 조사를 켜면 늘릴 수 있다';
      log('자료 부족 — 같은 내용을 반복하지 않고 ' + (content.length + 2) + '장으로 마쳤습니다', 'warn');
    }
    content = content.slice(0, contentCount);

    var slides = [cover].concat(content).concat([closing]);
    weaveMustInclude(slides, spec, research);
    annotateNotes(slides, spec, null);

    var deck = {
      title: spec.title,
      subtitle: cover.subtitle,
      topic: spec.topic,
      purpose: spec.purpose,
      audience: spec.audience,
      tone: spec.tone,
      year: spec.year || String(today().y),
      date: today().dot,
      author: spec.author || '',
      branding: spec.branding !== false,
      footer: clipText(spec.title, 38) + ' · ' + today().y + '.' + pad2(today().m),
      themeId: spec.themeId || 'burgundy',
      slides: slides,
      sources: research.sources,
      spec: spec,
      createdAt: Date.now()
    };

    polishDeck(deck, spec);
    var csW = copyAudit(slides);
    log('슬라이드 개요 완성 — 표지 1 + 본문 ' + content.length + ' + 마무리 1 = ' + slides.length + '장');
    slides.forEach(function (sl, i) {
      if (sl.type === 'cover') log('  ' + pad2(i + 1) + ' [표지] ' + cut(sl.title, 40));
      else log('  ' + pad2(i + 1) + ' [' + layoutLabelOf(sl) + '] ' + cut(sl.title, 42));
    });
    log('문체 점검 — AI 상투어 ' + countCliché(slides).length + '건 · 핵심 헤드라인 ' + actionTitleCount(slides) + '/' + content.length + '장', 'ok');
    log('발표 간결성 점검 — 평균 불릿 ' + csW.avgBullet + '자 · 잘림 ' + csW.trunc + '건 · URL 인코딩 ' + csW.encoded + '건 · AI 어투 ' + csW.ai + '건', csW.ok ? 'ok' : 'warn');

    var ms = Date.now() - t0;
    emit('agent-done', { agent: 'writer', ms: ms, summary: slides.length + '장 구성 · 요구사항 ' + reqs.length + '개 반영 · 발표 간결성 점검 ' + (csW.ok ? '통과' : '확인') });
    return deck;
  }

  function layoutLabelOf(sl) {
    if (sl.type === 'cover') return '표지';
    if (sl.type === 'kpi') return 'KPI 요약';
    if (sl.type === 'cards') return (sl.cols === 3 || (sl.cards && sl.cards.length === 3 && sl.cols !== 2)) ? '3열 카드' : '2열 카드';
    if (sl.type === 'photo') return '사진';
    if (sl.type === 'chart') return '차트+인사이트';
    if (sl.type === 'table') return '비교표';
    if (sl.type === 'timeline') return '타임라인';
    if (sl.type === 'closing') return '마무리 액션';
    return sl.type;
  }

  /* =============================================== ③ DESIGN AGENT */
  function designAgent(spec, deck, themeId, emit) {
    var t0 = Date.now();
    emit('agent-start', { agent: 'design' });
    function log(text, tone) { emit('agent-log', { agent: 'design', text: text, tone: tone || '' }); }
    deck.themeId = themeId || deck.themeId || 'burgundy';
    var th = SD.themeFor(deck.themeId);
    log('테마 적용 — ' + th.name + (th.source === 'pack' ? ' (Design-Diversity 팩)' : ' (스냅덱 기본 테마)') + ' · 포인트 #' + th.accent + ' · 바탕 #' + th.bg);

    /* 슬라이드 정규화: 레이아웃이 성립하도록 개수·형식 보정 */
    deck.slides.forEach(function (sl, i) {
      if (sl.type === 'cards') {
        if (!sl.cards) sl.cards = [];
        if (sl.cards && sl.cards.length === 3 && !sl.cols) sl.cols = 3;
      }
      if (sl.type === 'kpi' && (!sl.kpis || sl.kpis.length < 3)) {
        /* kpi 카드가 2개 이하이면 카드 레이아웃으로 전환 */
        var cards = (sl.kpis || []).map(function (k) { return { tag: k.label || 'KPI', title: String(k.value || '') + (k.unit ? ' ' + k.unit : ''), body: k.note || '' }; });
        (sl.bullets || []).forEach(function (b) { if (cards.length < 4) cards.push({ tag: 'MESSAGE', title: '핵심 메시지', body: b }); });
        sl.type = 'cards'; sl.cards = cards.slice(0, 4); sl.cols = cards.length >= 3 ? 3 : 2;
      }
      if (sl.type === 'table') {
        if (!sl.table || !sl.table.rows || !sl.table.rows.length) {
          sl.type = 'cards'; sl.cards = [{ tag: 'NOTE', title: '표로 정리할 데이터 없음', body: '공개 자료에서 표로 만들 수치가 확인되지 않았습니다.' }, { tag: 'NEXT', title: '확인할 항목', body: '원본 데이터를 첨부하면 표로 자동 변환됩니다.' }]; sl.cols = 2;
        } else {
          if (sl.table.rows.length > 6) sl.table.rows = sl.table.rows.slice(0, 6);
          sl.table.headers = (sl.table.headers || []).slice(0, 6);
        }
      }
      if (sl.type === 'chart') {
        var ch = sl.chart;
        if (!ch || !ch.cats || ch.cats.length < 2 || !ch.series || !ch.series.length) {
          sl.type = 'cards'; sl.cards = [{ tag: 'NOTE', title: '차트로 만들 수치 없음', body: '검색 결과 0건인 수치는 지어내지 않았습니다.' }, { tag: 'NEXT', title: '확인할 항목', body: '자료를 첨부하거나 데이터를 지정하면 차트로 바꿔 드립니다.' }]; sl.cols = 2;
        }
      }
      if (sl.type === 'timeline' && (!sl.timeline || sl.timeline.length < 2)) {
        sl.timeline = sl.timeline || [];
        while (sl.timeline.length < 3) sl.timeline.push({ when: 'STEP ' + pad2(sl.timeline.length + 1), title: '다음 단계', body: '점검 항목과 담당 정리' });
      }
      if (sl.type === 'closing' && (!sl.actions || sl.actions.length < 2)) {
        sl.actions = (sl.actions || []).concat([{ title: '점검 지표', body: '같은 지표로 일정 주기마다 점검한다.' }, { title: '담당·기한', body: '실행 항목마다 담당과 기한을 정한다.' }]).slice(0, 3);
      }
      /* 표지 제목·부제 길이 보정 */
      if (sl.type === 'cover') {
        if (!sl.subtitle) sl.subtitle = spec.purpose.label;
      }
    });

    var layouts = SD.layoutDeck(deck, th);
    var geo = SD.checkGeometry(layouts);
    var layoutCount = {};
    layouts.forEach(function (l) { layoutCount[l.layout] = (layoutCount[l.layout] || 0) + 1; });
    Object.keys(layoutCount).forEach(function (k) {
      log('레이아웃 매칭 — ' + k + ' × ' + layoutCount[k]);
    });
    log('텍스트 넘침 방지 — 자동 축소·말줄임 적용 후 넘침 ' + geo.overflows.length + '건 · 겹침 ' + geo.overlaps.length + '건 · 경계 이탈 ' + geo.bounds.length + '건', geo.ok ? 'ok' : 'warn');
    if (!geo.ok) {
      log('기하 경고: ' + JSON.stringify({ overflows: geo.overflows.slice(0, 3), overlaps: geo.overlaps.slice(0, 3), bounds: geo.bounds.slice(0, 3) }), 'warn');
    }
    var ms = Date.now() - t0;
    emit('agent-done', { agent: 'design', ms: ms, summary: th.name + ' · 레이아웃 ' + Object.keys(layoutCount).length + '종 · 넘침 ' + geo.overflows.length + ' · 겹침 ' + geo.overlaps.length });
    return { theme: th, layouts: layouts, geo: geo, layoutCount: layoutCount };
  }

  /* =============================================== ④ QA AGENT */
  var CLICHE = ['혁신적인 패러다임', '시너지 극대화', '주목할 만하다', '앞으로 나아가', '새로운 지평', '무한한 가능성', '핵심 역량을 강화', '지속 가능한 성장을 위해', '변화의 물결', '4차 산업혁명 시대', '글로벌 리더로 도약', '차별화된 가치를 제공', '고객 중심 경영', '전략적 시너지', 'AI 시대에 발맞춰', '획기적', '놀라운', '혁신을 넘어', '새로운 도약', '다양한 측면에서',
    '정리했다', '정리한다', '한 장으로 정리', '한 장에 정리', '핵심 맥락을 정리', '판단해야 한다', '전제로 정리', '확인되지 않음', '지어내지 않', '것으로 나타났다', '것으로 보인다', '할 필요가 있다', '요청하신', '시사하는 바가 크다'];
  function countCliché(slides) {
    var all = (slides || []).map(SD.slideText).join(' ');
    var hits = [];
    CLICHE.forEach(function (c) { if (all.indexOf(c) >= 0) hits.push(c); });
    return hits;
  }
  function actionTitleCount(slides) {
    /* 짧고 구체적인 명사구·결론형 제목을 모두 센다 (상투적 마무리만 제외) */
    var n = 0;
    (slides || []).forEach(function (sl) {
      if (sl.type === 'cover' || sl.type === 'closing') return;
      var t = s(sl.title).replace(/\s+/g, ' ').trim();
      if (t.length >= 6 && !/^(개요|현황|소개|배경|요약)$/.test(t)) n += 1;
    });
    return n;
  }

  function qaAgent(spec, deck, research, design, emit) {
    var t0 = Date.now();
    emit('agent-start', { agent: 'qa' });
    function log(text, tone) { emit('agent-log', { agent: 'qa', text: text, tone: tone || '' }); }

    var slides = deck.slides;
    var layouts = design.layouts || SD.layoutDeck(deck, deck.themeId);
    var geo = SD.checkGeometry(layouts);
    var allText = slides.map(SD.slideText).join(' ');
    var titles = slides.map(function (x) { return x.title || ''; });
    var items = [];
    function add(id, label, status, evidence) { items.push({ id: id, label: label, status: status, evidence: evidence || '' }); }

    /* 1) 주제 */
    var head = brandOf(spec) || (spec.topic.split(/\s+/)[0] || spec.topic);
    add('topic', '핵심 주제 반영 — "' + cut(spec.topic, 30) + '"', allText.indexOf(head) >= 0 ? 'pass' : 'missing',
      '표지·본문에 주제어 "' + head + '" 사용');

    /* 2) 슬라이드 장수 */
    var want = spec.requestedCount || spec.slideCount;
    add('count', (spec.requestedCount ? '요청 ' : '기본 ') + '슬라이드 ' + want + '장 → 생성 ' + slides.length + '장', slides.length === want ? 'pass' : 'note',
      slides.length === want ? '장수 일치' : (deck.countEdited ? '직접 장수를 바꿨다' : (want > MAX_SLIDES || want < MIN_SLIDES ? '한 번에 ' + MIN_SLIDES + '~' + MAX_SLIDES + '장까지 만들 수 있다. ' : '') + (spec.shortReason || '')));

    /* 2-1) 같은 내용 반복 */
    var dup = duplicatePairs(slides);
    add('duplicate', dup.length ? '내용이 겹치는 슬라이드 ' + dup.length + '쌍' : '내용이 겹치는 슬라이드 없음', dup.length ? 'note' : 'pass',
      dup.length ? dup.slice(0, 4).map(function (d) { return d[0] + '번·' + d[1] + '번'; }).join(', ') : '카드·표·차트 내용을 서로 대조');

    /* 2-2) 요청한 형식 */
    [['wantsChart', 'chart', '차트'], ['wantsTable', 'table', '표'], ['wantsTimeline', 'timeline', '일정·로드맵']].forEach(function (w) {
      if (!spec[w[0]]) return;
      var has = slides.some(function (x) { return x.type === w[1]; });
      add('form-' + w[1], '요청 형식 — ' + w[2], has ? 'pass' : (spec.format ? 'note' : 'missing'),
        has ? w[2] + ' 슬라이드 있음' : (spec.format ? '넣을 자료가 없어 다른 레이아웃으로 대신했다' : '넣을 자료가 없어 만들지 못했다'));
    });
    /* 2-2-1) 6대 발표 포맷 필수 구성 + 주제 반영 + 발표자 노트 */
    if (spec.format) {
      var reqList = FORMAT_REQ[spec.format.id] || [];
      var missReq = reqList.filter(function (r) { return !slides.some(function (sl) { return sl.role === r.role; }); });
      add('format', '발표 포맷 — ' + spec.format.label + ' 필수 구성 ' + (reqList.length - missReq.length) + '/' + reqList.length,
        missReq.length ? 'missing' : 'pass',
        missReq.length ? '누락: ' + missReq.map(function (r) { return r.label; }).join(', ') : reqList.map(function (r) { return r.label; }).join(' · '));
      var topicOk = slides.every(function (sl) { return SD.slideText(sl).indexOf(spec.topic) >= 0; });
      add('format-topic', '주제 반영 — 모든 슬라이드에 "' + cut(spec.topic, 24) + '"', topicOk ? 'pass' : 'note',
        topicOk ? slides.length + '장 전체 제목·본문 반영' : '일부 슬라이드에 주제어가 직접 드러나지 않았다');
    }
    var noNotes = slides.filter(function (sl) { return !trim(sl.notes) || !trim(sl.coaching); }).length;
    add('notes', '발표자 노트·전달 지침 ' + (slides.length - noNotes) + '/' + slides.length + '장', noNotes ? 'missing' : 'pass',
      noNotes ? '노트 없는 슬라이드 ' + noNotes + '장' : '모든 슬라이드에 발표 대본과 시간·강조·톤·전환 지침 포함');
    /* 2-3) 사람이 채워야 할 칸 */
    var blanks = [];
    slides.forEach(function (x, i) { if (x.needsInput || /제공된 자료에 이 내용이 없다|자료가 아직 없다/.test(SD.slideText(x))) blanks.push(i + 1); });
    if (blanks.length) add('blank', '직접 채워야 할 칸이 있는 슬라이드 ' + blanks.length + '장', 'note', blanks.join(', ') + '번 — 자료에 없는 내용은 지어내지 않고 비워 두었다');

    /* 3) 비교 대상 */
    if (spec.compare.length >= 2) {
      var tgtOk = spec.compare.every(function (t) { return allText.indexOf(t) >= 0; });
      add('compare', '비교 대상 ' + spec.compare.join(' vs ') + ' 각각 분석·비교표 반영', !tgtOk ? 'missing' : (((research.compare && research.compare.rows.length) || 0) ? 'pass' : 'note'),
        ((research.compare && research.compare.rows.length) ? '' : '비교할 공개 수치를 찾지 못했다 · ') + '비교 지표 ' + ((research.compare && research.compare.rows.length) || 0) + '개');
    }

    /* 4) 필수 포함 */
    (spec.mustInclude || []).forEach(function (m, i) {
      var ok = allText.indexOf(m.keyword) >= 0;
      var empty = ok && m.placeholder && slides.some(function (x) { return (x.cards || x.actions || []).some(function (c) { return c.title === m.keyword && (c.foot === '내용 입력 필요' || /제공된 자료에 이 내용이 없다/.test(c.body || '')); }) || (x.bullets || x.insights || []).some(function (b) { return /제공된 자료에 이 내용이 없다/.test(b) && b.indexOf(m.keyword) >= 0; }); });
      add('must' + i, '필수 포함 — "' + cut(m.keyword, 26) + '"', !ok ? 'missing' : (empty ? 'note' : 'pass'), empty ? '자료에 없어 칸만 마련함 · 내용 입력 필요' : ok ? '본문에 "' + m.keyword + '" 반영' : '누락');
    });

    /* 5) 지정 목차 */
    (spec.outline || []).forEach(function (o, i) {
      var ok = titles.some(function (t) { return t.indexOf(cut(o, 26).replace(/…$/, '')) >= 0; });
      add('outline' + i, '지정 목차 ' + (i + 1) + ' — "' + cut(o, 26) + '"', ok ? 'pass' : 'missing', ok ? '해당 제목의 슬라이드로 구성' : '제목에 반영되지 않음');
    });

    /* 6) 목적·청중 */
    var contentSlides = slides.filter(function (x) { return x.type !== 'cover' && x.type !== 'closing'; });
    var act = actionTitleCount(slides);
    add('audience', '청중(' + spec.audience.label + ') 눈높이 — 핵심 제목 ' + act + '/' + contentSlides.length + '장', act === contentSlides.length ? 'pass' : 'note',
      '짧고 구체적인 명사구·결론형 헤드라인');

    /* 7) 금지 표현 */
    var cl = countCliché(slides);
    add('cliche', 'AI 상투어·상투적 표현 0건', cl.length ? 'missing' : 'pass', cl.length ? cl.join(', ') : '금지 표현 목록 기준 0건');

    /* 7-1) 발표 간결성·문체 게이트 — 잘림·인코딩 URL·AI 어투·긴 불릿·대시 남발 */
    var cs = copyAudit(slides);
    var layTrunc = 0;
    (layouts || []).forEach(function (lay) {
      (lay.prims || []).forEach(function (p) {
        function scan(tx) { tx = String(tx || ''); if (tx.indexOf('…') >= 0 || tx.indexOf('...') >= 0) layTrunc += 1; }
        if (p.t === 'text') (p.paras || []).forEach(function (pa) { (pa.runs || []).forEach(function (r) { scan(r.text); }); });
        if (p.t === 'table') (p.rows || []).forEach(function (row) { (row || []).forEach(scan); });
      });
    });
    cs.layoutTrunc = layTrunc;
    var copyOk = cs.ok && layTrunc === 0;
    add('concise', '발표 간결성 점검 — 평균 불릿 ' + cs.avgBullet + '자 · 잘림 ' + (cs.trunc + layTrunc) + '건 · URL 인코딩 ' + cs.encoded + '건 · AI 어투 ' + cs.ai + '건',
      copyOk ? 'pass' : 'note',
      '긴 불릿 ' + cs.longBullets.length + '건 · 카드 장문 ' + cs.longCards.length + '건 · 대시 ' + cs.dashes + '개 · 최대 불릿 ' + cs.maxBullet + '자');
    if (!copyOk) {
      log('발표 간결성 경고 — ' + JSON.stringify({ longBullets: cs.longBullets.slice(0, 2), trunc: cs.trunc, layoutTrunc: layTrunc, encoded: cs.encoded, ai: cs.aiHits.slice(0, 3), dashes: cs.dashes }), 'warn');
    }

    /* 8) 출처 */
    var srcUrls = (research.sources || []).filter(function (x) { return /^https?:/.test(x.url); });
    var webTried = !!(research.web && research.web.attempted);
    var okAtt = (research.attachments.files || []).filter(function (x) { return x.ok; }).length;
    add('source', '근거 자료 — 웹 출처 ' + srcUrls.length + '개 · 첨부 ' + okAtt + '건', srcUrls.length + okAtt > 0 ? 'pass' : 'note',
      srcUrls.slice(0, 3).map(function (x) { return x.provider + ' ' + cut(x.title, 24); }).join(' / ') ||
      (okAtt ? '첨부 자료만 사용했다 (웹 출처 없음)' : (webTried ? '웹에서 자료를 찾지 못했다 — 뼈대만 만들었으니 수치를 채워야 한다' : '웹 조사를 껐고 첨부도 없다 — 뼈대만 만들었다')));

    /* 9) 데이터 공백 (지어내지 않음) */
    (research.gaps || []).forEach(function (g, i) {
      add('gap' + i, '데이터 공백 정직 표기 — 수치 미창작', 'note', cut(g, 80));
    });

    /* 10) 첨부 반영 */
    if ((research.attachments.files || []).length) {
      var af = research.attachments.files;
      var okFiles = af.filter(function (f) { return f.ok; }).length;
      var used = (research.attachments.stats || []).length, nSec = (research.attachments.docSections || []).length, nImg = slides.filter(function (x) { return x.type === 'photo'; }).length;
      add('attach', '첨부 파일 ' + af.length + '건 분석(' + okFiles + '건 성공) · 계산 수치 ' + used + '건' + (nSec ? ' · 문서 문단 ' + nSec + '개' : '') + (nImg ? ' · 사진 ' + nImg + '장' : ''), okFiles === af.length ? 'pass' : 'note',
        af.map(function (f) { return f.name + (f.ok ? '' : ' (실패: ' + f.error + ')'); }).join(', '));
    }

    /* 11) 디자인 통일 */
    var th = SD.themeFor(deck.themeId);
    var okGeo = geo.overflows.length === 0 && geo.overlaps.length === 0 && geo.bounds.length === 0;
    add('design', '디자인 통일 — 테마 1종(' + th.name + ') · 폰트 ' + th.head + '/' + th.body + ' · 넘침 ' + geo.overflows.length + ' · 겹침 ' + geo.overlaps.length + ' · 경계 이탈 ' + geo.bounds.length,
      okGeo ? 'pass' : 'missing',
      '레이아웃 ' + Object.keys(design.layoutCount || {}).length + '종 자동 매칭 · 포인트 #' + th.accent);

    /* 12) 단위·용어 일관성 */
    var unitSet = {};
    var unitRe = /([0-9][0-9,.]*(?:\s*(?:조|억|만))?\s*(?:원|달러|%|％|개|명|건|대|배))/g, um;
    while ((um = unitRe.exec(allText))) unitSet[um[1].replace(/[0-9,.\s]/g, '')] = 1;
    var units = Object.keys(unitSet).slice(0, 8);
    var termOk = spec.compare.length < 2 || spec.compare.every(function (t) { return allText.split(t).length - 1 >= 2; });
    var mixPct = /[0-9]\s*%/.test(allText) && /[0-9]\s*퍼센트/.test(allText);
    add('consistency', '용어·단위 일관성 — ' + (termOk ? '대상 명칭 통일' : '명칭 확인 필요') + ' · 단위 ' + (units.join(', ') || '없음'),
      termOk && !mixPct ? 'pass' : 'note', mixPct ? '"%"와 "퍼센트"를 섞어 썼다' : '비교 대상 이름과 % 표기를 대조');

    /* 13) 레이아웃 다양성 */
    var types = uniqBy(slides, function (x) { return x.type; }).map(function (x) { return layoutLabelOf(x); });
    add('diversity', '슬라이드 목적별 레이아웃 ' + types.length + '종 — ' + types.join(' · '), types.length >= 3 ? 'pass' : 'note', '표지·본문·마무리 구성');

    var pass = items.filter(function (x) { return x.status === 'pass'; }).length;
    var note = items.filter(function (x) { return x.status === 'note'; }).length;
    var missing = items.filter(function (x) { return x.status === 'missing'; }).length;

    items.forEach(function (it) { log((it.status === 'pass' ? '✓ ' : (it.status === 'note' ? '△ ' : '✗ ')) + it.label, it.status === 'pass' ? 'ok' : (it.status === 'note' ? 'warn' : 'fail')); });
    log('검수 결과 — 통과 ' + pass + ' · 확인 필요 ' + note + ' · 누락 ' + missing, missing ? 'warn' : 'ok');

    var ms = Date.now() - t0;
    var qa = {
      items: items, summary: { total: items.length, pass: pass, note: note, missing: missing },
      cliches: cl, copy: cs, geo: geo, units: units, actionTitles: act + '/' + contentSlides.length, themeName: th.name
    };
    deck.qa = qa;
    emit('agent-done', { agent: 'qa', ms: ms, summary: '요청 완수 ' + pass + '/' + items.length + ' 통과 · 확인 필요 ' + note + ' · 누락 ' + missing });
    return qa;
  }

  /* ====================================================== RUN PIPELINE */
  async function run(prompt, attachmentsParsed, opts) {
    opts = opts || {};
    var events = [];
    function emit(type, payload) {
      var evt = Object.assign({ type: type, at: Date.now() }, payload || {});
      events.push(evt);
      if (opts.onEvent) { try { opts.onEvent(evt); } catch (e) { /* 화면 콜백 오류는 파이프라인을 멈추지 않는다 */ } }
    }
    var spec = parseSpec(prompt, opts.format || 'auto');
    var wantedTheme = opts.themeId || 'auto';
    if (wantedTheme === 'auto') wantedTheme = spec.themeHint || 'burgundy';
    spec.themeId = wantedTheme || 'burgundy';
    spec.useWeb = opts.useWeb !== false;
    spec.author = cut(trim(opts.author || ''), 40);
    spec.branding = opts.branding !== false;

    /* ① 자료조사 */
    var research = await researchAgent(spec, attachmentsParsed, opts, emit);

    /* 첨부 수치 기반 요청이 '캠페인'으로 오인되면 실적·성과 보고로 바로잡는다 */
    if (research.attachments && research.attachments.tables.some(function (t) { return !!t.summary; }) && spec.purpose.id === 'campaign') {
      spec.purpose = { id: 'review', label: '실적·성과 보고' };
    }

    /* ② 글쓰기·요구사항 */
    var deck = writerAgent(spec, research, emit);
    deck.themeId = spec.themeId;

    /* ③ 디자인 */
    var design = designAgent(spec, deck, deck.themeId, emit);

    /* ④ 검수 */
    var qa = qaAgent(spec, deck, research, design, emit);

    return { spec: spec, research: research, deck: deck, design: design, qa: qa, events: events };
  }

  /* ================================================== 인라인 편집 setPath */
  function setPath(deck, slideIndex, path, text) {
    var sl = deck.slides[slideIndex];
    if (!sl) return false;
    var parts = String(path).split('.');
    var obj = sl;
    for (var k = 0; k < parts.length - 1; k++) {
      var key = /^\d+$/.test(parts[k]) ? Number(parts[k]) : parts[k];
      if (obj[key] === undefined) obj[key] = {};
      obj = obj[key];
    }
    var last = parts[parts.length - 1];
    obj[/^\d+$/.test(last) ? Number(last) : last] = text;
    if (parts[0] === 'kpis' && parts[2] === 'value') {
      var kp = sl.kpis[Number(parts[1])];
      var q = splitQty(text);
      kp.value = q.value; kp.unit = q.unit;
    }
    sl.edited = true;
    if (parts[0] !== 'title') delete sl.needsInput;
    return true;
  }

  /* ============================================ 1장 자연어 부분 수정 */
  function slideSnapshot(sl) {
    var copy = {};
    ['type', 'cols', 'eyebrow', 'title', 'subtitle', 'insightTitle', 'insights', 'bullets', 'kpis', 'cards', 'chart', 'table', 'timeline', 'actions', 'callout', 'source', 'caption'].forEach(function (k) {
      if (sl[k] !== undefined) copy[k] = JSON.parse(JSON.stringify(sl[k]));
    });
    return copy;
  }
  function shortenText(t, max) {
    t = trim(t);
    if (t.length <= max) return t;
    var first = t.split(/(?<=[.!?。])\s/)[0];
    if (first.length <= max && first.length >= 10) return first;
    var head = t.slice(0, max);
    var sp = head.lastIndexOf(' ');
    if (sp > max * 0.6) head = head.slice(0, sp);
    return head.replace(/[\s,·]+$/, '') + '…';
  }

  function shrinkSlide(sl) {
    var changes = [];
    if (sl.bullets && sl.bullets.length) {
      var b4 = sl.bullets.join('|');
      sl.bullets = sl.bullets.slice(0, 3).map(function (b) { return shortenText(b, 46); });
      if (sl.bullets.join('|') !== b4) changes.push('핵심 메시지를 ' + sl.bullets.length + '개·46자 이내로 축약');
    }
    if (sl.insights && sl.insights.length) {
      var i4 = sl.insights.join('|');
      sl.insights = sl.insights.slice(0, 2).map(function (b) { return shortenText(b, 46); });
      if (sl.insights.join('|') !== i4) changes.push('인사이트를 ' + sl.insights.length + '개·46자 이내로 축약');
    }
    function track(key, msg, fn) {
      var b = JSON.stringify(sl[key]); fn();
      if (JSON.stringify(sl[key]) !== b) changes.push(msg);
    }
    if (sl.cards) track('cards', '카드 본문을 72자 이내로 축약(최대 3장)', function () {
      sl.cards = sl.cards.slice(0, 3).map(function (c) {
        var n = Object.assign({}, c);
        if (n.body) n.body = shortenText(n.body, 72);
        if (n.bullets) n.bullets = n.bullets.slice(0, 3).map(function (b) { return shortenText(b, 52); });
        return n;
      });
      if (sl.cards.length === 3 && sl.cols === 2) sl.cols = 3;
    });
    if (sl.kpis) track('kpis', 'KPI 설명을 30자 이내로 축약', function () {
      sl.kpis = sl.kpis.map(function (k) { return Object.assign({}, k, { note: k.note ? shortenText(k.note, 30) : k.note }); });
    });
    if (sl.timeline) track('timeline', '단계 설명을 46자 이내로 축약', function () {
      sl.timeline = sl.timeline.slice(0, 4).map(function (t) { return Object.assign({}, t, { body: shortenText(t.body || '', 46) }); });
    });
    if (sl.actions) track('actions', '액션 설명을 46자 이내로 축약', function () {
      sl.actions = sl.actions.slice(0, 3).map(function (a) { return Object.assign({}, a, { body: shortenText(a.body || '', 46) }); });
    });
    if (sl.table && sl.table.rows && sl.table.rows.length > 4) {
      sl.table.rows = sl.table.rows.slice(0, 4);
      changes.push('표 행을 4개로 축약');
    }
    if (sl.table && sl.table.rows) {
      sl.table.rows = sl.table.rows.map(function (r) { return r.map(function (c) { return shortenText(c, 16); }); });
    }
    if (sl.chart && sl.chart.cats && sl.chart.cats.length > 6) {
      sl.chart.cats = sl.chart.cats.slice(0, 6);
      sl.chart.series = (sl.chart.series || []).map(function (se) { return Object.assign({}, se, { values: (se.values || []).slice(0, 6) }); });
      changes.push('차트 항목을 6개로 축약');
    }
    if (!changes.length && sl.title && sl.title.length > 34) {
      sl.title = shortenText(sl.title, 34);
      changes.push('제목을 34자 이내로 축약');
    }
    return changes;
  }

  function chartFromSlide(sl, research, spec, typePref) {
    /* 1) 표가 있으면 표에서 차트 데이터를 만든다 */
    if (sl.table && sl.table.rows && sl.table.rows.length && sl.table.headers) {
      var headers = sl.table.headers, rows = sl.table.rows;
      var numCols = [];
      for (var ci = 1; ci < headers.length; ci++) {
        var vals = rows.map(function (r) { var n = parseCellNum(r[ci]); return n === null ? null : n; });
        if (vals.filter(function (v) { return v !== null; }).length >= Math.max(2, Math.ceil(rows.length * 0.5))) numCols.push({ ci: ci, name: headers[ci], values: vals });
      }
      if (numCols.length) {
        /* 빈칸을 0으로 그리지 않는다: 값이 다 있는 행만 쓰고, 크기가 크게 다른 열은 함께 넣지 않는다 */
        var nc = numCols.slice(0, 2);
        function top(c) { return Math.max.apply(null, c.values.map(function (v) { return Math.abs(v || 0); })); }
        if (nc.length === 2 && (Math.max(top(nc[0]), top(nc[1])) > 10 * Math.min(top(nc[0]), top(nc[1])))) nc = nc.slice(0, 1);
        var keep = rows.map(function (_, i) { return i; }).filter(function (i) { return nc.every(function (c) { return c.values[i] !== null; }); });
        rows = keep.map(function (i) { return rows[i]; });
        nc = nc.map(function (c) { return { name: c.name, values: keep.map(function (i) { return c.values[i]; }) }; });
        if (rows.length >= 2) return {
          type: typePref || 'col', cats: rows.map(function (r) { return cut(r[0], 10); }),
          series: nc.map(function (c) { return { name: cut(c.name, 14), values: c.values }; }),
          numFmt: '#,##0', unitNote: '단위: 표 원본 기준 · 표 데이터를 차트로 변환', title: cut(sl.title, 40), callout: null
        };
      }
    }
    /* 2) 이 슬라이드의 KPI/카드/문장에서 같은 단위 수치를 묶는다 */
    var pairs = [];
    if (sl.kpis) {
      sl.kpis.forEach(function (k) {
        var raw = String(k.value || '') + (k.unit ? ' ' + k.unit : '');
        var nv = numFromValue(raw);
        if (nv && readUnitOk(nv)) pairs.push({ name: cut(k.label || '값', 12), nv: nv, label: k.label });
      });
    }
    if (pairs.length < 2 && sl.cards) {
      sl.cards.forEach(function (c) {
        var nv = numFromValue(String(c.metric || '') + ' ' + String(c.metricUnit || ''));
        if (!nv) {
          var m = trim((c.body || '') + ' ' + (c.title || '')).match(/([0-9][0-9,.]*\s*(?:조|억|만)?\s*(?:원|개|명|%|％))/);
          if (m) nv = numFromValue(m[1]);
        }
        if (nv && readUnitOk(nv)) pairs.push({ name: cut(c.title || '값', 12), nv: nv, label: c.title });
      });
    }
    if (pairs.length >= 2) {
      var unit = pairs[0].nv.unit;
      var same = pairs.filter(function (p) { return p.nv.kind === pairs[0].nv.kind && p.nv.cur === pairs[0].nv.cur; });
      if (pairs[0].nv.kind === 'money') {
        /* 조·억이 섞여 있으면 가장 큰 단위로 맞춘다 */
        var bigU = same.map(function (p) { return p.nv; }).sort(function (a, b) { return b.scale - a.scale; })[0];
        unit = bigU.unit;
        same = same.map(function (p) { return { name: p.name, label: p.label, nv: { n: Math.round(p.nv.base / bigU.scale * 100) / 100, unit: unit } }; });
      }
      if (same.length >= 2) {
        return {
          type: typePref || 'col', cats: same.slice(0, 6).map(function (p) { return p.name; }),
          series: [{ name: unit || '값', values: same.slice(0, 6).map(function (p) { return p.nv.n; }) }],
          numFmt: /^조/.test(unit) ? '#,##0.0' : '#,##0', unitNote: '단위: ' + (unit || '값') + ' · 이 슬라이드의 수치를 차트로 변환', title: cut(sl.title, 40), callout: null
        };
      }
    }
    /* 3) 연구 자료의 차트 데이터 */
    var d = dataChartFor(research, spec, '');
    if (d) { if (typePref) d.type = typePref; return d; }
    return null;
  }
  function readUnitOk(nv) { return nv && isFinite(nv.n) && nv.n !== 0 && nv.kind !== 'year'; }

  /** 차트에 담긴 값으로만 쓰는 설명 두 줄 */
  function chartFacts(ch) {
    var se = (ch.series || [])[0]; if (!se) return [];
    var ps = ch.cats.map(function (c, i) { return { c: c, v: Number((se.values || [])[i]) }; }).filter(function (p) { return isFinite(p.v); });
    if (ps.length < 2) return [];
    var so = ps.slice().sort(function (a, b) { return b.v - a.v; }), hi = so[0], lo = so[so.length - 1];
    var out = ['가장 큰 값은 ' + hi.c + '(' + fmt(hi.v, 1) + '), 가장 작은 값은 ' + lo.c + '(' + fmt(lo.v, 1) + ')다'];
    var r = ratioTxt(hi.v, lo.v);
    if (r) out.push('두 값의 차이는 ' + r + '다');
    if (ps.length >= 3) out.push(ps.length + '개 항목 평균은 ' + fmt(ps.reduce(function (a, p) { return a + p.v; }, 0) / ps.length, 1) + josa(fmt(ps.reduce(function (a, p) { return a + p.v; }, 0) / ps.length, 1), '이다', '다'));
    return out;
  }

  var TYPE_LABEL = { col: '세로 막대 차트', bar: '가로 막대 차트', line: '라인 차트', doughnut: '도넛 차트', pie: '파이 차트' };

  function reviseSlide(deck, index, request, research, spec) {
    var sl = deck.slides[index];
    if (!sl) return { ok: false, applied: [], note: '슬라이드를 찾을 수 없습니다.' };
    spec = spec || deck.spec || {};
    var r = trim(request);
    var applied = [];
    var notes = [];
    var m;

    /* 제목 직접 지정 — "제목을 'OOO'(으)로 바꿔줘" · "제목: OOO" */
    m = r.match(/제목(?:을|은)?\s*[:：]?\s*['"“‘]([^'"”’]+)['"”’]\s*(?:으로|로)?\s*(?:바꿔|변경|수정|고쳐|해)?\s*(?:해\s*)?(?:줘|주세요)?/) ||
      r.match(/제목(?:을|은)\s+(.+?)(?:으로|로)\s*(?:바꿔|변경|수정|고쳐|해)\s*(?:해\s*)?(?:줘|주세요)?/) ||
      r.match(/제목\s*[:：]\s*(.+)$/);
    var full = r;
    if (m) {
      sl.title = cut(trim(m[1]), 46);
      applied.push('제목을 "' + sl.title + '"(으)로 변경');
      /* 새 제목에 든 '표·차트' 같은 말이 다른 명령으로 읽히지 않게 뺀다 */
      r = trim(r.replace(m[0], ' '));
    }

    /* 사진 설명 */
    if (sl.type === 'photo') {
      m = r.match(/설명(?:을|은)?\s*[:：]?\s*['"“‘]?(.+?)['"”’]?\s*(?:(?:으로|로)\s*(?:바꿔|변경|수정|적어|넣어)\s*(?:줘|주세요)?)?$/);
      if (m) { sl.caption = cut(trim(m[1]), 220); applied.push('사진 설명을 적었습니다'); }
      else if (r) notes.push('사진 슬라이드는 "설명: 매장 진열 모습"처럼 설명을 적거나 제목을 바꿀 수 있습니다.');
      r = '';
    }

    /* 차트 유형 */
    var fixed = sl.type === 'cover' || sl.type === 'closing';
    var wantsChart = /차트|그래프|막대|도넛|파이(?!프)|꺾은선|라인\s*(?:으로|로|차트|그래프)/.test(r);
    var wantsTbl = asksTable(r);
    if (fixed && (wantsChart || wantsTbl)) { notes.push('표지·마무리는 차트나 표로 바꾸지 않습니다. 본문 슬라이드에서 시도해 주세요.'); wantsChart = false; wantsTbl = false; r = ''; }
    if (wantsChart) {
      var tp = /도넛/.test(r) ? 'doughnut' : (/파이/.test(r) ? 'pie' : (/라인|꺾은선|선\s*그래프/.test(r) ? 'line' : (/가로\s*막대/.test(r) ? 'bar' : 'col')));
      var before = slideSnapshot(sl);
      /* 이미 차트면 데이터는 그대로 두고 모양만 바꾼다 */
      var ch = sl.type === 'chart' && sl.chart ? Object.assign({}, sl.chart, { type: tp }) : chartFromSlide(sl, research || {}, spec, tp);
      if (ch && (tp === 'pie' || tp === 'doughnut')) {
        var vals0 = (ch.series[0] || {}).values || [];
        if (ch.series.length > 1 || vals0.some(function (v) { return v < 0; })) {
          tp = ch.type = 'col';
          notes.push('값이 여러 묶음이거나 마이너스가 있어 도넛·파이 대신 세로 막대로 그렸습니다.');
        }
      }
      if (ch) {
        if (sl.type !== 'chart' && !sl.backup) sl.backup = before;
        var oldIns = sl.insights || sl.bullets || [];
        sl.type = 'chart';
        sl.chart = ch;
        sl.insights = (oldIns.length ? oldIns : chartFacts(ch)).slice(0, 3).map(function (x) { return shortenText(x, 60); });
        sl.insightTitle = '인사이트';
        if (!sl.callout) sl.callout = ch.callout || undefined;
        sl.source = ch.unitNote || sl.source || '';
        applied.push((sl.title ? '이 슬라이드를 ' : '') + TYPE_LABEL[tp] + '(으)로 변환 — 항목 ' + ch.cats.length + '개 · 시리즈 ' + ch.series.length + '개');
      } else {
        notes.push('이 슬라이드와 자료에서 차트로 바꿀 실제 수치를 찾지 못했습니다. 수치가 있는 표 슬라이드에서 다시 시도해 주세요.');
      }
    }

    /* 표로 전환 */
    if (!wantsChart && wantsTbl) {
      if (sl.type === 'table') notes.push('이미 표 슬라이드입니다.');
      else {
        var rows2 = [], headers2 = [], made = false;
        if (sl.type === 'chart' && sl.chart && sl.chart.cats) {
          headers2 = ['항목'].concat((sl.chart.series || []).map(function (se) { return se.name || '값'; }));
          rows2 = sl.chart.cats.map(function (c, i) { return [c].concat((sl.chart.series || []).map(function (se) { return fmt((se.values || [])[i], 2); })); });
          made = true;
        } else if (sl.type === 'kpi' && sl.kpis) {
          headers2 = ['구분', '값']; rows2 = sl.kpis.map(function (k) { return [k.label || '', String(k.value || '') + (k.unit ? ' ' + k.unit : '')]; });
          made = true;
        } else if (sl.cards) {
          headers2 = ['항목', '내용']; rows2 = sl.cards.map(function (c) { return [c.title || '', shortenText(c.body || (c.bullets || []).join(' '), 40)]; });
          made = true;
        } else if (sl.timeline) {
          headers2 = ['단계', '내용']; rows2 = sl.timeline.map(function (t) { return [t.when || '', (t.title || '') + ' — ' + shortenText(t.body || '', 30)]; });
          made = true;
        }
        if (made && rows2.length >= 2) {
          if (!sl.backup) sl.backup = slideSnapshot(sl);
          var oldI = sl.insights || sl.bullets || [];
          sl.type = 'table';
          sl.table = { headers: headers2, rows: rows2.slice(0, 6), weights: [1.2].concat(new Array(Math.max(0, headers2.length - 1)).fill(1)), note: '이 슬라이드의 내용을 표로 변환' };
          sl.insights = (oldI.length ? oldI : ['앞 슬라이드의 내용을 그대로 표로 옮겼다']).slice(0, 2).map(function (x) { return shortenText(x, 60); });
          sl.insightTitle = '해석';
          applied.push('표(비교표) 레이아웃으로 변환 — ' + rows2.length + '행 × ' + headers2.length + '열');
        } else {
          notes.push('표로 바꿀 항목이 부족합니다.');
        }
      }
    }

    /* 레이아웃 전환 */
    if (/레이아웃|2열|3열|2단|3단|카드|격자|구성|바꿔|전환/.test(r) && !wantsChart && !wantsTbl) {
      if (/2열|2단|두\s*칸|투컬럼/.test(r) && sl.type === 'cards') {
        sl.cols = 2; applied.push('카드 그리드를 2열로 변경 (내용 유지)');
      } else if (/3열|3단|세\s*칸|쓰리컬럼/.test(r) && sl.type === 'cards') {
        sl.cols = 3; applied.push('카드 그리드를 3열로 변경 (내용 유지)');
      } else if (sl.type === 'cards') {
        var ch2 = chartFromSlide(sl, research || {}, spec, 'col');
        if (ch2 && /바꿔|전환|레이아웃/.test(r)) {
          if (!sl.backup) sl.backup = slideSnapshot(sl);
          sl.type = 'chart'; sl.chart = ch2;
          sl.insights = (sl.insights || []).length ? sl.insights : (sl.cards || []).slice(0, 3).map(function (c) { return shortenText((c.title ? c.title + ' — ' : '') + (c.body || ''), 55); });
          sl.insightTitle = '인사이트';
          sl.source = ch2.unitNote || sl.source || '';
          applied.push('카드 그리드 → 차트+인사이트 레이아웃으로 전환');
        } else if (sl.cols !== 2) { sl.cols = 2; applied.push('카드 그리드를 2열로 변경 (내용 유지)'); }
        else { sl.cols = 3; applied.push('카드 그리드를 3열로 변경 (내용 유지)'); }
      } else if (sl.backup && /레이아웃|바꿔|전환/.test(r)) {
        var b = sl.backup;
        Object.keys(b).forEach(function (k) { sl[k] = b[k]; });
        delete sl.backup;
        applied.push('이전 레이아웃(' + layoutLabelOf(sl) + ')으로 되돌림 — 내용 유지');
      } else if (sl.type === 'kpi') {
        if (!sl.backup) sl.backup = slideSnapshot(sl);
        sl.type = 'cards'; sl.cols = 2;
        sl.cards = (sl.kpis || []).slice(0, 4).map(function (k, i) {
          return { tag: k.label || 'KPI', no: i + 1, title: String(k.value || '—') + (k.unit ? ' ' + k.unit : ''), body: k.note || '' };
        });
        if (sl.cards.length < 2) sl.cards = (sl.cards || []).concat([{ tag: 'MESSAGE', no: sl.cards.length + 1, title: '핵심 메시지', body: (sl.bullets || []).join(' ') }]);
        applied.push('KPI 요약 → 카드 그리드 레이아웃으로 전환 (수치·설명 유지)');
      } else {
        notes.push('이 슬라이드는 레이아웃 전환 대상이 아닙니다. ("2열로", "3열로", "차트로" 등을 입력해 보세요)');
      }
    }

    /* 되돌리기 안내: 저장해 둔 이전 모양은 '실행 취소'로 돌아간다 */
    /* 줄이기 / 간결 */
    if (/줄여|짧게|간결|핵심만|축약|다듬|요약해/.test(r)) {
      if (/제목/.test(r) && !m) {
        var st = shortenText(sl.title || '', 28);
        if (st !== sl.title) { sl.title = st; applied.push('제목을 28자 이내로 줄임'); } else notes.push('제목이 이미 짧습니다.');
      } else {
        var changes = shrinkSlide(sl);
        if (changes.length) applied = applied.concat(changes); else notes.push('이미 짧아서 더 줄일 내용이 없습니다.');
      }
    }

    /* 내용 보강 / 추가 */
    if (/추가|보강|늘려|더\s*넣|채워|풍부/.test(r) && !wantsChart) {
      if (sl.type === 'kpi' && sl.bullets && sl.bullets.length < 4) {
        var ks = keyStatements(research || {}, spec, 4);
        var addB = ks.filter(function (x) { return sl.bullets.join(' ').indexOf(x.slice(0, 12)) < 0; })[0];
        if (addB) { sl.bullets.push(cut(addB, 92)); applied.push('핵심 메시지 1개 추가 — 연구 자료에서 확인된 문장'); }
        if (applied.length === 0) notes.push('추가할 확인된 문장이 없습니다.');
      } else if (sl.type === 'cards' && sl.cards && sl.cards.length < 4) {
        var secs = (research && research.sections) || [];
        var used = sl.cards.map(function (c) { return (c.title || '') + (c.body || ''); }).join(' ');
        var pick = secs.slice().filter(function (x) { return used.indexOf(trim(x.heading || '').slice(0, 4)) < 0; })[0];
        if (pick) {
          sl.cards.push({ tag: cut(pick.heading || '추가', 14), no: sl.cards.length + 1, title: cut(pick.heading || '추가 포인트', 20), body: cut(trim(pick.lead), 140), foot: '출처: ' + (pick.provider || '위키백과') });
          sl.cols = sl.cards.length === 4 ? 2 : (sl.cards.length === 3 ? 3 : 2);
          applied.push('카드 1장 추가 — "' + cut(pick.heading || '', 16) + '" (' + (pick.provider || '위키백과') + ')');
        } else {
          var st2 = keyStatements(research || {}, spec, 3).filter(function (x) { return used.indexOf(x.slice(0, 12)) < 0; });
          if (st2.length) {
            sl.cards.push({ tag: 'FACT', no: sl.cards.length + 1, title: '확인된 사실', body: cut(st2[0], 140), foot: '공개 자료' });
            sl.cols = sl.cards.length === 4 ? 2 : (sl.cards.length === 3 ? 3 : 2);
            applied.push('카드 1장 추가 — 공개 자료에서 확인된 사실');
          } else notes.push('추가할 자료를 찾지 못했습니다.');
        }
      } else if (sl.type === 'chart' && sl.insights && sl.insights.length < 3) {
        var cf = chartFacts(sl.chart || { cats: [] }).filter(function (x) { return sl.insights.indexOf(x) < 0; })[0];
        if (cf) { sl.insights.push(cf); applied.push('인사이트 1개 추가 — 차트 값으로 계산'); }
        else notes.push('차트에서 더 뽑을 내용이 없습니다.');
      } else if (sl.type === 'table' && sl.insights && sl.insights.length < 3) {
        var tc = chartFromSlide({ table: sl.table, title: sl.title }, {}, spec, 'col');
        var tf = tc && sl.table && tc.cats.length === sl.table.rows.length ? chartFacts(tc).filter(function (x) { return sl.insights.indexOf(x) < 0; })[0] : '';
        if (tf) { sl.insights.push(cut(tc.series[0].name + ': ' + tf, 92)); applied.push('해석 1개 추가 — 표 값으로 계산'); }
        else notes.push('표에서 더 뽑을 내용이 없습니다.');
      } else if (sl.type === 'timeline' && sl.timeline && sl.timeline.length < 4) {
        sl.timeline.push({ when: 'STEP ' + pad2(sl.timeline.length + 1), title: '확장·재점검', body: '결과를 반영해 다음 사이클의 목표와 우선순위를 조정한다.' });
        applied.push('타임라인 단계 1개 추가');
      } else {
        notes.push('이 슬라이드에 추가할 수 있는 항목이 없습니다.');
      }
    }

    if (!applied.length && !notes.length) {
      /* 알아듣지 못한 요청으로 내용을 마음대로 바꾸지 않는다 */
      notes.push('요청을 이해하지 못해 바꾸지 않았습니다. "핵심만 남기고 줄여줘", "막대 차트로", "표로 바꿔줘", "제목을 \'새 제목\'으로 바꿔줘"처럼 적어 주세요.');
    }
    sl.revisions = sl.revisions || [];
    sl.revisions.push({ at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }), request: full, applied: applied, notes: notes });
    return { ok: applied.length > 0, applied: applied, note: notes.join(' '), slide: sl };
  }

  /* ============================================ 1장만 재생성 */
  function regenerateSlide(deck, index, research, spec) {
    var sl = deck.slides[index];
    if (!sl) return { ok: false, note: '슬라이드를 찾을 수 없습니다.' };
    spec = spec || deck.spec || {};
    research = research || {};
    var before = JSON.stringify(slideSnapshot(sl));
    sl.regen = (sl.regen || 0) + 1;
    var k = sl.regen;
    var old = sl.title;
    var note = '';
    if (sl.type === 'cover') {
      var subs = [
        spec.audience.label + '을 위한 ' + spec.purpose.label + ' — 공개 자료와 출처 기반 핵심 정리',
        spec.title + ' — 결론과 실행 항목을 한눈에 정리한 ' + spec.slideCount + '장 보고서',
        (spec.year || today().y) + '년 기준 ' + spec.topic + ' 점검 — 확인된 수치와 다음 액션'
      ];
      sl.subtitle = cut(subs[(k - 1) % subs.length], 84);
      note = '표지 부제를 다른 각도로 교체했습니다.';
    } else if (sl.type === 'closing') {
      var names = (sl.actions || []).map(function (a) { return cut(a.title, 10); }).slice(0, 3).join(', ');
      var titles = ['다음 회의까지 끝낼 ' + (sl.actions || []).length + '가지 — ' + names, '오늘 결정할 ' + (sl.actions || []).length + '가지 — ' + names];
      sl.title = cut(titles[(k - 1) % titles.length], 46);
      note = '마무리 메시지를 다른 표현으로 교체했습니다.';
    } else if (sl.type === 'kpi') {
      var wk = metricKpisFromWeb(research, spec);
      var ak = mkKpiGeneral(spec, research);
      if (ak && ak.kpis && ak.kpis.length && k % 2 === 1) { sl.kpis = ak.kpis.slice(0, 4); sl.bullets = ak.bullets.slice(0, 3); note = '자료에서 KPI를 다시 계산해 넣었습니다.'; }
      else if (wk.length >= 3) { sl.kpis = wk.slice(0, 4); note = 'KPI를 공개 자료 기준으로 다시 선별했습니다.'; }
      else note = '다시 계산할 수치가 부족해 기존 KPI를 유지했습니다.';
    } else if (sl.type === 'chart') {
      var alt = k % 2 === 1
        ? (dataChartFor(research, spec, sl.chart && sl.chart.type === 'line' ? 'margin' : 'trend') || dataChartFor(research, spec, 'margin') || dataChartFor(research, spec, ''))
        : dataChartFor(research, spec, '');
      var ch2 = alt || chartFromSlide(sl, research, spec, 'col');
      if (ch2) {
        sl.chart = ch2;
        sl.source = ch2.unitNote || sl.source;
        sl.callout = ch2.callout || undefined;
        note = '다른 지표 조합(' + (TYPE_LABEL[ch2.type] || '차트') + ' · 항목 ' + ch2.cats.length + '개)으로 다시 구성했습니다.';
      } else note = '대체할 차트 데이터를 찾지 못해 유지했습니다.';
    } else if (sl.type === 'table') {
      var an = compareAnalysis(research);
      var altT = null;
      if (an && k % 2 === 0) altT = mkCompareTable(spec, research, an);
      else if (research.attachments && research.attachments.tables.length >= 2) altT = null;
      if (altT) { Object.assign(sl, altT); note = '비교표를 다른 지표 기준으로 다시 구성했습니다.'; }
      else note = '표 데이터를 다시 계산할 대체 자료가 없어 유지했습니다. 표를 직접 편집할 수 있습니다.';
    } else if (sl.type === 'cards') {
      var alts = mkFillerSlides(spec, research).filter(function (x) { return x.type === 'cards' && !deck.slides.some(function (o) { return sameContent(x, o); }); });
      if (alts.length) {
        var pick = alts[(k - 1) % alts.length];
        sl.cards = pick.cards; sl.cols = pick.cols; sl.eyebrow = pick.eyebrow; sl.title = pick.title;
        note = '대안 구성 "' + pick.title + '"(으)로 카드를 다시 채웠습니다.';
      } else note = '대체 카드 구성을 찾지 못해 유지했습니다.';
    } else if (sl.type === 'timeline') {
      var tl = mkTimeline(spec, research);
      var variants = {
        campaign: [
          { when: '1주 차', title: '학습·보완', body: '반응이 낮은 채널을 멈추고 메시지를 수정한다.' },
          { when: '2주 차', title: '전환 최적화', body: '혜택·업셀링을 조정해 판매량을 끌어올린다.' },
          { when: '3주 차', title: '재방문 캠페인', body: '첫 구매 고객에게 재구매 혜택을 발송한다.' },
          { when: '4주 차', title: '확대 여부 결정', body: 'KPI 기준으로 시즌 연장·종료를 결정한다.' }
        ]
      };
      var altTl = variants[spec.purpose.id];
      if (altTl && k % 2 === 1) { sl.timeline = altTl; note = '주차별 실행안을 다른 관점으로 교체했습니다.'; }
      else { sl.timeline = tl.timeline; note = '기본 일정표로 다시 채웠습니다.'; }
    }
    var changed = JSON.stringify(slideSnapshot(sl)) !== before;
    if (!changed) note = '바꿔 넣을 다른 자료가 없어 그대로 두었습니다.';
    sl.revisions = sl.revisions || [];
    sl.revisions.push({ at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }), request: '이 슬라이드만 재생성', applied: changed ? [note] : [], notes: changed ? [] : [note] });
    return { ok: changed, note: note, slide: sl, oldTitle: old };
  }

  /** 사용자가 직접 채우는 새 슬라이드 */
  function blankSlide(kind) {
    if (kind === 'table') return { type: 'table', eyebrow: 'TABLE', title: '제목을 입력하세요', table: { headers: ['항목', '내용', '비고'], rows: [['항목 1', '내용', '-'], ['항목 2', '내용', '-'], ['항목 3', '내용', '-']], weights: [1, 2, 1] }, insights: [] };
    if (kind === 'timeline') return { type: 'timeline', eyebrow: 'PLAN', title: '제목을 입력하세요', timeline: ['1단계', '2단계', '3단계'].map(function (w) { return { when: w, title: '할 일', body: '내용을 입력하세요.' }; }) };
    return { type: 'cards', cols: 3, eyebrow: 'CONTENT', title: '제목을 입력하세요', cards: [1, 2, 3].map(function (n) { return { tag: '항목 ' + n, title: '소제목 ' + n, body: '내용을 입력하세요.' }; }) };
  }

  SDS.agents = {
    blankSlide: blankSlide,
    AGENTS: AGENTS,
    formats: FORMATS,
    formatInfo: formatInfo,
    detectFormat: detectFormat,
    fillFormatPrompt: fillFormatPrompt,
    hasTopicPlaceholder: hasTopicPlaceholder,
    formatRequirements: FORMAT_REQ,
    parseSpec: parseSpec,
    run: run,
    verify: qaAgent,
    reviseSlide: reviseSlide,
    regenerateSlide: regenerateSlide,
    setPath: setPath,
    analyzeAttachments: analyzeAttachments,
    helpers: { numFromValue: numFromValue, splitQty: splitQty, amountToJo: amountToJo, fmt: fmt, ratioTxt: ratioTxt, metricKpisFromWeb: metricKpisFromWeb, compareAnalysis: compareAnalysis, alignPair: alignPair, parseCellNum: parseCellNum, asksTable: asksTable, duplicatePairs: duplicatePairs,
      presentBullet: presentBullet, condenseText: condenseText, copyAudit: copyAudit, polishDeck: polishDeck, sourceLabel: sourceLabel, keyStatements: keyStatements, sentenceScore: sentenceScore, isTriviaSentence: isTriviaSentence, bestSentenceFromSection: bestSentenceFromSection, polishTitle: polishTitle }
  };
})(window);
