/* ==========================================================================
   문서 자동화 · websearch.js
   프롬프트로 공개 자료를 실제로 찾는다 — 지어내지 않고, 찾은 것만 쓴다.

   · 브라우저(API 키 없음): 위키백과(ko/en) · Wikidata · OpenAlex · Crossref ·
     Hacker News · World Bank · DuckDuckGo Instant Answer — CORS 를 허용하는 공개 API 만.
   · OpenAI 키가 있으면 Responses API 의 web_search_preview 도구를 먼저 쓴다.
   · python/app.py 로 열면 /api/search (구글 뉴스·위키백과·OpenAlex) 를 함께 쓴다.
   · 실패한 경로는 숨기지 않고 결과에 status 로 남긴다. 못 찾으면 빈 배열이다.
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;

  function s(v) { return String(v === null || v === undefined ? '' : v).trim(); }
  function cut(t, n) { return C.truncate(s(t), n); }
  function low(v) { return s(v).toLowerCase(); }
  function uniqBy(list, key) {
    var seen = {}, out = [];
    list.forEach(function (x) {
      var k = s(key(x));
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push(x);
    });
    return out;
  }

  /* ------------------------------------------------------- 비교 대상 나누기
     '삼성전자 vs SK하이닉스', 'A와 B 비교', 'A·B 비교' 처럼 두 개 이상을 세운 요청은
     대상별로 따로 찾아 같은 지표로 짝지어 비교표를 만든다. */
  var TARGET_STOP = /^(비교|분석|보고서|자료|조사|동향|전망|현황|시장|산업|기업|주요|최신|뉴스|통계|ppt|워드|엑셀|문서|정리|작성|점수|직원|부서|매출|결과|기준|개요|조치|분포|추이|차트|목차|구성)$/i;
  /* 대상이 아니라 문서 구성·지표를 가리키는 말은 비교 대상으로 보지 않는다 */
  var TARGET_GENERIC = /(분포|비교|차트|결과|기준|개요|조치|현황|분석|목차|구성|추이|통계|지표|점수|직원별|부서별|월별|일별|연도별|비중|평균|합계|상위|하위)/;

  function cleanTarget(x) {
    var v = s(x).replace(/[\"'“”‘’「」『』\[\]()]/g, '').trim();
    v = v.replace(/\s*(?:vs\.?|VS|대비|대)$/i, '').trim();
    v = v.replace(/\s*(?:와|과|랑|이랑|및)$/, '').trim();
    v = v.replace(/\s*(?:를|을|의|에|에서|으로|로|은|는|이|가)$/, '').trim();
    v = v.replace(/^(?:20\d\d\s*년?도?\s*)/, '').trim();
    return v;
  }

  function splitTargets(prompt, plan) {
    var t = s(prompt);
    if (!t) return [];
    var groups = [];
    function push(list) {
      var cleaned = list.map(cleanTarget).filter(function (x) {
        return x.length >= 2 && x.length <= 20 && !TARGET_STOP.test(x) && !TARGET_GENERIC.test(x) && !/[.!?。]$/.test(x);
      });
      if (cleaned.length >= 2) groups.push(cleaned);
    }
    var m;
    if ((m = t.match(/([가-힣A-Za-z0-9][^\s,·\/]{1,19})\s*(?:vs\.?|VS)\s*([가-힣A-Za-z0-9][^\s,·\/]{1,19})/))) {
      push([m[1], m[2]]);
    }
    if (!groups.length && (m = t.match(/([가-힣A-Za-z0-9][^\s,·\/]{1,19})\s*(?:와|과|랑|이랑|및)\s*([가-힣A-Za-z0-9][^\s,·\/]{1,19})\s*(?:를|을)?\s*(?:비교|차이|대비|경쟁(?!사)|분석)/))) {
      push([m[1], m[2]]);
    }
    if (!groups.length && (m = t.match(/([가-힣A-Za-z0-9][^\s,·\/]{1,19})\s*[·,]\s*([가-힣A-Za-z0-9][^\s,·\/]{1,19})\s*(?:를|을)?\s*(?:비교|차이|대비|경쟁(?!사))/))) {
      push([m[1], m[2]]);
    }
    if (!groups.length && /비교/.test(t)) {
      var title = s(plan && plan.title);
      var parts = title.split(/\s*(?:vs\.?|VS|와|과|·|,|및)\s*/).map(cleanTarget).filter(function (x) { return x.length >= 2 && !TARGET_STOP.test(x) && !TARGET_GENERIC.test(x); });
      if (parts.length >= 2) groups.push(parts.slice(0, 4));
    }
    return groups.length ? groups[0].slice(0, 4) : [];
  }

  /* --------------------------------------------- 대상별 수집 · 비교표 만들기
     '삼성전자 vs SK하이닉스'처럼 두 대상을 세운 요청은 각각 따로 찾고,
     같은 지표(매출·영업이익·점유율…)로 짝지어 비교표를 만든다. 찾은 값만 쓴다. */
  var METRICS = [
    { id: 'revenue', label: '매출', re: /(매출|revenue|sales)/i },
    { id: 'op', label: '영업이익', re: /(영업이익|operating\s*(profit|income))/i },
    { id: 'net', label: '순이익', re: /(순이익|당기순이익|net\s*(income|profit))/i },
    { id: 'share', label: '점유율', re: /(점유율|market\s*share|share\s*of)/i },
    { id: 'cap', label: '시가총액', re: /(시가총액|market\s*cap)/i },
    { id: 'growth', label: '성장률', re: /(성장률|growth\s*rate|growth)/i },
    { id: 'employees', label: '직원 수', re: /(직원|임직원|종업원|employees|workforce)/i },
    { id: 'founded', label: '설립', re: /(설립|창립|founded|established)/i },
    { id: 'hq', label: '본사', re: /(본사|headquarter)/i },
    { id: 'rd', label: '연구개발', re: /(연구개발|R&D|research\s*and\s*development)/i },
    { id: 'export', label: '수출', re: /(수출|export)/i },
    { id: 'assets', label: '자산 총액', re: /(자산\s*총액|total\s*assets)/i },
    { id: 'price', label: '가격·단가', re: /(가격|단가|price)/i }
  ];

  async function runTarget(name, plan) {
    var out = { name: name, items: [], figures: [], sections: [] };
    /* 1) Wikidata 구조화 값 — 두 대상을 같은 지표로 비교할 수 있는 근거 (매출·영업이익·직원 수·설립·본사) */
    try {
      var wd = await wikidataMetrics(name);
      if (wd) {
        out.items.push({ provider: 'Wikidata', title: wd.title || name, url: wd.url, snippet: wd.description || 'Wikidata 항목', date: '' });
        out.figures = out.figures.concat(wd.figures);
      }
    } catch (err) { /* 구조화 값이 없으면 본문에서 찾는다 */ }

    /* 2) 위키백과 본문 — 소제목별 문장과 수치 */
    var titles = await wikiSearch('ko', name, 2).catch(function () { return []; });
    var title = titles.filter(function (t) { return s(t).indexOf(name) >= 0; })[0] || titles[0] || name;
    var page = await wikiPage('ko', title).catch(function () { return null; });
    var kw = [name].concat('매출 영업이익 점유율 직원 설립 본사 수출 성장률'.split(' '));
    if (page) {
      out.items.push({
        provider: '위키백과',
        title: page.title,
        url: page.url,
        snippet: cut(sentencesOf(page.text).slice(0, 3).join(' '), 240),
        date: ''
      });
      out.figures = out.figures.concat(figuresFrom(page.text, { title: page.title, url: page.url, provider: '위키백과' }, 8, kw));
      wikiSections(page.text, [name]).slice(0, 3).forEach(function (sec) {
        var sents = sentencesOf(sec.text).filter(function (x) { return x.length >= 24 && x.length <= 150; });
        var pick = bestSentence(sents.filter(function (x) { return VALUE_RE.test(x); })) || bestSentence(sents);
        if (!pick) return;
        out.sections.push({ heading: cut(sec.heading, 28), lead: cut(pick, 180), bullets: sents.slice().sort(function (a, b) { return sentenceRank(b) - sentenceRank(a); }).filter(function (x) { return x !== pick; }).slice(0, 3).map(function (x) { return cut(x, 140); }), page: page.title, url: page.url, provider: '위키백과', target: name });
        out.figures = out.figures.concat(figuresFrom(sec.text, { title: page.title, url: page.url, provider: '위키백과' }, 3, kw));
      });
    }
    /* 3) 영어 표기가 있으면 영어 위키백과 첫머리도 본다 (수치가 더 잘 나온다) */
    try {
      var en = await resolveEnglish(name);
      if (en) {
        var enTitles = await wikiSearch('en', en, 1);
        if (enTitles.length) {
          var ep = await wikiPage('en', enTitles[0]);
          if (ep) {
            out.items.push({ provider: '위키백과(EN)', title: ep.title, url: ep.url, snippet: cut(sentencesOf(ep.text).slice(0, 3).join(' '), 240), date: '' });
            out.figures = out.figures.concat(figuresFrom(ep.text, { title: ep.title, url: ep.url, provider: '위키백과(EN)' }, 8, kw.concat(en.split(/\s+/))));
          }
        }
      }
    } catch (err) { /* 영어판은 덤 */ }
    out.figures = uniqBy(out.figures, function (f) { return s(f.metric) + '::' + s(f.label); });
    return out;
  }

  /* ------------------------------------------- Wikidata 구조화 값(비교용) */
  var WD_PROPS = [
    { prop: 'P2139', metric: 'revenue', label: '매출' },
    { prop: 'P3362', metric: 'op', label: '영업이익' },
    { prop: 'P2295', metric: 'net', label: '순이익' },
    { prop: 'P2226', metric: 'cap', label: '시가총액' },
    { prop: 'P1128', metric: 'employees', label: '직원 수' },
    { prop: 'P571', metric: 'founded', label: '설립' },
    { prop: 'P159', metric: 'hq', label: '본사' },
    { prop: 'P2403', metric: 'assets', label: '자산 총액' }
  ];

  function shortCurrency(label) {
    var t = s(label);
    if (/원/.test(t)) return '원';
    if (/달러|dollar/i.test(t)) return '달러';
    if (/엔|yen/i.test(t)) return '엔';
    if (/유로|euro/i.test(t)) return '유로';
    if (/위안|yuan/i.test(t)) return '위안';
    return t;
  }
  function fmtAmount(amountStr, unitLabel) {
    var n = Number(amountStr);
    if (!isFinite(n)) return '';
    var u = shortCurrency(unitLabel);
    var money = /원|달러|엔|유로|위안|파운드|dollar|won|yen|euro|currency/i.test(s(unitLabel));
    if (!money) return C.fmtNum(n, 0) + (u ? ' ' + u : '');
    var a = Math.abs(n);
    if (a >= 1e12) return (n / 1e12).toFixed(2).replace(/\.?0+$/, '') + '조 ' + u;
    if (a >= 1e8) return (n / 1e8).toFixed(0) + '억 ' + u;
    return C.fmtNum(n, 0) + ' ' + u;
  }

  async function wikidataMetrics(name) {
    var found = await fetchJson('https://www.wikidata.org/w/api.php?action=wbsearchentities' +
      '&search=' + encodeURIComponent(name) + '&language=ko&uselang=ko&limit=4&format=json&origin=*', null, 6000);
    var hits = (found.search || []).filter(function (h) {
      return /(기업|회사|제조|전자|반도체|은행|그룹|company|corporation|manufacturer|business|enterprise|semiconductor)/i.test(s(h.description));
    });
    var hit = hits[0] || (found.search || [])[0];
    if (!hit || !hit.id) return null;
    var d = await fetchJson('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=' + hit.id +
      '&props=claims|labels|descriptions&languages=ko|en&format=json&origin=*', null, 8000);
    var ent = d.entities && d.entities[hit.id];
    if (!ent) return null;
    var claims = ent.claims || {};
    /* 값이 엔티티인 속성(본사·통화)의 이름표를 한 번에 받아 온다 */
    var needIds = {};
    WD_PROPS.forEach(function (p) {
      (claims[p.prop] || []).slice(0, 2).forEach(function (c) {
        var v = c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
        if (v && v['entity-type'] === 'item' && v.id) needIds[v.id] = 1;
        if (v && v.unit) {
          var m = String(v.unit).match(/entity\/(Q\d+)$/);
          if (m) needIds[m[1]] = 1;
        }
      });
    });
    var labels = {};
    var ids = Object.keys(needIds).slice(0, 20);
    if (ids.length) {
      try {
        var ld = await fetchJson('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=' + ids.join('|') +
          '&props=labels&languages=ko|en&format=json&origin=*', null, 7000);
        Object.keys(ld.entities || {}).forEach(function (id) {
          var e = ld.entities[id];
          labels[id] = (e.labels && (e.labels.ko || e.labels.en) || {}).value || '';
        });
      } catch (err) { /* 이름표 없이 숫자만 */ }
    }
    function best(prop) {
      var list = (claims[prop] || []).filter(function (c) {
        return c.mainsnak && c.mainsnak.snaktype === 'value' && (!c.rank || c.rank !== 'deprecated');
      });
      if (!list.length) return null;
      list.sort(function (a, b) {
        var qa = (a.qualifiers && a.qualifiers.P585 && a.qualifiers.P585[0].datavalue.value.time) || '';
        var qb = (b.qualifiers && b.qualifiers.P585 && b.qualifiers.P585[0].datavalue.value.time) || '';
        if (qa !== qb) return String(qb).localeCompare(String(qa));
        return (b.rank === 'preferred' ? 1 : 0) - (a.rank === 'preferred' ? 1 : 0);
      });
      return list[0];
    }
    var title = (ent.labels && (ent.labels.ko || ent.labels.en) || {}).value || hit.label || name;
    var description = (ent.descriptions && (ent.descriptions.ko || ent.descriptions.en) || {}).value || '';
    var figures = [];
    WD_PROPS.forEach(function (p) {
      var c = best(p.prop);
      if (!c) return;
      var v = c.mainsnak.datavalue.value;
      var year = '';
      if (c.qualifiers && c.qualifiers.P585 && c.qualifiers.P585[0]) {
        year = String(c.qualifiers.P585[0].datavalue.value.time || '').slice(1, 5);
      }
      var text = '';
      if (/^P571$/.test(p.prop)) text = String(v.time || '').slice(1, 5) + '년';
      else if (v['entity-type'] === 'item') text = labels[v.id] || '';
      else if (v.amount !== undefined) text = fmtAmount(v.amount, labels[String(v.unit || '').replace(/^.*entity\//, '')] || '');
      if (!text) return;
      figures.push({
        metric: p.metric,
        label: p.label + (year ? ' (' + year + ')' : '') + ' — ' + text,
        value: text,
        provider: 'Wikidata',
        source: title,
        url: 'https://www.wikidata.org/wiki/' + hit.id,
        year: year
      });
    });
    return { title: title, description: description, url: 'https://www.wikidata.org/wiki/' + hit.id, figures: figures };
  }

  function buildCompare(collected, names) {
    var byName = {};
    (collected || []).forEach(function (t) { if (t && t.name) byName[t.name] = t; });
    var rows = [];
    METRICS.forEach(function (m) {
      var cells = names.map(function (n) {
        var t = byName[n] || { figures: [] };
        var hit = (t.figures || []).filter(function (fv) {
          return fv.metric === m.id || (!fv.metric && m.re.test(s(fv.label)));
        })[0];
        if (!hit) return null;
        return { value: s(hit.value) || '—', from: cut(hit.label, 90), url: s(hit.url), provider: s(hit.provider) };
      });
      var have = cells.filter(Boolean).length;
      if (have < 2) return;
      var src = cells.filter(Boolean).map(function (c) { return c.provider + (c.url ? ' · ' + cut(c.url.replace(/^https?:\/\//, ''), 26) : ''); });
      rows.push({ metric: m.label, values: cells.map(function (c) { return c ? c.value : '—'; }), from: cells.map(function (c) { return c ? c.from : ''; }), sources: uniqBy(src, function (x) { return x; }) });
    });
    if (!rows.length) return null;
    return { targets: names.slice(), rows: rows };
  }

  /* ------------------------------------------------------- 검색이 필요한 요청 */
  var RESEARCH_RE = /(동향|트렌드|추세|시장|산업|업계|전망|현황|통계|조사|분석|비교|경쟁|정책|규제|사례|최신|뉴스|기사|리서치|규모|점유율|기업|브랜드|기술|생태계|규제|수출|수입|물가|금리|환율|투자)/;
  var EXPLICIT_RE = /(알아봐|찾아봐|검색해|조사해|최신\s*정보|자료\s*좀|근거)/;
  /* 엑셀 함수·수식·피벗만 요청한 경우는 자료 조사가 아니다 — 검색하지 않는다 */
  var FUNC_ONLY_RE = /(SUMIFS|COUNTIFS|AVERAGEIFS|VLOOKUP|HLOOKUP|XLOOKUP|INDEX|MATCH|PMT|IPMT|PPMT|NPV|IRR|NPER|DATEDIF|EDATE|EOMONTH|NETWORKDAYS|STDEV|PERCENTILE|MEDIAN|RANK\.EQ|IFS|SWITCH|TEXTJOIN|데이터|함수|수식|피벗|스프레드시트)/i;
  var MARKET_RE = /(동향|시장|산업|업계|전망|뉴스|기사|조사|트렌드|경쟁|점유율|규제|정책|규모|투자\s*동향)/;

  function needsSearch(prompt) {
    var t = s(prompt);
    if (!t) return false;
    if (FUNC_ONLY_RE.test(t) && !MARKET_RE.test(t)) return false;
    return RESEARCH_RE.test(t) || EXPLICIT_RE.test(t);
  }

  /* 검색어 만들기 — 제목에서 명령 꼬리를 떼고, 요청에 맞는 말을 붙인다 */
  var QUERY_STOP = /^(?:그|이|저|우리|국내|글로벌|세계|국제|한국|미국|중국|일본|정부|정부의|기업|업계|시장|산업|동향|전망|현황|분석|조사|브리핑|소개|개요|요약|정리|보고|보고서|발표|발표자료|자료|제안|제안서|기획|기획서|전략|방안|계획|실행|사례|최신|최근|주요|핵심|신규|새로운|차세대|미래|트렌드|추세|비교|및|그리고|대한|관한|위한|통한|있는|없는|하는|되는|출시|캠페인|성과|정책|기술|제품|아이템|리서치|데이터|통계|규모|실적|이슈|대책|지원|vs|VS)$/;
  function bareWord(w) {
    return s(w).replace(/[.,!?()\[\]"'“”‘’「」『』]/g, '').replace(/(?:의|은|는|이|가|을|를|에|에서|으로|로|와|과|까지|부터|도)$/, '');
  }
  function coreSubject(topic) {
    var words = s(topic).replace(/(?:19|20)\d\d\s*년?/g, ' ').split(/\s+/).map(bareWord).filter(function (x) {
      return x && x.length >= 2 && !/^\d+$/.test(x) && !QUERY_STOP.test(x);
    });
    return words.slice(0, 4).join(' ');
  }
  function joinQ(a, b) {
    var words = (s(a) + ' ' + s(b)).split(/\s+/).filter(Boolean), out = [];
    words.forEach(function (w) { var bw = bareWord(w); if (!bw) return; if (out.some(function (o) { return o.toLowerCase() === bw.toLowerCase(); })) return; out.push(w); });
    return out.join(' ');
  }
  function buildQueries(prompt, plan) {
    var raw = s(prompt);
    var title = s(plan && plan.title).replace(/^[\s"'“”‘’「」『』]+|[\s"'“”‘’「」『』]+$/g, '');
    if (!title) title = raw.replace(/(만들어\s*줘|만들어\s*주세요|작성해\s*줘|작성해\s*주세요|정리해\s*줘|정리해\s*주세요|뽑아\s*줘|생성해\s*줘|부탁\s*드립니다|해\s*주세요|해줘|줘|주세요)/g, '').split(/[,·\n]/)[0];
    var yearM = raw.match(/(20\d\d)\s*년/);
    var year = yearM ? yearM[1] : '';
    var purpose = plan && plan.purpose && plan.purpose.id ? plan.purpose.id : '';
    var compare = (plan && plan.compare) || [];
    var keywords = (plan && plan.keywords) || [];
    var core = coreSubject(title);
    if (!core || core.length < 2) core = coreSubject(raw) || bareWord(title).slice(0, 30) || title;
    var list = [];
    function add(q) {
      q = s(q).replace(/\s{2,}/g, ' ').trim();
      if (q.length < 2 || list.indexOf(q) >= 0) return;
      if (list.length < 6) list.push(q);
    }
    add(core);
    if (year) add(joinQ(core, year));
    if (compare.length >= 2) {
      add(compare[0] + ' ' + compare[1] + ' 비교');
      compare.slice(0, 2).forEach(function (t) { add(t + ' 실적 매출 영업이익'); add(t + ' 최신 뉴스'); });
    } else if (purpose === 'campaign') {
      add(joinQ(core, '캠페인 성과')); add(joinQ(core, '출시 반응')); add(joinQ(core, '매출 실적'));
    } else if (purpose === 'market') {
      add(joinQ(core, '시장 규모 점유율')); add(joinQ(core, '산업 동향 전망')); add(joinQ(core, '최신 뉴스'));
    } else if (purpose === 'policy') {
      add(joinQ(core, '규제')); add(joinQ(core, '법안')); add(joinQ(core, '정책 시행'));
    } else if (purpose === 'tech') {
      add(joinQ(core, '기술')); add(joinQ(core, '제품 출시')); add(joinQ(core, '시장 전망'));
    } else if (purpose === 'strategy' || purpose === 'invest' || purpose === 'review') {
      add(joinQ(core, '시장 현황')); add(joinQ(core, '전략 과제')); add(joinQ(core, '사례'));
    } else if (/동향|트렌드|추세|전망|현황/.test(raw)) add(joinQ(core, '동향'));
    else if (/기업|브랜드|업체/.test(raw)) add(joinQ(core, '주요 기업'));
    else if (/시장|규모|점유율/.test(raw)) add(joinQ(core, '시장 규모'));
    else if (/정책|규제/.test(raw)) add(joinQ(core, '정책'));
    keywords.slice(0, 3).forEach(function (k) { var kw = bareWord(k); if (kw && kw.length >= 2 && kw.toLowerCase() !== core.toLowerCase() && core.toLowerCase().indexOf(kw.toLowerCase()) < 0) add(joinQ(core, kw)); });
    return { queries: list.slice(0, 5), topic: core, year: year };
  }

  /* ------------------------------------------------------------ 숫자·수치 뽑기 */
  var UNIT_RE = /(%|％|퍼센트|조|억|만|천|달러|원|엔|위안|유로|명|개|건|대|톤|배|포인트|위\b)/;
  var VALUE_RE = /([0-9][0-9,.]*)\s*(%|％|퍼센트|조|억|만|천|달러|원|엔|위안|유로|명|개|건|대|톤|배|포인트)/;

  function sentencesOf(text) {
    return s(text)
      .replace(/\r/g, '')
      .replace(/\n{2,}/g, '\n')
      .split(/(?<=[.!?。])\s+|\n+/)
      .map(function (x) { return s(x); });
  }

  /* 발표용 문장 선별 — 현재·규모·성과 키워드와 최근 연도가 있는 문장을 앞에 둔다 */
  var SENT_POS = /(매출|영업이익|순이익|영업이익률|매장|점포|지점|점유율|시장|고객|회원|멤버십|리워드|판매|운영|성장|돌파|확대|투자|수출|직원|제품|출시|서비스|브랜드|캠페인|정책|규제|법안|기술|개발)/;
  var SENT_TRIVIA = /(의원|고용부|노동조합|파업|strike|union|소송|재판|의혹|논란|비판|사건|사고|인수하|인수하여|획득했|발매|명칭으로|자랑하고|동업자|철수|당분간|각주|참고\s*문헌|외부\s*링크|오리지널|파이크\s*플레이스|호점|주소는|원자|분자|직경|주괴|취업규칙|급여규칙|라이선스|상어|여론\s*조사|설문\s*조사|전기도금|화학적\s*방법)/i;
  function sentenceRank(x) {
    var t = s(x), sc = 0;
    if (!t) return -99;
    if (SENT_POS.test(t)) sc += 3;
    if (/(19\d\d|20[01]\d)\s*년/.test(t)) sc -= 2;
    if (/(현재|최근|202[3-9]년|돌파|확대|성장)/.test(t)) sc += 2;
    if (SENT_TRIVIA.test(t)) sc -= 5;
    if (t.length > 140) sc -= 1;
    return sc;
  }
  function bestSentence(list) {
    var arr = (list || []).slice().sort(function (a, b) { return sentenceRank(b) - sentenceRank(a); });
    return arr[0] || '';
  }

  var FIG_HINT = /(점유율|규모|매출|성장|생산|수출|수입|투자|판매|비중|증가|감소|달러|억|조|전망|비율|상승|하락|market|revenue|share|growth|billion|million)/i;
  var WEAK_WORD = /^(시장|기업|산업|동향|전망|현황|규모|자료|보고서|분석|조사)$/;

  function figuresFrom(text, src, cap, keywords) {
    var out = [];
    var words = (keywords || []).filter(function (w) { return s(w).length >= 2; });
    sentencesOf(text).forEach(function (sent) {
      if (sent.length < 14 || sent.length > 200) return;
      if (SENT_TRIVIA.test(sent)) return;
      if (!VALUE_RE.test(sent)) return;
      var nums = sent.match(/[0-9][0-9,.]*/g) || [];
      /* 한 자리 숫자만 있는 문장은 수치로 보지 않는다 (연도·순번) */
      var meaningful = nums.filter(function (x) { return x.replace(/[.,]/g, '').length >= 2; });
      if (!meaningful.length) return;
      /* '시장(市長)'처럼 흔한 말만 걸린 문장은 빼고, 주제어가 걸린 문장을 고른다 */
      var score = 0;
      words.forEach(function (w) {
        if (sent.indexOf(w) < 0) return;
        score += WEAK_WORD.test(w) ? 1 : 3;
      });
      if (FIG_HINT.test(sent)) score += 1;
      if (score < 2) return;
      var m = sent.match(VALUE_RE);
      out.push({
        label: cut(sent, 118),
        value: m ? (m[1] + m[2]) : meaningful[0],
        source: src.title || '',
        url: src.url || '',
        provider: src.provider || '',
        score: score
      });
    });
    out = uniqBy(out, function (f) { return f.label; });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, cap || 4);
  }

  /* ------------------------------------------------------------------ HTTP */
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* 한 경로가 늦어도 문서 만들기를 붙잡지 않도록 상한을 둔다 */
  function withTimeout(promise, ms, label) {
    return Promise.race([promise, new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error((label || '요청') + ' 시간 초과 ' + Math.round(ms / 1000) + '초')); }, ms);
    })]);
  }

  function fetchJson(url, signal, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
    var onAbort = function () { ctrl.abort(); };
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onAbort);
    }
    return fetch(url, { signal: ctrl.signal, credentials: 'omit', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        return data;
      }, function (err) {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        throw err;
      });
  }

  function fetchText(url, signal, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 9000);
    var onAbort = function () { ctrl.abort(); };
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onAbort);
    }
    return fetch(url, { signal: ctrl.signal, credentials: 'omit' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (t) {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        return t;
      }, function (err) {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        throw err;
      });
  }

  /* ------------------------------------------------------------ 위키백과 */
  function wikiSearch(lang, q, limit) {
    var url = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search' +
      '&srsearch=' + encodeURIComponent(q) + '&srlimit=' + (limit || 3) +
      '&srnamespace=0&format=json&origin=*';
    return fetchJson(url, null, 7000).then(function (d) {
      return ((d.query && d.query.search) || []).map(function (x) { return x.title; });
    });
  }

  /** 본문을 소제목 단위로 나눈다 — 요약 한 줄이 아니라 항목별 근거를 쓰기 위해서 */
  var SECTION_HINT = /(역사|연혁|현황|시장|규모|실적|재무|제품|서비스|기술|사업|점유|경쟁|전망|투자|수출|매출|인구|정책|규제|논란|비판|수상|각주|참고|외부|같이|history|market|revenue|financial|product|technolog|business|operation|competition|overview|background|structure|performance|service|industry|econom|statistic)/i;
  var SKIP_SECTION = /^(각주|참고\s*문헌|외부\s*링크|같이\s*보기|둘러보기|분류|주석|references|external links|see also|notes|citations|further reading)$/i;

  function wikiSections(text, keys) {
    var lines = s(text).split('\n');
    var out = [], cur = null;
    lines.forEach(function (line) {
      var m = line.match(/^\s*(={2,5})\s*(.+?)\s*\1\s*$/);
      if (m) {
        if (cur) out.push(cur);
        cur = { heading: s(m[2]), text: '' };
        return;
      }
      if (!cur) cur = { heading: '개요', text: '' };
      cur.text += line + ' ';
    });
    if (cur) out.push(cur);
    return out.filter(function (x) {
      return x.heading && !SKIP_SECTION.test(x.heading) && s(x.text).length >= 60;
    }).map(function (x) {
      var score = 0;
      (keys || []).forEach(function (k) { if (k && x.heading.indexOf(k) >= 0) score += 2; });
      if (SECTION_HINT.test(x.heading)) score += 2;
      return Object.assign({}, x, { score: score });
    }).sort(function (a, b) { return b.score - a.score; });
  }

  function wikiPage(lang, title) {
    var url = 'https://' + lang + '.wikipedia.org/w/api.php?action=query' +
      '&prop=extracts|info&explaintext=1&exsectionformat=wiki&redirects=1&inprop=url' +
      '&titles=' + encodeURIComponent(title) + '&format=json&origin=*';
    return fetchJson(url, null, 9000).then(function (d) {
      var pages = (d.query && d.query.pages) || {};
      var key = Object.keys(pages)[0];
      var p = key ? pages[key] : null;
      if (!p || p.missing !== undefined || !s(p.extract)) return null;
      return {
        title: p.title,
        url: p.fullurl || ('https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(p.title)),
        text: s(p.extract),
        lang: lang
      };
    });
  }

  async function runWikipedia(ctx) {
    var qs = [ctx.termKo].concat((ctx.queries || []).slice(1, 4).map(function (x) { return x.q; }) || []);
    qs = uniqBy(qs.filter(function (x) { return s(x).length >= 2; }).map(s), function (x) { return x; }).slice(0, 3);
    var titles = [];
    for (var qi = 0; qi < qs.length; qi++) {
      var ts = await wikiSearch('ko', qs[qi], 2).catch(function () { return []; });
      titles = titles.concat(ts || []);
    }
    titles = uniqBy(titles, function (x) { return x; }).slice(0, 6);
    var pages = await Promise.all(titles.slice(0, 4).map(function (t) {
      return wikiPage('ko', t).catch(function () { return null; });
    }));
    if (ctx.termEn) {
      var enQs = [ctx.termEn];
      if (ctx.purpose === 'market') enQs.push(ctx.termEn + ' industry');
      else if (ctx.purpose === 'policy') enQs.push('Regulation of ' + ctx.termEn);
      else if (ctx.purpose === 'tech') enQs.push(ctx.termEn + ' technology');
      var enTitles = [];
      for (var ei = 0; ei < enQs.length; ei++) {
        var et = await wikiSearch('en', enQs[ei], ei === 0 ? 2 : 1).catch(function () { return []; });
        enTitles = enTitles.concat(et || []);
      }
      enTitles = uniqBy(enTitles, function (x) { return x; }).slice(0, 3);
      pages = pages.concat(await Promise.all(enTitles.map(function (t) {
        return wikiPage('en', t).catch(function () { return null; });
      })));
    }
    /* 주제어·목적 키워드가 제목에 걸린 문서를 앞에 둔다 */
    var keys = s(ctx.topic).split(/\s+/).concat(s(ctx.termEn).split(/\s+/))
      .filter(function (w) { return w.length >= 2; });
    var pid = ctx.purpose || '';
    pages = pages.filter(Boolean).map(function (p) {
      var sc = 0;
      keys.forEach(function (k) {
        if (p.title.toLowerCase().indexOf(k.toLowerCase()) >= 0) sc += 3;
        else if (p.text.slice(0, 2000).toLowerCase().indexOf(k.toLowerCase()) >= 0) sc += 1;
      });
      if (pid === 'market' && /(market|industry|시장|산업|순위|점유율|기업 순위)/i.test(p.title)) sc += 3;
      if (pid === 'policy' && /(regulation|policy|규제|정책|기본법|법안|\bact\b)/i.test(p.title)) sc += 3;
      if (pid === 'tech' && /(technology|기술|전지|battery|배터리|solid|전고체)/i.test(p.title)) sc += 3;
      return { page: p, score: sc };
    }).sort(function (a, b) { return b.score - a.score; });
    var top = pages.filter(function (x) { return x.score > 0; }).slice(0, 4).map(function (x) { return x.page; });
    if (!top.length) top = pages.slice(0, 2).map(function (x) { return x.page; });

    var items = [], figures = [], sections = [];
    var kw = s(ctx.topic).split(/\s+/).concat(keys).concat(['점유율', '매출', '수출', '성장', '영업이익', '직원', '시장', '규모']);
    top.forEach(function (p) {
      var lead = sentencesOf(p.text).slice(0, 3).join(' ');
      items.push({
        provider: p.lang === 'en' ? '위키백과(EN)' : '위키백과',
        title: p.title,
        url: p.url,
        snippet: cut(lead || p.text, 260),
        date: ''
      });
      wikiSections(p.text, keys).slice(0, 4).forEach(function (sec) {
        var sents = sentencesOf(sec.text).filter(function (x) { return x.length >= 24 && x.length <= 150; });
        var numeric = sents.filter(function (x) { return VALUE_RE.test(x); });
        var pick = bestSentence(numeric) || bestSentence(sents);
        if (!pick) return;
        var rest = sents.slice().sort(function (a, b) { return sentenceRank(b) - sentenceRank(a); }).filter(function (x) { return x !== pick; }).slice(0, 3);
        sections.push({
          heading: cut(sec.heading, 30),
          lead: cut(pick, 190),
          bullets: rest.map(function (x) { return cut(x, 150); }),
          page: p.title,
          url: p.url,
          provider: p.lang === 'en' ? '위키백과(EN)' : '위키백과',
          hasNumber: numeric.length > 0
        });
        figures = figures.concat(figuresFrom(sec.text, { title: p.title, url: p.url, provider: '위키백과' }, 2, kw));
      });
      figures = figures.concat(figuresFrom(p.text, { title: p.title, url: p.url, provider: '위키백과' }, 4, kw));
    });
    return { items: items, figures: figures.slice(0, 16), sections: sections.slice(0, 10) };
  }

  /* -------------------------------------------------------------- Wikidata */
  function labelOf(h) {
    if (!h) return '';
    if (h.display && h.display.label) return s(h.display.label.value);
    return s(h.label);
  }
  function descriptionOf(h) {
    if (!h) return '';
    if (h.display && h.display.description) return s(h.display.description.value);
    return s(h.description);
  }

  async function runWikidata(ctx) {
    function ask(term) {
      return fetchJson('https://www.wikidata.org/w/api.php?action=wbsearchentities' +
        '&search=' + encodeURIComponent(term) + '&language=ko&uselang=ko&limit=3&format=json&origin=*', null, 6000);
    }
    var d = await ask(ctx.topic).catch(function () { return { search: [] }; });
    if (!((d.search || []).length)) {
      var head = s(ctx.topic).split(/\s+/)[0];
      if (head && head !== ctx.topic) d = await ask(head).catch(function () { return { search: [] }; });
    }
    var items = (d.search || []).slice(0, 3).map(function (h) {
      return {
        provider: 'Wikidata',
        title: labelOf(h) || h.id,
        url: (s(h.concepturi) || ('https://www.wikidata.org/wiki/' + h.id)).replace(/^http:/, 'https:'),
        snippet: descriptionOf(h),
        date: ''
      };
    }).filter(function (x) { return x.title && x.snippet; });
    return { items: items };
  }

  /* 한국어 주제 → 영어 표기 (OpenAlex·Crossref·Hacker News 검색용) */
  var enCache = {};
  async function englishOf(term) {
    if (!term) return '';
    if (enCache[term] !== undefined) return enCache[term];
    var d = await fetchJson('https://www.wikidata.org/w/api.php?action=wbsearchentities' +
      '&search=' + encodeURIComponent(term) + '&language=ko&uselang=ko&limit=1&format=json&origin=*', null, 5000);
    var hit = (d.search || [])[0];
    if (!hit || !hit.id) { enCache[term] = ''; return ''; }
    var e = await fetchJson('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=' + hit.id +
      '&props=labels|sitelinks&languages=en&sitefilter=enwiki&format=json&origin=*', null, 5000);
    var ent = e.entities && e.entities[hit.id];
    if (!ent) { enCache[term] = ''; return ''; }
    var label = ent.labels && ent.labels.en && s(ent.labels.en.value);
    var sk = ent.sitelinks && ent.sitelinks.enwiki && s(ent.sitelinks.enwiki.title);
    enCache[term] = label || sk || '';
    return enCache[term];
  }

  async function resolveEnglish(topic) {
    var tries = [topic];
    var first = s(topic).split(/\s+/)[0];
    if (first && first !== topic) tries.push(first);
    for (var i = 0; i < tries.length; i++) {
      try {
        var en = await englishOf(tries[i]);
        if (en) return en;
      } catch (err) { /* 다음 후보 */ }
    }
    return '';
  }

  /* 검색어의 핵심 낱말이 제목·초록에 없는 결과는 버린다 (검색 API 의 느슨한 매칭 방지) */
  function primaryToken(term) {
    var list = s(term).toLowerCase().split(/[^a-z0-9가-힣]+/).filter(function (w) { return w.length >= 2; });
    return list[0] || '';
  }
  function relatedText(text, token) {
    if (!token) return true;
    return s(text).toLowerCase().indexOf(token) >= 0;
  }

  /* ------------------------------------------------------- Wikinews (CORS) */
  async function runWikinews(ctx) {
    var out = { items: [], figures: [] };
    var terms = [{ lang: 'ko', term: ctx.termKo }, { lang: 'en', term: ctx.termEn }].filter(function (x) { return x.term; });
    for (var i = 0; i < terms.length; i++) {
      var lang = terms[i].lang, term = terms[i].term;
      try {
        var url = 'https://' + lang + '.wikinews.org/w/api.php?action=query&generator=search&gsrsearch=' + encodeURIComponent(term) +
          '&gsrlimit=3&prop=extracts|info&exintro=1&explaintext=1&inprop=url&format=json&origin=*';
        var d = await fetchJson(url, null, 6500);
        var pages = (d && d.query && d.query.pages) || {};
        Object.keys(pages).forEach(function (k) {
          var p = pages[k];
          if (!p || !s(p.title)) return;
          var lead = s(p.extract).replace(/\s+/g, ' ').trim();
          if (!lead || lead.length < 16) return;
          var link = p.fullurl || ('https://' + lang + '.wikinews.org/wiki/' + encodeURIComponent(p.title));
          out.items.push({
            provider: lang === 'en' ? 'Wikinews(EN)' : 'Wikinews',
            title: cut(p.title, 110), url: link, snippet: cut(lead, 220),
            date: (lead.match(/(?:\[|\()?((?:19|20)\d\d)[년.-]/) || [])[1] || ''
          });
          out.figures = out.figures.concat(figuresFrom(lead, { title: p.title, url: link, provider: 'Wikinews' }, 1, [term.split(/\s+/)[0]]));
        });
      } catch (err) { /* 위키뉴스는 덤 — 없으면 나머지 채널로 */ }
    }
    return { items: out.items.slice(0, 4), figures: out.figures.slice(0, 3) };
  }

  /* ------------------------------------------------- Wikimedia Commons (CORS) */
  async function runCommons(ctx) {
    var term = (ctx.termEn ? ctx.termEn + ' ' : '') + ctx.termKo;
    var url = 'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=' + encodeURIComponent(term) +
      '&gsrnamespace=6&gsrlimit=3&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&format=json&origin=*';
    var d = await fetchJson(url, null, 6500);
    var pages = (d && d.query && d.query.pages) || {};
    var items = Object.keys(pages).map(function (k) {
      var p = pages[k];
      if (!p || !s(p.title)) return null;
      var ii = (p.imageinfo || [])[0] || {};
      var meta = ii.extmetadata || {};
      var desc = s(meta.ImageDescription && meta.ImageDescription.value).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      return {
        provider: 'Wikimedia Commons',
        title: cut(s(p.title).replace(/^File:/, ''), 90),
        url: ii.descriptionurl || ii.url || '',
        snippet: cut(desc || 'Wikimedia Commons 공개 이미지', 170),
        date: ''
      };
    }).filter(function (x) { return x && x.url; });
    return { items: items.slice(0, 3) };
  }

  /* -------------------------------------------------------------- OpenAlex */
  function abstractOf(work) {
    var inv = work && work.abstract_inverted_index;
    if (!inv) return '';
    var slots = [];
    Object.keys(inv).forEach(function (word) {
      (inv[word] || []).forEach(function (pos) { slots[pos] = word; });
    });
    return slots.filter(function (x) { return x; }).join(' ');
  }

  async function runOpenAlex(ctx) {
    var market = /(시장|동향|전망|현황|트렌드|추세|점유율|규모)/.test(ctx.prompt);
    var term = ctx.termEn ? (market ? ctx.termEn + ' market' : ctx.termEn) : ctx.termKo;
    var url = 'https://api.openalex.org/works?search=' + encodeURIComponent(term) +
      '&per-page=5' +
      (market || Number(ctx.year) >= 2024 ? '&filter=from_publication_date:2023-01-01' : '') +
      '&mailto=docauto@users.noreply.github.com';
    var d = await fetchJson(url, null, 9000);
    var token = primaryToken(term);
    var items = ((d.results) || []).filter(function (w) {
      if (!s(w.display_name)) return false;
      return relatedText(w.display_name + ' ' + abstractOf(w), token);
    }).slice(0, 4).map(function (w) {
      var host = (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || '';
      return {
        provider: 'OpenAlex',
        title: w.display_name,
        url: w.doi ? String(w.doi) : (w.primary_location && w.primary_location.landing_page_url) || w.id,
        snippet: cut(abstractOf(w) || host, 230),
        date: w.publication_year ? String(w.publication_year) : ''
      };
    });
    return { items: items };
  }

  /* -------------------------------------------------------------- Crossref */
  async function runCrossref(ctx) {
    var term = ctx.termEn || ctx.termKo;
    var url = 'https://api.crossref.org/works?rows=4&query=' + encodeURIComponent(term) +
      '&mailto=docauto@users.noreply.github.com';
    var d = await fetchJson(url, null, 9000);
    var token = primaryToken(term);
    var items = (((d.message || {}).items) || []).map(function (w) {
      var title = (w.title || [])[0] || '';
      if (!s(title)) return null;
      if (!relatedText(title, token)) return null;
      var year = '';
      var pub = w.published || w['published-print'] || w['published-online'];
      if (pub && pub['date-parts'] && pub['date-parts'][0]) year = String(pub['date-parts'][0][0] || '');
      var host = (w['container-title'] || [])[0] || w.publisher || '';
      return {
        provider: 'Crossref',
        title: title,
        url: w.DOI ? ('https://doi.org/' + w.DOI) : '',
        snippet: cut(host, 160),
        date: year
      };
    }).filter(Boolean).slice(0, 3);
    return { items: items };
  }

  /* ----------------------------------------------------------- Hacker News */
  async function runHackerNews(ctx) {
    if (!ctx.termEn) return { items: [] };
    var d = await fetchJson('https://hn.algolia.com/api/v1/search?query=' + encodeURIComponent(ctx.termEn) +
      '&tags=story&hitsPerPage=8', null, 7000);
    var token = primaryToken(ctx.termEn);
    var items = ((d.hits) || []).filter(function (h) {
      return s(h.title) && relatedText(h.title, token);
    }).slice(0, 3).map(function (h) {
      return {
        provider: 'Hacker News',
        title: h.title,
        url: s(h.url) || ('https://news.ycombinator.com/item?id=' + h.objectID),
        snippet: cut('Hacker News · ' + (h.points || 0) + ' points · ' + s(h.created_at || '').slice(0, 10), 120),
        date: s(h.created_at || '').slice(0, 10)
      };
    });
    return { items: items };
  }

  /* ------------------------------------------------------------- World Bank */
  var WB_IND = [
    { code: 'NY.GDP.MKTP.CD', label: '명목 GDP', unit: 'usd' },
    { code: 'NY.GDP.MKTP.KD.ZG', label: 'GDP 성장률', unit: '%' },
    { code: 'FP.CPI.TOTL.ZG', label: '소비자물가 상승률', unit: '%' },
    { code: 'NE.TRD.GNFS.ZS', label: '무역 비중(GDP 대비)', unit: '%' },
    { code: 'SP.POP.TOTL', label: '인구', unit: 'count' }
  ];
  var ECON_RE = /(경제|물가|금리|무역|수출|수입|GDP|국내총생산|인구|고용|소비|환율|성장률)/;

  function countryOf(prompt) {
    if (/미국|US\b|USA|미국\b/.test(prompt)) return { code: 'USA', label: '미국' };
    if (/중국/.test(prompt)) return { code: 'CHN', label: '중국' };
    if (/일본/.test(prompt)) return { code: 'JPN', label: '일본' };
    if (/세계|글로벌/.test(prompt)) return { code: 'WLD', label: '세계' };
    return { code: 'KOR', label: '한국' };
  }

  function fmtWb(v, unit) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    if (unit === '%') return C.fmtNum(v, 2) + '%';
    if (unit === 'count') return C.fmtNum(v, 0) + '명';
    if (Math.abs(v) >= 1e12) return C.fmtNum(v / 1e12, 2) + '조 달러';
    if (Math.abs(v) >= 1e8) return C.fmtNum(v / 1e8, 0) + '억 달러';
    return C.fmtNum(v, 0) + ' 달러';
  }

  async function runWorldBank(ctx) {
    if (!ECON_RE.test(ctx.prompt)) return { stats: [] };
    var co = countryOf(ctx.prompt);
    var list = WB_IND.slice(0, 3);
    var parts = await Promise.all(list.map(function (ind) {
      var url = 'https://api.worldbank.org/v2/country/' + co.code + '/indicator/' + ind.code +
        '?format=json&per_page=80&date=2019:2026';
      return fetchJson(url, null, 5000).then(function (d) {
        var rows = (d && d[1]) || [];
        var hit = rows.filter(function (r) { return r && r.value !== null && r.value !== undefined; })
          .sort(function (a, b) { return Number(b.date) - Number(a.date); })[0];
        if (!hit) return null;
        return {
          label: ind.label + ' · ' + co.label,
          value: fmtWb(hit.value, ind.unit),
          year: String(hit.date),
          source: 'World Bank',
          url: 'https://data.worldbank.org/indicator/' + ind.code + '?locations=' + co.code
        };
      }).catch(function () { return null; });
    }));
    return { stats: parts.filter(Boolean) };
  }

  /* ------------------------------------------------------ DuckDuckGo Instant */
  async function runDuckDuckGo(ctx) {
    var raw = await fetchText('https://api.duckduckgo.com/?q=' + encodeURIComponent(ctx.termKo) +
      '&format=json&no_html=1&skip_disambig=1', null, 5000);
    var d = {};
    try { d = JSON.parse(raw); } catch (err) { return { items: [] }; }
    var items = [];
    if (s(d.AbstractText) && s(d.AbstractURL)) {
      items.push({
        provider: 'DuckDuckGo',
        title: s(d.Heading) || ctx.termKo,
        url: s(d.AbstractURL),
        snippet: cut(d.AbstractText, 240),
        date: ''
      });
    }
    ((d.RelatedTopics) || []).slice(0, 3).forEach(function (t) {
      if (t && s(t.Text) && s(t.FirstURL)) {
        items.push({ provider: 'DuckDuckGo', title: cut(t.Text, 60), url: t.FirstURL, snippet: cut(t.Text, 200), date: '' });
      }
    });
    return { items: uniqBy(items, function (x) { return x.url; }).slice(0, 2) };
  }

  /* --------------------------------------------------- OpenAI 웹검색 (BYOK) */
  function parseResponses(data) {
    var text = '';
    var items = [];
    var seen = {};
    ((data && data.output) || []).forEach(function (item) {
      if (item.type !== 'message' || !item.content) return;
      item.content.forEach(function (part) {
        if (part.type !== 'output_text') return;
        text += s(part.text) + '\n';
        (part.annotations || []).forEach(function (a) {
          if (!a || a.type !== 'url_citation' || !s(a.url)) return;
          if (seen[a.url]) return;
          seen[a.url] = 1;
          items.push({
            provider: 'OpenAI 웹검색',
            title: s(a.title) || s(a.url),
            url: s(a.url),
            snippet: '',
            date: ''
          });
        });
      });
    });
    return { text: text, items: items };
  }

  async function runOpenAI(ctx, key) {
    var instruction = '문서 작성에 쓸 사실을 웹에서 찾아 정리한다.\n' +
      '요청: ' + ctx.prompt + '\n' +
      '규칙: 실제 검색 결과에 있는 내용만 쓴다. 확인되지 않으면 빈 배열로 둔다. 추정하지 않는다.\n' +
      'JSON 하나로만 답한다: {"summary":"3문장 이내",' +
      '"facts":[{"label":"항목","value":"수치+단위","source_title":"출처 제목","source_url":"https://..."}],' +
      '"sources":[{"title":"출처 제목","url":"https://..."}]}';
    var body = {
      model: 'gpt-4o-mini',
      tools: [{ type: 'web_search_preview' }],
      input: instruction
    };
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 60000);
    var res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      clearTimeout(timer);
      var detail = '';
      try { var e = await res.json(); detail = (e.error && e.error.message) || ''; } catch (err) { /* 무시 */ }
      throw new Error('HTTP ' + res.status + (detail ? ' · ' + cut(detail, 80) : ''));
    }
    var data = await res.json();
    clearTimeout(timer);
    var parsed = parseResponses(data);
    var figures = [];
    var jsonText = (parsed.text.match(/\{[\s\S]*\}/) || [''])[0];
    if (jsonText) {
      try {
        var obj = JSON.parse(jsonText);
        (obj.facts || []).forEach(function (f) {
          if (!s(f && f.label)) return;
          figures.push({
            label: cut(f.label + (s(f.value) ? ' — ' + s(f.value) : ''), 118),
            value: s(f.value) || '—',
            source: s(f.source_title) || 'OpenAI 웹검색',
            url: s(f.source_url) || '',
            provider: 'OpenAI 웹검색'
          });
        });
        (obj.sources || []).forEach(function (src) {
          if (!s(src && src.url)) return;
          if (parsed.items.some(function (x) { return x.url === src.url; })) return;
          parsed.items.push({ provider: 'OpenAI 웹검색', title: s(src.title) || s(src.url), url: s(src.url), snippet: '', date: '' });
        });
      } catch (err) { /* JSON 이 아니면 본문에서 수치만 뽑는다 */ }
    }
    if (!figures.length && parsed.text) {
      figures = figuresFrom(parsed.text, { title: 'OpenAI 웹검색', url: '', provider: 'OpenAI 웹검색' }, 6);
    }
    parsed.items = parsed.items.slice(0, 10).map(function (it) {
      return Object.assign({}, it, { snippet: it.snippet || cut(parsed.text, 200) });
    });
    return { items: parsed.items, figures: figures.slice(0, 10) };
  }

  /* ------------------------------------------- 로컬 서버(/api/search) 감지 */
  var serverCache = null;
  function hasServer() {
    if (serverCache !== null) return Promise.resolve(serverCache);
    var h = location.hostname;
    if (!(h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0')) {
      serverCache = false;
      return Promise.resolve(false);
    }
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 1800);
    return fetch(location.href, { method: 'HEAD', signal: ctrl.signal, credentials: 'omit' })
      .then(function (res) {
        clearTimeout(timer);
        serverCache = res.headers.get('X-Docauto-Search') === '1';
        return serverCache;
      })
      .catch(function () {
        clearTimeout(timer);
        serverCache = false;
        return false;
      });
  }

  async function runServer(ctx) {
    var out = { items: [], figures: [], stats: [], providers: [] };
    var list = ctx.queries.slice(0, 3);
    for (var i = 0; i < list.length; i++) {
      try {
        var d = await fetchJson('/api/search?q=' + encodeURIComponent(list[i].q) + '&lang=ko', null, 14000);
        (d.items || []).forEach(function (it) {
          out.items.push({
            provider: s(it.provider) || '뉴스',
            title: s(it.title),
            url: s(it.url),
            snippet: s(it.snippet),
            date: s(it.date)
          });
        });
        (d.figures || []).forEach(function (f) { out.figures.push(f); });
        (d.stats || []).forEach(function (x) { out.stats.push(x); });
        (d.providers || []).forEach(function (p) {
          var ex = null;
          for (var j = 0; j < out.providers.length; j++) if (out.providers[j].label === p.label) ex = out.providers[j];
          if (ex) { ex.count += Number(p.count) || 0; if (p.error) ex.error = p.error; }
          else out.providers.push({ label: s(p.label) || '로컬 채널', count: Number(p.count) || 0, error: s(p.error) });
        });
      } catch (err) { /* 서버 검색은 없어도 나머지로 만든다 */ }
    }
    return out;
  }

  /* ------------------------------------------------------------ 실행·병합 */
  var PRIORITY = ['뉴스', 'GDELT', 'SEC EDGAR', 'Google News', 'OpenAI 웹검색', '위키백과', '위키백과(EN)', 'Wikinews', 'Wikinews(EN)', 'Wikidata', 'OpenAlex', 'Crossref', 'arXiv', 'Hacker News', 'DuckDuckGo', 'Wikimedia Commons', 'OpenDART'];

  function providerRank(p) {
    var k = s(p);
    if (/^뉴스/.test(k)) return 0;
    if (/^GDELT/.test(k)) return 1;
    if (/^(SEC|OpenDART)/.test(k)) return 2;
    if (/^Google News/.test(k)) return 3;
    var i = PRIORITY.indexOf(k);
    return i < 0 ? PRIORITY.length : i;
  }

  function mergeItems(lists) {
    var all = [];
    lists.forEach(function (l) { (l || []).forEach(function (x) { if (x && x.title) all.push(x); }); });
    all = uniqBy(all, function (x) { return low(x.url) || low(x.title); });
    all = uniqBy(all, function (x) { return low(x.title); });
    all.sort(function (a, b) {
      var d = providerRank(a.provider) - providerRank(b.provider);
      if (d) return d;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    return all;
  }

  async function collect(prompt, plan, opts) {
    opts = opts || {};
    var started = Date.now();
    var det = buildQueries(prompt, plan);
    var out = {
      attempted: false,
      mode: '',
      topic: det.topic,
      year: det.year,
      queries: det.queries.map(function (q) { return { q: q }; }),
      items: [],
      figures: [],
      stats: [],
      sections: [],
      targets: [],
      compare: null,
      providers: [],
      errors: [],
      tookMs: 0,
      keyed: false
    };
    if (!det.queries.length) return out;
    out.attempted = true;
    if (opts.onProgress) opts.onProgress({ stage: 'queries', queries: out.queries });

    var ctx = {
      prompt: s(prompt),
      topic: det.topic,
      year: det.year,
      termKo: det.queries[0],
      termEn: /[A-Za-z]{3,}/.test(det.topic) ? det.topic : '',
      purpose: plan && plan.purpose && plan.purpose.id ? plan.purpose.id : '',
      queries: out.queries
    };

    /* 영어 표기 확인 — OpenAlex·Crossref·Hacker News 검색용 (실패해도 진행) */
    if (!ctx.termEn) {
      ctx.termEn = await Promise.race([resolveEnglish(det.topic), sleep(2600).then(function () { return ''; })]);
    }

    var CAP = 9000;
    var jobs = [
      { id: 'wikipedia', label: '위키백과', run: function () { return runWikipedia(ctx); } },
      { id: 'wikidata', label: 'Wikidata', run: function () { return runWikidata(ctx); } },
      { id: 'openalex', label: 'OpenAlex', run: function () { return runOpenAlex(ctx); } },
      { id: 'crossref', label: 'Crossref', run: function () { return runCrossref(ctx); } },
      { id: 'hn', label: 'Hacker News', run: function () { return runHackerNews(ctx); } },
      { id: 'wikinews', label: 'Wikinews', run: function () { return runWikinews(ctx); } },
      { id: 'commons', label: 'Wikimedia Commons', run: function () { return runCommons(ctx); } },
      { id: 'worldbank', label: 'World Bank', run: function () { return runWorldBank(ctx); } },
      { id: 'ddg', label: 'DuckDuckGo', run: function () { return runDuckDuckGo(ctx); } }
    ];
    if (await hasServer()) {
      jobs.unshift({ id: 'server', label: '로컬 검색 서버', cap: 16000, run: function () { return runServer(ctx); } });
    }
    /* 비교 요청 — 대상별로 따로 찾고 같은 지표로 짝짓는다 */
    var compareTargets = splitTargets(prompt, plan);
    if (compareTargets.length >= 2) {
      compareTargets.forEach(function (name, i) {
        if (i >= 4) return;
        jobs.push({
          id: 'target' + i, label: '대상 ' + name, cap: 20000, target: name,
          run: function () { return runTarget(name, plan); }
        });
      });
    }
    if (opts.key) {
      out.keyed = true;
      jobs.unshift({ id: 'openai', label: 'OpenAI 웹검색', cap: 24000, run: function () { return runOpenAI(ctx, opts.key); } });
    }
    if (opts.onProgress) {
      opts.onProgress({ stage: 'search', queries: out.queries, providers: jobs.map(function (j) { return { label: j.label, status: 'wait' }; }) });
    }

    var results = await Promise.all(jobs.map(function (job) {
      var t0 = Date.now();
      return withTimeout(Promise.resolve().then(function () { return job.run(); }), job.cap || CAP, job.label)
        .then(function (r) { return { job: job, ok: true, data: r || {}, ms: Date.now() - t0 }; })
        .catch(function (err) { return { job: job, ok: false, error: s(err && err.message) || '실패', ms: Date.now() - t0 }; });
    }));

    var itemLists = [], figureLists = [], sectionLists = [], targetReports = [];
    results.forEach(function (r) {
      var data = r.data || {};
      var items = data.items || [];
      var figs = data.figures || [];
      if (r.ok) {
        itemLists.push(items);
        figureLists.push(figs);
        if (data.sections && data.sections.length) sectionLists.push(data.sections);
        if (data.stats && data.stats.length) out.stats = out.stats.concat(data.stats);
        if (r.job.target) targetReports.push({ name: r.job.target, items: items, figures: figs, sections: data.sections || [] });
      }
      var count = r.ok ? (items.length + figs.length + ((data.stats || []).length)) : 0;
      /* DuckDuckGo 는 덤으로 시도하는 경로 — 비어 있거나 실패해도 문서에는 영향이 없다 */
      var soft = r.job.id === 'ddg' || !!r.job.target;
      out.providers.push({
        id: r.job.id,
        label: r.job.label,
        ok: r.ok,
        count: count,
        ms: r.ms,
        error: r.ok || soft ? '' : r.error,
        status: !r.ok ? (soft ? 'empty' : 'fail') : count ? 'ok' : 'empty'
      });
      /* 로컬 서버(/api/search)가 돌려준 채널별 결과 — 구글 뉴스·GDELT·SEC EDGAR·arXiv·OpenDART */
      if (r.job.id === 'server' && data.providers && data.providers.length) {
        data.providers.forEach(function (sp, si) {
          var cnt = Number(sp.count) || 0;
          var err = s(sp.error);
          out.providers.push({ id: 'local-' + si, label: '로컬 ' + (s(sp.label) || '채널'), ok: !err, count: cnt, ms: r.ms, error: err, status: err ? 'fail' : (cnt ? 'ok' : 'empty') });
          if (err) out.errors.push((s(sp.label) || '로컬 채널') + ': ' + err);
        });
      }
      if (!r.ok && !soft) out.errors.push(r.job.label + ': ' + r.error);
    });

    out.items = mergeItems(itemLists).slice(0, 18);
    out.figures = uniqBy(figureLists.reduce(function (a, b) { return a.concat(b); }, []), function (f) { return f.label; })
      .map(function (f) { return { label: f.label, value: f.value, source: f.source, url: f.url, provider: f.provider }; })
      .slice(0, 18);
    out.sections = uniqBy(sectionLists.reduce(function (a, b) { return a.concat(b); }, []), function (x) {
      return s(x.page) + '::' + s(x.heading);
    }).sort(function (a, b) { return (b.hasNumber ? 1 : 0) - (a.hasNumber ? 1 : 0); }).slice(0, 10);
    out.stats = uniqBy(out.stats, function (x) { return x.label; }).slice(0, 6);
    if (compareTargets.length >= 2) {
      out.targets = targetReports.map(function (t) {
        return { name: t.name, items: t.items, figures: t.figures.map(function (fv) { return { label: fv.label, value: fv.value, provider: fv.provider, url: fv.url }; }).slice(0, 8) };
      });
      out.compare = buildCompare(out.targets, compareTargets);
      if (out.compare) out.compare.summary = compareTargets.join(' vs ') + ' · 지표 ' + out.compare.rows.length + '개';
    }
    out.mode = out.keyed ? 'openai+public' : (out.providers.some(function (p) { return p.id === 'server' && p.count; }) ? 'server+public' : 'public');
    out.tookMs = Date.now() - started;
    if (opts.onProgress) opts.onProgress({ stage: 'done', result: out });
    return out;
  }

  ATC.websearch = {
    needsSearch: needsSearch,
    buildQueries: buildQueries,
    collect: collect,
    figuresFrom: figuresFrom,
    hasServer: hasServer,
    splitTargets: splitTargets,
    wikiSections: wikiSections,
    buildCompare: buildCompare,
    providersOf: function (r) {
      return ((r && r.providers) || []).filter(function (p) { return p.count; }).map(function (p) { return p.label + ' ' + p.count; }).join(' · ');
    },
    sourceCount: function (r) {
      var seen = {};
      ((r && r.items) || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
      ((r && r.stats) || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
      ((r && r.figures) || []).forEach(function (x) { if (x.url) seen[x.url] = 1; });
      return Object.keys(seen).length;
    }
  };
})(window);
