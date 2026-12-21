/* ==========================================================================
   문서 자동화 · core.js
   의존성 없는 공통 유틸 — XML/HTML 이스케이프, 숫자·날짜 포맷, CSV 파서, 다운로드
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});

  /* ------------------------------------------------------------- escaping */
  function escXml(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      /* OOXML/XML 1.0 이 허용하지 않는 제어문자는 문서를 깨뜨린다 */
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  }
  var HTML_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escHtml(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return HTML_MAP[c];
    });
  }

  /* ---------------------------------------------------------------- misc */
  var seq = 0;
  function uid(prefix) {
    seq += 1;
    return (prefix || 'id') + '-' + seq.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDate(d) {
    d = d instanceof Date ? d : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function fmtDateTime(d) {
    d = d instanceof Date ? d : new Date();
    return fmtDate(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  function fmtTime(d) {
    d = d instanceof Date ? d : new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }
  var WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  function fmtKoreanDate(d) {
    d = d instanceof Date ? d : new Date();
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEKDAY[d.getDay()] + ')';
  }

  function fmtNum(v, digits) {
    if (v === null || v === undefined || v === '' || isNaN(Number(v))) return String(v === null || v === undefined ? '' : v);
    var n = Number(v);
    var d = digits === undefined ? 0 : digits;
    return n.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function fmtPct(v, digits) {
    if (isNaN(Number(v))) return String(v);
    var d = digits === undefined ? 1 : digits;
    return (Number(v) * 100).toFixed(d) + '%';
  }
  function fmtCompact(v) {
    var n = Number(v);
    if (isNaN(n)) return String(v);
    var a = Math.abs(n);
    if (a >= 100000000) return (n / 100000000).toFixed(a >= 1000000000 ? 0 : 1).replace(/\.0$/, '') + '억';
    if (a >= 10000) return (n / 10000).toFixed(a >= 100000 ? 0 : 1).replace(/\.0$/, '') + '만';
    return fmtNum(n);
  }

  /** 받침 유무에 맞는 조사 선택 — josa('지점','은','는') → '은' */
  function josa(word, withBatchim, withoutBatchim) {
    var t = String(word === null || word === undefined ? '' : word).trim();
    if (!t) return withBatchim;
    var code = t.charCodeAt(t.length - 1);
    if (code < 0xac00 || code > 0xd7a3) return withBatchim;
    return ((code - 0xac00) % 28) ? withBatchim : withoutBatchim;
  }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function round(n, d) { var p = Math.pow(10, d || 0); return Math.round(n * p) / p; }

  /* -------------------------------------------------------------- strings */
  function slug(s) {
    return String(s || '')
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'relay-output';
  }
  function truncate(s, n) {
    s = String(s === null || s === undefined ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  function bytesToSize(b) {
    if (!b) return '0 B';
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
    return (b / 1024 / 1024).toFixed(2) + ' MB';
  }

  /* ----------------------------------------------------------------- file */
  function download(filename, bytes, mime) {
    var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
  }

  /* ------------------------------------------------------------------ csv */
  /** RFC4180 스타일 CSV/TSV 파서 — 따옴표 안의 구분자·줄바꿈·이중 따옴표 처리 */
  function parseDelimited(text, delimiter) {
    text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var delim = delimiter || ',';
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); field = '';
        rows.push(row); row = [];
      } else {
        field += ch;
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ''; });
    });
  }

  function detectDelimiter(text) {
    var head = String(text || '').split('\n').slice(0, 5).join('\n');
    var cands = [',', '\t', ';', '|'];
    var best = ',';
    var bestScore = -1;
    cands.forEach(function (d) {
      var score = head.split(d).length - 1;
      if (score > bestScore) { bestScore = score; best = d; }
    });
    return best;
  }

  function toNumber(v) {
    if (typeof v === 'number') return v;
    var s = String(v === null || v === undefined ? '' : v).trim();
    if (!s) return null;
    var neg = /^\(.*\)$/.test(s) || /^-/.test(s);
    s = s.replace(/[()]/g, '').replace(/[,\s₩$€£원]/g, '').replace(/%$/, '');
    if (!/^-?\d*\.?\d+$/.test(s)) return null;
    var n = parseFloat(s);
    if (isNaN(n)) return null;
    return neg && n > 0 ? -n : n;
  }

  /**
   * 표에서 머리글 행 찾기 — 위쪽 제목 행(병합 셀·한 칸 문장)을 건너뛴다.
   * 점수: 채워진 칸 · 글자 칸 수가 많고, 바로 아래 행도 비슷하게 채워진 행을 고른다.
   */
  function pickHeaderRow(rows, maxScan) {
    var limit = Math.min(maxScan || 12, rows.length);
    var best = 0, bestScore = -1e9;
    for (var i = 0; i < limit; i++) {
      var row = rows[i] || [];
      var filled = 0, textLike = 0, nums = 0, uniq = {}, dup = 0;
      for (var c = 0; c < row.length; c++) {
        var s = String(row[c] === null || row[c] === undefined ? '' : row[c]).trim();
        if (!s) continue;
        filled += 1;
        if (uniq[s]) dup += 1; else uniq[s] = 1;
        if (toNumber(s) === null) textLike += 1; else nums += 1;
      }
      if (!filled) continue;
      var nextFilled = 0;
      if (i + 1 < rows.length) {
        var nx = rows[i + 1] || [];
        for (var j = 0; j < nx.length; j++) {
          if (String(nx[j] === null || nx[j] === undefined ? '' : nx[j]).trim() !== '') nextFilled += 1;
        }
      }
      var score = filled * 3 + textLike - nums;
      if (nextFilled >= Math.max(2, Math.round(filled * 0.5))) score += 2;
      else score -= 5;
      if (filled === 1 && row.length > 2) score -= 2;   /* 한 칸짜리 제목/메모 행 */
      if (dup > filled / 2) score -= 1;                  /* 같은 값이 반복되는 데이터 행 */
      if (i < 3) score += 0.5;                           /* 동점이면 위쪽 행 */
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  function isDateLike(v) {
    var s = String(v || '').trim();
    return /^\d{4}[-./]\d{1,2}([-./]\d{1,2})?$/.test(s) ||
      /^\d{1,2}[-./]\d{1,2}([-./]\d{1,2})?$/.test(s) ||
      /^\d{4}년\s*\d{1,2}월(\s*\d{1,2}일)?$/.test(s) ||
      /^\d{4}-\d{2}-\d{2}T/.test(s);
  }
  function parseDate(v) {
    var s = String(v || '').trim();
    var m;
    if ((m = s.match(/^(\d{4})[-./년]\s*(\d{1,2})[-./월]\s*(\d{1,2})/))) {
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }
    if ((m = s.match(/^(\d{4})[-./](\d{1,2})$/))) return new Date(Number(m[1]), Number(m[2]) - 1, 1);
    return null;
  }
  function monthKey(v) {
    var d = parseDate(v);
    if (!d) return null;
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
  }

  /* ------------------------------------------------------------ debounce */
  function debounce(fn, ms) {
    var t = 0;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 200);
    };
  }

  ATC.core = {
    escXml: escXml,
    escHtml: escHtml,
    uid: uid,
    pad2: pad2,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    fmtTime: fmtTime,
    fmtKoreanDate: fmtKoreanDate,
    fmtNum: fmtNum,
    fmtPct: fmtPct,
    fmtCompact: fmtCompact,
    clamp: clamp,
    josa: josa,
    round: round,
    slug: slug,
    truncate: truncate,
    bytesToSize: bytesToSize,
    download: download,
    parseDelimited: parseDelimited,
    detectDelimiter: detectDelimiter,
    toNumber: toNumber,
    pickHeaderRow: pickHeaderRow,
    isDateLike: isDateLike,
    parseDate: parseDate,
    monthKey: monthKey,
    debounce: debounce
  };
})(window);
