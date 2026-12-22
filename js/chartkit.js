/* ==========================================================================
   문서 자동화 · chartkit.js
   PPT · Word 공통 네이티브 차트 파트 빌더
   · 차트 스펙(cats · series) → DrawingML chart 파트 + 임베디드 워크북(.xlsx)
   · 임베디드 워크북이 있어야 PowerPoint/Word 안에서 '차트 데이터 편집'이 열린다
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});

  var SHEET = '데이터';

  /**
   * chart = {type:'col'|'bar'|'line'|'pie'|'doughnut'|'area', title, catLabel,
   *          cats:[...], series:[{name, values:[...], color}], numFmt, legend, dataLabels}
   * idx = 1부터 시작하는 차트 번호 (파일 이름 계산용)
   */
  function partsOf(chart, idx) {
    var cats = (chart.cats || []).slice(0, 40);
    var series = (chart.series || []).map(function (se, i) {
      return {
        name: se.name || ('값 ' + (i + 1)),
        col: ATC.xlsx.colLetter(2 + i),
        values: (se.values || []).slice(0, cats.length),
        color: se.color
      };
    });
    if (!series.length) series = [{ name: '값', col: 'B', values: cats.map(function () { return 0; }) }];

    var spec = {
      type: chart.type || 'col',
      title: chart.title || '',
      catCol: 'A',
      cats: cats,
      series: series,
      numFmt: chart.numFmt || '#,##0',
      legend: chart.legend,
      dataLabels: chart.dataLabels
    };
    var first = 2;
    var last = 1 + cats.length;
    var xml = ATC.xlsxAdv.chartXml(spec, SHEET, first, last);
    /* 외부(임베디드) 워크북 연결 — r:id 는 차트 rels 의 rId1 */
    xml = xml.replace('</c:chartSpace>',
      '<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>');

    var cols = [{ label: chart.catLabel || '구분', type: 'text' }].concat(series.map(function (se) {
      return { label: se.name, type: 'number' };
    }));
    var rows = cats.map(function (c, i) {
      return [c].concat(series.map(function (se) {
        var v = se.values[i];
        return (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
      }));
    });
    var workbook = ATC.xlsx.build({
      title: chart.title || '차트 데이터',
      sheets: [{
        name: SHEET,
        /* 제목 줄을 넣으면 차트가 가리키는 칸(2행부터)이 어긋난다 → 1행은 항목 이름, 2행부터 값 */
        blocks: [
          { t: 'table', cols: cols, rows: rows, totals: false, autofilter: false }
        ]
      }]
    });

    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" ' +
      'Target="../embeddings/Microsoft_Excel_Worksheet' + idx + '.xlsx"/>' +
      '</Relationships>';

    return { chartXml: xml, rels: rels, workbook: workbook, sheet: SHEET, first: first, last: last };
  }

  ATC.chartkit = { partsOf: partsOf, SHEET: SHEET };
})(window);
