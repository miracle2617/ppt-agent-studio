/* ==========================================================================
   문서 자동화 · xlsx.js
   의존성 없는 Excel(.xlsx) 빌더 — 실무자가 만든 것 같은 대시보드형 워크북
   · 블록(제목/부제/섹션/표/메모/여백) 조합으로 시트를 구성
   · 실제 수식(SUM/AVERAGE/비중), #,##0 · 0.0% 서식, 헤더 강조, 넉넉한 열 너비
   · 틀 고정 · 병합 셀 · 인쇄 여백
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;
  var esc = C.escXml;

  var INK = '14181D';
  var HEAD_BG = '14181D';
  var LINE = 'D9DEE5';
  var SOFT = 'F5F7F6';
  var ACCENT = '2F5BD7';
  var ACCENT_SOFT = 'EBF0FC';
  var MUTED = '6B7480';

  /* 수식은 파일에 쓰기 직전에 OOXML 함수 이름 규칙(_xlfn.)으로 정규화한다 */
  function nf(formula) {
    return ATC.xlfn ? ATC.xlfn.normalize(formula) : String(formula === null || formula === undefined ? '' : formula);
  }

  function colLetter(n) {
    var s = '';
    while (n > 0) {
      var m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function sheetSafeName(name, used) {
    var base = String(name || 'Sheet').replace(/[\\\/\?\*\[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
    var out = base;
    var i = 2;
    while (used[out]) { out = (base.slice(0, 26) + ' ' + i).slice(0, 31); i++; }
    used[out] = true;
    return out;
  }

  /* --------------------------------------------------------------- styles */
  var XF = {
    header: 1, text: 2, number: 3, pct: 4, date: 5, title: 6, sub: 7, heading: 8,
    totalLabel: 9, totalNumber: 10, kpiLabel: 11, kpiValue: 12, label: 13, decimal: 14, wrap: 15,
    /* --- 피벗·대시보드용 추가 스타일 (16~) --- */
    pivotHead: 16, pivotLabel: 17, pivotTotalLabel: 18, pivotTotalNumber: 19,
    pivotNumber: 20, dashLabel: 21, dashValue: 22, dashNote: 23, center: 24,
    gridText: 25, gridDecimal: 26, gridPct: 27, brand: 28, dashHead: 29
  };

  function stylesXml() {
    var numFmts =
      '<numFmts count="6">' +
      '<numFmt numFmtId="164" formatCode="#,##0"/>' +
      '<numFmt numFmtId="165" formatCode="#,##0.0"/>' +
      '<numFmt numFmtId="166" formatCode="0.0%"/>' +
      '<numFmt numFmtId="167" formatCode="yyyy-mm-dd"/>' +
      '<numFmt numFmtId="168" formatCode="#,##0;[Red]-#,##0"/>' +
      '<numFmt numFmtId="169" formatCode="#,##0원"/>' +
      '</numFmts>';

    var fonts =
      '<fonts count="11">' +
      '<font><sz val="10"/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="9.5"/><b/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="10"/><b/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="9"/><color rgb="FF' + MUTED + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="15"/><b/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="10.5"/><b/><color rgb="FF' + ACCENT + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="14"/><b/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="18"/><b/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="8.5"/><color rgb="FF' + MUTED + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="9"/><b/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '<font><sz val="9"/><b/><color rgb="FF' + INK + '"/><name val="맑은 고딕"/><family val="2"/></font>' +
      '</fonts>';

    var fills =
      '<fills count="9">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF' + HEAD_BG + '"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF' + SOFT + '"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF' + ACCENT_SOFT + '"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE8F5E9"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFDE7E7"/><bgColor indexed="64"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF4E5"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>';

    var borders =
      '<borders count="3">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left/><right/><top/><bottom style="thin"><color rgb="FF' + LINE + '"/></bottom><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FF' + LINE + '"/></left><right style="thin"><color rgb="FF' + LINE + '"/></right>' +
      '<top style="thin"><color rgb="FF' + LINE + '"/></top><bottom style="thin"><color rgb="FF' + LINE + '"/></bottom><diagonal/></border>' +
      '</borders>';

    /* 조건부 서식 전용 차이 서식(dxf) — 값에 따라 색이 바뀐다 */
    var dxfs = '<dxfs count="4">' +
      '<dxf><font><b/><color rgb="FF1F7A3D"/></font><fill><patternFill><bgColor rgb="FFE8F5E9"/></patternFill></fill></dxf>' +
      '<dxf><font><b/><color rgb="FFB42318"/></font><fill><patternFill><bgColor rgb="FFFDE7E7"/></patternFill></fill></dxf>' +
      '<dxf><font><b/><color rgb="FFA15C00"/></font><fill><patternFill><bgColor rgb="FFFFF4E5"/></patternFill></fill></dxf>' +
      '<dxf><font><b/><color rgb="FF2F5BD7"/></font><fill><patternFill><bgColor rgb="FFEAF0FB"/></patternFill></fill></dxf>' +
      '</dxfs>';

    function xf(numFmtId, fontId, fillId, borderId, align) {
      var inner = align ? '<alignment ' + align + '/>' : '';
      var attrs = 'numFmtId="' + numFmtId + '" fontId="' + fontId + '" fillId="' + fillId + '" borderId="' + borderId + '" xfId="0"' +
        (numFmtId ? ' applyNumberFormat="1"' : '') +
        (fontId ? ' applyFont="1"' : '') +
        (fillId ? ' applyFill="1"' : '') +
        (borderId ? ' applyBorder="1"' : '') +
        (align ? ' applyAlignment="1"' : '');
      return '<xf ' + attrs + '>' + inner + '</xf>';
    }

    var cellXfs = '<cellXfs count="30">' +
      xf(0, 0, 0, 0, '') +                                                   // 0 default
      xf(0, 1, 2, 0, 'vertical="center" horizontal="center" wrapText="1"') +  // 1 header
      xf(0, 0, 0, 1, 'vertical="center"') +                                   // 2 text
      xf(164, 0, 0, 1, 'vertical="center" horizontal="right"') +              // 3 number
      xf(166, 0, 0, 1, 'vertical="center" horizontal="right"') +              // 4 pct
      xf(167, 0, 0, 1, 'vertical="center" horizontal="center"') +             // 5 date
      xf(0, 4, 0, 0, 'vertical="center"') +                                   // 6 title
      xf(0, 3, 0, 0, 'vertical="center" wrapText="1"') +                      // 7 sub/note
      xf(0, 5, 0, 0, 'vertical="center"') +                                   // 8 heading
      xf(0, 2, 3, 2, 'vertical="center"') +                                   // 9 total label
      xf(164, 2, 3, 2, 'vertical="center" horizontal="right"') +              // 10 total number
      xf(0, 3, 3, 2, 'vertical="center"') +                                   // 11 kpi label
      xf(0, 6, 3, 2, 'vertical="center" horizontal="left"') +                 // 12 kpi value
      xf(0, 2, 0, 0, 'vertical="center"') +                                   // 13 label (bold, no border)
      xf(165, 0, 0, 1, 'vertical="center" horizontal="right"') +              // 14 decimal
      xf(0, 0, 0, 1, 'vertical="top" wrapText="1"') +                         // 15 wrap text
      xf(0, 1, 2, 2, 'vertical="center" horizontal="center" wrapText="1"') +  // 16 pivot head
      xf(0, 0, 5, 2, 'vertical="center"') +                                   // 17 pivot label
      xf(0, 2, 3, 2, 'vertical="center"') +                                   // 18 pivot total label
      xf(164, 2, 3, 2, 'vertical="center" horizontal="right"') +              // 19 pivot total number
      xf(164, 0, 0, 2, 'vertical="center" horizontal="right"') +              // 20 pivot number
      xf(0, 3, 5, 2, 'vertical="center" wrapText="1"') +                      // 21 dash label
      xf(0, 7, 5, 2, 'vertical="center" horizontal="left"') +                 // 22 dash value
      xf(0, 8, 5, 2, 'vertical="center" wrapText="1"') +                      // 23 dash note
      xf(0, 0, 5, 2, 'vertical="center" horizontal="center"') +              // 24 center
      xf(0, 0, 5, 2, 'vertical="center"') +                                   // 25 grid text
      xf(165, 0, 0, 2, 'vertical="center" horizontal="right"') +              // 26 grid decimal
      xf(166, 0, 0, 2, 'vertical="center" horizontal="right"') +              // 27 grid pct
      xf(0, 1, 2, 0, 'vertical="center" horizontal="left"') +                 // 28 brand bar
      xf(0, 9, 2, 2, 'vertical="center" horizontal="left" wrapText="1"') +    // 29 section head
      '</cellXfs>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      numFmts + fonts + fills + borders +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      cellXfs +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      dxfs +
      '<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleMedium9"/>' +
      '</styleSheet>';
  }

  /* ------------------------------------------------------------ blocks */
  function normalizeSheet(sheet) {
    if (sheet.blocks && sheet.blocks.length) return sheet;
    /* 레거시(cols/rows) → 블록 */
    var blocks = [];
    if (sheet.title) blocks.push({ t: 'title', text: sheet.title });
    if (sheet.subtitle) blocks.push({ t: 'sub', text: sheet.subtitle });
    blocks.push({ t: 'space', h: 4 });
    blocks.push({ t: 'table', cols: sheet.cols || [{ label: '항목' }], rows: sheet.rows || [], totals: sheet.totals !== false, totalLabel: sheet.totalLabel || '합계' });
    if (sheet.note) blocks.push({ t: 'note', text: sheet.note });
    return Object.assign({}, sheet, { blocks: blocks });
  }

  function cellRef(colIdx, rowIdx) { return colLetter(colIdx + 1) + rowIdx; }

  /* 블록이 차지하는 행 수 — 표는 마지막에 빈 행을 하나 둔다(렌더링과 같게 센다).
     시트 모델에서 수식이 가리킬 행 번호를 정할 때 쓴다. */
  function blockRows(b) {
    if (!b) return 0;
    if (b.t === 'title' || b.t === 'sub' || b.t === 'heading' || b.t === 'note') return 1;
    if (b.t === 'space') return b.h || 1;
    if (b.t === 'kpi') return 2;
    if (b.t === 'grid') return (b.rows || []).length;
    if (b.t === 'table') {
      return (b.header === false ? 0 : 1) + (b.rows || []).length + (b.totals ? 1 : 0) + (b.note ? 1 : 0) + 1;
    }
    return 0;
  }
  function rowsUsed(blocks) {
    return (blocks || []).reduce(function (a, b) { return a + blockRows(b); }, 0);
  }

  function cellXml(ref, cell, styleOverride) {
    if (cell === null || cell === undefined || cell === '') return '<c r="' + ref + '"' + (styleOverride ? ' s="' + styleOverride + '"' : '') + '/>';
    if (typeof cell === 'object' && cell.f) {
      var st = styleOverride || cell.s || XF.text;
      if (typeof cell.v === 'string' && cell.v !== '') {
        /* 문자열 결과를 미리 계산해 둔다 — 열었을 때 바로 보이게 (t="str") */
        return '<c r="' + ref + '" s="' + st + '" t="str"><f>' + esc(nf(cell.f)) + '</f><v>' + esc(cell.v) + '</v></c>';
      }
      var cached = typeof cell.v === 'number' && isFinite(cell.v) ? '<v>' + cell.v + '</v>' : '';
      return '<c r="' + ref + '" s="' + st + '"><f>' + esc(nf(cell.f)) + '</f>' + cached + '</c>';
    }
    if (typeof cell === 'object') {
      var v = cell.v;
      var s = styleOverride || cell.s || XF.text;
      if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '" s="' + s + '"><v>' + v + '</v></c>';
      return '<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t>' + esc(v === null || v === undefined ? '' : v) + '</t></is></c>';
    }
    if (typeof cell === 'number' && isFinite(cell)) {
      return '<c r="' + ref + '" s="' + (styleOverride || XF.number) + '"><v>' + cell + '</v></c>';
    }
    return '<c r="' + ref + '" s="' + (styleOverride || XF.text) + '" t="inlineStr"><is><t>' + esc(cell) + '</t></is></c>';
  }

  function styleFor(col) {
    if (col && col.wrap) return XF.wrap;
    var t = (col && col.type) || 'text';
    if (t === 'number') return XF.number;
    if (t === 'decimal') return XF.decimal;
    if (t === 'pct') return XF.pct;
    if (t === 'date') return XF.date;
    if (t === 'label') return XF.label;
    return XF.text;
  }

  function valueFor(v, col) {
    var t = (col && col.type) || 'text';
    if (t === 'number' || t === 'decimal' || t === 'pct') {
      var n = typeof v === 'number' ? v : C.toNumber(v);
      if (n === null || !isFinite(n)) return v === null || v === undefined ? '' : v;
      if (t === 'pct' && Math.abs(n) > 1) n = n / 100;
      return n;
    }
    if (t === 'date') {
      var d = C.parseDate(v);
      return d ? C.fmtDate(d) : v;
    }
    return v === undefined || v === null ? '' : v;
  }

  function sheetXml(sheet) {
    sheet = normalizeSheet(sheet);
    var blocks = sheet.blocks;
    var nCols = 3;
    blocks.forEach(function (b) {
      if (b.t === 'table') nCols = Math.max(nCols, (b.cols || []).length);
      if (b.t === 'kpi') nCols = Math.max(nCols, (b.items || []).length);
      if (b.t === 'grid') {
        (b.rows || []).forEach(function (r) { nCols = Math.max(nCols, (r || []).length); });
      }
    });

    /* 열 너비: 내용 길이를 실제로 재서 '###' 이 나오지 않게 한다 (한글은 2칸) */
    function dispLen(v, col) {
      if (v === null || v === undefined || v === '') return 0;
      if (typeof v === 'object') v = v.v;
      if (typeof v === 'number') {
        if (col && col.type === 'pct') return (Math.abs(v) * 100).toFixed(1).length + 1;
        if (col && col.type === 'decimal') return Math.abs(v).toFixed(1).length;
        return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',').length;
      }
      var str = String(v);
      var len = 0;
      for (var i = 0; i < str.length; i++) len += (str.charCodeAt(i) > 0x2E80 ? 2 : 1);
      return len;
    }
    var widths = new Array(nCols).fill(0);
    blocks.forEach(function (b) {
      if (b.t === 'grid') {
        (b.widths || []).forEach(function (w, i) { widths[i] = Math.max(widths[i], w || 0); });
        (b.rows || []).forEach(function (row) {
          (row || []).forEach(function (v, i) {
            if (typeof v === 'number') widths[i] = Math.max(widths[i], String(Math.round(v)).length + 3);
            else if (v !== null && v !== undefined && v !== '') widths[i] = Math.max(widths[i], dispLen(v, { type: 'text' }) + 2);
          });
        });
        return;
      }
      if (b.t !== 'table') return;
      (b.cols || []).forEach(function (col, i) {
        var longest = dispLen(col.label || '', col);
        (b.rows || []).forEach(function (row) {
          if (typeof row[i] === 'object' && row[i] && row[i].f) return;
          longest = Math.max(longest, dispLen(row[i], col));
        });
        var base = col.width ? Math.min(col.width, 24) : 10;
        widths[i] = Math.max(widths[i], base, Math.min(col.wrap ? 46 : 40, longest + 2));
      });
    });
    widths = widths.map(function (w) { return Math.min(48, Math.max(9, w || 12)); });

    var rowsXml = [];
    var merges = [];
    var filters = [];
    var mainFirst = 0, mainLast = 0;
    var r = 0;

    function row(cells, height) {
      r += 1;
      if (cells === null) { rowsXml.push('<row r="' + r + '"/>'); return r; }
      var xml = '<row r="' + r + '"' + (height ? ' ht="' + height + '" customHeight="1"' : '') + '>' + cells + '</row>';
      rowsXml.push(xml);
      return r;
    }

    blocks.forEach(function (b) {
      if (b.t === 'title') {
        var rr = row(cellXml(cellRef(0, r + 1), b.text, XF.title), 26);
        if (nCols > 1) merges.push(cellRef(0, rr) + ':' + cellRef(nCols - 1, rr));
        for (var i = 1; i < nCols; i++) rowsXml[rowsXml.length - 1] = rowsXml[rowsXml.length - 1].replace('</row>', '<c r="' + cellRef(i, rr) + '" s="' + XF.title + '"/></row>');
        return;
      }
      if (b.t === 'sub') {
        var rs = row(cellXml(cellRef(0, r + 1), b.text, XF.sub), 16);
        if (nCols > 1) merges.push(cellRef(0, rs) + ':' + cellRef(nCols - 1, rs));
        return;
      }
      if (b.t === 'heading') {
        var rh = row(cellXml(cellRef(0, r + 1), b.text, XF.heading), 22);
        if (nCols > 1) merges.push(cellRef(0, rh) + ':' + cellRef(nCols - 1, rh));
        return;
      }
      if (b.t === 'note') {
        var rn = row(cellXml(cellRef(0, r + 1), b.text, XF.sub), 15);
        if (nCols > 1) merges.push(cellRef(0, rn) + ':' + cellRef(nCols - 1, rn));
        return;
      }
      if (b.t === 'space') {
        for (var sp = 0; sp < (b.h || 1); sp++) row(null);
        return;
      }
      if (b.t === 'kpi') {
        var items = b.items || [];
        var kr = row(null);
        rowsXml.pop();
        r -= 1;
        var labelCells = '', valueCells = '';
        items.forEach(function (it, idx) {
          labelCells += '<c r="' + cellRef(idx, r + 1) + '" s="' + XF.kpiLabel + '" t="inlineStr"><is><t>' + esc(it.label || '') + '</t></is></c>';
          if (it.formula) {
            var isStr = typeof it.cached === 'string';
            valueCells += '<c r="' + cellRef(idx, r + 2) + '" s="' + XF.kpiValue + '"' + (isStr ? ' t="str"' : '') + '><f>' + esc(nf(it.formula)) + '</f>' +
              (it.cached === undefined || it.cached === null || it.cached === '' ? '' : '<v>' + (isStr ? esc(it.cached) : it.cached) + '</v>') + '</c>';
          } else {
            valueCells += '<c r="' + cellRef(idx, r + 2) + '" s="' + XF.kpiValue + '" t="inlineStr"><is><t>' + esc(it.value || '') + '</t></is></c>';
          }
        });
        row(labelCells, 16);
        row(valueCells, 26);
        for (var k = items.length; k < nCols; k++) {
          rowsXml[rowsXml.length - 1] = rowsXml[rowsXml.length - 1].replace('</row>', '<c r="' + cellRef(k, r) + '" s="' + XF.kpiValue + '"/></row>');
          rowsXml[rowsXml.length - 2] = rowsXml[rowsXml.length - 2].replace('</row>', '<c r="' + cellRef(k, r - 1) + '" s="' + XF.kpiLabel + '"/></row>');
        }
        return;
      }
      if (b.t === 'grid') {
        var gRows = b.rows || [];
        var gTypes = b.types || [];
        var hRows = b.headerRows === undefined ? 1 : b.headerRows;
        var firstGridRow = r + 1;
        var nGridCols = 0;
        gRows.forEach(function (line, ri) {
          nGridCols = Math.max(nGridCols, (line || []).length);
          var isHead = ri < hRows;
          var isTotal = b.totalRow && ri === gRows.length - 1;
          var cells = '';
          (line || []).forEach(function (v, ci) {
            var ref = cellRef(ci, r + 1);
            var type = gTypes[ci] || 'text';
            var isNum = type === 'number' || type === 'decimal' || type === 'pct';
            var style;
            if (isHead) style = XF.pivotHead;
            else if (isTotal) style = isNum ? XF.pivotTotalNumber : XF.pivotTotalLabel;
            else if (isNum) style = type === 'decimal' ? XF.gridDecimal : (type === 'pct' ? XF.gridPct : XF.pivotNumber);
            else style = XF.gridText;
            var n2 = isNum ? C.toNumber(v) : null;
            if (isNum && n2 !== null) {
              cells += '<c r="' + ref + '" s="' + style + '"><v>' + n2 + '</v></c>';
            } else if (v === null || v === undefined || v === '') {
              cells += '<c r="' + ref + '" s="' + style + '"/>';
            } else {
              cells += '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t>' + esc(v) + '</t></is></c>';
            }
          });
          row(cells, isHead ? 26 : 19);
        });
        if (b.mark) {
          sheet.__marks = sheet.__marks || {};
          sheet.__marks[b.mark] = { row: firstGridRow, nRows: gRows.length, nCols: nGridCols };
        }
        return;
      }
      if (b.t === 'table') {
        var cols = b.cols || [];
        var startRow = r + 1;
        if (b.header !== false) {
          var head = cols.map(function (col, i) { return cellXml(cellRef(i, r + 1), col.label || '', XF.header); }).join('');
          for (var hh = cols.length; hh < nCols; hh++) head += '<c r="' + cellRef(hh, r + 1) + '" s="' + XF.header + '"/>';
          row(head, 24);
          var headRow = r;
        }
        var firstData = r + 1;
        var totalRowNum = firstData + (b.rows || []).length;   /* 합계 행 번호(수식 참조용) */
        var sumOf = {};
        cols.forEach(function (col, i) {
          if (col.shareOf !== undefined) {
            sumOf[i] = (b.rows || []).reduce(function (a, dr) {
              var n = typeof dr[col.shareOf] === 'number' ? dr[col.shareOf] : C.toNumber(dr[col.shareOf]);
              return a + (n || 0);
            }, 0);
          }
        });
        var anyWrap = cols.some(function (c) { return c.wrap; });
        var rowH = b.rowHeight || (anyWrap ? 34 : 19);
        (b.rows || []).forEach(function (dataRow, ri) {
          var cells = '';
          var rowNum = firstData + ri;
          cols.forEach(function (col, i) {
            var ref = cellRef(i, rowNum);
            if (col.shareOf !== undefined) {
              var base = cellRef(col.shareOf, rowNum);
              var tot = '$' + colLetter(col.shareOf + 1) + '$' + totalRowNum;
              var rawV = typeof dataRow[col.shareOf] === 'number' ? dataRow[col.shareOf] : C.toNumber(dataRow[col.shareOf]);
              var cached = sumOf[i] ? (rawV || 0) / sumOf[i] : 0;
              cells += '<c r="' + ref + '" s="' + XF.pct + '"><f>' + esc(nf(base + '/' + tot)) + '</f><v>' + (Math.round(cached * 10000) / 10000) + '</v></c>';
              return;
            }
            if (col.formula) {
              /* 행 번호 기반 수식 — {r} 은 현재 행, {p} 는 바로 위 행 */
              var fml = String(col.formula).replace(/\{r\}/g, rowNum).replace(/\{p\}/g, rowNum - 1)
                .replace(/\{first\}/g, mainFirst || 1).replace(/\{last\}/g, mainLast || 1);
              var cachedVal = typeof col.calc === 'function' ? col.calc(dataRow, ri) : null;
              var style = col.style !== undefined ? col.style : XF.number;
              var cachedXml = '';
              var strAttr = '';
              if (typeof cachedVal === 'number' && isFinite(cachedVal)) {
                cachedXml = '<v>' + cachedVal + '</v>';
              } else if (typeof cachedVal === 'string' && cachedVal !== '') {
                /* 문자열 결과(합격/불합격 등)는 t="str" 로 저장해 열었을 때 바로 보인다 */
                strAttr = ' t="str"';
                cachedXml = '<v>' + esc(cachedVal) + '</v>';
              }
              cells += '<c r="' + ref + '" s="' + style + '"' + strAttr + '><f>' + esc(nf(fml)) + '</f>' + cachedXml + '</c>';
              return;
            }
            if (col.growthOf !== undefined) {
              if (ri === 0) {
                cells += '<c r="' + ref + '" s="' + XF.pct + '" t="inlineStr"><is><t>—</t></is></c>';
              } else {
                var cur = cellRef(col.growthOf, rowNum);
                var prevRef = cellRef(col.growthOf, rowNum - 1);
                var curV = typeof dataRow[col.growthOf] === 'number' ? dataRow[col.growthOf] : C.toNumber(dataRow[col.growthOf]);
                var prevRow = (b.rows || [])[ri - 1] || [];
                var prevV = typeof prevRow[col.growthOf] === 'number' ? prevRow[col.growthOf] : C.toNumber(prevRow[col.growthOf]);
                var g = prevV ? ((curV || 0) - prevV) / Math.abs(prevV) : 0;
                cells += '<c r="' + ref + '" s="' + XF.pct + '"><f>' + esc(nf('IF(' + prevRef + '=0,0,(' + cur + '-' + prevRef + ')/ABS(' + prevRef + '))')) + '</f><v>' + (Math.round(g * 10000) / 10000) + '</v></c>';
              }
              return;
            }
            var val = valueFor(dataRow[i], col);
            if (val && typeof val === 'object' && val.f) {
              val = { f: String(val.f).replace(/\{r\}/g, rowNum).replace(/\{first\}/g, mainFirst || 1).replace(/\{last\}/g, mainLast || 1), v: val.v, s: val.s };
            }
            cells += cellXml(ref, val, styleFor(col));
          });
          row(cells, rowH);
        });
        var lastData = r;
        if (!mainFirst) { mainFirst = firstData; mainLast = lastData; }
        if (b.autofilter && b.header !== false && !filters.length) filters.push({ first: headRow, last: lastData, cols: cols.length });
        if (b.totals && (b.rows || []).length) {
          var totalLabel = b.totalLabel || '합계';
          var tcells = '';
          cols.forEach(function (col, i) {
            var ref = cellRef(i, r + 1);
            if (i === 0) {
              tcells += '<c r="' + ref + '" s="' + XF.totalLabel + '" t="inlineStr"><is><t>' + esc(totalLabel) + '</t></is></c>';
            } else if (col.growthOf !== undefined || col.formula) {
              tcells += '<c r="' + ref + '" s="' + XF.totalLabel + '"/>';
            } else if (col.type === 'number' || col.type === 'decimal' || col.type === 'pct') {
              var fn = col.shareOf !== undefined ? 'SUM' : (col.type === 'pct' ? 'AVERAGE' : (b.totalFn || 'SUM'));
              var range = cellRef(i, firstData) + ':' + cellRef(i, lastData);
              var cache = b.totalCache && typeof b.totalCache[i] === 'number' && isFinite(b.totalCache[i])
                ? '<v>' + b.totalCache[i] + '</v>' : '';
              tcells += '<c r="' + ref + '" s="' + (col.type === 'pct' ? XF.pct : XF.totalNumber) + '"><f>' + esc(nf(fn + '(' + range + ')')) + '</f>' + cache + '</c>';
            } else {
              tcells += '<c r="' + ref + '" s="' + XF.totalLabel + '"/>';
            }
          });
          row(tcells, 22);
        }
        if (b.note) {
          var nb = row(cellXml(cellRef(0, r + 1), b.note, XF.sub), 15);
          if (nCols > 1) merges.push(cellRef(0, nb) + ':' + cellRef(nCols - 1, nb));
        }
        row(null);
        return;
      }
    });

    var colsXml = '<cols>' + widths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('') + '</cols>';

    var freeze = sheet.freeze || (filters.length ? filters[0].first : 0);
    var views = '<sheetViews><sheetView workbookViewId="0"' + (sheet.tabSelected ? ' tabSelected="1"' : '') +
      (sheet.showGrid === false ? ' showGridLines="0"' : '') + '>' +
      (freeze ? '<pane ySplit="' + freeze + '" topLeftCell="A' + (freeze + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') +
      '<selection ' + (freeze ? 'pane="bottomLeft" ' : '') + 'activeCell="A1" sqref="A1"/></sheetView></sheetViews>';

    var dimension = 'A1:' + colLetter(nCols) + Math.max(1, r);

    var cfXml = ATC.xlsxAdv ? ATC.xlsxAdv.conditionalFormattingXml(sheet.conditionalFormats) : '';
    var dvXml = ATC.xlsxAdv ? ATC.xlsxAdv.dataValidationsXml(sheet.dataValidations) : '';
    var rIds = sheet.__relIds || {};
    var tableXml = '';
    if (sheet.__tables && sheet.__tables.length) {
      tableXml = '<tableParts count="' + sheet.__tables.length + '">' + sheet.__tables.map(function (t) {
        return '<tablePart r:id="' + t.rId + '"/>';
      }).join('') + '</tableParts>';
    }

    sheet.__rows = { first: mainFirst, last: mainLast };
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="' + dimension + '"/>' +
      views +
      '<sheetFormatPr defaultRowHeight="19"/>' +
      colsXml +
      '<sheetData>' + rowsXml.join('') + '</sheetData>' +
      (filters.length ? '<autoFilter ref="A' + filters[0].first + ':' + colLetter(Math.max(1, filters[0].cols)) + filters[0].last + '"/>' : '') +
      (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(function (m) {
        return '<mergeCell ref="' + m + '"/>';
      }).join('') + '</mergeCells>' : '') +
      cfXml +
      dvXml +
      '<pageMargins left="0.4" right="0.4" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>' +
      '<pageSetup orientation="' + (sheet.orientation || 'landscape') + '" fitToWidth="1" fitToHeight="0"/>' +
      (rIds.drawing ? '<drawing r:id="' + rIds.drawing + '"/>' : '') +
      tableXml +
      '</worksheet>';
  }

  function workbookXml(sheets, pivots) {
    var sheetEls = sheets.map(function (s, i) {
      return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
    }).join('');
    /* pivotCaches 는 calcPr 뒤에 온다 (스키마 순서) */
    var cacheEls = (pivots || []).map(function (pv) {
      return '<pivotCache cacheId="' + pv.cacheId + '" r:id="rId' + (sheets.length + 2 + (pv.__index - 1)) + '"/>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<workbookPr/>' +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000" activeTab="0"/></bookViews>' +
      '<sheets>' + sheetEls + '</sheets>' +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/>' +
      (cacheEls ? '<pivotCaches>' + cacheEls + '</pivotCaches>' : '') +
      '</workbook>';
  }

  function workbookRels(sheets, pivots) {
    var rels = sheets.map(function (s, i) {
      return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL.worksheet + '" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
    }).join('');
    rels += '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + REL.styles + '" Target="styles.xml"/>';
    (pivots || []).forEach(function (pv) {
      rels += '<Relationship Id="rId' + (sheets.length + 1 + pv.__index) + '" Type="' + REL.pivotCacheDefinition + '" Target="pivotCache/pivotCacheDefinition' + pv.cacheId + '.xml"/>';
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>';
  }

  function contentTypes(sheets, charts, tableParts, pivots, mediaParts) {
    var imgDefaults = '';
    var exts = {};
    (mediaParts || []).forEach(function (m) { exts[m.name.split('.').pop()] = 1; });
    if (exts.jpg) imgDefaults += '<Default Extension="jpg" ContentType="image/jpeg"/>';
    if (exts.png) imgDefaults += '<Default Extension="png" ContentType="image/png"/>';
    if (exts.gif) imgDefaults += '<Default Extension="gif" ContentType="image/gif"/>';
    var overrides = sheets.map(function (s, i) {
      return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    }).join('');
    var chartOverrides = (charts || []).map(function (c) {
      return '<Override PartName="/xl/charts/chart' + c.__chartIndex + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';
    }).join('');
    var drawingOverrides = sheets.map(function (s, i) {
      return s.__relIds && s.__relIds.drawing
        ? '<Override PartName="/xl/drawings/drawing' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
        : '';
    }).join('');
    var tableOverrides = (tableParts || []).map(function (t) {
      return '<Override PartName="/xl/tables/table' + t.spec.id + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>';
    }).join('');
    var pivotOverrides = (pivots || []).map(function (pv) {
      return '<Override PartName="/xl/pivotCache/pivotCacheDefinition' + pv.cacheId + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheDefinition+xml"/>' +
        '<Override PartName="/xl/pivotCache/pivotCacheRecords' + pv.cacheId + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheRecords+xml"/>' +
        '<Override PartName="/xl/pivotTables/pivotTable' + pv.__index + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml"/>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      imgDefaults +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      overrides +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      chartOverrides + drawingOverrides + tableOverrides + pivotOverrides +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';
  }

  function rootRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
  }

  function coreXml(title) {
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(title || '') + '</dc:title><dc:creator>문서 자동화</dc:creator>' +
      '<cp:lastModifiedBy>문서 자동화</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified>' +
      '</cp:coreProperties>';
  }

  function appXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
      'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>문서 자동화</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
      '<Company>ATC AX</Company><AppVersion>16.0300</AppVersion></Properties>';
  }


  /* ------------------------------------------------------------ 파트 조립 */
  /* 차트·조건부 서식·데이터 유효성·표·피벗은 xlsx-adv / xlsx-pivot 모듈이 만든다.
     여기서는 시트별 관계(rId)를 정하고 파트를 모으는 일만 한다. */

  var REL = {
    worksheet: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet',
    styles: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles',
    drawing: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing',
    image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
    chart: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart',
    table: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/table',
    pivotTable: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotTable',
    pivotCacheDefinition: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotCacheDefinition',
    pivotCacheRecords: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotCacheRecords'
  };

  function drawingXml(sheetCharts) {
    return ATC.xlsxAdv.drawingXml(sheetCharts);
  }

  function build(workbook) {
    var used = {};
    var adv = ATC.xlsxAdv;
    var charts = (workbook.charts || []).slice();
    var pivots = (workbook.pivots || []).slice();
    var pictures = (workbook.pictures || []).slice();
    var sheets = (workbook.sheets || []).map(function (s) {
      return Object.assign({}, s, { name: sheetSafeName(s.name || s.title, used) });
    });
    if (!sheets.length) {
      sheets = [{ name: '요약', blocks: [{ t: 'title', text: workbook.title || '데이터' }, { t: 'note', text: '내용이 없습니다.' }] }];
    }

    /* 1) 시트별로 들어갈 파트를 모으고 관계 ID 를 미리 배정한다 */
    var perSheet = sheets.map(function () { return { charts: [], tables: [], pivots: [], pictures: [], rIds: {} }; });
    var mediaParts = [];
    pictures.forEach(function (p, pi) {
      p.__mediaIndex = mediaParts.length + 1;
      p.mediaName = 'image' + p.__mediaIndex + '.' + (p.ext || 'jpg');
      mediaParts.push({ name: 'xl/media/' + p.mediaName, data: p.bytes });
      perSheet[p.sheetIndex || 0].pictures.push(p);
    });
    charts.forEach(function (ch) {
      var i = ch.sheetIndex || 0;
      ch.__chartIndex = charts.indexOf(ch) + 1;
      perSheet[i].charts.push(ch);
    });
    var tableParts = [];
    sheets.forEach(function (s, i) {
      (s.tables || []).forEach(function (t) {
        var id = tableParts.length + 1;
        var spec = Object.assign({ id: id, name: t.name || adv.tableName(t.seed || s.name, id) }, t);
        tableParts.push({ sheetIndex: i, spec: spec });
        perSheet[i].tables.push(spec);
      });
    });
    pivots.forEach(function (pv, pi) {
      pv.__index = pi + 1;
      pv.cacheId = pi + 1;
      perSheet[pv.sheetIndex || 0].pivots.push(pv);
    });

    sheets.forEach(function (s, i) {
      var rels = {};
      var n = 1;
      if (perSheet[i].charts.length || (perSheet[i].pictures || []).length) { rels.drawing = 'rId' + n++; }
      perSheet[i].tables.forEach(function (t) { t.rId = 'rId' + n++; });
      perSheet[i].pivots.forEach(function (p) { p.rId = 'rId' + n++; });
      s.__relIds = rels;
      s.__tables = perSheet[i].tables;
      s.__charts = perSheet[i].charts;
    });

    /* 2) 시트 XML — 이때 표 블록 위치(__marks)가 기록된다 */
    var sheetXmls = sheets.map(function (s) { return sheetXml(s); });

    /* 3) 피벗 파트 — 방금 기록한 피벗 표 위치를 ref 로 쓴다 */
    var files = [];
    pivots.forEach(function (pv) {
      var sheet = sheets[pv.sheetIndex || 0];
      var mark = (sheet.__marks || {})[pv.mark] || { row: 1, nCols: pv.nCols || 3, nRows: 10 };
      var lastCol = colLetter(Math.max(1, mark.nCols));
      var ref = 'A' + mark.row + ':' + lastCol + (mark.row + Math.max(0, mark.nRows) - 1);
      var calc = ATC.pivot.compute(pv);
      var cacheId = pv.cacheId;
      files.push({ name: 'xl/pivotCache/pivotCacheDefinition' + cacheId + '.xml', data: ATC.pivot.cacheXml(pv, cacheId) });
      files.push({ name: 'xl/pivotCache/pivotCacheRecords' + cacheId + '.xml', data: ATC.pivot.recordsXml(pv) });
      files.push({
        name: 'xl/pivotCache/_rels/pivotCacheDefinition' + cacheId + '.xml.rels',
        data: adv.rels([{ id: 'rId1', type: REL.pivotCacheRecords, target: 'pivotCacheRecords' + cacheId + '.xml' }])
      });
      files.push({ name: 'xl/pivotTables/pivotTable' + pv.__index + '.xml', data: ATC.pivot.tableXml(pv, ref, cacheId, calc) });
      files.push({
        name: 'xl/pivotTables/_rels/pivotTable' + pv.__index + '.xml.rels',
        data: adv.rels([{ id: 'rId1', type: REL.pivotCacheDefinition, target: '../pivotCache/pivotCacheDefinition' + cacheId + '.xml' }])
      });
    });

    /* 4) 차트·사진 + 드로잉 — 시트마다 하나의 드로잉에 여러 개를 얹는다 */
    sheets.forEach(function (s, i) {
      var list = perSheet[i].charts;
      var pics = perSheet[i].pictures || [];
      if (!list.length && !pics.length) return;
      var anchors = [];
      var meta = s.__rows || { first: 2, last: 12 };
      list.forEach(function (ch, k) {
        var srcMeta = ch.srcRows || (ch.sourceSheet ? null : meta) || { first: 2, last: 12 };
        var first = ch.firstRow || (srcMeta && srcMeta.first) || 2;
        var last = ch.lastRow || (srcMeta && srcMeta.last) || 12;
        files.push({ name: 'xl/charts/chart' + ch.__chartIndex + '.xml', data: adv.chartXml(ch, ch.sourceSheet || s.name, first, last) });
        var anchor = ch.anchor || {
          from: { col: 0, row: (meta.last || 12) + 2 + k * 19 },
          to: { col: 8, row: (meta.last || 12) + 2 + k * 19 + 17 }
        };
        anchors.push({ kind: 'chart', rId: 'rId' + (k + 1), name: ch.title || ('차트 ' + (k + 1)), from: anchor.from, to: anchor.to });
      });
      pics.forEach(function (p, k) {
        anchors.push({
          kind: 'pic', rId: 'rId' + (list.length + k + 1), name: p.name || ('사진 ' + (k + 1)),
          from: p.anchor && p.anchor.from ? p.anchor.from : { col: 0, row: (meta.last || 12) + 2 + (list.length + k) * 21 },
          to: p.anchor && p.anchor.to ? p.anchor.to : { col: 6, row: (meta.last || 12) + 22 + (list.length + k) * 21 }
        });
      });
      var dIdx = i + 1;
      files.push({ name: 'xl/drawings/drawing' + dIdx + '.xml', data: adv.drawingXml(anchors) });
      files.push({
        name: 'xl/drawings/_rels/drawing' + dIdx + '.xml.rels',
        data: adv.rels(list.map(function (ch, k) {
          return { id: 'rId' + (k + 1), type: REL.chart, target: '../charts/chart' + ch.__chartIndex + '.xml' };
        }).concat(pics.map(function (p, k) {
          return { id: 'rId' + (list.length + k + 1), type: REL.image, target: '../media/' + p.mediaName };
        })))
      });
      s.__drawingFile = dIdx;
      s.__anchors = anchors;
    });

    /* 5) 시트 관계 파일 */
    sheets.forEach(function (s, i) {
      var rels = [];
      if (s.__relIds.drawing) rels.push({ id: s.__relIds.drawing, type: REL.drawing, target: '../drawings/drawing' + (i + 1) + '.xml' });
      (s.__tables || []).forEach(function (t) {
        rels.push({ id: t.rId, type: REL.table, target: '../tables/table' + t.id + '.xml' });
        files.push({ name: 'xl/tables/table' + t.id + '.xml', data: adv.tableXml(t) });
      });
      perSheet[i].pivots.forEach(function (p) {
        rels.push({ id: p.rId, type: REL.pivotTable, target: '../pivotTables/pivotTable' + p.__index + '.xml' });
      });
      if (rels.length) files.push({ name: 'xl/worksheets/_rels/sheet' + (i + 1) + '.xml.rels', data: adv.rels(rels) });
    });

    /* 6) 시트 본문과 나머지 파트 */
    sheets.forEach(function (s, i) {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXmls[i] });
    });

    var head = [
      { name: '[Content_Types].xml', data: contentTypes(sheets, charts, tableParts, pivots, mediaParts) },
      { name: '_rels/.rels', data: rootRels() },
      { name: 'xl/workbook.xml', data: workbookXml(sheets, pivots) },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels(sheets, pivots) },
      { name: 'xl/styles.xml', data: stylesXml() }
    ];
    files = head.concat(files);
    files.push({ name: 'docProps/core.xml', data: coreXml(workbook.title) });
    files.push({ name: 'docProps/app.xml', data: appXml() });
    mediaParts.forEach(function (m) { files.push(m); });
    return ATC.zip.zip(files);
  }

  ATC.xlsx = {
    build: build,
    sheetXml: sheetXml,
    stylesXml: stylesXml,
    colLetter: colLetter,
    blockRows: blockRows,
    rowsUsed: rowsUsed,
    XF: XF
  };
})(window);
