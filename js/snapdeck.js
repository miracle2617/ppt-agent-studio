/* ==========================================================================
   SNAPDECK STUDIO · snapdeck.js
   스냅덱 스타일 디자인 시스템 — 테마 토큰 · 슬라이드 레이아웃 엔진 · HTML 프리뷰

   · 하나의 기하 모델(인치 단위 13.333 × 7.5)이 HTML 프리뷰와 네이티브 .pptx
     빌더(pptx.js)에 그대로 쓰인다. 프리뷰와 다운로드 파일의 배치가 같다.
   · 레이아웃: 표지(Cover) · KPI 요약 · 카드 그리드(2열/3열/2×2) ·
     차트+인사이트 · 비교표 · 타임라인/로드맵 · 마무리 액션
   · 테마: 스냅덱 기본 6종 + Design-Diversity 60팩 토큰 어댑터
   · 텍스트는 넘침이 예상되면 자동 축소 → 필요하면 말줄임(넘침 0건 보장)
   ========================================================================== */
(function (global) {
  'use strict';
  var SDS = (global.SDS = global.SDS || {});
  var ATC = (global.ATC = global.ATC || {});

  var SLIDE_W = 13.333, SLIDE_H = 7.5;
  var EMU = 914400;
  var PX = 96; /* 1in = 96px → 1280 × 720 */

  /* ------------------------------------------------------------ 색 유틸 */
  function hx(v, fb) {
    var s = String(v === null || v === undefined ? '' : v).trim().replace(/^#/, '').toUpperCase();
    if (/^[0-9A-F]{8}$/.test(s)) s = s.slice(2);
    if (/^[0-9A-F]{3}$/.test(s)) s = s.split('').map(function (c) { return c + c; }).join('');
    return /^[0-9A-F]{6}$/.test(s) ? s : (fb || '000000');
  }
  function lum(h) {
    h = hx(h);
    var r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
    function ch(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  }
  function contrast(a, b) {
    var la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function mix(a, b, t) {
    a = hx(a); b = hx(b);
    t = Math.max(0, Math.min(1, t));
    var A = [a.slice(0, 2), a.slice(2, 4), a.slice(4, 6)], B = [b.slice(0, 2), b.slice(2, 4), b.slice(4, 6)];
    return A.map(function (v, i) {
      var n = Math.round(parseInt(v, 16) + (parseInt(B[i], 16) - parseInt(v, 16)) * t);
      return ('0' + Math.max(0, Math.min(255, n)).toString(16)).slice(-2);
    }).join('').toUpperCase();
  }
  function onColor(bg) { return contrast('FFFFFF', bg) >= contrast('141414', bg) ? 'FFFFFF' : '141414'; }
  function isLight(h) { return lum(h) > 0.5; }

  /* ----------------------------------------------------------- 기본 테마 */
  var THEMES = [
    {
      id: 'burgundy', name: '버건디 컨설팅', tagline: '스냅덱 기본 · 미색 지면 + 와인 포인트',
      bg: 'FFFFFF', surface: 'F8F4F0', band: 'F1E7E2', border: 'E5D8D1',
      ink: '1C1917', soft: '6E625B', accent: '8A1C2C', accentDeep: '5C1220', accent2: 'B08D57',
      accentSoft: 'F6E6E8', onAccent: 'FFFFFF', coverBg: '5C1220', coverInk: 'FFFFFF',
      head: 'serif', body: 'sans'
    },
    {
      id: 'navy', name: '딥 네이비 IR', tagline: '투자자·이사회 보고용 · 네이비 + 골드',
      bg: 'FFFFFF', surface: 'F4F6FA', band: 'E8EDF6', border: 'D9E1EE',
      ink: '0F1B2D', soft: '586A82', accent: '1B3A6B', accentDeep: '0E2145', accent2: 'B08A3E',
      accentSoft: 'E8EEF8', onAccent: 'FFFFFF', coverBg: '0E2145', coverInk: 'FFFFFF',
      head: 'sans', body: 'sans'
    },
    {
      id: 'emerald', name: '모던 에메랄드', tagline: '성장·지속가능성 보고 · 에메랄드 + 샌드',
      bg: 'FCFCFA', surface: 'F0F4F1', band: 'E2ECE7', border: 'D5E1DA',
      ink: '13211C', soft: '596B63', accent: '0F6B57', accentDeep: '08463A', accent2: 'C08A3E',
      accentSoft: 'DFF0E9', onAccent: 'FFFFFF', coverBg: '08463A', coverInk: 'FFFFFF',
      head: 'sans', body: 'sans'
    },
    {
      id: 'cobalt', name: '코발트 에디토리얼', tagline: '선명한 블루 · 데이터 중심 보고',
      bg: 'FFFFFF', surface: 'F2F4FB', band: 'E6EAF8', border: 'D7DDF0',
      ink: '101728', soft: '586378', accent: '2444C7', accentDeep: '142A82', accent2: 'D99A1E',
      accentSoft: 'E5EAFC', onAccent: 'FFFFFF', coverBg: '142A82', coverInk: 'FFFFFF',
      head: 'sans', body: 'sans'
    },
    {
      id: 'ochre', name: '웜 오커 스튜디오', tagline: '따뜻한 종이색 · 브랜드/캠페인 보고',
      bg: 'FBF9F4', surface: 'F3EDE1', band: 'EAE1CD', border: 'DED3BE',
      ink: '241B12', soft: '6C5E4E', accent: 'B4531E', accentDeep: '7A3410', accent2: '3B6E5A',
      accentSoft: 'F5E5D7', onAccent: 'FFFFFF', coverBg: '7A3410', coverInk: 'FFFFFF',
      head: 'serif', body: 'sans'
    },
    {
      id: 'mono', name: '미니멀 모노', tagline: '흑백 타이포그래피 · 군더더기 없는 보고',
      bg: 'FFFFFF', surface: 'F4F4F2', band: 'EBEBE8', border: 'DDDDD8',
      ink: '141414', soft: '6B6B6B', accent: '161616', accentDeep: '0A0A0A', accent2: '8C8C8C',
      accentSoft: 'EFEFEB', onAccent: 'FFFFFF', coverBg: '0A0A0A', coverInk: 'FFFFFF',
      head: 'sans', body: 'sans'
    }
  ];

  function finalizeTheme(t) {
    var th = Object.assign({ dark: false, rounded: false, radius: 0.05, source: 'snapdeck' }, t);
    th.bg = hx(th.bg, 'FFFFFF'); th.surface = hx(th.surface, 'F5F5F3');
    th.band = hx(th.band, th.surface); th.border = hx(th.border, 'E2E0DC');
    th.ink = hx(th.ink, '141414'); th.soft = hx(th.soft, '666666');
    th.accent = hx(th.accent, '8A1C2C'); th.accentDeep = hx(th.accentDeep, mix(th.accent, '000000', 0.35));
    th.accent2 = hx(th.accent2, 'B08D57'); th.accentSoft = hx(th.accentSoft, 'F3E7E8');
    th.onAccent = hx(th.onAccent, onColor(th.accent));
    th.coverBg = hx(th.coverBg, th.accentDeep); th.coverInk = hx(th.coverInk, onColor(th.coverBg));
    th.coverMuted = th.coverMuted ? hx(th.coverMuted) : mix(th.coverBg, th.coverInk, 0.66);
    th.coverSoft = th.coverSoft ? hx(th.coverSoft) : mix(th.coverBg, th.coverInk, 0.09);
    th.coverLine = mix(th.coverBg, th.coverInk, 0.3);
    th.dark = lum(th.bg) < 0.42;
    th.card = th.surface;
    th.insightFill = th.dark ? mix(th.bg, th.ink, 0.08) : th.accentSoft;
    th.insightInk = th.dark ? th.ink : mix(th.accentDeep, th.ink, 0.45);
    th.chart = [th.accent, th.accent2, mix(th.accent, th.coverInk, 0.42), th.soft, mix(th.accent2, th.bg, 0.42), mix(th.accent, th.bg, 0.62), th.accentDeep, th.border];
    th.footer = th.soft;
    return th;
  }

  function snapdeckThemes() { return THEMES.map(finalizeTheme); }

  function packById(id) {
    var src = (global.ATC_DESIGN_PACKS && global.ATC_DESIGN_PACKS.packs) || [];
    for (var i = 0; i < src.length; i++) if (src[i].id === id) return src[i];
    return null;
  }
  function packTheme(id, fallbackTheme) {
    var p = packById(String(id || '').replace(/^pack:/, ''));
    if (!p) return fallbackTheme || snapdeckThemes()[0];
    var pal = p.palette || {}, st = p.style || {}, f = p.font || {};
    var dark = p.mode === 'dark' || lum(pal.bg) < 0.42;
    var coverStyle = st.cover || 'rule';
    var coverBg;
    if (coverStyle === 'block' || coverStyle === 'grad') coverBg = hx(pal.accent);
    else if (coverStyle === 'ink') coverBg = dark ? mix(pal.bg, '000000', 0.22) : hx(pal.ink);
    else coverBg = hx(pal.bg);
    var coverInk = onColor(coverBg);
    var t = {
      id: 'pack:' + p.id, name: p.name, tagline: p.summary ? String(p.summary).slice(0, 64) : 'Design-Diversity 팩',
      source: 'pack', packId: p.id, group: p.group,
      bg: hx(pal.bg, 'FFFFFF'), surface: hx(pal.surface, 'F4F4F4'), band: hx(pal.band, pal.surface || 'F4F4F4'),
      border: hx(pal.border, 'DEDEDE'), ink: hx(pal.ink, '141414'), soft: hx(pal.inkSoft, '6B6B6B'),
      accent: hx(pal.accent, '8A1C2C'), accentDeep: dark ? hx(pal.accent) : mix(pal.accent, '000000', 0.32),
      accent2: hx(pal.accent2, 'B08D57'), accentSoft: hx(pal.accentSoft, 'F3E7E8'),
      onAccent: hx(pal.onAccent, onColor(pal.accent)),
      coverBg: coverBg, coverInk: coverInk,
      coverMuted: mix(coverBg, coverInk, 0.66), coverSoft: mix(coverBg, coverInk, 0.09),
      head: f.head === 'display' ? 'display' : (f.head || 'sans'), body: f.body || 'sans',
      rounded: !!st.rounded, radius: typeof st.radius === 'number' ? st.radius : 0.05
    };
    var th = finalizeTheme(t);
    /* 다크 팩은 배경이 어두워 accentSoft 위 글자가 읽히지 않을 수 있다 → 대비 보정 */
    if (th.dark) {
      if (contrast(th.ink, th.insightFill) < 3.2) th.insightFill = mix(th.bg, th.ink, 0.12);
      if (contrast(th.ink, th.card) < 3.2) th.card = mix(th.bg, th.ink, 0.08);
    }
    return th;
  }

  function themeFor(id) {
    var key = String(id || 'burgundy');
    if (key.indexOf('pack:') === 0) return packTheme(key, snapdeckThemes()[0]);
    var list = snapdeckThemes();
    for (var i = 0; i < list.length; i++) if (list[i].id === key) return list[i];
    return list[0];
  }

  function packList() {
    var d = global.ATC_DESIGN_PACKS || {};
    return { version: d.version, groups: d.groups || [], packs: d.packs || [] };
  }

  /* ------------------------------------------------------- 텍스트 계량 */
  function charW(ch, size) {
    var c = ch.codePointAt(0);
    if (ch === ' ') return size * 0.30;
    if (ch === '\t') return size * 0.6;
    if ((c >= 0x1100 && c <= 0x11FF) || (c >= 0x2E80 && c <= 0x9FFF) || (c >= 0xAC00 && c <= 0xD7AF) ||
      (c >= 0xF900 && c <= 0xFAFF) || (c >= 0xFF00 && c <= 0xFFEF) || (c >= 0x3000 && c <= 0x30FF)) return size * 0.98;
    if (ch >= 'A' && ch <= 'Z') return size * 0.66;
    if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) return size * 0.55;
    if (ch === '…' || ch === '—' || ch === '·') return size * 0.7;
    return size * 0.42;
  }
  function textW(str, size) {
    var w = 0, s = String(str || '');
    for (var i = 0; i < s.length; i++) w += charW(s[i], size);
    return w;
  }
  function countLines(text, widthPt, size, scale) {
    var s = String(text === null || text === undefined ? '' : text);
    var sc = scale || 1;
    var lines = 1, cur = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === '\n') { lines += 1; cur = 0; continue; }
      var cw = charW(ch, size * sc);
      if (cur + cw > widthPt + 0.01) {
        if (ch === ' ') { cur = 0; lines += 1; continue; }
        lines += 1;
        cur = cw;
      } else cur += cw;
    }
    return lines;
  }
  function paraInnerText(p) {
    return (p.runs || []).map(function (r) { return r.text || ''; }).join('');
  }
  function measureParas(paras, widthPt, scale) {
    var total = 0;
    (paras || []).forEach(function (p) {
      var maxSize = 8;
      (p.runs || []).forEach(function (r) { if ((r.size || 10) > maxSize) maxSize = r.size || 10; });
      var lines = countLines(paraInnerText(p), widthPt, maxSize, scale);
      var line = p.line || 1.22;
      total += lines * maxSize * 1.2 * line * (scale || 1) + (p.before || 0) + (p.after || 0);
    });
    return total;
  }

  /* 넘치면 글자 크기를 줄이고(0.82까지), 그래도 넘치면 가장 긴 본문을 말줄임 */
  function ensureFit(prim) {
    if (!prim || prim.t !== 'text') return prim;
    var pad = padOf(prim);
    var availW = (prim.w - 2 * pad) * 72;
    var availH = (prim.h - 2 * pad) * 72;
    if (availW < 20 || availH < 10) return prim;
    var scale = 1;
    for (var iter = 0; iter < 70; iter++) {
      var need = measureParas(prim.paras, availW, scale);
      if (need <= availH + 0.4) break;
      if (scale > 0.82) { scale = Math.max(0.82, scale - 0.025); continue; }
      if (!truncateLongest(prim.paras)) break;
    }
    if (scale < 1) {
      prim.paras.forEach(function (p) {
        (p.runs || []).forEach(function (r) { if (r.size) r.size = Math.round(r.size * scale * 10) / 10; });
      });
    }
    return prim;
  }
  /* 칸이 많이 비면 글자를 키운다. 같은 묶음(grow)은 같은 비율로 커져 크기가 들쭉날쭉하지 않다. */
  var BODY_MAX = 17;
  function grownParas(paras, k, hk) {
    return paras.map(function (p) {
      return Object.assign({}, p, {
        after: p.after * Math.min(k, 1.3),
        runs: p.runs.map(function (r) {
          var cap = r.font === 'head' ? hk : (r.size <= 9 && !r.marker ? 1.25 : 1.8);
          var size = r.size * Math.min(k, cap);
          if (r.font !== 'head') size = Math.max(r.size, Math.min(size, BODY_MAX));
          return Object.assign({}, r, { size: Math.round(size * 10) / 10 });
        })
      });
    });
  }
  function growGroups(prims) {
    var groups = {};
    prims.forEach(function (p) { if (p.t === 'text' && p.grow) (groups[p.grow] = groups[p.grow] || []).push(p); });
    Object.keys(groups).forEach(function (g) {
      for (var k = 1.8; k > 1.01; k -= 0.05) {
        /* 제목까지 함께 키워 보고, 제목 줄이 늘어나면 본문만 키운다 */
        var hk = [Math.min(k, 1.3), 1].filter(function (h) { return groups[g].every(function (p) { return growOk(p, k, h); }); })[0];
        if (hk) { groups[g].forEach(function (p) { p.paras = grownParas(p.paras, k, hk); }); return; }
      }
    });
  }
  function growOk(p, k, hk) {
    var pad = padOf(p), w = (p.w - 2 * pad) * 72, h = (p.h - 2 * pad) * 72;
    var big = grownParas(p.paras, k, hk);
    if (measureParas(big, w, 1) > h * 0.88) return false;
    return big.every(function (q, i) {
      if (!q.runs.some(function (r) { return r.font === 'head'; })) return true;
      function mx(rs) { return Math.max.apply(null, rs.map(function (r) { return r.size; })); }
      return countLines(paraInnerText(q), w, mx(q.runs), 1) <= countLines(paraInnerText(q), w, mx(p.paras[i].runs), 1);
    });
  }
  function truncateLongest(paras) {
    var cand = null, best = 0;
    (paras || []).forEach(function (p) {
      (p.runs || []).forEach(function (r) {
        var t = String(r.text || '');
        if (t.length > 14 && t.length > best && !r.marker) { best = t.length; cand = r; }
      });
    });
    if (!cand) return false;
    var t = cand.text;
    var cutLen = Math.max(10, Math.floor(t.length * 0.86));
    var head = t.slice(0, cutLen);
    var sp = head.lastIndexOf(' ');
    if (sp > cutLen * 0.6) head = head.slice(0, sp);
    head = head.replace(/[\s,·、]+$/, '').replace(/[.。]$/, '');
    cand.text = head + '…';
    return true;
  }

  /* ------------------------------------------------------- 프리미티브 */
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function R(x, y, w, h, fill, radius, line) {
    return { t: 'rect', x: r3(x), y: r3(y), w: r3(w), h: r3(h), fill: hx(fill), radius: radius || 0, line: line || null };
  }
  function E(x, y, w, h, fill, line) {
    return { t: 'ellipse', x: r3(x), y: r3(y), w: r3(w), h: r3(h), fill: fill ? hx(fill) : null, line: line || null };
  }
  function padOf(prim) { return typeof prim.pad === 'number' ? prim.pad : (prim.fill ? 0.2 : 0); }
  function T(x, y, w, h, paras, opt) {
    opt = opt || {};
    return {
      t: 'text', x: r3(x), y: r3(y), w: r3(w), h: r3(h), paras: paras || [],
      anchor: opt.anchor || 't', fill: opt.fill ? hx(opt.fill) : null,
      radius: opt.radius || 0, line: opt.line || null, pad: opt.pad !== undefined ? opt.pad : undefined,
      dev: opt.dev || null, isTitle: !!opt.isTitle, grow: opt.grow || ''
    };
  }
  function run(text, size, color, o) {
    o = o || {};
    return { text: String(text === null || text === undefined ? '' : text), size: size, color: hx(color), bold: !!o.bold, italic: !!o.italic, spc: o.spc || 0, font: o.font || 'body', marker: !!o.marker };
  }
  function para(runs, o) {
    o = o || {};
    return { runs: Array.isArray(runs) ? runs : [runs], align: o.align || 'l', line: o.line || 1.22, before: o.before || 0, after: o.after === undefined ? 0 : o.after, edit: o.edit || null };
  }
  function P(text, size, color, o) { return para([run(text, size, color, o)], o); }

  /* ----------------------------------------------------- 공통 머리말/꼬리말 */
  function titleSize(text, wIn, hIn, base, min) {
    var wpt = wIn * 72, hpt = hIn * 72;
    for (var s = base; s >= min; s -= 0.5) {
      var lines = countLines(text, wpt, s, 1);
      if (lines <= 2 && lines * s * 1.2 * 1.04 <= hpt + 0.5) return s;
    }
    return min;
  }
  function cut(s, n) {
    s = String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1).replace(/\s+$/, '') + '…' : s;
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function header(prims, slide, deck, page, total, th) {
    var eyebrow = cut(slide.eyebrow || '', 60);
    prims.push(T(0.6, 0.40, 9.4, 0.24, [P(eyebrow, 9, th.accent, { bold: true, spc: 110, font: 'body' })]));
    prims.push(T(10.7, 0.40, 2.033, 0.24, [para([run(pad2(page) + ' / ' + pad2(total), 9, th.soft)], { align: 'r' })]));
    var ts = titleSize(slide.title || '', 12.133, 0.74, 22, 15);
    prims.push(T(0.6, 0.66, 12.133, 0.74, [para([run(slide.title || '', ts, th.ink, { bold: true, font: 'head' })], { line: 1.04, edit: { path: 'title' } })], { isTitle: true }));
    prims.push(R(0.6, 1.43, 0.66, 0.055, th.accent, 0));
    /* 꼬리말 */
    prims.push(R(0.6, 7.0, 12.133, 0.01, th.border, 0));
    prims.push(T(0.6, 7.06, 9.4, 0.24, [P(cut(deck.footer || deck.title || '', 78), 7.5, th.soft)]));
    if (deck.author) prims.push(T(10.7, 7.06, 2.033, 0.24, [para([run(cut(deck.author, 24), 7.5, th.soft)], { align: 'r' })]));
    var srcW = slide.badge ? 9.55 : 12.133, srcCut = slide.badge ? 86 : 122;
    if (slide.source) prims.push(T(0.6, 6.66, srcW, 0.24, [P(cut(slide.source, srcCut), 7.5, th.soft)]));
    if (slide.badge) {
      var bprim = T(10.45, 6.62, 2.283, 0.27, [P(cut(slide.badge, 22), 7.5, th.accent, { bold: true })],
        { fill: th.insightFill, radius: 0.3, anchor: 'ctr' });
      bprim.pad = 0.03; bprim.paras[0].align = 'ctr';
      prims.push(bprim);
    }
  }

  /* ------------------------------------------------------------ 표지 */
  function layoutCover(slide, deck, page, total, th) {
    var prims = [];
    prims.push(E(10.3, 0.55, 2.85, 2.85, th.coverSoft, null));
    prims.push(E(10.75, 4.35, 2.4, 2.4, mix(th.coverBg, th.coverInk, 0.055), null));
    prims.push(E(9.35, 0.95, 0.34, 0.34, th.accent2, null));
    var badgeTxt = slide.badge || (deck.purpose && deck.purpose.label) || '발표 자료';
    var badge = T(0.9, 0.72, Math.min(3.6, Math.max(1.5, 0.35 + badgeTxt.length * 0.13)), 0.36, [P(badgeTxt, 8.5, th.coverInk, { bold: true, spc: 60 })],
      { fill: mix(th.coverBg, th.coverInk, 0.14), radius: 0.35, anchor: 'ctr' });
    badge.pad = 0.06; badge.paras[0].align = 'ctr';
    prims.push(badge);
    prims.push(T(0.9, 2.0, 9.2, 0.32, [P(cut(slide.eyebrow || '', 58), 11, th.coverMuted, { bold: true, spc: 60 })]));
    var ts = titleSize(slide.title || '', 9.15, 1.86, 46, 26);
    prims.push(T(0.9, 2.42, 9.15, 1.86, [para([run(slide.title || '', ts, th.coverInk, { bold: true, font: 'head' })], { line: 1.06, edit: { path: 'title' } })], { anchor: 't', isTitle: true }));
    prims.push(R(0.9, 4.42, 0.9, 0.05, th.accent2, 0));
    if (slide.subtitle) {
      prims.push(T(0.9, 4.62, 8.4, 0.8, [para([run(slide.subtitle, 14, th.coverMuted)], { line: 1.38, edit: { path: 'subtitle' } })]));
    }
    prims.push(R(0.9, 5.98, 7.4, 0.012, th.coverLine, 0));
    var meta = [deck.date, deck.author, total + '장'].filter(Boolean).join('  ·  ');
    prims.push(T(0.9, 6.16, 8.5, 0.3, [P(cut(meta, 96), 9.5, th.coverMuted)]));
    prims.push(T(9.9, 6.16, 2.533, 0.3, [para([run(pad2(page) + ' / ' + pad2(total), 9.5, th.coverMuted)], { align: 'r' })]));
    return { bg: th.coverBg, prims: prims, layout: 'cover' };
  }

  /* -------------------------------------------------------- KPI 요약 */
  function layoutKpi(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var kpis = (slide.kpis || []).slice(0, 4);
    var n = Math.max(1, kpis.length);
    var gap = n >= 4 ? 0.2 : 0.22;
    var w = (12.133 - gap * (n - 1)) / n;
    var big = n >= 4 ? 25 : 30;
    var y = 1.64, h = 1.95;
    kpis.forEach(function (k, i) {
      var x = 0.6 + i * (w + gap);
      var val = String(k.value === null || k.value === undefined ? '—' : k.value);
      var mainVal = val, unitVal = String(k.unit || '');
      if (!unitVal) {
        var m = val.match(/^([0-9][0-9,.%％]*)\s*(.*)$/);
        if (m) { mainVal = m[1]; unitVal = m[2]; }
      }
      var runs = [run(mainVal, big, th.ink, { bold: true, font: 'head' })];
      if (unitVal) runs.push(run(' ' + unitVal, Math.round(big * 0.46), th.soft, { bold: true }));
      prims.push(T(x, y, w, h, [
        para([run(cut(k.label || '', 30), 9.5, th.accent, { bold: true, spc: 20 })], { after: 6, edit: { path: 'kpis.' + i + '.label' } }),
        para(runs, { after: 5, line: 1.05, edit: { path: 'kpis.' + i + '.value' } }),
        para([run(cut(k.note || '', 52), 8.5, th.soft)], { line: 1.26, edit: { path: 'kpis.' + i + '.note' } })
      ], { fill: th.card, radius: 0.06, pad: 0.2, grow: 'kpi' }));
    });
    var bandY = 3.78, bandH = 2.78;
    prims.push(R(0.6, bandY, 12.133, bandH, th.insightFill, 0.06, null));
    prims.push(T(0.86, bandY + 0.17, 6.0, 0.28, [P(slide.insightTitle || '핵심 메시지', 10, th.accent, { bold: true, spc: 80 })]));
    var bullets = (slide.bullets || []).slice(0, 4);
    var bParas = bullets.map(function (b, i) {
      return para([run('▪  ', 10, th.accent, { bold: true, marker: true }), run(b, 12.5, th.ink)], { after: 9, line: 1.28, edit: { path: 'bullets.' + i } });
    });
    prims.push(T(0.86, bandY + 0.52, 11.6, bandH - 0.7, bParas, { grow: 'bullets' }));
    return { bg: th.bg, prims: prims, layout: 'kpi-summary' };
  }

  /* -------------------------------------------------- 카드 그리드 */
  function layoutCards(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var cards = (slide.cards || []).slice(0, 4);
    var n = cards.length;
    /* 사용자가 고른 열 수(2·3열)를 따른다. 지정이 없으면 장수에 맞춘다 */
    var want = Number(slide.cols) || 0;
    var cols = n <= 1 ? 1 : (n === 2 ? 2 : (want === 2 || want === 3 ? want : (n === 3 ? 3 : 2)));
    var rows = Math.ceil(n / cols) || 1;
    var gap = 0.22;
    var w = (12.133 - gap * (cols - 1)) / cols;
    var top = 1.64, areaH = 4.92;
    var h = rows === 1 ? areaH : (areaH - gap) / 2;
    var layoutName = cols === 2 && rows === 1 ? 'cards-2col' : (cols === 3 ? 'cards-3col' : (cols === 1 ? 'cards-1col' : 'cards-2x2'));
    var titleSizePt = cols === 3 ? 14 : (rows === 2 ? 13.5 : 15.5);
    var bodySizePt = cols === 3 ? (rows === 2 ? 9 : 10) : (rows === 2 ? 9.5 : 10.5);
    cards.forEach(function (c, i) {
      var col = i % cols, row = Math.floor(i / cols);
      var x = 0.6 + col * (w + gap), y = top + row * (h + gap);
      /* 마지막 줄에 한 장만 남으면 줄 전체를 쓴다 (빈칸 방지) */
      var cw = (i === n - 1 && col === 0 && cols > 1) ? 12.133 : w;
      var ps = [];
      ps.push(para([run(pad2(c.no || (i + 1)) + '  ·  ' + cut(c.tag || 'POINT', 18), 9, th.accent, { bold: true, spc: 70 })], { after: 7 }));
      ps.push(para([run(c.title || '', titleSizePt, th.ink, { bold: true, font: 'head' })], { after: 7, line: 1.14, edit: { path: 'cards.' + i + '.title' } }));
      if (c.metric) {
        ps.push(para([run(c.metric, cols === 3 ? 21 : 25, th.accent, { bold: true, font: 'head' }), run(c.metricUnit ? ' ' + c.metricUnit : '', 11, th.soft, { bold: true })], { after: 4 }));
      }
      var body = Array.isArray(c.bullets) && c.bullets.length ? c.bullets : (c.body ? [c.body] : []);
      body.slice(0, 4).forEach(function (b, bi) {
        if (Array.isArray(c.bullets) && c.bullets.length) {
          ps.push(para([run('▪  ', bodySizePt - 0.5, th.accent, { bold: true, marker: true }), run(b, bodySizePt, th.ink)],
            { after: 5, line: 1.3, edit: { path: 'cards.' + i + '.bullets.' + bi } }));
        } else {
          ps.push(para([run(b, bodySizePt, th.ink)], { line: 1.34, after: 4, edit: { path: 'cards.' + i + '.body' } }));
        }
      });
      if (c.foot) ps.push(para([run(cut(c.foot, 40), 8.5, th.soft, { bold: true })], { before: 6, line: 1.2 }));
      prims.push(T(x, y, cw, h, ps, { fill: th.card, radius: 0.06, pad: cols === 3 ? 0.26 : 0.3, grow: 'cards' }));
      /* 카드 상단 포인트 라인 */
      prims.push(R(x + 0.3, y, 0.52, 0.045, th.accent, 0));
    });
    return { bg: th.bg, prims: prims, layout: layoutName };
  }

  /* -------------------------------------------------- 차트 + 인사이트 */
  function layoutChart(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var ch = slide.chart || {};
    prims.push(R(0.6, 1.64, 7.6, 4.92, th.card, 0.06, null));
    prims.push(T(0.86, 1.82, 7.08, 0.32, [P(cut(ch.title || '핵심 지표', 52), 10.5, th.ink, { bold: true })]));
    prims.push({ t: 'chart', x: 0.82, y: 2.22, w: 7.16, h: 3.86, chart: ch });
    if (ch.unitNote) prims.push(T(0.86, 6.16, 7.08, 0.24, [P(cut(ch.unitNote, 92), 7.5, th.soft)]));
    prims.push(R(8.38, 1.64, 4.353, 4.92, th.insightFill, 0.06, null));
    prims.push(T(8.64, 1.84, 3.8, 0.28, [P(slide.insightTitle || '인사이트', 10, th.accent, { bold: true, spc: 80 })]));
    var ins = (slide.insights || []).slice(0, 3);
    var hasCallout = !!(slide.callout && slide.callout.value);
    var insParas = ins.map(function (b, i) {
      return para([run('▪  ', 9.5, th.accent, { bold: true, marker: true }), run(b, 10.5, th.ink)], { after: 9, line: 1.32, edit: { path: 'insights.' + i } });
    });
    prims.push(T(8.64, 2.24, 3.83, hasCallout ? 2.62 : 3.95, insParas, { grow: 'ins' }));
    if (hasCallout) {
      prims.push(R(8.64, 4.92, 3.83, 0.012, th.border, 0));
      prims.push(T(8.64, 5.04, 3.83, 0.64, [para([run(slide.callout.value, 26, th.accent, { bold: true, font: 'head' })], { line: 1.05 })]));
      prims.push(T(8.64, 5.7, 3.83, 0.68, [para([run(cut(slide.callout.label || '', 56), 9, th.soft)], { line: 1.25 })], { grow: 'callout' }));
    }
    return { bg: th.bg, prims: prims, layout: 'chart-insight' };
  }

  /* ------------------------------------------------------- 비교표 */
  function layoutTable(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var tb = slide.table || { headers: [], rows: [] };
    var headers = (tb.headers || []).slice(0, 6);
    var nCols = Math.max(1, headers.length);
    var rows = (tb.rows || []).slice(0, 6).map(function (r) { return r.slice(0, nCols); });
    var weights = tb.weights && tb.weights.length === nCols ? tb.weights : [1.5].concat(new Array(nCols - 1).fill(1));
    var nRows = rows.length + 1;
    var insight = (slide.insights || []).slice(0, 3);
    var hasInsight = insight.length > 0;
    var top = 1.66;
    var maxTableH = hasInsight ? 3.34 : 4.5;
    var headH = 0.46;
    var rowH = Math.min(0.78, Math.max(0.44, (maxTableH - headH) / Math.max(1, rows.length)));
    var tableH = headH + rows.length * rowH;
    /* 모든 칸이 한 줄에 들어가면 표 글자를 12pt 로 키운다 */
    var wSum = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
    var roomy = [headers].concat(rows).every(function (r) {
      return r.every(function (c, i) { return textW(c, 12) <= (12.133 * weights[i] / wSum - 0.24) * 72; });
    });
    /* 칸마다 두 줄까지 보여 주고, 그래도 넘치면 줄인다. 화면과 .pptx 가 같은 글을 쓴다 */
    var hs = roomy ? 11.5 : 10, bs = roomy ? 12 : 10.5;
    function fitCell(c, i, size, hIn) {
      var t = String(c === undefined || c === null ? '' : c), wpt = (12.133 * weights[i] / wSum - 0.26) * 72 * 0.96;
      var max = Math.max(1, Math.floor((hIn - 0.08) * 72 / (size * 1.25)));
      if (countLines(t, wpt, size, 1) <= max) return t;
      while (t.length > 2 && countLines(t + '…', wpt, size, 1) > max) t = t.slice(0, -1);
      return t.replace(/\s+$/, '') + '…';
    }
    headers = headers.map(function (c, i) { return fitCell(c, i, hs, headH); });
    rows = rows.map(function (r) { return r.map(function (c, i) { return fitCell(c, i, bs, rowH); }); });
    prims.push({
      t: 'table', x: 0.6, y: top, w: 12.133, h: r3(tableH),
      rows: [headers].concat(rows), weights: weights,
      headH: headH, rowH: rowH, headFill: th.accent, headInk: th.onAccent,
      rowFill: th.card, altFill: th.band, line: th.border, ink: th.ink,
      headSize: hs, size: bs, aligns: tb.aligns || null,
      editBase: 'table', headerRow: true
    });
    var afterY = top + tableH + 0.22;
    if (hasInsight) {
      var bandH = Math.min(1.78, Math.max(1.3, 6.56 - afterY));
      var noteH = tb.note ? 0.34 : 0;
      prims.push(R(0.6, afterY, 12.133, bandH, th.insightFill, 0.06, null));
      prims.push(T(0.86, afterY + 0.12, 3.4, 0.26, [P(slide.insightTitle || '해석', 9.5, th.accent, { bold: true, spc: 80 })]));
      var ps = insight.map(function (b, i) {
        return para([run('▪  ', 9.5, th.accent, { bold: true, marker: true }), run(b, 10.5, th.ink)], { after: 5, line: 1.26, edit: { path: 'insights.' + i } });
      });
      prims.push(T(0.86, afterY + 0.42, 11.6, bandH - 0.5 - noteH, ps, { grow: 'ins' }));
      if (tb.note) prims.push(T(0.86, afterY + bandH - 0.33, 11.6, 0.24, [P(cut(tb.note, 140), 7.5, th.soft)]));
    } else if (tb.note) {
      prims.push(T(0.6, afterY, 12.133, 0.24, [P(cut(tb.note, 120), 8.5, th.soft)]));
    }
    return { bg: th.bg, prims: prims, layout: 'comparison-table' };
  }

  /* ---------------------------------------------------- 타임라인/로드맵 */
  function layoutTimeline(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var items = (slide.timeline || []).slice(0, 4);
    var n = Math.max(1, items.length);
    var gap = n === 4 ? 0.24 : 0.26;
    var w = (12.133 - gap * (n - 1)) / n;
    prims.push(R(0.6, 2.36, 12.133, 0.035, th.border, 0));
    items.forEach(function (it, i) {
      var x = 0.6 + i * (w + gap);
      var pillW = Math.min(w, 1.72);
      var pill = T(x, 1.72, pillW, 0.34, [P(cut(it.when || ('STEP ' + (i + 1)), 22), 9, th.accent, { bold: true, spc: 30 })],
        { fill: th.insightFill, radius: 0.35, anchor: 'ctr', pad: 0.08 });
      pill.paras[0].align = 'ctr';
      prims.push(pill);
      prims.push(E(x, 2.268, 0.22, 0.22, th.accent, null));
      var ps = [
        para([run(pad2(i + 1), 9, th.accent, { bold: true, spc: 60 })], { after: 5 }),
        para([run(it.title || '', n === 4 ? 13.5 : 15, th.ink, { bold: true, font: 'head' })], { after: 6, line: 1.14, edit: { path: 'timeline.' + i + '.title' } }),
        para([run(it.body || '', n === 4 ? 9.5 : 10, th.ink)], { line: 1.36, edit: { path: 'timeline.' + i + '.body' } })
      ];
      prims.push(T(x, 2.66, w, 3.9, ps, { fill: th.card, radius: 0.06, pad: 0.24, grow: 'steps' }));
    });
    return { bg: th.bg, prims: prims, layout: 'timeline-roadmap' };
  }

  /* ---------------------------------------------------------- 사진 */
  function layoutPhoto(slide, deck, page, total, th) {
    var prims = [];
    header(prims, slide, deck, page, total, th);
    var im = slide.image || {};
    var ratio = (Number(im.width) || 4) / (Number(im.height) || 3);
    var text = slide.caption || '';
    var boxW = text ? 7.9 : 12.133, boxH = 4.92;
    var w = boxW, h = w / ratio;
    if (h > boxH) { h = boxH; w = h * ratio; }
    var ix = 0.6 + (boxW - w) / 2, iy = 1.64 + (boxH - h) / 2;
    prims.push(R(0.6, 1.64, boxW, boxH, th.card, 0, null));
    prims.push({ t: 'image', x: r3(ix), y: r3(iy), w: r3(w), h: r3(h), src: im.dataUrl || '', alt: im.name || '첨부 사진' });
    if (text) {
      prims.push(T(8.72, 1.64, 4.013, boxH, [
        P(slide.insightTitle || '사진 설명', 10, th.accent, { bold: true, spc: 80, after: 9 }),
        para([run(text, 12, th.ink)], { line: 1.4, edit: { path: 'caption' } })
      ], { fill: th.insightFill, radius: 0.06, pad: 0.28 }));
    }
    return { bg: th.bg, prims: prims, layout: 'photo' };
  }

  /* ------------------------------------------------------ 마무리 액션 */
  function layoutClosing(slide, deck, page, total, th) {
    var prims = [];
    prims.push(E(10.3, 0.55, 2.85, 2.85, th.coverSoft, null));
    prims.push(E(10.8, 4.55, 2.4, 2.4, mix(th.coverBg, th.coverInk, 0.055), null));
    prims.push(T(0.9, 0.72, 6.0, 0.3, [P(cut(slide.eyebrow || 'NEXT STEP', 40), 10, th.coverMuted, { bold: true, spc: 90 })]));
    var ts = titleSize(slide.title || '', 9.3, 1.5, 34, 22);
    prims.push(T(0.9, 1.22, 9.3, 1.5, [para([run(slide.title || '', ts, th.coverInk, { bold: true, font: 'head' })], { line: 1.06, edit: { path: 'title' } })], { isTitle: true }));
    if (slide.subtitle) prims.push(T(0.9, 2.82, 9.3, 0.72, [para([run(slide.subtitle, 13.5, th.coverMuted)], { line: 1.36, edit: { path: 'subtitle' } })]));
    var actions = (slide.actions || slide.cards || []).slice(0, 4);
    var n = Math.max(1, actions.length);
    var gap = n >= 4 ? 0.18 : 0.22;
    var w = (11.533 - gap * (n - 1)) / n;
    actions.forEach(function (a, i) {
      var x = 0.9 + i * (w + gap);
      var ps = [
        para([run(pad2(i + 1), 10, th.accent2, { bold: true, spc: 60 })], { after: 5 }),
        para([run(a.title || '', n >= 4 ? 12.5 : 14, th.coverInk, { bold: true, font: 'head' })], { after: 5, line: 1.14, edit: { path: 'actions.' + i + '.title' } }),
        para([run(a.body || '', 9, th.coverMuted)], { line: 1.3, edit: { path: 'actions.' + i + '.body' } })
      ];
      prims.push(T(x, 3.78, w, 1.95, ps, { fill: th.coverSoft, radius: 0.06, pad: 0.22, grow: 'actions' }));
    });
    prims.push(R(0.9, 6.16, 11.533, 0.012, th.coverLine, 0));
    var meta = [deck.title, deck.date].filter(Boolean).join('  ·  ');
    prims.push(T(0.9, 6.32, 8.6, 0.3, [P(cut(meta, 84), 9, th.coverMuted)]));
    prims.push(T(9.9, 6.32, 2.533, 0.3, [para([run(pad2(page) + ' / ' + pad2(total), 9, th.coverMuted)], { align: 'r' })]));
    return { bg: th.coverBg, prims: prims, layout: 'closing-action' };
  }

  var LAYOUTS = {
    cover: layoutCover, kpi: layoutKpi, cards: layoutCards,
    chart: layoutChart, table: layoutTable, timeline: layoutTimeline, photo: layoutPhoto, closing: layoutClosing
  };

  function layoutSlide(slide, deck, index, theme) {
    var th = typeof theme === 'string' ? themeFor(theme) : (theme && theme.accent ? theme : themeFor(deck.themeId));
    var total = deck.slides.length;
    var page = index + 1;
    var type = slide.type || 'cards';
    var fn = LAYOUTS[type] || layoutCards;
    var out = fn(slide, deck, page, total, th);
    /* 모든 텍스트 프리미티브에 넘침 방지 적용 */
    growGroups(out.prims);
    out.prims.forEach(function (p) { if (p.t === 'text') ensureFit(p); });
    out.page = page;
    return out;
  }

  function layoutDeck(deck, theme) {
    var th = typeof theme === 'string' ? themeFor(theme) : (theme && theme.accent ? theme : themeFor(deck.themeId));
    return (deck.slides || []).map(function (s, i) { return layoutSlide(s, deck, i, th); });
  }

  function slideText(slide) {
    if (!slide) return '';
    var parts = [slide.title, slide.subtitle, slide.eyebrow, slide.source, slide.insightTitle, slide.caption];
    (slide.kpis || []).forEach(function (k) { parts.push(k.label, k.value, k.unit, k.note); });
    (slide.bullets || []).forEach(function (b) { parts.push(b); });
    (slide.insights || []).forEach(function (b) { parts.push(b); });
    (slide.cards || []).forEach(function (c) {
      parts.push(c.tag, c.title, c.body, c.metric, c.foot);
      (c.bullets || []).forEach(function (b) { parts.push(b); });
    });
    (slide.timeline || []).forEach(function (t) { parts.push(t.when, t.title, t.body); });
    (slide.actions || []).forEach(function (a) { parts.push(a.title, a.body); });
    if (slide.chart) {
      parts.push(slide.chart.title, slide.chart.unitNote, slide.chart.caption);
      (slide.chart.cats || []).forEach(function (c) { parts.push(String(c)); });
      (slide.chart.series || []).forEach(function (s) {
        parts.push(s.name);
        (s.values || []).forEach(function (v) { parts.push(String(v)); });
      });
    }
    if (slide.callout) parts.push(slide.callout.value, slide.callout.label);
    if (slide.table) {
      parts.push(slide.table.note);
      (slide.table.headers || []).forEach(function (h) { parts.push(String(h)); });
      (slide.table.rows || []).forEach(function (r) { (r || []).forEach(function (c) { parts.push(String(c)); }); });
    }
    return parts.filter(function (x) { return x !== undefined && x !== null && x !== ''; }).join(' ');
  }

  /* ------------------------------------------------------ 배치 자가점검 */
  function intersect(a, b, eps) {
    var e = eps === undefined ? 0.01 : eps;
    return a.x + e < b.x + b.w && b.x + e < a.x + a.w && a.y + e < b.y + b.h && b.y + e < a.y + a.h;
  }
  function checkGeometry(layouts) {
    var bounds = [];
    var overlaps = [];
    var overflows = [];
    layouts.forEach(function (lay, si) {
      var content = [];
      lay.prims.forEach(function (p, pi) {
        if (p.x < -0.001 || p.y < -0.001 || p.x + p.w > SLIDE_W + 0.001 || p.y + p.h > SLIDE_H + 0.001) {
          bounds.push({ slide: si + 1, prim: pi, t: p.t, x: p.x, y: p.y, w: p.w, h: p.h });
        }
        if (p.t === 'rect' || p.t === 'ellipse') return; /* 장식·배경 도형 */
        content.push({ p: p, pi: pi });
        if (p.t === 'text') {
          var pad = padOf(p);
          var need = measureParas(p.paras, (p.w - 2 * pad) * 72, 1);
          var avail = (p.h - 2 * pad) * 72;
          if (need > avail + 1.0) overflows.push({ slide: si + 1, prim: pi, need: Math.round(need), avail: Math.round(avail) });
        }
      });
      for (var i = 0; i < content.length; i++) {
        for (var j = i + 1; j < content.length; j++) {
          if (intersect(content[i].p, content[j].p, 0.015)) {
            overlaps.push({ slide: si + 1, a: content[i].pi, b: content[j].pi, at: [content[i].p.x, content[i].p.y, content[j].p.x, content[j].p.y] });
          }
        }
      }
    });
    return { bounds: bounds, overlaps: overlaps, overflows: overflows, ok: !bounds.length && !overlaps.length && !overflows.length };
  }

  /* ====================================================== HTML 렌더러 */
  function el(tag, cls, style) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (style) { for (var k in style) if (Object.prototype.hasOwnProperty.call(style, k)) d.style[k] = style[k]; }
    return d;
  }
  function fontStack(kind) {
    if (kind === 'serif') return "Georgia, 'Times New Roman', 'Nanum Myeongjo', 'Batang', serif";
    if (kind === 'mono') return "'Consolas', 'D2Coding', 'Courier New', monospace";
    if (kind === 'display') return "'Arial Black', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
    return "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Segoe UI', sans-serif";
  }
  function px(v) { return Math.round(v * PX * 100) / 100 + 'px'; }

  function valueAt(slide, path) {
    return String(path).split('.').reduce(function (o, k) { return o === undefined || o === null ? undefined : o[k]; }, slide);
  }
  /* 칸 하나를 편집 가능하게 만든다.
     · 화면에는 '…'로 줄어 보여도, 누르면 원래 글 전체가 나온다 (줄어든 글이 저장되지 않게)
     · 바뀐 것이 없으면 저장하지 않는다 · Enter 저장 · Esc 취소 */
  function makeEditable(node, path, slide, onEdit) {
    var shown = '', base = '', cancelled = false;
    function read() { return String(node.textContent || '').replace(/\s+/g, ' ').trim(); }
    node.setAttribute('data-edit', path);
    node.setAttribute('contenteditable', 'true');
    node.setAttribute('spellcheck', 'false');
    node.setAttribute('tabindex', '0');
    node.setAttribute('role', 'textbox');
    node.classList.add('sd-editable');
    node.addEventListener('focus', function () {
      cancelled = false;
      shown = node.textContent;
      var full = valueAt(slide, path);
      if (typeof full === 'string' && /…$/.test(shown.trim()) && full.trim() !== shown.trim()) node.textContent = full;
      base = read();
    });
    node.addEventListener('blur', function () {
      var now = read();
      if (cancelled || now === base) { if (node.textContent !== shown && shown) node.textContent = shown; return; }
      base = now;
      onEdit(path, now);
    });
    node.addEventListener('keydown', function (ev) {
      if (ev.isComposing) return;
      if (ev.key === 'Enter') { ev.preventDefault(); node.blur(); }
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelled = true; node.blur(); }
    });
    node.addEventListener('paste', function (ev) {
      var t = ev.clipboardData && ev.clipboardData.getData('text/plain');
      if (t === undefined || t === null || !document.execCommand) return;
      ev.preventDefault();
      document.execCommand('insertText', false, t.replace(/\s+/g, ' '));
    });
  }

  function renderTextPrim(p, th, slide, onEdit) {
    var d = el('div', 'sd-text');
    d.style.left = px(p.x); d.style.top = px(p.y); d.style.width = px(p.w); d.style.height = px(p.h);
    var pad = padOf(p);
    d.style.padding = px(pad);
    if (p.fill) { d.style.background = '#' + p.fill; }
    if (p.radius) d.style.borderRadius = (p.radius >= 0.3 ? '999px' : px(p.radius));
    if (p.line) d.style.border = '1px solid #' + p.line;
    d.style.display = 'flex'; d.style.flexDirection = 'column';
    d.style.justifyContent = p.anchor === 'ctr' ? 'center' : (p.anchor === 'b' ? 'flex-end' : 'flex-start');
    d.style.overflow = 'hidden';
    d.style.boxSizing = 'border-box';
    (p.paras || []).forEach(function (pa) {
      var pd = el('div', 'sd-p');
      var lineH = String((pa.line || 1.22) * 1.2);
      var maxSize = 8;
      (pa.runs || []).forEach(function (r) { if ((r.size || 10) > maxSize) maxSize = r.size || 10; });
      pd.style.textAlign = pa.align === 'ctr' ? 'center' : (pa.align === 'r' ? 'right' : 'left');
      pd.style.marginTop = (pa.before || 0) / 72 * PX + 'px';
      pd.style.marginBottom = (pa.after || 0) / 72 * PX + 'px';
      pd.style.fontSize = maxSize * (PX / 72) + 'px';
      pd.style.lineHeight = lineH;
      pd.style.minHeight = maxSize * lineH * (PX / 72) + 'px';
      var editRuns = (pa.runs || []).filter(function (r) { return !r.marker; });
      var wholeEdit = !!(pa.edit && onEdit && editRuns.length > 1);
      (pa.runs || []).forEach(function (r) {
        var sp = el('span');
        sp.textContent = r.text;
        sp.style.fontSize = r.size * (PX / 72) + 'px';
        sp.style.color = '#' + (r.color || th.ink);
        sp.style.fontWeight = r.bold ? '700' : '400';
        sp.style.fontStyle = r.italic ? 'italic' : 'normal';
        sp.style.fontFamily = fontStack(r.font || 'body');
        sp.style.lineHeight = lineH;
        if (r.spc) sp.style.letterSpacing = (r.spc / 100) * (PX / 72) + 'px';
        sp.style.whiteSpace = 'pre-wrap';
        if (pa.edit && onEdit && !wholeEdit && !r.marker && r.text !== '▪  ') {
          makeEditable(sp, pa.edit.path, slide, onEdit);
        }
        pd.appendChild(sp);
      });
      if (wholeEdit) makeEditable(pd, pa.edit.path, slide, onEdit);
      d.appendChild(pd);
    });
    return d;
  }

  function fmtNum(v) {
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    if (Math.abs(n) >= 1000) return n.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
    if (Math.abs(n) >= 100) return String(Math.round(n));
    if (Math.abs(n) >= 10) return String(Math.round(n * 10) / 10);
    return String(Math.round(n * 100) / 100);
  }

  /* 프리뷰용 SVG 차트 — pptx 네이티브 차트와 같은 데이터·색을 쓴다 */
  function chartSvg(prim, th) {
    var ch = prim.chart || {};
    var W = Math.round(prim.w * PX), H = Math.round(prim.h * PX);
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.classList.add('sd-chart');
    function add(tag, attrs, text) {
      var n = document.createElementNS(NS, tag);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (text !== undefined) n.textContent = text;
      svg.appendChild(n);
      return n;
    }
    var cats = (ch.cats || []).map(String);
    var series = (ch.series || []).filter(function (s) { return s && Array.isArray(s.values); });
    if (!cats.length || !series.length) return svg;
    var pal = th.chart;
    var type = ch.type || 'col';
    var ink = '#' + th.ink, soft = '#' + th.soft, grid = '#' + th.border;
    var legendPos = ch.legend === undefined ? ((type === 'pie' || type === 'doughnut') ? 'right' : 'bottom') : ch.legend;
    var showLegend = legendPos !== 'none';

    if (type === 'pie' || type === 'doughnut') {
      var vals = (series[0].values || []).map(Number);
      var total = vals.reduce(function (a, b) { return a + (isFinite(b) ? b : 0); }, 0) || 1;
      var legendW = showLegend ? Math.min(190, W * 0.42) : 0;
      var cw = W - legendW, cx = cw / 2, cy = H / 2, R0 = Math.min(cw, H) * 0.42, R1 = type === 'doughnut' ? R0 * 0.58 : 0;
      var ang = -Math.PI / 2;
      vals.forEach(function (v, i) {
        var frac = (isFinite(v) ? v : 0) / total;
        var a2 = ang + frac * Math.PI * 2;
        var large = (a2 - ang) > Math.PI ? 1 : 0;
        var x1 = cx + R0 * Math.cos(ang), y1 = cy + R0 * Math.sin(ang);
        var x2 = cx + R0 * Math.cos(a2), y2 = cy + R0 * Math.sin(a2);
        var d;
        if (R1 > 0) {
          var x3 = cx + R1 * Math.cos(a2), y3 = cy + R1 * Math.sin(a2);
          var x4 = cx + R1 * Math.cos(ang), y4 = cy + R1 * Math.sin(ang);
          d = 'M' + x1 + ' ' + y1 + ' A' + R0 + ' ' + R0 + ' 0 ' + large + ' 1 ' + x2 + ' ' + y2 +
            ' L' + x3 + ' ' + y3 + ' A' + R1 + ' ' + R1 + ' 0 ' + large + ' 0 ' + x4 + ' ' + y4 + ' Z';
        } else {
          d = 'M' + cx + ' ' + cy + ' L' + x1 + ' ' + y1 + ' A' + R0 + ' ' + R0 + ' 0 ' + large + ' 1 ' + x2 + ' ' + y2 + ' Z';
        }
        add('path', { d: d, fill: '#' + pal[i % pal.length], stroke: '#' + th.card, 'stroke-width': 2 });
        if (frac > 0.06) {
          var mid = (ang + a2) / 2, lr = R1 ? (R0 + R1) / 2 : R0 * 0.64;
          add('text', { x: cx + lr * Math.cos(mid), y: cy + lr * Math.sin(mid) + 4, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#FFFFFF' },
            Math.round(frac * 100) + '%');
        }
        ang = a2;
      });
      if (showLegend) {
        var lx = cw + 8, ly = Math.max(18, cy - vals.length * 11);
        cats.forEach(function (c, i) {
          add('rect', { x: lx, y: ly + i * 22 - 9, width: 10, height: 10, rx: 2, fill: '#' + pal[i % pal.length] });
          add('text', { x: lx + 16, y: ly + i * 22, 'font-size': 11.5, fill: ink }, cut(c, 12) + '  ' + fmtNum(vals[i]));
        });
      }
      return svg;
    }

    var legendH = showLegend ? 24 : 0;
    var ml = type === 'bar' ? 76 : 58, mr = 14, mt = 18, mb = 30 + legendH;
    var pw = W - ml - mr, ph = H - mt - mb;
    var all = [];
    series.forEach(function (s) { (s.values || []).forEach(function (v) { var n = Number(v); if (isFinite(n)) all.push(n); }); });
    var maxV = Math.max.apply(null, all.concat([0]));
    var minV = Math.min.apply(null, all.concat([0]));
    if (maxV === minV) maxV = minV + 1;
    if (type === 'bar') {
      /* 가로 막대: 카테고리를 y축에 */
      var nC = cats.length, nS = series.length;
      var rowH = ph / Math.max(1, nC);
      var barH = Math.max(6, Math.min(26, (rowH - 8) / nS));
      /* 축 라벨 */
      cats.forEach(function (c, i) {
        add('text', { x: ml - 8, y: mt + rowH * i + rowH / 2 + 4, 'text-anchor': 'end', 'font-size': 11, fill: soft }, cut(c, 8));
      });
      /* 음수는 0선 왼쪽으로 그린다 */
      var plotW = pw - 46, hasNeg = minV < 0;
      var x0 = ml + (hasNeg ? 40 : 0), unitW = (plotW - (hasNeg ? 40 : 0)) / (maxV - minV);
      var zeroX = x0 + (0 - minV) * unitW;
      if (hasNeg) add('line', { x1: zeroX, y1: mt, x2: zeroX, y2: mt + ph, stroke: grid, 'stroke-width': 1 });
      series.forEach(function (s, si) {
        (s.values || []).forEach(function (v, i) {
          var n = Number(v) || 0;
          var bw = Math.max(1, Math.abs(n) * unitW);
          var y = mt + rowH * i + (rowH - barH * nS) / 2 + si * barH;
          var bx0 = n < 0 ? zeroX - bw : zeroX;
          add('rect', { x: bx0, y: y, width: bw, height: barH - 2, rx: 2, fill: '#' + (s.color || pal[si % pal.length]) });
          add('text', { x: n < 0 ? bx0 - 5 : bx0 + bw + 5, y: y + barH / 2 + 2, 'text-anchor': n < 0 ? 'end' : 'start', 'font-size': 11, fill: ink }, fmtNum(n));
        });
      });
    } else if (type === 'line') {
      for (var g = 0; g <= 4; g++) {
        var gy = mt + ph * g / 4;
        add('line', { x1: ml, y1: gy, x2: ml + pw, y2: gy, stroke: grid, 'stroke-width': 1 });
        var gv = maxV - (maxV - minV) * g / 4;
        add('text', { x: ml - 8, y: gy + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: soft }, fmtNum(gv));
      }
      var stepX = pw / Math.max(1, cats.length - 1);
      cats.forEach(function (c, i) {
        add('text', { x: ml + stepX * i, y: mt + ph + 18, 'text-anchor': 'middle', 'font-size': 10.5, fill: soft }, cut(c, 8));
      });
      series.forEach(function (s, si) {
        var pts = (s.values || []).map(function (v, i) {
          var n = Number(v) || 0;
          var yy = mt + ph - (n - minV) / (maxV - minV) * ph;
          return [ml + stepX * i, yy];
        });
        add('polyline', { points: pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), fill: 'none', stroke: '#' + (s.color || pal[si % pal.length]), 'stroke-width': 3, 'stroke-linejoin': 'round' });
        pts.forEach(function (p) { add('circle', { cx: p[0], cy: p[1], r: 4.5, fill: '#' + (s.color || pal[si % pal.length]), stroke: '#FFFFFF', 'stroke-width': 1.5 }); });
      });
    } else {
      /* 세로 막대 (기본) */
      for (var g2 = 0; g2 <= 4; g2++) {
        var y2 = mt + ph * g2 / 4;
        add('line', { x1: ml, y1: y2, x2: ml + pw, y2: y2, stroke: grid, 'stroke-width': 1 });
        var val = maxV - (maxV - Math.min(0, minV)) * g2 / 4;
        add('text', { x: ml - 8, y: y2 + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: soft }, fmtNum(val));
      }
      var nC2 = cats.length, nS2 = series.length;
      var colW = pw / Math.max(1, nC2);
      var bw2 = Math.max(5, Math.min(36, (colW * 0.62) / nS2));
      var unitH = ph / (maxV - minV), baseY = mt + ph + minV * unitH;
      cats.forEach(function (c, i) {
        add('text', { x: ml + colW * i + colW / 2, y: mt + ph + 18, 'text-anchor': 'middle', 'font-size': 10.5, fill: soft }, cut(c, 9));
      });
      series.forEach(function (s, si) {
        (s.values || []).forEach(function (v, i) {
          var n = Number(v) || 0;
          var bh = Math.max(1, Math.abs(n) * unitH);
          var bx = ml + colW * i + colW / 2 - (bw2 * nS2) / 2 + si * bw2;
          var by = n < 0 ? baseY : baseY - bh;
          add('rect', { x: bx, y: by, width: bw2 - 2, height: bh, rx: 3, fill: '#' + (s.color || pal[si % pal.length]) });
          if (nC2 * nS2 <= 12) add('text', { x: bx + (bw2 - 2) / 2, y: n < 0 ? by + bh + 12 : by - 5, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: ink }, fmtNum(n));
        });
      });
    }
    if (showLegend) {
      var lxx = ml, lyy = H - 16;
      series.forEach(function (s, si) {
        var name = cut(s.name || ('값 ' + (si + 1)), 16);
        var tw = name.length * 11.5 + 26;
        add('rect', { x: lxx, y: lyy - 10, width: 10, height: 10, rx: 2, fill: '#' + (s.color || pal[si % pal.length]) });
        add('text', { x: lxx + 15, y: lyy, 'font-size': 11.5, fill: soft }, name);
        lxx += tw;
      });
    }
    return svg;
  }

  function renderTablePrim(p, th, slide, onEdit) {
    var wrap = el('div', 'sd-table');
    wrap.style.left = px(p.x); wrap.style.top = px(p.y); wrap.style.width = px(p.w); wrap.style.height = px(p.h);
    wrap.style.boxSizing = 'border-box';
    var tbl = el('table');
    tbl.style.width = '100%'; tbl.style.borderCollapse = 'collapse'; tbl.style.tableLayout = 'fixed';
    var totalW = (p.weights || []).reduce(function (a, b) { return a + b; }, 0) || 1;
    var cg = el('colgroup');
    (p.weights || []).forEach(function (wt) {
      var c = el('col'); c.style.width = (wt / totalW * 100) + '%'; cg.appendChild(c);
    });
    tbl.appendChild(cg);
    var rows = p.rows || [];
    var nCols = (rows[0] || []).length;
    rows.forEach(function (row, ri) {
      var tr = el('tr');
      var isHead = ri === 0;
      tr.style.height = px(isHead ? p.headH : p.rowH);
      for (var ci = 0; ci < nCols; ci++) {
        var cell = el(isHead ? 'th' : 'td');
        var txt = row[ci] === undefined || row[ci] === null ? '' : String(row[ci]);
        var align = isHead ? (ci === 0 ? 'left' : (p.aligns && p.aligns[ci] ? p.aligns[ci] : 'center'))
          : (p.aligns && p.aligns[ci] ? p.aligns[ci] : (ci === 0 ? 'left' : 'center'));
        cell.style.textAlign = align === 'ctr' ? 'center' : (align === 'r' ? 'right' : (align === 'l' ? 'left' : align));
        cell.style.lineHeight = '1.2';
        cell.style.fontSize = (isHead ? p.headSize : p.size) * (PX / 72) + 'px';
        cell.style.fontWeight = isHead ? '700' : (ci === 0 ? '700' : '400');
        cell.style.padding = '0 12px';
        cell.style.overflow = 'hidden';
        cell.style.wordBreak = 'break-all';
        cell.style.background = '#' + (isHead ? p.headFill : (ri % 2 === 0 ? p.rowFill : p.altFill));
        cell.style.color = '#' + (isHead ? p.headInk : p.ink);
        cell.style.borderBottom = '1px solid #' + (isHead ? p.headFill : p.line);
        if (!isHead && ci === 0) cell.style.borderLeft = '3px solid #' + th.accent;
        var span = el('span');
        span.textContent = txt;
        span.style.display = 'inline-block';
        span.style.maxWidth = '100%';
        span.style.verticalAlign = 'middle';
        if (onEdit) {
          var path = isHead ? ('table.headers.' + ci) : ('table.rows.' + (ri - 1) + '.' + ci);
          makeEditable(span, path, slide, onEdit);
        }
        cell.appendChild(span);
        tr.appendChild(cell);
      }
      tbl.appendChild(tr);
    });
    wrap.appendChild(tbl);
    return wrap;
  }

  /**
   * 슬라이드 하나를 1280×720 캔버스 DOM 으로 그린다.
   * onEdit(path, text) 를 주면 인라인 편집이 켜진다.
   */
  function renderSlide(slide, deck, index, theme, opts) {
    opts = opts || {};
    var th = theme && theme.accent ? theme : themeFor(theme || deck.themeId);
    var lay = layoutSlide(slide, deck, index, th);
    var root = el('div', 'sd-slide');
    root.style.width = PX * SLIDE_W + 'px'; root.style.height = PX * SLIDE_H + 'px';
    root.style.position = 'relative'; root.style.overflow = 'hidden';
    root.style.background = '#' + lay.bg;
    root.style.fontFamily = fontStack('body');
    root.setAttribute('data-slide', String(index));
    root.setAttribute('data-layout', lay.layout);
    lay.prims.forEach(function (p) {
      if (p.t === 'rect') {
        var d = el('div', 'sd-rect');
        d.style.position = 'absolute'; d.style.left = px(p.x); d.style.top = px(p.y);
        d.style.width = px(p.w); d.style.height = px(p.h);
        if (p.fill) d.style.background = '#' + p.fill;
        if (p.radius) d.style.borderRadius = p.radius >= 0.3 ? '999px' : px(p.radius);
        if (p.line) d.style.border = '1px solid #' + p.line;
        root.appendChild(d);
      } else if (p.t === 'ellipse') {
        var e = el('div', 'sd-ellipse');
        e.style.position = 'absolute'; e.style.left = px(p.x); e.style.top = px(p.y);
        e.style.width = px(p.w); e.style.height = px(p.h); e.style.borderRadius = '50%';
        if (p.fill) e.style.background = '#' + p.fill;
        if (p.line) e.style.border = '1px solid #' + p.line;
        root.appendChild(e);
      } else if (p.t === 'text') {
        var td = renderTextPrim(p, th, slide, opts.onEdit ? function (path, text) { opts.onEdit(index, path, text); } : null);
        td.style.position = 'absolute';
        root.appendChild(td);
      } else if (p.t === 'image') {
        var im = el('img', 'sd-image');
        im.alt = p.alt || '';
        if (/^data:image\/(png|jpe?g);base64,/.test(p.src)) im.src = p.src;
        im.style.position = 'absolute'; im.style.left = px(p.x); im.style.top = px(p.y);
        im.style.width = px(p.w); im.style.height = px(p.h);
        root.appendChild(im);
      } else if (p.t === 'chart') {
        var cw = el('div', 'sd-chart-wrap');
        cw.style.position = 'absolute'; cw.style.left = px(p.x); cw.style.top = px(p.y);
        cw.style.width = px(p.w); cw.style.height = px(p.h);
        cw.appendChild(chartSvg(p, th));
        root.appendChild(cw);
      } else if (p.t === 'table') {
        var tw = renderTablePrim(p, th, slide, opts.onEdit ? function (path, text) { opts.onEdit(index, path, text); } : null);
        tw.style.position = 'absolute';
        root.appendChild(tw);
      }
    });
    return root;
  }

  SDS.snapdeck = {
    SLIDE_W: SLIDE_W, SLIDE_H: SLIDE_H, PX: PX, EMU: EMU,
    themes: snapdeckThemes, themeFor: themeFor, packList: packList, packById: packById, packTheme: packTheme,
    layoutSlide: layoutSlide, layoutDeck: layoutDeck, checkGeometry: checkGeometry,
    renderSlide: renderSlide, chartSvg: chartSvg,
    slideText: slideText, measureParas: measureParas, countLines: countLines,
    util: { hx: hx, lum: lum, contrast: contrast, mix: mix, onColor: onColor, cut: cut, pad2: pad2, fontStack: fontStack }
  };
})(window);
