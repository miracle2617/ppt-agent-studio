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
    /* 첫 문장(핵심 요청)만 사용 — 뒤 문장은 조건/지시 */
    var first = t.split(/\n|(?<=[.!?])\s/)[0].replace(/[.。!?]\s*$/, '');
    t = first;
    t = t.replace(/^\s*(?:첨부(?:한|된|해\s*준)?|올린|아래의|이)\s+/, '');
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
      t = t.replace(/^(?:20\d\d\s*년?도?\s*)?(?:에\s*대한|관한|대한)\s*/,'');
      t = t.replace(/^\s*[\"'“”‘’「」『』]+|[\"'“”‘’「」『』]+\s*$/g, '');
      t = trim(t);
      if (t === before) break;
    }
    /* 비교 표현 끝의 '비교' 제거(별도 필드로 보관) */
    t = t.replace(/\s*(?:비교\s*분석|비교|차이\s*점?|차이)\s*$/,'').trim();
    return t || trim(raw).slice(0, 40);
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
    if (compare.length >= 2 || /비교|차이|경쟁/.test(t)) return { id: 'compare', label: '비교 분석 보고' };
    if (/성과|캠페인|마케팅|프로모션|출시|런칭|판촉/.test(t)) return { id: 'campaign', label: '캠페인·성과 보고' };
    if (/투자|ir\b|실적|재무|기업\s*가치|밸류|배당/.test(t.toLowerCase())) return { id: 'invest', label: '투자·실적 보고' };
    if (/시장|산업|동향|트렌드|추세|전망|현황/.test(t)) return { id: 'market', label: '시장·산업 동향 보고' };
    if (/전략|제안|기획|사업\s*계획|로드맵/.test(t)) return { id: 'strategy', label: '전략·제안 보고' };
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

  function parseSpec(prompt) {
    var raw = trim(prompt);
    var topic = cleanTopic(raw);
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
    var generic = /^(신메뉴|출시|캠페인|성과|보고|보고서|전략|방안|개선|분석|동향|트렌드|전망|현황|시장|산업|리뷰|요약|정리|비교|및|그리고|주요|기업|업계|경쟁|최신|뉴스)$/;
    var words = trim(t).split(/\s+/).filter(function (w) {
      return w.length >= 2 && !/^(19|20)\d\d\s*년?$/.test(w) && !/^\d+$/.test(w) && !generic.test(w.replace(/[.,!?]$/, ''));
    });
    if (words.length) return words[0].replace(/[.,!?]$/, '');
    var fallback = trim(t).replace(/^(19|20)\d\d\s*년?\s*/, '').split(/\s+/)[0];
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
    var wantsResearch = /(시장|산업|동향|전망|트렌드|비교|경쟁|기업|브랜드|조사|검색|최신|뉴스)/.test(spec.raw);
    var doWeb = opts.useWeb !== false && ATC.websearch && (!(hasNumericAtt || hasDocAtt) || wantsResearch);

    /* ---- 웹검색 ---- */
    var web = null;
    var entityTitles = [];
    if (doWeb) {
      var searchTitle = searchSafeTitle(spec.topic);
      var entity = targets.length >= 2 ? '' : entityTitle(spec.topic, spec.purpose);
      log('웹검색 채널: 위키백과(한/영) · Wikidata · OpenAlex · Crossref · Hacker News · World Bank WDI' +
        (opts.apiKey ? ' · OpenAI web_search_preview(BYOK)' : '') + ' · 로컬 뉴스 서버(있으면)');
      log('검색어: "' + searchTitle + '"' + (entity && entity !== searchTitle ? ' + 개체 검색 "' + entity + '"' : ''));
      var onProg = function (ev) {
        if (ev.stage === 'queries' && ev.queries && ev.queries.length) {
          log('질의 확정: ' + ev.queries.map(function (q) { return q.q; }).join(' / '));
        }
      };
      try {
        var searchJobs = [ATC.websearch.collect(spec.raw, { title: searchTitle }, { key: opts.apiKey, onProgress: onProg })];
        if (entity && entity !== searchTitle) searchJobs.push(ATC.websearch.collect(entity, { title: entity }, {}));
        var res = await Promise.all(searchJobs.map(function (p) { return p.catch(function (e) { return null; }); }));
        var entityRes = res[1] || null;
        web = mergeWeb(res[0], entityRes);
        if (entityRes && web) {
          entityTitles = uniqBy((entityRes.items || []).filter(function (it) { return /위키백과|Wikidata/.test(it.provider || ''); }).map(function (it) { return it.title; }), function (x) { return x; }).slice(0, 8);
          web = filterWebRelevant(web, entity, entityTitles);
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
    var figures = ((web && web.figures) || []).slice();
    var sources = sourcesOf(web, att);
    var gaps = [];
    var numericFigures = figures.filter(function (f) { return numFromValue(f.value) !== null; });
    if (opts.useWeb !== false && web && web.attempted && !numericFigures.length && !att.stats.length && !hasDocAtt) {
      gaps.push('검색 결과에서 확인된 수치 0건 — 수치를 지어내지 않고 정성 근거와 프레임으로 작성');
    }
    if (spec.purpose.id === 'campaign' && !hasNumericAtt && !/(캠페인|신메뉴).{0,12}(성과|매출|판매|전환)/.test(figures.map(function (f) { return f.label; }).join(' '))) {
      gaps.push('캠페인 실측 성과 수치는 공개 검색에서 확인되지 않음 — 측정 KPI 체계로 대체하고 사내 데이터 항목을 명시');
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
        note: (c.provider || '웹') + (c.source ? ' · ' + cut(c.source, 18) : '') + (c.url ? ' · ' + c.url.replace(/^https?:\/\//, '').slice(0, 28) : '')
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
          note: (pt.provider || '위키백과') + (pt.source ? ' · ' + cut(pt.source, 18) : '')
        });
      });
    }
    return kpis;
  }

  function keyStatements(research, spec, max) {
    var out = [];
    function push(t) {
      t = trim(t);
      if (t.length < 12) return;
      t = cut(t, 96);
      if (out.some(function (o) { return o.slice(0, 14) === t.slice(0, 14); })) return;
      out.push(t);
    }
    /* 1) 대상 페이지 섹션 리드 */
    var topicHead = brandOf(spec);
    function ksScore(x) {
      var sc = (x.page && topicHead && x.page.indexOf(topicHead) >= 0 ? 2 : 0) + (x.hasNumber ? 1 : 0);
      if (/역사|연혁|초기|논란|비판|사건|사고|각주/.test(x.heading || '')) sc -= 3;
      if (spec.purpose && spec.purpose.id === 'campaign' && /코리아|매장|제품|멤버십|리워드|loyalty|마케팅|채널/i.test(x.heading || '')) sc += 2;
      return sc;
    }
    var secs = (research.sections || []).slice().sort(function (a, b) { return ksScore(b) - ksScore(a); });
    secs.forEach(function (x) { if (out.length < max) push(x.lead); });
    /* 2) 첨부 계산 bullet */
    (research.attachments && research.attachments.bullets || []).forEach(function (b) { if (out.length < max) push(b); });
    /* 3) 위키백과 항목 리드 */
    (research.items || []).forEach(function (it) {
      if (out.length >= max) return;
      if (/위키백과/.test(it.provider || '') && it.snippet) push(it.snippet);
    });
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
        title: '수익성 비교 — 영업이익률과 순이익률',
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
      title: cats.join('·') + ' 비교 (' + names[0] + ' vs ' + names[1] + ')',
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
      title: '월별 ' + tbl.catName + ' 합계는 ' + (chg >= 0 ? '+' : '') + fmt(chg, 1) + '% ' + (chg >= 0 ? '증가했다' : '감소했다'),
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
      title: '확인된 공개 지표 (' + best.unit + ')', callout: null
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
      title: '주요 점유율 비교 — ' + top.name + ' ' + fmt(top.value, 1) + '%가 가장 높다',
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

  /* ---------------------------------------------------- 개요·인사이트 문장 */
  function targetFacts(an, ti, research) {
    /* 비교 대상별 카드 본문: Wikidata 지표 + 위키백과 리드 */
    var t = an.targets[ti];
    var bits = [];
    var r = an.metricRow('설립'), hq = an.metricRow('본사'), emp = an.metricRow('직원 수');
    if (r && r.values[ti]) bits.push(r.values[ti] + ' 설립');
    if (hq && hq.values[ti]) bits.push(hq.values[ti] + ' 본사');
    if (emp && emp.values[ti]) bits.push('직원 ' + String(emp.values[ti]).replace(/\s*명$/, '') + '명');
    var head = bits.join(' · ');
    /* 위키백과 섹션/리드에서 대상 언급 문장 */
    var lead = '';
    (research.sections || []).some(function (x) {
      if ((x.page || '').indexOf(t) >= 0 && x.heading && !/역사|연혁/.test(x.heading) && trim(x.lead).length >= 20) { lead = trim(x.lead); return true; }
      return false;
    });
    if (!lead) {
      (research.items || []).some(function (it) {
        if ((it.title || '').indexOf(t) >= 0 && trim(it.snippet || '').length >= 24) { lead = trim(it.snippet); return true; }
        return false;
      });
    }
    /* 사업 설명에 가까운 섹션 우선 */
    (research.sections || []).some(function (x) {
      if ((x.page || '').indexOf(t) >= 0 && /사업|개요|제품|기술|스타벅스 코리아|Economic|Business|Overview/i.test(x.heading || '')) { lead = trim(x.lead); return true; }
      return false;
    });
    var tail = lead ? cut(lead.replace(/\s+/g, ' '), 88) : '';
    return { head: head, lead: tail };
  }

  function artifactDrivenCardSet(spec, research) {
    var an = compareAnalysis(research);
    var cards = [];
    if (an) {
      an.targets.slice(0, 2).forEach(function (t, ti) {
        var tf = targetFacts(an, ti, research);
        var rev = an.metricRow('매출'), op = an.metricRow('영업이익');
        var body = [tf.head];
        if (rev && op && rev.values[ti] && op.values[ti]) body.push((an.year ? an.year + '년 ' : '') + '매출 ' + rev.values[ti] + ' · 영업이익 ' + op.values[ti]);
        if (tf.lead) body.push(tf.lead);
        cards.push({
          tag: 'TARGET ' + pad2(ti + 1), title: t,
          body: cut(body.filter(Boolean).join('. ').replace(/\.\./g, '.'), 210),
          foot: '출처: Wikidata · 위키백과'
        });
      });
      return cards;
    }
    var secs = (research.sections || []);
    var topicHead = brandOf(spec);
    secs = secs.slice().sort(function (a, b) {
      var sa = (a.page && topicHead && a.page.indexOf(topicHead) >= 0 ? 2 : 0) + (/사업|제품|개요|현황|시장|경제|Economic|History|역사/.test(a.heading || '') ? 1 : 0);
      var sb = (b.page && topicHead && b.page.indexOf(topicHead) >= 0 ? 2 : 0) + (/사업|제품|개요|현황|시장|경제|Economic|History|역사/.test(b.heading || '') ? 1 : 0);
      return sb - sa;
    });
    secs.slice(0, 2).forEach(function (x, i) {
      cards.push({ tag: (x.page ? cut(x.page, 14) : '자료') + ' · ' + cut(x.heading || '', 14), title: cut(x.heading || ('자료 ' + (i + 1)), 22), body: cut(trim(x.lead), 170), foot: '출처: ' + (x.provider || '위키백과') });
    });
    if (cards.length < 2) {
      (research.items || []).slice(0, 2).forEach(function (it, i) {
        cards.push({ tag: it.provider || '자료', title: cut(it.title || ('자료 ' + (i + 1)), 22), body: cut(trim(it.snippet || ''), 170) || '원문에서 세부 내용을 확인할 수 있습니다.', foot: it.url || '' });
      });
    }
    return cards.slice(0, 2);
  }

  /* ---------------------------------------------------- 슬라이드 생성기 */
  function mkCover(spec, research) {
    var an = compareAnalysis(research);
    var sub = '';
    if (an) sub = an.targets.slice(0, 2).join(' vs ') + ' — 매출·영업이익·수익성·인력 핵심 지표 비교 (공개 자료·Wikidata 기준)';
    else if (research.attachments && research.attachments.tables.length) sub = (research.attachments.files[0] ? research.attachments.files[0].name + ' 자료 분석 — ' : '') + spec.audience.label + ' 보고용 핵심 수치와 실행안';
    else if (spec.purpose.id === 'campaign') sub = '공개 자료와 측정 체계로 점검하는 ' + spec.title + ' — KPI 4단계와 4주 점검 로드맵';
    else sub = spec.audience.label + '을 위한 ' + spec.purpose.label + (research.figures && research.figures.length ? ' — 공개 자료·출처 기반' : ((research.attachments && (research.attachments.docSections || []).length) ? ' — 첨부 문서 기반' : ' — 보고 뼈대(수치는 확인 후 채움)'));
    var yr = spec.year || today().y;
    return { type: 'cover', eyebrow: yr + ' ' + spec.purpose.label, title: spec.title, subtitle: cut(sub, 84) };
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
        var ratio = v0 && v1 ? (ti === 0 ? ratioTxt(v0.n, v1.n) : ratioTxt(v1.n, v0.n)) : '';
        kpis.push({
          label: cut(t + ' ' + mt, 26) + (yr ? ' (' + yr + ')' : ''),
          value: q.value, unit: q.unit,
          note: 'Wikidata' + (ratio ? ' · ' + an.targets[other] + ' 대비 ' + ratio : '')
        });
      });
    });
    if (kpis.length < 3) return null;
    var bullets = [];
    var revR = an.metricRow('매출'), opR = an.metricRow('영업이익'), netR = an.metricRow('순이익'), empR = an.metricRow('직원 수');
    function hiLo(pair) { return pair[0] >= pair[1] ? [0, 1] : [1, 0]; }
    function times(a, b) { var t = ratioTxt(a, b); return t && t !== '1배' ? t + ' ' : ''; }
    if (revR && an.rev[0] && an.rev[1]) {
      var rh = hiLo([an.rev[0].n, an.rev[1].n]);
      bullets.push('매출: ' + an.targets[0] + ' ' + revR.values[0] + ' vs ' + an.targets[1] + ' ' + revR.values[1] + ' — ' + ga(an.targets[rh[0]]) + ' ' + times(an.rev[rh[0]].n, an.rev[rh[1]].n) + '크다 (Wikidata)');
    } else if (revR) bullets.push('매출: ' + an.targets[0] + ' ' + revR.values[0] + ' vs ' + an.targets[1] + ' ' + revR.values[1] + ' — 통화·단위가 달라 배수는 계산하지 않았다');
    if (an.margins) {
      var mh = hiLo(an.margins.op);
      bullets.push('영업이익률: ' + an.targets[0] + ' ' + fmt(an.margins.op[0], 1) + '% vs ' + an.targets[1] + ' ' + fmt(an.margins.op[1], 1) + '% — ' + ga(an.targets[mh[0]]) + ' ' + times(an.margins.op[mh[0]], an.margins.op[mh[1]]) + '높다 (계산)');
    }
    if (netR && an.net[0] && an.net[1]) bullets.push('순이익: ' + netR.values[0] + ' vs ' + netR.values[1] + ' — 격차 ' + fmt(Math.abs(an.net[0].n - an.net[1].n), 2) + an.net[0].unit);
    else if (empR && an.emp[0] && an.emp[1]) { var eh = hiLo([an.emp[0].n, an.emp[1].n]); bullets.push('직원 수: ' + empR.values[0] + ' vs ' + empR.values[1] + ' — ' + ga(an.targets[eh[0]]) + ' ' + times(an.emp[eh[0]].n, an.emp[eh[1]].n) + '많다'); }
    if (bullets.length < 3) bullets.push('기준 연도는 ' + an.yearText + ', 출처는 Wikidata다');
    var head = '';
    if (an.rev[0] && an.rev[1] && an.margins) {
      var hr = hiLo([an.rev[0].n, an.rev[1].n]), hm = hiLo(an.margins.op);
      head = '매출은 ' + ga(an.targets[hr[0]]) + ' ' + times(an.rev[hr[0]].n, an.rev[hr[1]].n) + '크고, 영업이익률은 ' + ga(an.targets[hm[0]]) + ' ' + times(an.margins.op[hm[0]], an.margins.op[hm[1]]) + '높다';
    }
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: cut(head || (wa(an.targets[0]) + ' ' + an.targets[1] + '의 핵심 지표를 한 장으로 정리했다'), 46),
      kpis: kpis.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: '출처: Wikidata (' + an.yearText + ') · 비율·이익률은 공개 수치로 직접 계산'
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
        if (!sm.isRate) kpis.push({ label: cut(t.computedTotal ? sm.primaryName : sm.primaryName + ' 합계', 24), value: fmt(sm.sum, 0), unit: '', note: t.source + ' · ' + sm.catName + ' ' + sm.count + '개 합계' });
        kpis.push({ label: cut(sm.catName + '당 평균', 24), value: fmt(sm.avg, 1), unit: '', note: sm.primaryName + ' 기준 · ' + sm.count + '개 평균' });
        kpis.push({ label: cut(sm.primaryName + ' 최고', 24), value: smf(sm, sm.max), unit: '', note: sm.maxRow });
        if (kpis.length < 4) kpis.push({ label: cut(sm.primaryName + ' 최저', 24), value: fmt(sm.min, sm.isRate ? 1 : 0), unit: '', note: sm.minRow });
        sources.push('출처: 첨부 파일 ' + t.source);
      });
      att.tables.forEach(function (t) {
        if (t.trend && t.trend.values && t.trend.values.length >= 2) {
          var first = t.trend.values[0], last = t.trend.values[t.trend.values.length - 1];
          if (first > 0) bullets.push(t.trend.cats[0] + '→' + t.trend.cats[t.trend.cats.length - 1] + ' 합계가 ' + fmt(first, 0) + '→' + ro(fmt(last, 0)) + ' ' + (last >= first ? fmt((last / first - 1) * 100, 1) + '% 증가' : fmt((1 - last / first) * 100, 1) + '% 감소') + ' (첨부 계산)');
        }
      });
      (att.bullets || []).slice(0, 3).forEach(function (b) { bullets.push(b); });
    }
    if (kpis.length < 3) {
      var wk = metricKpisFromWeb(research, spec);
      if (wk.length >= 3) return mkKpiFromWeb(spec, research, wk);
    }
    if (kpis.length < 3) {
      /* 수치가 부족하면 KPI 서머리를 만들지 않는다 (지어내지 않음) */
      return null;
    }
    var tbK = bestTable(att); if (tbK && !tbK.summary) tbK = null;
    var kTitle = tbK ? (tbK.computedTotal
      ? tbK.catName + '별 ' + tbK.summary.primaryName + ' 1위는 ' + tbK.summary.maxRow + ', 최하위는 ' + tbK.summary.minRow + gapTxt(tbK.summary)
      : tbK.summary.primaryName + ' 1위는 ' + tbK.summary.maxRow + ' — 평균 ' + fmt(tbK.summary.avg, 1))
      : (spec.title + ' 핵심 수치를 한 장에 정리했다');
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: cut(kTitle, 46),
      kpis: kpis.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: sources.join(' · ')
    };
  }

  function gapTxt(sm) { var r = ratioTxt(sm.max, sm.min); return r ? ' — ' + r + ' 차이' : ''; }
  /** 숫자 자리수: 비율·점수는 소수 첫째 자리까지 */
  function smf(sm, v) { return fmt(v, sm.isRate ? 1 : 0); }

  function mkKpiFromWeb(spec, research, wk) {
    var bullets = keyStatements(research, spec, 3);
    if (research.gaps && research.gaps.length) bullets = bullets.slice(0, 2).concat([cut(research.gaps[0], 92)]);
    if (bullets.length < 3) bullets.push('수치는 공개 자료에서 확인된 값만 사용하고, 확인되지 않은 항목은 별도 표시했다');
    var brand = brandOf(spec);
    var t = '';
    if (spec.purpose.id === 'campaign') t = brand + '의 규모 지표 위에서 신메뉴 캠페인의 성과를 판단해야 한다';
    else t = brand + ' 핵심 지표 — 공개 자료에서 확인된 수치를 한 장에 정리했다';
    return {
      type: 'kpi', eyebrow: 'EXECUTIVE SUMMARY', title: cut(t, 46),
      kpis: wk.slice(0, 4), bullets: bullets.slice(0, 3), insightTitle: '핵심 메시지',
      source: '출처: ' + (research.sources || []).filter(function (x) { return /^https?:/.test(x.url); }).slice(0, 2).map(function (x) { return x.provider + ' · ' + x.title; }).join(' / ') || '위키백과 · Wikidata'
    };
  }

  function mkCards2Profiles(spec, research) {
    var cards = artifactDrivenCardSet(spec, research);
    if (!cards || cards.length < 2) return null;
    var an = compareAnalysis(research);
    var title = '';
    if (an) {
      var r0 = an.metricRow('매출');
      title = r0 && an.rev[0] && an.rev[1] ? (an.targets[0] + ' vs ' + an.targets[1] + ' — 규모와 수익 구조를 나란히 본다') : (wa(an.targets[0]) + ' ' + an.targets[1] + '의 사업 개요');
    } else {
      title = (cards[0].title || '자료') + '부터 확인한다 — ' + (cards[1].title || '') + '까지 두 가지 축';
    }
    return { type: 'cards', cols: 2, eyebrow: an ? 'COMPANY PROFILE' : 'CONTEXT', title: cut(title, 46), cards: cards };
  }

  function mkCompareTable(spec, research, an) {
    if (!an) return null;
    var rows = [];
    var seen = {};
    an.rows.forEach(function (r) {
      if (rows.length >= 6) return;
      var vals = r.values.slice(0, 2);
      if (['매출', '영업이익', '순이익', '직원 수', '설립', '본사', '자산 총액'].indexOf(r.metric) < 0) return;
      var winner = '—';
      var pr = alignPair(numFromValue(vals[0]), numFromValue(vals[1]));
      var v0 = pr && pr[0], v1 = pr && pr[1];
      if (v0 && v1 && r.metric !== '설립' && r.metric !== '본사' && v0.kind !== 'year' && v1.kind !== 'year' && v0.n !== v1.n) {
        winner = (v0.n > v1.n ? an.targets[0] : an.targets[1]) + paren(ratioTxt(Math.max(v0.n, v1.n), Math.min(v0.n, v1.n)));
      }
      rows.push([r.metric, vals[0] || '—', vals[1] || '—', winner]);
      seen[r.metric] = 1;
      /* 순이익 다음에 계산된 영업이익률 행 삽입 */
      if (r.metric === '순이익' && an.margins && !seen['영업이익률'] && rows.length < 6) {
        rows.push(['영업이익률 (계산)', fmt(an.margins.op[0], 1) + '%', fmt(an.margins.op[1], 1) + '%', (an.margins.op[0] > an.margins.op[1] ? an.targets[0] : an.targets[1]) + paren(ratioTxt(Math.max(an.margins.op[0], an.margins.op[1]), Math.min(an.margins.op[0], an.margins.op[1])))]);
        seen['영업이익률'] = 1;
      }
    });
    if (rows.length < 2) return null;
    var insights = [];
    if (an.rev[0] && an.rev[1]) {
      var rb = an.rev[0].n >= an.rev[1].n ? 0 : 1, rt = ratioTxt(an.rev[rb].n, an.rev[1 - rb].n), et = '';
      if (an.emp[0] && an.emp[1]) et = ratioTxt(Math.max(an.emp[0].n, an.emp[1].n), Math.min(an.emp[0].n, an.emp[1].n));
      insights.push('매출은 ' + ga(an.targets[rb]) + (rt ? ' ' + rt : '') + ' 크다' + (et ? ' · 직원 수는 ' + et + ' 차이' : ''));
    }
    if (an.margins) insights.push('영업이익률은 ' + ga(an.targets[an.margins.op[0] > an.margins.op[1] ? 0 : 1]) + ' ' + fmt(Math.max(an.margins.op[0], an.margins.op[1]), 1) + '%로 더 높다');
    var bigRev = an.rev[0] && an.rev[1] && an.rev[0].n >= an.rev[1].n ? an.targets[0] : an.targets[1];
    var bigM = an.margins && an.margins.op[0] >= an.margins.op[1] ? an.targets[0] : an.targets[1];
    var title = an.rev[0] && an.rev[1] && an.margins
      ? (bigRev === bigM ? neun(bigRev) + ' 규모와 수익성 모두 앞선다 — 핵심 지표 ' + rows.length + '개 비교' : neun(bigRev) + ' 규모, ' + neun(bigM) + ' 수익성에서 앞선다 — 핵심 지표 ' + rows.length + '개 비교')
      : (wa(an.targets[0]) + ' ' + an.targets[1] + ' 핵심 지표 ' + rows.length + '개 비교');
    return {
      type: 'table', eyebrow: 'COMPARISON TABLE', title: cut(title, 46),
      table: { headers: ['지표', an.targets[0], an.targets[1], '우위'], rows: rows, weights: [1.35, 1.0, 1.0, 1.25], note: '출처: Wikidata · 비율·이익률은 공개 수치로 직접 계산 (' + an.yearText + ')' },
      insights: insights, insightTitle: '해석',
      source: '출처: Wikidata (' + an.yearText + ') — ' + an.targets.slice(0, 2).join(', ')
    };
  }

  function mkChartSlide(spec, research, which) {
    var ch = dataChartFor(research, spec, which);
    if (!ch) return null;
    var an = compareAnalysis(research);
    var insights = [];
    var callout = ch.callout || null;
    var title = ch.title || '핵심 지표';
    if (an) {
      if (which === 'margin' && an.margins) {
        var hi = an.margins.op[0] >= an.margins.op[1] ? 0 : 1, lo = 1 - hi;
        var mr = ratioTxt(an.margins.op[hi], an.margins.op[lo]);
        insights.push(an.targets[hi] + ' 영업이익률 ' + fmt(an.margins.op[hi], 1) + '% — ' + an.targets[lo] + '(' + fmt(an.margins.op[lo], 1) + '%)' + (mr ? '의 ' + mr : '보다 높다') + ' (계산)');
        insights.push('매출 100당 영업이익: ' + an.targets[0] + ' ' + fmt(an.margins.op[0], 1) + ' vs ' + an.targets[1] + ' ' + fmt(an.margins.op[1], 1));
        if (an.margins.net) insights.push('순이익률은 ' + an.targets[hi] + ' ' + fmt(an.margins.net[hi], 1) + '% vs ' + an.targets[lo] + ' ' + fmt(an.margins.net[lo], 1) + '%');
        title = '수익성은 ' + ga(an.targets[hi]) + ' ' + (mr ? mr + ' ' : '') + '높다 — ' + (an.margins.net ? '영업이익률·순이익률' : '영업이익률') + ' 비교';
      } else if (an.rev[0] && an.rev[1]) {
        var b1 = an.rev[0].n >= an.rev[1].n ? 0 : 1, b2 = 1 - b1, revT = ratioTxt(an.rev[b1].n, an.rev[b2].n);
        insights.push('매출 격차 ' + fmt(Math.abs(an.rev[0].n - an.rev[1].n), 1) + an.rev[0].unit + ' — ' + an.targets[0] + ' ' + fmt(an.rev[0].n, 2) + an.rev[0].unit + ' vs ' + an.targets[1] + ' ' + fmt(an.rev[1].n, 2) + an.rev[1].unit);
        if (an.op[0] && an.op[1]) insights.push('영업이익은 ' + an.targets[0] + ' ' + fmt(an.op[0].n, 2) + ' vs ' + an.targets[1] + ' ' + fmt(an.op[1].n, 2) + an.op[0].unit);
        if (an.net[0] && an.net[1]) insights.push('순이익은 ' + an.targets[0] + ' ' + fmt(an.net[0].n, 2) + ' vs ' + an.targets[1] + ' ' + fmt(an.net[1].n, 2) + an.net[0].unit);
        if (revT) callout = { value: revT, label: an.targets[b1] + ' 매출 ÷ ' + an.targets[b2] + ' 매출 (' + an.yearText + ', Wikidata)' };
        title = '규모는 ' + ga(an.targets[b1]) + ' ' + (revT ? revT + ' ' : '') + '크다 — ' + (ch.cats || []).join('·') + ' 비교';
      }
    } else if (research.attachments && research.attachments.tables.length) {
      research.attachments.tables.forEach(function (t) {
        if (t.summary && t.primary !== undefined && ch.cats && ch.cats.length && insights.length < 3) {
          var sm = t.summary;
          insights.push(sm.catName + ' ' + sm.count + '개 중 최고는 ' + sm.maxRow + '(' + smf(sm, sm.max) + '), 최저는 ' + sm.minRow + '(' + smf(sm, sm.min) + ')');
          insights.push('평균 ' + fmt(sm.avg, 1) + (ratioTxt(sm.max, sm.min) ? ' · 최고-최저 격차 ' + ratioTxt(sm.max, sm.min) : ''));
          if (t.trend && t.trend.values.length >= 2) {
            var f0 = t.trend.values[0], f1 = t.trend.values[t.trend.values.length - 1];
            if (f0 > 0) insights.push(t.trend.cats[0] + '→' + t.trend.cats[t.trend.cats.length - 1] + ' 합계 ' + fmt(f0, 0) + '→' + fmt(f1, 0) + ' (' + (f1 >= f0 ? '+' : '') + fmt((f1 / f0 - 1) * 100, 1) + '%)');
          }
        }
      });
      if (insights.length < 2) insights.push('첨부 자료에서 직접 집계한 값만 사용했다 — 수치의 원본은 ' + research.attachments.files[0].name);
      title = which === 'trend' ? ch.title : (ch.title + (/상위/.test(ch.unitNote || '') ? ' — 상위 ' : ' — 전체 ') + (ch.cats ? ch.cats.length : 0) + '개 기준');
    } else if (spec.purpose.id === 'campaign' && /매장 수/.test((ch.series[0] || {}).name || '')) {
      var ser = ch.cats || [];
      insights.push((ser[0] || '첫 기록') + '→' + (ser[ser.length - 1] || '최근') + ' 매장 수 ' + fmt(ch.series[0].values[0], 0) + '→' + fmt(ch.series[0].values[ch.series[0].values.length - 1], 0) + ' — 고객 접점의 규모를 보여 준다');
      insights.push('공개 자료에서 확인된 연도별 매장 수만 사용했다 — 실측 캠페인 수치는 사내 데이터로 보완 필요');
      title = '최근 매장 수는 ' + fmt(ch.series[0].values[ch.series[0].values.length - 1], 0) + '개 — 캠페인이 닿을 수 있는 접점이다';
    } else {
      var st = keyStatements(research, spec, 3);
      insights = st.slice(0, 3);
      if (ch.cats && ch.cats.length >= 2 && ch.series && ch.series[0]) {
        var pairs = ch.cats.map(function (c, i) { return { c: c, v: ch.series[0].values[i] }; }).sort(function (a, b) { return (b.v || 0) - (a.v || 0); });
        insights = [pairs.map(function (p) { return p.c + ' ' + fmt(p.v, 1); }).join(' · ') + ' — 그래프에 담긴 수치'];
        if (pairs.length >= 2) insights.push('가장 높은 항목은 ' + pairs[0].c + '(' + fmt(pairs[0].v, 1) + '), 가장 낮은 항목은 ' + pairs[pairs.length - 1].c + '(' + fmt(pairs[pairs.length - 1].v, 1) + ')');
        insights.push('수치는 위키백과·공개 자료에서 점유율·비중으로 언급된 값만 사용했다');
        if (/점유율 비교/.test(title)) title = pairs[0].c + ' ' + fmt(pairs[0].v, 1) + '%로 가장 높다 — 주요 점유율 비교';
      }
      if (insights.length < 2) insights.push('공개 자료에서 확인된 수치만 그래프에 담았다');
    }
    return {
      type: 'chart', eyebrow: which === 'margin' ? 'PROFITABILITY' : (which === 'trend' ? 'TREND' : 'DATA'), title: cut(title, 48),
      chart: ch, insights: insights.slice(0, 3), insightTitle: which === 'margin' ? '수익성 인사이트' : '인사이트',
      callout: callout || undefined,
      source: ch.unitNote || ''
    };
  }

  function mkCardsFromSections(spec, research, offset, count) {
    var an = compareAnalysis(research);
    if (an) return null;
    var secs = (research.sections || []).slice();
    var topicHead = brandOf(spec);
    function hScore(x) {
      var sc = (x.page && topicHead && x.page.indexOf(topicHead) >= 0 ? 3 : 0) + (x.hasNumber ? 1 : 0);
      if (spec.purpose.id === 'campaign') {
        if (/코리아|loyalty|리워드|멤버십|매장|제품|프로모션|마케팅|채널|Economic/i.test(x.heading || '')) sc += 3;
        if (/역사|연혁|논란|비판|각주|국제\s*사업/.test(x.heading || '')) sc -= 2;
      }
      return sc;
    }
    secs.sort(function (a, b) { return hScore(b) - hScore(a); });
    var chosen = secs.slice(offset, offset + count);
    if (chosen.length < 2) return null;
    var cards = chosen.map(function (x, i) {
      return {
        tag: cut((x.page || '자료') + ' · ' + (x.heading || '섹션'), 20),
        title: cut(x.heading || ('자료 ' + (i + 1)), 22),
        body: cut(trim(x.lead), 165),
        foot: '출처: ' + (x.provider || '위키백과') + (x.url ? ' · ' + x.url.replace(/^https?:\/\//, '').slice(0, 30) : '')
      };
    });
    var t1 = cut(cards[0].title, 15), t2 = cut(cards[1].title || '', 12);
    var title = offset === 0
      ? (t1 + '·' + t2 + ' — 핵심 맥락을 정리했다')
      : ('추가 맥락 — ' + cut(cards[0].title, 16) + (cards[1] ? '·' + cut(cards[1].title, 12) + josa(cut(cards[1].title, 12), '을', '를') : '을') + ' 덧붙인다');
    return { type: 'cards', cols: cards.length >= 3 ? 3 : 2, eyebrow: 'EVIDENCE', title: cut(title, 46), cards: cards };
  }

  function mkCampaignFramework(spec, research) {
    var brand = brandOf(spec);
    var cards = [
      { tag: 'REACH', no: 1, title: '도달 (Reach)', body: '신메뉴를 한 번이라도 본 사람 수. 매장 POP·앱 푸시·SNS 노출을 합산하고 채널별 중복을 제거한다.' },
      { tag: 'ENGAGEMENT', no: 2, title: '참여 (Engagement)', body: '좋아요·댓글·저장·공유와 이벤트 참여율. 도달 대비 참여 수로 채널별 콘텐츠 효율을 비교한다.' },
      { tag: 'CONVERSION', no: 3, title: '전환 (Conversion)', body: '신메뉴 판매 수량과 신규 고객 비중. 멤버십 혜택·사이즈 업셀링의 기여를 분리해서 본다.' },
      { tag: 'RETENTION', no: 4, title: '재방문 (Retention)', body: '신메뉴 첫 구매 후 4주 내 재구매율. 캠페인의 지속 성과를 판단하는 마지막 지표다.' }
    ];
    return {
      type: 'cards', cols: 2, eyebrow: 'KPI FRAMEWORK',
      title: cut(brand + ' 신메뉴 캠페인 성과는 도달·참여·전환·재방문 4단계 KPI로 검증한다', 46),
      cards: cards
    };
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
      title = '측정 지표는 산출식과 데이터 출처를 먼저 고정한다';
      note = '요청하신 캠페인 실측 수치는 공개 검색에서 확인되지 않음 — 지어내지 않고 위 지표를 사내 데이터로 채울 것을 전제로 정리';
    } else if (spec.purpose.id === 'market') {
      headers = ['구분', '확인 내용', '수치', '출처'];
      rows = ((research.web && research.web.figures) || []).slice(0, 5).map(function (f) {
        var nv = numFromValue(f.value);
        return [cut(f.provider || '자료', 8), cut(f.label.replace(/\s*—.*$/, ''), 26), f.value, cut((f.url || '').replace(/^https?:\/\//, ''), 24)];
      });
      if (!rows.length) return null;
      title = brand + ' 관련 공개 지표 ' + rows.length + '건 — 출처와 함께 확인한다';
      note = '출처 URL은 슬라이드 아래 각주와 출처 목록에 정리';
    } else {
      headers = ['단계', '핵심 질문', '확인 방법', '산출물'];
      rows = [
        ['현황', '지금 어디에 있는가', '공개 지표·첨부 자료 집계', '기준선(Baseline) 수치'],
        ['원인', '왜 이 결과가 나왔는가', '지표 분해·비교 대상 대조', '원인 가설 3개'],
        ['선택', '무엇을 먼저 할 것인가', '효과·비용·기간 비교', '우선순위 1~3'],
        ['점검', '성과를 어떻게 확인하는가', 'KPI·점검 주기·담당 지정', '실행·점검 일정']
      ];
      title = '의사결정은 현황·원인·선택·점검 4단계로 정리한다';
      note = '요청 목적(' + spec.purpose.label + ')에 맞춘 보고 골격';
    }
    var insights = [];
    if (isCampaign) {
      insights = [
        '실측 캠페인 수치는 공개 검색에서 확인되지 않아 지어내지 않았다 — 사내 데이터로 위 KPI부터 채운다',
        '노출·도달보다 재구매율과 객단가가 캠페인 지속 성과를 가르는 지표다'
      ];
    } else if (research.gaps && research.gaps.length) {
      insights = [cut(research.gaps[0], 90)];
    } else {
      insights = (research.sections || []).some(function (x) { return x.fromDoc; }) ? [] : keyStatements(research, spec, 2);
    }
    return {
      type: 'table', eyebrow: isCampaign ? 'MEASUREMENT' : 'FRAME', title: cut(title, 46),
      table: { headers: headers, rows: rows, weights: [0.8, 1.4, 2.0, 1.5], note: note },
      insights: insights, insightTitle: '해석',
      source: isCampaign ? '공개 자료: 위키백과 · Wikidata / 실측 수치 미확인 항목은 사내 데이터 필요' : '출처: ' + ((research.sources || [])[0] && research.sources[0].provider) || '위키백과'
    };
  }

  function mkInsightCards(spec, research) {
    var an = compareAnalysis(research);
    if (an) {
      var cards = [];
      if (an.rev[0] && an.rev[1]) cards.push({ tag: 'SCALE', title: '규모 — ' + an.targets[an.rev[0].n >= an.rev[1].n ? 0 : 1] + ' 우위', body: '매출 ' + fmt(an.rev[0].n, 2) + an.rev[0].unit + ' vs ' + fmt(an.rev[1].n, 2) + an.rev[1].unit + '.' + (an.emp[0] && an.emp[1] ? ' 직원 수는 ' + an.metricRow('직원 수').values.slice(0, 2).map(function (v) { return String(v).replace(/\s*명$/, '') + '명'; }).join(' vs ') + '이다.' : ''), foot: 'Wikidata · ' + an.yearText });
      if (an.margins) {
        var hi = an.margins.op[0] >= an.margins.op[1] ? 0 : 1;
        cards.push({ tag: 'PROFITABILITY', title: '수익성 — ' + an.targets[hi] + ' 우위', body: '영업이익률 ' + fmt(an.margins.op[hi], 1) + '% vs ' + fmt(an.margins.op[1 - hi], 1) + '%. 같은 매출을 올렸을 때 ' + ga(an.targets[hi]) + ' 더 많은 이익을 남긴다.', foot: '계산: 영업이익 ÷ 매출' });
      }
      if (an.rev[0] && an.rev[1] && an.margins) cards.push({ tag: 'IMPLICATION', title: '시사점 — 무엇을 배울지 나눠서 본다', body: '규모는 ' + an.targets[an.rev[0] && an.rev[0].n >= an.rev[1].n ? 0 : 1] + ', 수익성은 ' + an.targets[an.margins && an.margins.op[0] >= an.margins.op[1] ? 0 : 1] + '의 방식을 참고한다. 지표 기준일을 맞춘 뒤 추가 지표로 검증한다.', foot: '지표 기준: ' + an.yearText });
      if (cards.length >= 2) {
        var t = an.margins && an.rev[0] && an.rev[1] ? ('규모의 ' + an.targets[an.rev[0].n >= an.rev[1].n ? 0 : 1] + ', 수익성의 ' + an.targets[an.margins.op[0] >= an.margins.op[1] ? 0 : 1] + ' — 시사점 3가지') : (an.targets[0] + ' vs ' + an.targets[1] + ' — 핵심 시사점');
        return { type: 'cards', cols: cards.length >= 3 ? 3 : 2, eyebrow: 'INSIGHT', title: cut(t, 46), cards: cards.slice(0, 3) };
      }
      return null;
    }
    if ((bestTable(research.attachments) || {}).summary) return mkAttachmentInsightCards(spec, research);
    /* 웹 섹션 기반 인사이트 카드 */
    var secs = (research.sections || []);
    var cards3 = [];
    if (spec.purpose.id === 'campaign') {
      var brand = brandOf(spec);
      cards3 = [
        { tag: 'TARGET', title: '타깃 도달', body: '신메뉴 인지가 목표 도달에 못 미쳤다면 채널 믹스와 빈도부터 점검한다. 매장 수·앱 활성 사용자가 도달의 상한이다.' },
        { tag: 'CONVERSION', title: '전환 설계', body: '시즌 한정·멤버십 별 적립·사이즈 업셀링의 전환 경로를 분리해 어느 장치가 판매를 만들었는지 확인한다.' },
        { tag: 'RETENTION', title: '재방문 유도', body: '첫 구매 이후 4주 내 재방문이 캠페인의 지속 성과를 결정한다. 재구매 고객에게 다음 신메뉴를 연결한다.' }
      ];
      return { type: 'cards', cols: 3, eyebrow: 'DRIVERS', title: cut('성과가 목표에 못 미쳤다면 도달·전환·재방문 세 곳에서 원인을 찾는다', 46), cards: cards3 };
    }
    secs.slice(0, 3).forEach(function (x, i) {
      cards3.push({ tag: cut(x.heading || ('포인트 ' + (i + 1)), 16), title: cut(x.heading || ('포인트 ' + (i + 1)), 20), body: cut(trim(x.lead), 150), foot: '출처: ' + (x.provider || '위키백과') });
    });
    var st = keyStatements(research, spec, 4);
    if (cards3.length < 2) {
      st.slice(0, 3).forEach(function (t, i) {
        cards3.push({ tag: 'FACT ' + pad2(i + 1), title: '확인된 사실 ' + (i + 1), body: cut(t, 140), foot: '공개 자료' });
      });
    }
    if (cards3.length < 2) return null;
    return { type: 'cards', cols: cards3.length >= 3 ? 3 : 2, eyebrow: 'INSIGHT', title: cut(spec.title + (cards3.some(function (c) { return /첨부/.test(c.foot); }) ? ' — 자료에서 확인한 핵심 포인트' : ' — 공개 자료에서 확인한 핵심 포인트'), 46), cards: cards3.slice(0, 3) };
  }

  function mkRisksCards(spec, research) {
    var cards = [];
    if (spec.purpose.id === 'campaign') {
      cards = [
        { tag: 'RISK 01', title: '품절·재고 불균형', body: '신메뉴 품절이 입소문 구간에 발생하면 도달이 전환으로 이어지지 않는다. 지점별 재고 기준과 대체 안내를 먼저 세운다.' },
        { tag: 'RISK 02', title: '채널 피로·메시지 중복', body: '앱 푸시·SNS·매장 POP가 같은 메시지를 반복하면 참여율이 떨어진다. 채널별 역할을 인지·전환·재방문으로 나눈다.' },
        { tag: 'RISK 03', title: '가격 저항과 기대 관리', body: '신메뉴 가격이 높으면 첫 구매가 멈춘다. 멤버십 혜택·사이즈 선택지로 첫 경험 장벽을 낮춘다.' }
      ];
    } else if (compareAnalysis(research)) {
      var an = compareAnalysis(research);
      cards = [
        { tag: 'CAVEAT 01', title: '기준 연도·환율 차이', body: '지표마다 기준 연도가 다르면 비교가 왜곡된다(이 자료의 기준: ' + an.yearText + '). 기준일을 명시하고 필요하면 주석을 단다.' },
        { tag: 'CAVEAT 02', title: '단일 출처 의존', body: 'Wikidata·위키백과 수치는 편집 시점에 따라 달라진다. 공시·IR 원문으로 교차 확인한다.' },
        { tag: 'CAVEAT 03', title: '지표로 보이지 않는 것', body: an.targets.join('·') + ' 비교는 규모·수익성에 한정된다. 기술 경쟁력·고객 충성도·조직 역량은 별도 정성 평가가 필요하다.' }
      ];
    } else if (research.attachments && research.attachments.tables.length) {
      cards = [
        { tag: 'RISK 01', title: '집계 기준 오류', body: '첨부 자료의 누락 행·단위 혼재를 먼저 점검한다. 합계와 원본을 대조해 기준을 고정한다.' },
        { tag: 'RISK 02', title: '표본 편중', body: '최고·최저 차이가 계속되는 것인지 일시적인 것인지 이전 기간 자료로 확인한다.' },
        { tag: 'RISK 03', title: '실행 없는 보고', body: '개선안마다 담당·기한·점검 지표를 붙여 다음 회의에서 검증한다.' }
      ];
    } else {
      cards = [
        { tag: 'RISK 01', title: '데이터 공백', body: '공개 자료에서 확인되지 않은 수치가 있다. 사내 데이터로 채워 검증한다.' },
        { tag: 'RISK 02', title: '출처 시점 차이', body: '자료마다 기준 연도가 다를 수 있다. 수치를 쓸 때 출처와 연도를 함께 확인한다.' },
        { tag: 'RISK 03', title: '일반론으로 흐르는 위험', body: '결론마다 할 일과 점검 지표를 붙여 발표 후 바로 일정에 옮긴다.' }
      ];
    }
    return { type: 'cards', cols: 3, eyebrow: 'RISK & CHECK', title: '실행 전에 확인할 리스크 3가지와 대응', cards: cards };
  }

  function mkTimeline(spec, research) {
    var items = [];
    if (spec.purpose.id === 'campaign') {
      items = [
        { when: 'D-7 · 준비', title: 'KPI 기준 확정', body: '도달·참여·전환·재방문의 목표치와 데이터 출처(POS·멤버십·SNS)를 담당자와 합의한다.' },
        { when: '1주 차 · 도달', title: '인지·도달 점검', body: '채널별 노출·도달을 집계해 메시지 반응이 높은 채널에 예산과 콘텐츠를 집중한다.' },
        { when: '2~4주 차 · 전환', title: '판매·재구매 점검', body: '신메뉴 판매량·객단가·재구매율을 주간으로 확인하고 업셀링·혜택을 조정한다.' },
        { when: '4주 차 · 리뷰', title: '확장·수정 결정', body: '4개 KPI를 기준선과 비교해 시즌 연장·메뉴 조정·채널 재배분을 결정한다.' }
      ];
    } else if (compareAnalysis(research)) {
      items = [
        { when: '1단계 · 1주', title: '지표 기준 통일', body: '비교할 지표의 기준 연도·단위(조 원, 명)를 고정하고 출처를 Wikidata·공시로 교차 확인한다.' },
        { when: '2단계 · 2주', title: '추가 지표 확보', body: '점유율·투자액·고객 지표 등 업종에 맞는 공개 지표를 보태 규모·수익성 외 경쟁력까지 본다.' },
        { when: '3단계 · 3~4주', title: '시나리오 비교', body: '각사의 강점에 맞춰 협력·투자·벤치마킹 관점의 시나리오와 조건을 정리한다.' },
        { when: '4단계 · 5주', title: '의사결정 연결', body: '비교 결과를 실행 과제(담당·기한)로 옮기고 추적 지표를 지정한다.' }
      ];
    } else if (research.attachments && research.attachments.tables.length) {
      items = [
        { when: '1단계', title: '기준선 고정', body: '첨부 자료의 합계·평균·최고·최저를 기준선으로 저장하고 이상치 행을 확인한다.' },
        { when: '2단계', title: '원인 확인', body: unitOf(research) + '별 차이가 난 원인을 담당자와 함께 확인한다.' },
        { when: '3단계', title: '개선안 실행', body: '원인별로 할 일을 정하고 담당과 기한을 붙인다.' },
        { when: '4단계', title: '같은 표로 재점검', body: '다음 기간 자료를 같은 방식으로 집계해 격차가 줄었는지 확인한다.' }
      ];
    } else {
      items = [
        { when: 'STEP 01', title: '현황 정리', body: '공개 자료와 첨부에서 확인된 수치·출처를 기준선으로 정리한다.' },
        { when: 'STEP 02', title: '원인 진단', body: '지표를 분해해 핵심 원인 가설을 세우고 비교 대상과 대조한다.' },
        { when: 'STEP 03', title: '실행 과제', body: '효과·비용·기간 기준으로 우선순위 1~3을 정해 담당·기한을 붙인다.' },
        { when: 'STEP 04', title: '점검·확장', body: '같은 지표로 일정 주기마다 점검하고 확장·수정 여부를 결정한다.' }
      ];
    }
    var hasAtt = !!(research.attachments && research.attachments.tables && research.attachments.tables.some(function (t) { return !!t.summary; }));
    var tlTitle = spec.purpose.id === 'campaign' ? '출시 후 4주, 이 순서로 성과를 점검한다'
      : (compareAnalysis(research) ? '비교를 의사결정까지 연결하는 4단계 로드맵'
        : (hasAtt ? '기준선 고정부터 재점검까지 4단계로 진행한다' : '다음 4단계로 실행·점검 일정을 정리한다'));
    return { type: 'timeline', eyebrow: 'ROADMAP', title: cut(tlTitle, 46), timeline: items };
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
      /* 분류 열은 꼭 넣고, 값 열을 앞에서부터 붙인다. 기간 표가 아니면 큰 값부터 보여 준다 */
      var colIdx = [tb.catCol].concat(tb.headers.map(function (_, i) { return i; }).filter(function (i) { return i !== tb.catCol; })).slice(0, 5);
      if (tb.primary >= 0 && colIdx.indexOf(tb.primary) < 0) colIdx[colIdx.length - 1] = tb.primary;
      headers = colIdx.map(function (i) { return tb.headers[i]; });
      var src = tb.rows.slice();
      if (tb.summary && !tb.timeRows && tb.primary >= 0) src.sort(function (a, b) { return (parseCellNum(b[tb.primary]) || 0) - (parseCellNum(a[tb.primary]) || 0); });
      rows = src.slice(0, 6).map(function (r) { return colIdx.map(function (i) { return r[i]; }); }).map(function (r) { return headers.map(function (_, i) { return cut(r[i] || '', 16); }); });
      weights = [1.3].concat(new Array(Math.max(0, headers.length - 1)).fill(1));
    }
    if (rows.length < 2) return null;
    var insights = [];
    if (tb.summary) {
      insights.push('전체 ' + tb.summary.count + '개 ' + tb.catName + ' ' + tb.summary.primaryName + (tb.summary.isRate ? '' : (/합계$/.test(tb.summary.primaryName) ? ' ' : ' 합계 ') + fmt(tb.summary.sum, 0) + ' ·') + ' 평균 ' + fmt(tb.summary.avg, 1));
      insights.push('최고 ' + tb.summary.maxRow + '(' + smf(tb.summary, tb.summary.max) + ')' + josa(tb.summary.maxRow, '과', '와') + ' 최저 ' + tb.summary.minRow + '(' + smf(tb.summary, tb.summary.min) + ')' + gapTxt(tb.summary));
    }
    return {
      type: 'table', eyebrow: 'DATA TABLE',
      title: cut(tb.source + ' — ' + (tb.summary && !tb.timeRows ? tb.summary.primaryName + ' 상위 ' + rows.length + '개 ' + tb.catName + josa(tb.catName, '을', '를') + ' 정리했다' : '앞 ' + rows.length + '행을 정리했다'), 46),
      table: { headers: headers, rows: rows, weights: weights, note: '첨부 파일 원본에서 ' + tb.rows.length + '행 중 ' + rows.length + '행 발췌 · 단위는 원본 기준' + (tb.computedTotal ? ' · ' + tb.computedTotal.name + '은 월별 값으로 계산' : '') },
      insights: insights, insightTitle: '해석',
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
      last = { tag: 'TREND', title: '추이 — ' + (chg === null ? fmt(tv[0], 0) + '→' + fmt(tv[tv.length - 1], 0) : (chg >= 0 ? '+' : '') + fmt(chg, 1) + '%'),
        body: c0 + '→' + c1 + ' 합계 ' + fmt(tv[0], 0) + '→' + fmt(tv[tv.length - 1], 0) + '. ' + (tv[tv.length - 1] >= tv[0] ? '늘어난 요인을 확인해 이어 간다.' : '줄어든 요인을 먼저 확인한다.'), foot: '첨부 집계' };
    } else {
      last = { tag: 'AVERAGE', title: '평균 — ' + fmt(sm.avg, 1), body: sm.count + '개 ' + tb.catName + ' 평균이다. 평균보다 낮은 ' + tb.catName + josa(tb.catName, '은', '는') + ' ' + belowAvg(tb) + '개다.', foot: tb.source };
    }
    return {
      type: 'cards', cols: 3, eyebrow: 'INSIGHT',
      title: cut((tb.timeRows ? '' : tb.catName + '별 ') + sm.primaryName + ' — 최고는 ' + sm.maxRow + ', 최저는 ' + sm.minRow + josa(sm.minRow, '이다', '다') + (r ? ' (격차 ' + r + ')' : ''), 46),
      cards: [
        { tag: 'TOP', title: '최고 — ' + sm.maxRow, body: sm.primaryName + ' ' + smf(sm, sm.max) + (ra ? '. 평균(' + fmt(sm.avg, 1) + ')의 ' + ra + '다' : '') + '. ' + (tb.timeRows ? '이때 무엇이 달랐는지 확인한다.' : '잘된 이유를 확인해 다른 ' + tb.catName + '에 적용한다.'), foot: tb.source },
        { tag: 'LOW', title: '최저 — ' + sm.minRow, body: sm.primaryName + ' ' + smf(sm, sm.min) + (r ? '. 최고와 ' + r + ' 차이다' : '') + '. 낮은 원인을 먼저 확인한다.', foot: tb.source },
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
      { tag: 'PLAN 01', title: '높았던 시기 원인 확인', body: sm.maxRow + '에 ' + sm.primaryName + josa(sm.primaryName, '이', '가') + ' 가장 높았던 이유를 정리해 다시 쓸 수 있는 방법을 고른다.', foot: '근거: 최고 ' + smf(sm, sm.max) },
      { tag: 'PLAN 02', title: '낮았던 시기 대비', body: sm.minRow + '에 낮아진 원인을 확인하고 같은 상황이 오기 전에 할 일을 정한다.', foot: '근거: 최저 ' + smf(sm, sm.min) },
      { tag: 'PLAN 03', title: '같은 표로 추이 관리', body: '다음 기간도 같은 표에 이어 적어 평균(' + fmt(sm.avg, 1) + ')과 비교한다.', foot: '첨부 데이터 기준' }
    ] : [
      { tag: 'PLAN 01', title: '상위 ' + cut(unit, 8) + ' 방식 확인', body: sm.maxRow + '의 방식 중 다른 ' + unit + '에도 쓸 수 있는 것을 목록으로 만든다.', foot: '근거: ' + sm.primaryName + ' 최고 ' + smf(sm, sm.max) },
      { tag: 'PLAN 02', title: '하위 ' + cut(unit, 8) + ' 집중 지원', body: sm.minRow + '의 원인을 확인하고 지원한다. 1차 목표는 평균(' + fmt(sm.avg, 1) + ')이다.', foot: '근거: 최저 ' + smf(sm, sm.min) },
      { tag: 'PLAN 03', title: '격차 점검', body: '같은 지표로 다시 집계해 최고·최저 격차가 줄었는지 확인한다.', foot: '첨부 데이터 기준' }
    ];
    var head = (spec.raw || '').match(/(상반기|하반기|[1-4]\s*분기|다음\s*(?:달|분기|해)|내년)\s*(?=개선|실행|계획|전략|목표)/);
    return { type: 'cards', cols: 3, eyebrow: 'ACTION PLAN', title: cut((head ? head[1] + ' ' : '') + (tb.timeRows ? '개선안 — 높고 낮았던 이유를 찾아 다음 기간에 반영한다' : '개선안 — 잘된 방식을 옮기고 낮은 곳부터 지원한다'), 46), cards: cards };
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
    var cards = [
      { tag: 'DATA', title: '데이터 — 무엇을 근거로 삼나', body: '웹검색 출처 ' + (research.sources || []).filter(function (x) { return /^https?:/.test(x.url); }).length + '개, 수치 ' + ((research.web && research.web.figures) || []).length + '건, 첨부 ' + (research.attachments.files.length) + '건을 썼다. 빠진 수치는 담당자에게 확인한다.' },
      { tag: 'MESSAGE', title: '메시지 — 결론이 한 문장으로 말되나', body: spec.title + ' — ' + (spec.purpose.label) + '. 제목만 읽어도 결론이 이어지는지 확인한다.' },
      { tag: 'NEXT', title: '다음 — 발표 후 무엇이 남나', body: '결정할 일은 마무리 슬라이드에 모았다. 담당과 기한을 회의에서 채운다.' }
    ];
    return { type: 'cards', cols: 3, eyebrow: 'CHECK', title: '보고 전에 이 세 가지를 점검한다', cards: cards };
  }

  function mkSourcesCards(spec, research) {
    var srcs = (research.sources || []).slice(0, 6);
    if (srcs.length < 2) return null;
    var cards = srcs.slice(0, 3).map(function (x, i) {
      return {
        tag: cut(x.provider || '자료', 14) + ' ' + pad2(i + 1),
        title: cut(x.title || '출처', 26),
        body: cut((x.url || '').replace(/^https?:\/\//, ''), 60) + (x.date ? ' · ' + x.date : ''),
        foot: ''
      };
    });
    return { type: 'cards', cols: 3, eyebrow: 'SOURCES', title: '근거 자료 — 출처 ' + srcs.length + '건을 기준으로 작성했다', cards: cards };
  }

  function mkClosing(spec, research) {
    var actions = [];
    if (spec.purpose.id === 'campaign') {
      actions = [
        { title: '데이터 확보', body: 'POS·멤버십·SNS 지표 담당자를 지정해 도달·참여·전환·재방문 실측값을 모은다.' },
        { title: 'KPI 기준 확정', body: '4개 KPI의 목표치와 기준선을 합의하고 측정 지표 표에 채워 넣는다.' },
        { title: '4주 리뷰 일정', body: '출시 4주 차 점검 회의와 리포트 양식을 지금 캘린더에 고정한다.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '오늘 결정할 3가지 — 데이터, KPI, 점검 주기', subtitle: '측정 체계를 먼저 고정하면 4주 뒤 성과 리뷰가 숫자로 끝난다.', actions: actions };
    }
    if (compareAnalysis(research)) {
      var an = compareAnalysis(research);
      actions = [
        { title: '지표 기준 통일', body: '기준 연도와 단위를 고정하고 직원 수·매출처럼 연도가 다른 지표에는 주석을 붙인다.' },
        { title: '추가 지표 확보', body: '점유율·투자액·고객 지표 등 업종에 맞는 공개 지표를 더해 규모·수익성 외 경쟁력까지 확인한다.' },
        { title: '의사결정 연결', body: '비교를 협력·투자·벤치마킹 중 어떤 판단에 쓸지 먼저 정하고 실행 과제를 붙인다.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '비교의 결론 — 누가 크냐보다 어디에 강한가로 판단한다', subtitle: wa(an.targets[0]) + ' ' + an.targets[1] + '의 규모·수익성·성장성을 나눠서 판단한다.', actions: actions };
    }
    if (research.attachments && research.attachments.tables.length) {
      var sm = bestTable(research.attachments).summary || null;
      actions = [
        { title: '기준선 고정', body: (sm ? (sm.isRate ? '' : '합계 ' + fmt(sm.sum, 0) + ', ') + '평균 ' + fmt(sm.avg, 1) + josa(fmt(sm.avg, 1), '을', '를') : '첨부 표의 값을') + ' 기준선으로 삼고 원본과 대조한다.' },
        { title: '개선안 실행', body: '먼저 시작할 개선안을 고르고 담당과 시작일을 정한다.' },
        { title: '점검 일정', body: '같은 표로 다시 집계할 날짜를 정하고 목표를 조정한다.' }
      ];
      return { type: 'closing', eyebrow: 'NEXT STEP', title: '오늘 결정할 3가지 — 기준선, 개선안, 점검 일정', subtitle: '첨부 자료의 실제 수치를 기준선으로 삼아 계속 추적한다.', actions: actions };
    }
    actions = [
      { title: '데이터 확보', body: '빠진 수치를 담당자에게 요청해 빈칸을 채운다.' },
      { title: '우선순위 확정', body: '실행 과제 1~3의 담당과 기한을 정해 다음 회의에서 확인한다.' },
      { title: '점검 지표 지정', body: '같은 지표로 일정 주기마다 점검하고 확장·수정 여부를 결정한다.' }
    ];
    return { type: 'closing', eyebrow: 'NEXT STEP', title: '오늘 결정할 3가지 — 데이터, 우선순위, 점검 지표', subtitle: spec.title + ' 보고를 실행 항목으로 마무리한다.', actions: actions };
  }

  /* ---------------------------------------------------- 줄·개수 보정 */
  function weaveMustInclude(slides, spec, research) {
    if (!spec.mustInclude || !spec.mustInclude.length) return;
    spec.mustInclude.forEach(function (item, k) {
      var phrase = item.keyword;
      var present = slides.some(function (sl) { return SD.slideText(sl).indexOf(phrase) >= 0; });
      if (present) return;
      /* 자료에 관련 문장이 있으면 그것을 쓰고, 없으면 '채워야 할 칸'임을 분명히 적는다 */
      var hit = sectionFor(phrase, research, true);
      var body = hit ? cut(trim(hit.lead), 120) : phraseBody(phrase, spec);
      item.placeholder = !hit;
      /* 카드 슬라이드에 카드 추가 */
      for (var i = 0; i < slides.length; i++) {
        var sl = slides[i];
        if (sl.type === 'cards' && sl.cards && sl.cards.length < 4) {
          sl.cards.push({ tag: '요청 항목', no: sl.cards.length + 1, title: phrase, body: body, foot: hit ? '출처: ' + (hit.provider || '자료') : '내용 입력 필요' });
          sl.cols = sl.cards.length >= 3 ? (sl.cards.length === 4 ? 2 : 3) : 2;
          return;
        }
      }
      for (var j = 0; j < slides.length; j++) {
        var s2 = slides[j];
        if (s2.type === 'kpi' && s2.bullets && s2.bullets.length < 4) {
          s2.bullets.push(cut(phrase + ' — ' + body, 92));
          return;
        }
        if (s2.type === 'chart' && s2.insights && s2.insights.length < 3) {
          s2.insights.push(cut(phrase + ' — ' + body, 72));
          return;
        }
        if (s2.type === 'table' && s2.insights && s2.insights.length < 3) {
          s2.insights.push(cut(phrase + ' — ' + body, 92));
          return;
        }
      }
      var cl = slides[slides.length - 1];
      if (cl && cl.type === 'closing' && cl.actions) {
        cl.actions.push({ title: phrase, body: body });
        cl.actions = cl.actions.slice(0, 4);
      }
    });
  }
  function phraseBody(phrase, spec) {
    var ask = '실제 내용과 담당자를 적는다.';
    if (/(일정|기간|개월|\d\s*주|분기|로드맵|타임라인)/.test(phrase)) ask = '시작일·마감일·담당자를 적는다.';
    else if (/(예산|비용|\d\s*(?:원|억|만))/.test(phrase)) ask = '항목별 금액과 우선순위를 적는다.';
    else if (/(채널|sns|인스타|네이버|유튜브)/i.test(phrase)) ask = '채널별 역할과 지표를 적는다.';
    return '제공된 자료에 이 내용이 없다. ' + ask;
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
    var itemText = cut(item, 26);
    /* 항목 이름과 바로 맞는 자료 문단이 있으면 그것을 먼저 쓴다 */
    var direct = sectionFor(item, research, true);
    if (direct && !an) {
      var sents = [direct.lead].concat(direct.bullets || []).join(' ').split(/(?<=[.!?。])\s+/).map(trim).filter(function (x) { return x.length >= 6; }).slice(0, 3);
      if (sents.length >= 2) {
        var ds = { type: 'cards', cols: sents.length, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: cut(itemText + ' — 자료에서 ' + sents.length + '가지를 확인했다', 46),
          cards: sents.map(function (x, i) { return { tag: '확인 ' + pad2(i + 1), title: cut(subjectOf(x, i), 20), metric: figureIn(x), body: cut(x, 160), foot: '출처: ' + (direct.provider || '자료') }; }) };
        if (fresh(ds)) return ds;
      }
    }
    var tl = isPlan ? mkTimeline(spec, research) : null;
    if (fresh(tl)) {
      tl.eyebrow = 'OUTLINE ' + pad2(idx + 1);
      tl.title = cut(itemText + ' — 실행 단계와 점검 기준으로 정리한다', 46);
      return tl;
    }
    if (isTable && an) {
      var tb = mkCompareTable(spec, research, an);
      if (fresh(tb)) { tb.eyebrow = 'OUTLINE ' + pad2(idx + 1); tb.title = cut(itemText + ' — 핵심 지표 ' + tb.table.rows.length + '개를 비교한다', 46); return tb; }
    }
    if (isChart) {
      var ch = mkChartSlide(spec, research, '');
      if (fresh(ch)) { ch.eyebrow = 'OUTLINE ' + pad2(idx + 1); ch.title = cut(itemText + ' — ' + ch.title, 46); return ch; }
    }
    var cards = artifactDrivenCardSet(spec, research);
    if (cards && cards.length >= 2) {
      var cs = { type: 'cards', cols: 2, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: cut(itemText + ' — 자료에서 확인된 내용으로 정리한다', 46), cards: cards };
      if (fresh(cs)) return cs;
    }
    var alt = mkFillerSlides(spec, research).filter(function (x) { return x.type === 'cards' && x.eyebrow === 'EVIDENCE' && fresh(x); })[0];
    if (alt) { alt.eyebrow = 'OUTLINE ' + pad2(idx + 1); alt.title = cut(itemText + ' — 자료에서 확인된 내용으로 정리한다', 46); return alt; }
    var sec = direct;
    return {
      type: 'cards', cols: 2, eyebrow: 'OUTLINE ' + pad2(idx + 1), title: cut(itemText + ' — 확인할 질문부터 정리한다', 46), needsInput: !sec,
      cards: [
        { tag: '관점', title: itemText, body: sec ? cut(trim(sec.lead), 160) : itemText + '에 대한 자료가 아직 없다. 현황 수치와 근거를 이 칸에 적는다.', foot: sec ? '출처: ' + (sec.provider || '위키백과') : '요청 목차' },
        { tag: '실행', title: '확인할 질문', body: itemText + '에서 확인할 수치·원인·담당을 한 줄씩 적는다.', foot: '요청 목차' }
      ]
    };
  }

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
    log('요구사항 분해 — ' + reqs.length + '개 항목 체크리스트 생성');
    reqs.forEach(function (r) { log('  · ' + r); });

    var N = spec.slideCount;
    var cover = mkCover(spec, research);
    var closing = mkClosing(spec, research);
    /* 장수를 따로 말하지 않았는데 목차가 더 많으면 목차에 맞춰 늘린다 */
    if (!spec.requestedCount && spec.outline.length + 2 > N) { N = Math.min(MAX_SLIDES, spec.outline.length + 2); spec.slideCount = N; }
    var contentCount = Math.max(1, N - 2);

    var pool = [];
    var an = compareAnalysis(research);
    var att = research.attachments;
    var hasAttNumeric = !!(att && att.tables.some(function (t) { return t.summary; }));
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
      ].filter(Boolean);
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
      ].filter(Boolean);
    } else if (spec.purpose.id === 'campaign') {
      pool = [
        mkKpiGeneral(spec, research),
        mkCampaignFramework(spec, research),
        mkMeasureTable(spec, research),
        mkChartSlide(spec, research, ''),
        mkCardsFromSections(spec, research, 0, 2),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ].filter(Boolean);
    } else if (spec.purpose.id === 'market') {
      pool = [
        mkKpiGeneral(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkChartSlide(spec, research, ''),
        mkMeasureTable(spec, research),
        mkInsightCards(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ].filter(Boolean);
    } else {
      pool = [
        mkKpiGeneral(spec, research),
        mkCardsFromSections(spec, research, 0, 2),
        mkChartSlide(spec, research, ''),
        mkInsightCards(spec, research),
        mkMeasureTable(spec, research),
        mkTimeline(spec, research),
        mkRisksCards(spec, research)
      ].filter(Boolean);
    }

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
      footer: cut(spec.title, 60),
      themeId: spec.themeId || 'burgundy',
      slides: slides,
      sources: research.sources,
      spec: spec,
      createdAt: Date.now()
    };

    log('슬라이드 개요 완성 — 표지 1 + 본문 ' + content.length + ' + 마무리 1 = ' + slides.length + '장');
    slides.forEach(function (sl, i) {
      if (sl.type === 'cover') log('  ' + pad2(i + 1) + ' [표지] ' + cut(sl.title, 40));
      else log('  ' + pad2(i + 1) + ' [' + layoutLabelOf(sl) + '] ' + cut(sl.title, 42));
    });
    log('문체 점검 — AI 상투어 ' + countCliché(slides).length + '건 · 결론형 Action Title ' + actionTitleCount(slides) + '/' + content.length + '장', 'ok');

    var ms = Date.now() - t0;
    emit('agent-done', { agent: 'writer', ms: ms, summary: slides.length + '장 구성 · 요구사항 ' + reqs.length + '개 확인 · 상투어 ' + countCliché(slides).length + '건' });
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
        while (sl.timeline.length < 3) sl.timeline.push({ when: 'STEP ' + pad2(sl.timeline.length + 1), title: '다음 단계', body: '점검 항목과 담당을 정리한다.' });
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
  var CLICHE = ['혁신적인 패러다임', '시너지 극대화', '주목할 만하다', '앞으로 나아가', '새로운 지평', '무한한 가능성', '핵심 역량을 강화', '지속 가능한 성장을 위해', '변화의 물결', '4차 산업혁명 시대', '글로벌 리더로 도약', '차별화된 가치를 제공', '고객 중심 경영', '전략적 시너지', 'AI 시대에 발맞춰', '획기적', '놀라운', '혁신을 넘어', '새로운 도약', '다양한 측면에서'];
  function countCliché(slides) {
    var all = (slides || []).map(SD.slideText).join(' ');
    var hits = [];
    CLICHE.forEach(function (c) { if (all.indexOf(c) >= 0) hits.push(c); });
    return hits;
  }
  function actionTitleCount(slides) {
    var n = 0;
    (slides || []).forEach(function (sl) {
      if (sl.type === 'cover' || sl.type === 'closing') return;
      var t = s(sl.title);
      if (/(다|한다|이다|해야|높다|낮다|크다|작다|앞선다|뒤처|줄인다|늘린다|검증한다|고정한다|판단한다|정리한다|\d)/.test(t) && !/(개요|현황|소개|배경|요약)$/.test(t.replace(/\s*[-—:].*$/, ''))) n += 1;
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
      add('form-' + w[1], '요청 형식 — ' + w[2], has ? 'pass' : 'missing', has ? w[2] + ' 슬라이드 있음' : '넣을 자료가 없어 만들지 못했다');
    });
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
      var empty = ok && m.placeholder && slides.some(function (x) { return (x.cards || x.actions || []).some(function (c) { return c.title === m.keyword && /제공된 자료에 이 내용이 없다/.test(c.body || ''); }) || (x.bullets || x.insights || []).some(function (b) { return /제공된 자료에 이 내용이 없다/.test(b) && b.indexOf(m.keyword) >= 0; }); });
      add('must' + i, '필수 포함 — "' + cut(m.keyword, 26) + '"', !ok ? 'missing' : (empty ? 'note' : 'pass'), empty ? '자료에 없어 칸만 마련했다 — 내용을 채워야 한다' : ok ? '본문에 "' + m.keyword + '" 반영' : '누락');
    });

    /* 5) 지정 목차 */
    (spec.outline || []).forEach(function (o, i) {
      var ok = titles.some(function (t) { return t.indexOf(cut(o, 26).replace(/…$/, '')) >= 0; });
      add('outline' + i, '지정 목차 ' + (i + 1) + ' — "' + cut(o, 26) + '"', ok ? 'pass' : 'missing', ok ? '해당 제목의 슬라이드로 구성' : '제목에 반영되지 않음');
    });

    /* 6) 목적·청중 */
    var contentSlides = slides.filter(function (x) { return x.type !== 'cover' && x.type !== 'closing'; });
    var act = actionTitleCount(slides);
    add('audience', '청중(' + spec.audience.label + ') 눈높이 — 결론형 Action Title ' + act + '/' + contentSlides.length + '장', act === contentSlides.length ? 'pass' : 'note',
      '제목을 ~다/~한다 결론형으로 작성');

    /* 7) 금지 표현 */
    var cl = countCliché(slides);
    add('cliche', 'AI 상투어·상투적 표현 ' + cl.length + '건', cl.length ? 'missing' : 'pass', cl.length ? cl.join(', ') : '금지 표현 목록 기준 0건');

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
      cliches: cl, geo: geo, units: units, actionTitles: act + '/' + contentSlides.length, themeName: th.name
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
    var spec = parseSpec(prompt);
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
    parseSpec: parseSpec,
    run: run,
    verify: qaAgent,
    reviseSlide: reviseSlide,
    regenerateSlide: regenerateSlide,
    setPath: setPath,
    analyzeAttachments: analyzeAttachments,
    helpers: { numFromValue: numFromValue, splitQty: splitQty, amountToJo: amountToJo, fmt: fmt, ratioTxt: ratioTxt, metricKpisFromWeb: metricKpisFromWeb, compareAnalysis: compareAnalysis, alignPair: alignPair, parseCellNum: parseCellNum, asksTable: asksTable, duplicatePairs: duplicatePairs }
  };
})(window);
