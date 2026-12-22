/* ==========================================================================
   문서 자동화 · xlsx-adv.js
   Excel 고급 파트 빌더 — 네이티브 차트 6종 · 조건부 서식 · 데이터 유효성 · Excel 표
   · 모든 XML 은 ISO/IEC 29500 (SpreadsheetML / DrawingML Chart) 스펙 순서를 지킨다.
   · 차트는 셀 범위를 직접 가리키므로 사용자가 숫자를 고치면 그림도 따라 바뀐다.
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;
  var esc = C.escXml;

  /* 차트 기본 팔레트 — 대시보드에서 순서대로 돌려 쓴다 */
  var PALETTE = ['2F5BD7', '2FA36B', 'E4A24A', '9A7BEA', '58B6C8', 'D9615B', '4F7CFF', '8B93A1'];
  var FONT = '맑은 고딕';
  var INK = '111827';
  var GRID = 'E2E8F0';
  var AXIS = 'CBD5E1';
  var MUTED = '475569';

  function quoteSheet(name) {
    return "'" + String(name === undefined || name === null ? '' : name).replace(/'/g, "''") + "'";
  }

  function ref(sheetName, col, first, last) {
    return quoteSheet(sheetName) + '!$' + col + '$' + first + ':$' + col + '$' + last;
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  /* ------------------------------------------------------------ 공통 조각 */
  function txPr(size, color, bold) {
    return '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + (size || 800) + '"' + (bold ? ' b="1"' : '') + '>' +
      '<a:solidFill><a:srgbClr val="' + (color || MUTED) + '"/></a:solidFill>' +
      '<a:latin typeface="' + FONT + '"/><a:ea typeface="' + FONT + '"/></a:defRPr></a:pPr>' +
      '<a:endParaRPr lang="ko-KR"/></a:p></c:txPr>';
  }

  function strCache(vals) {
    return '<c:strCache><c:ptCount val="' + vals.length + '"/>' + vals.map(function (v, i) {
      return '<c:pt idx="' + i + '"><c:v>' + esc(String(v === null || v === undefined ? '' : v)) + '</c:v></c:pt>';
    }).join('') + '</c:strCache>';
  }

  function numCache(vals) {
    return '<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + vals.length + '"/>' + vals.map(function (v, i) {
      return '<c:pt idx="' + i + '"><c:v>' + num(v) + '</c:v></c:pt>';
    }).join('') + '</c:numCache>';
  }

  function serCommon(se, i, spec, sheetName, first, last, cats) {
    return '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/>' +
      '<c:tx><c:strRef><c:f>' + esc(quoteSheet(sheetName) + '!$' + se.col + '$' + Math.max(1, first - 1)) + '</c:f>' +
      '<c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' + esc(se.name || '') + '</c:v></c:pt></c:strCache></c:strRef></c:tx>' +
      '<c:spPr><a:solidFill><a:srgbClr val="' + (se.color || PALETTE[i % PALETTE.length]) + '"/></a:solidFill>' +
      '<a:ln w="19050"><a:solidFill><a:srgbClr val="' + (se.color || PALETTE[i % PALETTE.length]) + '"/></a:solidFill></a:ln></c:spPr>';
  }

  function catBlock(spec, sheetName, first, last) {
    return '<c:cat><c:strRef><c:f>' + esc(ref(sheetName, spec.catCol, first, last)) + '</c:f>' +
      strCache(spec.cats || []) + '</c:strRef></c:cat>';
  }

  function valBlock(se, sheetName, first, last) {
    return '<c:val><c:numRef><c:f>' + esc(ref(sheetName, se.col, first, last)) + '</c:f>' +
      numCache(se.values || []) + '</c:numRef></c:val>';
  }

  /* 파이/도넛은 조각마다 색을 직접 준다 */
  function piePoints(n) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<c:dPt><c:idx val="' + i + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="' +
        PALETTE[i % PALETTE.length] + '"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>';
    }
    return out;
  }

  /* mode: 'val'(값) | 'pct'(비율) */
  function dLbls(show, mode, fmt, color) {
    if (!show) return '';
    var pct = mode === 'pct';
    return '<c:dLbls><c:numFmt formatCode="' + (pct ? '0%' : (fmt || '#,##0')) + '" sourceLinked="0"/>' +
      '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' + txPr(900, color || INK, true) +
      '<c:showLegendKey val="0"/><c:showVal val="' + (pct ? 0 : 1) + '"/><c:showCatName val="0"/>' +
      '<c:showSerName val="0"/><c:showPercent val="' + (pct ? 1 : 0) + '"/><c:showBubbleSize val="0"/></c:dLbls>';
  }

  /* horizontal: 가로 막대 — 항목 축은 왼쪽, 첫 항목이 맨 위 */
  function catAx(id, crossId, horizontal) {
    return '<c:catAx><c:axId val="' + id + '"/><c:scaling><c:orientation val="' + (horizontal ? 'maxMin' : 'minMax') + '"/></c:scaling>' +
      '<c:delete val="0"/><c:axPos val="' + (horizontal ? 'l' : 'b') + '"/>' +
      '<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/>' +
      '<c:tickLblPos val="low"/>' +
      '<c:spPr><a:ln><a:solidFill><a:srgbClr val="' + AXIS + '"/></a:solidFill></a:ln></c:spPr>' +
      txPr(850, MUTED) +
      '<c:crossAx val="' + crossId + '"/><c:crosses val="autoZero"/><c:auto val="1"/>' +
      '<c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>';
  }

  function valAx(id, crossId, fmt, horizontal) {
    return '<c:valAx><c:axId val="' + id + '"/><c:scaling><c:orientation val="minMax"/></c:scaling>' +
      '<c:delete val="0"/><c:axPos val="' + (horizontal ? 'b' : 'l') + '"/>' +
      '<c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="' + GRID + '"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>' +
      '<c:numFmt formatCode="' + (fmt || '#,##0') + '" sourceLinked="0"/>' +
      '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
      '<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' + txPr(850, MUTED) +
      '<c:crossAx val="' + crossId + '"/><c:crosses val="' + (horizontal ? 'max' : 'autoZero') + '"/><c:crossBetween val="between"/></c:valAx>';
  }

  function legendBlock(pos) {
    if (pos === 'none') return '';   /* 범례를 숨길 때는 요소 자체를 넣지 않는다 (스키마) */
    return '<c:legend><c:legendPos val="' + (pos === 'right' ? 'r' : 'b') + '"/><c:overlay val="0"/>' +
      '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' + txPr(850, MUTED) + '</c:legend>';
  }

  function titleBlock(text) {
    if (!text) return '<c:autoTitleDeleted val="1"/>';
    return '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1150" b="1">' +
      '<a:solidFill><a:srgbClr val="' + INK + '"/></a:solidFill><a:latin typeface="' + FONT + '"/><a:ea typeface="' + FONT + '"/>' +
      '</a:defRPr></a:pPr><a:r><a:rPr lang="ko-KR" sz="1150" b="1"/><a:t>' + esc(text) + '</a:t></a:r></a:p></c:rich></c:tx>' +
      '<c:overlay val="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:title><c:autoTitleDeleted val="0"/>';
  }

  /* ------------------------------------------------------- 차트 스페이스 */
  function chartXml(spec, sheetName, first, last) {
    var type = spec.type || 'col';
    var axes = '';
    var body = '';
    var series = spec.series || [];
    var fmt = spec.numFmt || '#,##0';

    if (type === 'pie' || type === 'doughnut') {
      var se = series[0] || { col: spec.catCol, values: [], name: spec.title || '' };
      var pieSer = serCommon(se, 0, spec, sheetName, first, last, spec.cats) +
        piePoints((spec.cats || []).length) +
        catBlock(spec, sheetName, first, last) + valBlock(se, sheetName, first, last) + '</c:ser>';
      if (type === 'pie') {
        body = '<c:pieChart><c:varyColors val="1"/>' + pieSer + dLbls(spec.dataLabels !== false, 'pct', '', 'FFFFFF') +
          '<c:firstSliceAng val="0"/></c:pieChart>';
      } else {
        body = '<c:doughnutChart><c:varyColors val="1"/>' + pieSer + dLbls(spec.dataLabels !== false, 'pct', '', 'FFFFFF') +
          '<c:firstSliceAng val="0"/><c:holeSize val="58"/></c:doughnutChart>';
      }
    } else if (type === 'line' || type === 'area') {
      body = series.map(function (s, i) {
        var inner = serCommon(s, i, spec, sheetName, first, last, spec.cats);
        if (type === 'line') {
          inner += '<c:marker><c:symbol val="' + (s.marker || 'circle') + '"/><c:size val="5"/></c:marker>';
        }
        inner += dLbls(spec.dataLabels === true, 'val', fmt) + catBlock(spec, sheetName, first, last) + valBlock(s, sheetName, first, last);
        if (type === 'line') inner += '<c:smooth val="0"/>';
        return inner + '</c:ser>';
      }).join('');
      axes = catAx('111111111', '222222222') + valAx('222222222', '111111111', fmt);
      var axIds = '<c:axId val="111111111"/><c:axId val="222222222"/>';
      body = type === 'line'
        ? '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>' + body + '<c:marker val="1"/>' + axIds + '</c:lineChart>'
        : '<c:areaChart><c:grouping val="standard"/><c:varyColors val="0"/>' + body + axIds + '</c:areaChart>';
    } else {
      var dir = type === 'bar' ? 'bar' : 'col';
      body = '<c:barChart><c:barDir val="' + dir + '"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
        series.map(function (s, i) {
          return serCommon(s, i, spec, sheetName, first, last, spec.cats) + '<c:invertIfNegative val="0"/>' +
            dLbls(spec.dataLabels === true, 'val', fmt) + catBlock(spec, sheetName, first, last) + valBlock(s, sheetName, first, last) + '</c:ser>';
        }).join('') +
        '<c:gapWidth val="70"/><c:overlap val="-10"/>' +
        '<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>';
      /* 막대 차트는 항목 축(catAx) + 값 축(valAx) 한 쌍이어야 PowerPoint 가 연다 */
      axes = catAx('111111111', '222222222', dir === 'bar') + valAx('222222222', '111111111', fmt, dir === 'bar');
    }

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<c:date1904 val="0"/><c:lang val="ko-KR"/><c:roundedCorners val="0"/>' +
      '<c:chart>' + titleBlock(spec.title) +
      '<c:plotArea><c:layout/>' + body + axes +
      '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>' +
      legendBlock(spec.legend || ((type === 'pie' || type === 'doughnut') ? 'right' : 'bottom')) +
      '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>' +
      '</c:chart>' +
      '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln></c:spPr>' +
      '</c:chartSpace>';
  }

  /* --------------------------------------------------- 드로잉(다중 차트) */
  /** anchors: [{rId, name, from:{col,row}, to:{col,row}, off:{x,y}}] */
  function drawingXml(anchors) {
    var body = (anchors || []).map(function (a, i) {
      var from = a.from || { col: 0, row: 0 };
      var to = a.to || { col: 8, row: 18 };
      if (a.kind === 'pic') {
        return '<xdr:twoCellAnchor editAs="oneCell">' +
          '<xdr:from><xdr:col>' + from.col + '</xdr:col><xdr:colOff>' + (from.dx || 0) + '</xdr:colOff>' +
          '<xdr:row>' + from.row + '</xdr:row><xdr:rowOff>' + (from.dy || 0) + '</xdr:rowOff></xdr:from>' +
          '<xdr:to><xdr:col>' + to.col + '</xdr:col><xdr:colOff>' + (to.dx || 0) + '</xdr:colOff>' +
          '<xdr:row>' + to.row + '</xdr:row><xdr:rowOff>' + (to.dy || 0) + '</xdr:rowOff></xdr:to>' +
          '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (i + 2) + '" name="' + esc(a.name || ('사진 ' + (i + 1))) + '"/>' +
          '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
          '<xdr:blipFill><a:blip r:embed="' + a.rId + '"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
          '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>' +
          '<xdr:clientData/></xdr:twoCellAnchor>';
      }
      return '<xdr:twoCellAnchor editAs="oneCell">' +
        '<xdr:from><xdr:col>' + from.col + '</xdr:col><xdr:colOff>' + (from.dx || 0) + '</xdr:colOff>' +
        '<xdr:row>' + from.row + '</xdr:row><xdr:rowOff>' + (from.dy || 0) + '</xdr:rowOff></xdr:from>' +
        '<xdr:to><xdr:col>' + to.col + '</xdr:col><xdr:colOff>' + (to.dx || 0) + '</xdr:colOff>' +
        '<xdr:row>' + to.row + '</xdr:row><xdr:rowOff>' + (to.dy || 0) + '</xdr:rowOff></xdr:to>' +
        '<xdr:graphicFrame macro="">' +
        '<xdr:nvGraphicFramePr><xdr:cNvPr id="' + (i + 2) + '" name="' + esc(a.name || ('차트 ' + (i + 1))) + '"/>' +
        '<xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>' +
        '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
        '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="' + a.rId + '"/>' +
        '</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + body + '</xdr:wsDr>';
  }

  function rels(list) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list.map(function (r) {
        return '<Relationship Id="' + r.id + '" Type="' + r.type + '" Target="' + esc(r.target) + '"/>';
      }).join('') + '</Relationships>';
  }

  /* ------------------------------------------------------- 조건부 서식 */
  var CF_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

  /**
   * rules: [{type:'cellIs', operator:'equal', formulas:['"합격"'], dxfId:0}]
   *        [{type:'colorScale', cfvo:[{type:'min'},{type:'percentile',val:50},{type:'max'}], colors:['FFF8696B','FFFFEB84','FF63BE7B']}]
   *        [{type:'dataBar', color:'FF638EC6', cfvo:[{type:'min'},{type:'max'}]}]
   *        [{type:'expression', formula:'$C6>0', dxfId:2}]
   *        [{type:'iconSet', iconSet:'3TrafficLights1'}]
   */
  function cfRulesXml(rules, startPriority) {
    var prio = startPriority || 1;
    return (rules || []).map(function (r) {
      var p = prio++;
      var attrs = ' type="' + r.type + '" priority="' + p + '"';
      if (r.dxfId !== undefined) attrs += ' dxfId="' + r.dxfId + '"';
      if (r.operator) attrs += ' operator="' + r.operator + '"';
      if (r.stopIfTrue) attrs += ' stopIfTrue="1"';
      if (r.text) attrs += ' text="' + esc(r.text) + '"';
      if (r.type === 'colorScale') {
        return '<cfRule' + attrs + '><colorScale>' +
          (r.cfvo || []).map(function (v) {
            return '<cfvo type="' + v.type + '"' + (v.val !== undefined ? ' val="' + v.val + '"' : '') + '/>';
          }).join('') +
          (r.colors || []).map(function (c) { return '<color rgb="' + c + '"/>'; }).join('') +
          '</colorScale></cfRule>';
      }
      if (r.type === 'dataBar') {
        return '<cfRule' + attrs + '><dataBar><cfvo type="min"/><cfvo type="max"/>' +
          '<color rgb="' + (r.color || 'FF638EC6') + '"/></dataBar></cfRule>';
      }
      if (r.type === 'iconSet') {
        return '<cfRule' + attrs + '><iconSet iconSet="' + (r.iconSet || '3TrafficLights1') + '"/></cfRule>';
      }
      return '<cfRule' + attrs + '>' + (r.formulas || []).map(function (f) {
        return '<formula>' + esc(f) + '</formula>';
      }).join('') + '</cfRule>';
    }).join('');
  }

  function conditionalFormattingXml(blocks, startPriority) {
    if (!blocks || !blocks.length) return '';
    var prio = startPriority || 1;
    return blocks.map(function (b) {
      var xml = cfRulesXml(b.rules, prio);
      prio += (b.rules || []).length;
      return '<conditionalFormatting sqref="' + esc(b.sqref) + '">' + xml + '</conditionalFormatting>';
    }).join('');
  }

  /* ---------------------------------------------------- 데이터 유효성 */
  function dataValidationsXml(list) {
    if (!list || !list.length) return '';
    return '<dataValidations count="' + list.length + '">' + list.map(function (d) {
      var attrs = ' type="' + (d.type || 'list') + '"';
      if (d.operator) attrs += ' operator="' + d.operator + '"';
      if (d.allowBlank !== false) attrs += ' allowBlank="1"';
      attrs += ' showInputMessage="1" showErrorMessage="1"';
      if (d.promptTitle) attrs += ' promptTitle="' + esc(d.promptTitle) + '"';
      if (d.prompt) attrs += ' prompt="' + esc(d.prompt) + '"';
      if (d.errorTitle) attrs += ' errorTitle="' + esc(d.errorTitle) + '"';
      if (d.error) attrs += ' error="' + esc(d.error) + '"';
      if (d.errorStyle) attrs += ' errorStyle="' + d.errorStyle + '"';
      attrs += ' sqref="' + esc(d.sqref) + '"';
      var inner = '';
      if (d.type === 'list') {
        var f1 = d.source ? d.source : '"' + (d.options || []).join(',') + '"';
        inner = '<formula1>' + esc(f1) + '</formula1>';
      } else {
        if (d.formula1 !== undefined) inner += '<formula1>' + esc(d.formula1) + '</formula1>';
        if (d.formula2 !== undefined) inner += '<formula2>' + esc(d.formula2) + '</formula2>';
      }
      return '<dataValidation' + attrs + '>' + inner + '</dataValidation>';
    }).join('') + '</dataValidations>';
  }

  /* ------------------------------------------------------------ Excel 표 */
  function columnNames(cols) {
    var used = {};
    return (cols || []).map(function (c, i) {
      var base = String((c && c.name) || ('열' + (i + 1))).replace(/[\[\]]/g, '').trim() || ('열' + (i + 1));
      var name = base, k = 2;
      while (used[name]) { name = (base + ' ' + k).trim(); k++; }
      used[name] = true;
      return name;
    });
  }

  function tableXml(spec) {
    var names = columnNames(spec.columns);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<table xmlns="' + CF_NS + '" id="' + spec.id + '" name="' + esc(spec.name) + '" displayName="' + esc(spec.name) + '" ' +
      'ref="' + esc(spec.ref) + '" headerRowCount="1" totalsRowShown="0">' +
      '<autoFilter ref="' + esc(spec.ref) + '"/>' +
      '<tableColumns count="' + names.length + '">' + names.map(function (nm, i) {
        return '<tableColumn id="' + (i + 1) + '" name="' + esc(nm) + '"/>';
      }).join('') + '</tableColumns>' +
      '<tableStyleInfo name="' + esc(spec.style || 'TableStyleMedium2') + '" showFirstColumn="0" showLastColumn="0" ' +
      'showRowStripes="' + (spec.striped === false ? 0 : 1) + '" showColumnStripes="0"/>' +
      '</table>';
  }

  /** Excel 표 이름은 공백/한글 특수문자를 쓸 수 없어 영문·숫자·_ 로 만든다 */
  function tableName(seed, idx) {
    var base = String(seed || 'Data').replace(/[^A-Za-z0-9_]/g, '');
    if (!base || /^[0-9]/.test(base)) base = 'T' + base;
    return (base + 'Tbl' + (idx || 1)).slice(0, 240);
  }

  ATC.xlsxAdv = {
    PALETTE: PALETTE,
    chartXml: chartXml,
    drawingXml: drawingXml,
    rels: rels,
    conditionalFormattingXml: conditionalFormattingXml,
    dataValidationsXml: dataValidationsXml,
    tableXml: tableXml,
    tableName: tableName,
    columnNames: columnNames,
    quoteSheet: quoteSheet,
    ref: ref
  };
})(window);
