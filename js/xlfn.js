/* ==========================================================================
   문서 자동화 · xlfn.js
   Excel 함수 이름 정규화 — OOXML 안에서 '_xlfn.' 접두사가 필요한 함수를 정확히 붙인다.

   · 2007년 이후 추가된 함수("future function")는 파일 안에서 반드시
     '_xlfn.STDEV.S(...)' 처럼 접두사가 붙어야 Excel 이 알아본다.
     접두사가 없으면 Excel 은 사용자 정의 함수로 보고 '#NAME?' 을 표시한다.
   · 접두사가 필요 없는 함수(SUMIFS·COUNTIFS·AVERAGEIFS·IFERROR·VLOOKUP·PMT·DATEDIF …)는
     그대로 둔다. 필요 없는 접두사를 붙이면 그것도 '#NAME?' 이 된다.
   · 목록 출처: [MS-XLSX] 2.2.3 Functions (Future functions) — ISO/IEC 29500 확장.
     NETWORKDAYS.INTL · WORKDAY.INTL · ISO.CEILING · ECMA.CEILING 은 접두사가 없다.
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});

  /* 접두사가 필요한 함수 (대문자 키) */
  var FUTURE = {};
  [
    /* 통계 — Excel 2010 이후 */
    'ACOT', 'ACOTH', 'AGGREGATE', 'ARABIC', 'BASE', 'BETA.DIST', 'BETA.INV',
    'BINOM.DIST', 'BINOM.DIST.RANGE', 'BINOM.INV',
    'CEILING.MATH', 'CEILING.PRECISE', 'CHISQ.DIST', 'CHISQ.DIST.RT', 'CHISQ.INV',
    'CHISQ.INV.RT', 'CHISQ.TEST', 'COMBINA', 'CONFIDENCE.NORM', 'CONFIDENCE.T',
    'COVARIANCE.P', 'COVARIANCE.S', 'ERF.PRECISE', 'ERFC.PRECISE', 'EXPON.DIST',
    'F.DIST', 'F.DIST.RT', 'F.INV', 'F.INV.RT', 'F.TEST', 'FLOOR.MATH', 'FLOOR.PRECISE',
    'GAMMA', 'GAMMA.DIST', 'GAMMA.INV', 'GAMMALN.PRECISE', 'GAUSS',
    'HYPGEOM.DIST', 'LOGNORM.DIST', 'LOGNORM.INV', 'MODE.MULT', 'MODE.SNGL',
    'NEGBINOM.DIST', 'NORM.DIST', 'NORM.INV', 'NORM.S.DIST', 'NORM.S.INV',
    'PERCENTILE.EXC', 'PERCENTILE.INC', 'PERCENTRANK.EXC', 'PERCENTRANK.INC',
    'PERMUTATIONA', 'PHI', 'POISSON.DIST', 'QUARTILE.EXC', 'QUARTILE.INC',
    'RANK.AVG', 'RANK.EQ', 'RRI', 'SKEW.P', 'STDEV.P', 'STDEV.S',
    'T.DIST', 'T.DIST.2T', 'T.DIST.RT', 'T.INV', 'T.INV.2T', 'T.TEST',
    'VAR.P', 'VAR.S', 'WEIBULL.DIST', 'Z.TEST',
    /* NETWORKDAYS.INTL·WORKDAY.INTL·ISO.CEILING 은 접두사가 없다 */
    /* 조건부 집계 */
    'MAXIFS', 'MINIFS',
    /* 문자열·정보 — 2013 이후 */
    'CONCAT', 'IFNA', 'NUMBERVALUE', 'UNICHAR', 'UNICODE', 'DECIMAL',
    'FORMULATEXT', 'ISFORMULA', 'SHEET', 'SHEETS', 'ISOWEEKNUM', 'DAYS',
    'FILTERXML', 'WEBSERVICE', 'ENCODEURL',
    /* 비트 연산 */
    'BITAND', 'BITOR', 'BITXOR', 'BITLSHIFT', 'BITRSHIFT', 'XOR',
    /* 논리·텍스트 — 2016 이후 */
    'IFS', 'SWITCH', 'TEXTJOIN', 'TEXTBEFORE', 'TEXTAFTER', 'TEXTSPLIT',
    /* 조회·동적 배열 */
    'XLOOKUP', 'XMATCH', 'SORTBY', 'UNIQUE', 'SEQUENCE', 'RANDARRAY',
    'TAKE', 'DROP', 'CHOOSEROWS', 'CHOOSECOLS', 'EXPAND',
    'TOCOL', 'TOROW', 'WRAPROWS', 'WRAPCOLS', 'VSTACK', 'HSTACK',
    'LET', 'LAMBDA', 'MAP', 'REDUCE', 'SCAN', 'BYROW', 'BYCOL', 'MAKEARRAY',
    'MUNIT', 'PDURATION', 'QUERYSTRING', 'FIELDVALUE', 'ISOMITTED',
    'FORECAST.ETS', 'FORECAST.ETS.CONFINT', 'FORECAST.ETS.SEASONALITY',
    'FORECAST.ETS.STAT', 'FORECAST.LINEAR'
  ].forEach(function (n) { if (n) FUTURE[n] = true; });

  /* 개별 접두사가 다른 함수 — FILTER·SORT 는 _xlfn._xlws. 를 쓴다 */
  var SPECIAL = { FILTER: '_xlfn._xlws.FILTER', SORT: '_xlfn._xlws.SORT', PY: '_xlfn._xlws.PY' };

  /* 접두사가 절대 붙지 않는(= 원래 규격에 있는) 함수 — 검사용 */
  var CLASSIC = {};
  [
    'SUM', 'SUMIF', 'SUMIFS', 'SUMPRODUCT', 'COUNT', 'COUNTA', 'COUNTBLANK', 'COUNTIF', 'COUNTIFS',
    'AVERAGE', 'AVERAGEA', 'AVERAGEIF', 'AVERAGEIFS', 'MAX', 'MIN', 'MAXA', 'MINA',
    'MEDIAN', 'MODE', 'RANK', 'PERCENTILE', 'QUARTILE', 'STDEV', 'STDEVP', 'VAR', 'VARP',
    'IF', 'IFERROR', 'AND', 'OR', 'NOT', 'TRUE', 'FALSE', 'NA',
    'VLOOKUP', 'HLOOKUP', 'LOOKUP', 'INDEX', 'MATCH', 'CHOOSE', 'OFFSET', 'INDIRECT', 'ROWS', 'COLUMNS',
    'PMT', 'PPMT', 'IPMT', 'FV', 'PV', 'NPV', 'IRR', 'MIRR', 'NPER', 'RATE', 'SLN', 'SYD', 'DB', 'DDB',
    'DATEDIF', 'DATE', 'DATEVALUE', 'DAY', 'MONTH', 'YEAR', 'EDATE', 'EOMONTH', 'NETWORKDAYS', 'WORKDAY',
    'TODAY', 'NOW', 'WEEKDAY', 'WEEKNUM', 'TIME', 'HOUR', 'MINUTE', 'SECOND',
    'LEFT', 'RIGHT', 'MID', 'LEN', 'TRIM', 'UPPER', 'LOWER', 'PROPER', 'SUBSTITUTE', 'REPLACE',
    'FIND', 'SEARCH', 'TEXT', 'VALUE', 'REPT', 'EXACT', 'CLEAN', 'CHAR', 'CODE',
    'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'INT', 'ABS', 'MOD', 'QUOTIENT', 'POWER', 'SQRT', 'EXP', 'LN', 'LOG', 'LOG10',
    'CEILING', 'FLOOR', 'SIGN', 'RAND', 'RANDBETWEEN', 'GCD', 'LCM',
    'ISBLANK', 'ISERROR', 'ISERR', 'ISNA', 'ISNUMBER', 'ISTEXT', 'ISLOGICAL', 'ISEVEN', 'ISODD',
    'TYPE', 'ERROR.TYPE', 'N', 'T',
    'CONCATENATE', 'CORREL', 'COVAR', 'SLOPE', 'INTERCEPT', 'TREND', 'FORECAST', 'GEOMEAN', 'HARMEAN',
    'LARGE', 'SMALL', 'PERCENTRANK', 'FREQUENCY', 'RANK', 'SUBTOTAL',
    'HLOOKUP', 'ADDRESS', 'AREAS', 'ROW', 'COLUMN', 'TRANSPOSE', 'MMULT', 'MINVERSE', 'MDETERM',
    'NETWORKDAYS.INTL', 'WORKDAY.INTL', 'ISO.CEILING', 'ECMA.CEILING'
  ].forEach(function (n) { CLASSIC[n] = true; });

  var CALL_RE = /([A-Za-z_][A-Za-z0-9_.]*)\s*\(/g;

  /** 문자열("...")과 시트 이름('...') 안은 건드리지 않고 함수 이름만 본다 */
  function walk(formula, visit) {
    var s = String(formula === null || formula === undefined ? '' : formula);
    var out = '';
    var i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (ch === '"') {
        var j = i + 1;
        out += ch;
        while (j < s.length) {
          if (s.charAt(j) === '"') {
            if (s.charAt(j + 1) === '"') { out += '""'; j += 2; continue; }
            out += '"'; j += 1; break;
          }
          out += s.charAt(j); j += 1;
        }
        i = j;
        continue;
      }
      if (ch === "'") {
        var k = i + 1;
        out += ch;
        while (k < s.length) {
          if (s.charAt(k) === "'") {
            if (s.charAt(k + 1) === "'") { out += "''"; k += 2; continue; }
            out += "'"; k += 1; break;
          }
          out += s.charAt(k); k += 1;
        }
        i = k;
        continue;
      }
      var m = /^([A-Za-z_][A-Za-z0-9_.]*)[ \t]*\(/.exec(s.slice(i));
      if (m) {
        var name = m[1];
        var prefixedInName = /^(_xlfn\.|_xlws\.)/.test(name);
        var base = name.replace(/^_xlfn\./, '').replace(/^_xlws\./, '');
        var upper = base.toUpperCase();
        var prefixedBefore = prefixedInName || /_xlfn\.$|_xlws\.$/.test(out);
        var replacement = null;
        if (visit) replacement = visit(name, upper, prefixedBefore, out);
        if (replacement === undefined || replacement === null) {
          out += name;
        } else {
          out += replacement;
        }
        i += name.length;
        continue;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  function normalize(formula) {
    var s = String(formula === null || formula === undefined ? '' : formula);
    if (!s) return s;
    return walk(s, function (name, upper, prefixedBefore) {
      if (prefixedBefore) return name;
      if (SPECIAL[upper]) return SPECIAL[upper];
      if (FUTURE[upper]) return '_xlfn.' + name;
      return name;
    });
  }

  /** 수식에 쓰인 함수 이름(접두사 제거) 목록 */
  function namesOf(formula) {
    var found = [];
    walk(formula, function (name, upper) {
      found.push(upper);   /* _xlfn. 이 붙어 있어도 이름은 기록한다 */
      return name;
    });
    var seen = {};
    return found.filter(function (n) {
      if (/^[A-Z]{1,3}[0-9]+$/.test(n)) return false;   /* 셀 주소 */
      if (seen[n]) return false;
      seen[n] = 1;
      return true;
    });
  }

  /** 정규화 검사 — 잘못 붙었거나 빠진 접두사를 찾아 돌려준다 */
  function audit(formula) {
    var issues = [];
    walk(formula, function (name, upper, prefixedBefore) {
      if (!prefixedBefore && FUTURE[upper]) issues.push({ name: upper, issue: 'prefix_missing' });
      if (prefixedBefore && CLASSIC[upper]) issues.push({ name: upper, issue: 'prefix_unneeded' });
      if (prefixedBefore && !FUTURE[upper] && !CLASSIC[upper]) issues.push({ name: upper, issue: 'prefix_unknown' });
      return name;
    });
    return issues;
  }

  ATC.xlfn = {
    FUTURE: FUTURE,
    CLASSIC: CLASSIC,
    SPECIAL: SPECIAL,
    needsPrefix: function (name) { return !!FUTURE[String(name || '').toUpperCase()]; },
    normalize: normalize,
    namesOf: namesOf,
    audit: audit
  };
})(window);
