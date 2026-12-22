/* ==========================================================================
   SNAPDECK STUDIO · pptx.js
   네이티브 PowerPoint(.pptx) 빌더 — 16:9 와이드 (13.333 × 7.5in)

   · snapdeck.js 의 기하 프리미티브(rect · ellipse · text · table · chart)를
     그대로 OOXML 로 옮긴다 → 화면 프리뷰와 다운로드 파일의 배치가 같다.
   · 텍스트는 네이티브 텍스트 상자, 표는 a:tbl, 차트는 c:chart(임베디드
     워크북 포함 — PowerPoint 에서 '데이터 편집' 가능), 장식은 네이티브 도형.
   · ISO/IEC 29500 순서 엄수: algn="l|ctr|r", 6자리 srgbClr, 빈 문단 a:p 보장,
     슬라이드마다 도형 id 1부터 재사용(중복 id 없음).
   ========================================================================== */
(function (global) {
  'use strict';
  var SDS = (global.SDS = global.SDS || {});
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;
  var SD = SDS.snapdeck;
  var esc = C.escXml;

  var EMU = 914400;
  var SW = 12192000, SH = 6858000;
  function inch(v) { return Math.round(v * EMU); }
  function hex(v, fb) { return SD.util.hx(v, fb || '000000'); }
  function algn(v) { return v === 'ctr' || v === 'r' || v === 'just' ? v : (v === 'center' ? 'ctr' : (v === 'right' ? 'r' : 'l')); }

  var PPT_FONT = {
    serif: { latin: 'Georgia', ea: '바탕' },
    mono: { latin: 'Consolas', ea: '맑은 고딕' },
    display: { latin: 'Arial Black', ea: '맑은 고딕' },
    sans: { latin: 'Segoe UI', ea: '맑은 고딕' }
  };
  function fontPair(kind) { return PPT_FONT[kind] || PPT_FONT.sans; }

  var TH = null;
  var SID = 1;
  function nid() { SID += 1; return SID; }

  /* ------------------------------------------------------------ 런/문단 */
  function runXml(r, o) {
    o = o || {};
    var kind = r.font === 'head' ? TH.head : (r.font === 'mono' ? 'mono' : (r.font === 'display' ? 'display' : (r.font === 'serif' ? 'serif' : TH.body)));
    var f = fontPair(kind);
    var sz = Math.max(100, Math.round((r.size || 10) * 100));
    var attrs = 'lang="ko-KR" sz="' + sz + '"' + (r.bold ? ' b="1"' : '') + (r.italic ? ' i="1"' : '') +
      (r.spc ? ' spc="' + Math.round(r.spc) + '"' : '') + ' dirty="0"';
    return '<a:r><a:rPr ' + attrs + '><a:solidFill><a:srgbClr val="' + hex(r.color, TH.ink) + '"/></a:solidFill>' +
      '<a:latin typeface="' + esc(f.latin) + '"/><a:ea typeface="' + esc(f.ea) + '"/></a:rPr>' +
      '<a:t>' + esc(String(r.text === null || r.text === undefined ? '' : r.text)) + '</a:t></a:r>';
  }

  function paraXml(pa) {
    var ppr = '<a:pPr algn="' + algn(pa.align) + '">' +
      '<a:lnSpc><a:spcPct val="' + Math.round((pa.line || 1.22) * 100000) + '"/></a:lnSpc>' +
      '<a:spcBef><a:spcPts val="' + Math.round((pa.before || 0) * 100) + '"/></a:spcBef>' +
      '<a:spcAft><a:spcPts val="' + Math.round((pa.after || 0) * 100) + '"/></a:spcAft>' +
      '<a:buNone/></a:pPr>';
    var runs = (pa.runs || []).map(function (r) { return runXml(r); }).join('');
    if (!runs) runs = '<a:endParaRPr lang="ko-KR"/>';
    return '<a:p>' + ppr + runs + '</a:p>';
  }

  function geom(radius, wIn, hIn) {
    if (!radius) return '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
    var adj;
    if (radius >= 0.3) adj = 50000;
    else {
      var minSide = Math.min(wIn || 1, hIn || 1) || 1;
      adj = Math.round(Math.min(0.18, radius / minSide) * 100000);
    }
    return '<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ' + adj + '"/></a:avLst></a:prstGeom>';
  }

  function textShape(p) {
    var id = nid();
    var pad = typeof p.pad === 'number' ? p.pad : (p.fill ? 0.2 : 0);
    var body = (p.paras || []).map(paraXml).join('');
    if (!body) body = '<a:p><a:endParaRPr lang="ko-KR"/></a:p>';
    var fill = p.fill ? '<a:solidFill><a:srgbClr val="' + hex(p.fill) + '"/></a:solidFill>' : '<a:noFill/>';
    var ln = p.line ? '<a:ln w="9525"><a:solidFill><a:srgbClr val="' + hex(p.line) + '"/></a:solidFill></a:ln>' : '<a:ln><a:noFill/></a:ln>';
    var anchor = p.anchor === 'ctr' ? 'ctr' : (p.anchor === 'b' ? 'b' : 't');
    /* 슬라이드 제목은 '제목 개체 틀'로 저장 — 개요 보기·화면 읽기 프로그램이 제목으로 인식한다 */
    var nv = p.isTitle
      ? '<p:cNvPr id="' + id + '" name="Title ' + id + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr>'
      : '<p:cNvPr id="' + id + '" name="' + esc((p.fill ? 'Card ' : 'Text ') + id) + '"/><p:cNvSpPr txBox="1"/><p:nvPr/>';
    return '<p:sp><p:nvSpPr>' + nv + '</p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + inch(p.w) + '" cy="' + inch(p.h) + '"/></a:xfrm>' +
      geom(p.radius, p.w, p.h) + fill + ln + '</p:spPr>' +
      '<p:txBody><a:bodyPr wrap="square" anchor="' + anchor + '" lIns="' + inch(pad) + '" tIns="' + inch(pad) + '" rIns="' + inch(pad) + '" bIns="' + inch(pad) + '"><a:noAutofit/></a:bodyPr>' +
      '<a:lstStyle/>' + body + '</p:txBody></p:sp>';
  }

  function rectShape(p) {
    var id = nid();
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Rect ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + inch(p.w) + '" cy="' + inch(p.h) + '"/></a:xfrm>' +
      geom(p.radius, p.w, p.h) +
      (p.fill ? '<a:solidFill><a:srgbClr val="' + hex(p.fill) + '"/></a:solidFill>' : '<a:noFill/>') +
      (p.line ? '<a:ln w="9525"><a:solidFill><a:srgbClr val="' + hex(p.line) + '"/></a:solidFill></a:ln>' : '<a:ln><a:noFill/></a:ln>') +
      '</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ko-KR"/></a:p></p:txBody></p:sp>';
  }

  /* 사진 — 원본 비율을 유지한 네이티브 그림 */
  function pictureShape(p, rid) {
    var id = nid();
    return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="Picture ' + id + '" descr="' + esc(p.alt || '') + '"/>' +
      '<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>' +
      '<p:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>' +
      '<p:spPr><a:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + inch(p.w) + '" cy="' + inch(p.h) + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  }
  function dataUrlParts(url) {
    var m = String(url || '').match(/^data:image\/(png|jpe?g);base64,(.+)$/);
    if (!m) return null;
    var bin = atob(m[2]), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { ext: m[1] === 'png' ? 'png' : 'jpeg', bytes: bytes };
  }

  function ellipseShape(p) {
    var id = nid();
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Ellipse ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + inch(p.w) + '" cy="' + inch(p.h) + '"/></a:xfrm>' +
      '<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>' +
      (p.fill ? '<a:solidFill><a:srgbClr val="' + hex(p.fill) + '"/></a:solidFill>' : '<a:noFill/>') +
      (p.line ? '<a:ln w="9525"><a:solidFill><a:srgbClr val="' + hex(p.line) + '"/></a:solidFill></a:ln>' : '<a:ln><a:noFill/></a:ln>') +
      '</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ko-KR"/></a:p></p:txBody></p:sp>';
  }

  /* 표 — 셀 글자는 칸 너비에 맞춰 잘라 넘침을 막는다 */
  function tableShape(p) {
    var id = nid();
    var rows = p.rows || [];
    var nCols = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat([1]));
    var weights = p.weights && p.weights.length === nCols ? p.weights : new Array(nCols).fill(1);
    var sum = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
    var wEmu = inch(p.w);
    var cols = weights.map(function (wt) { return Math.floor((wt / sum) * wEmu); });
    cols[cols.length - 1] = wEmu - cols.slice(0, -1).reduce(function (a, b) { return a + b; }, 0);

    var headH = inch(p.headH || 0.46), rowH = inch(p.rowH || 0.5);
    var trs = rows.map(function (row, ri) {
      var isHead = ri === 0 && p.headerRow !== false;
      var cells = [];
      for (var ci = 0; ci < nCols; ci++) {
        var val = row[ci] === undefined || row[ci] === null ? '' : String(row[ci]);
        var size = isHead ? (p.headSize || 10) : (p.size || 10.5);
        var align = isHead ? (ci === 0 ? 'l' : (p.aligns && p.aligns[ci] ? p.aligns[ci] : 'ctr'))
          : (p.aligns && p.aligns[ci] ? p.aligns[ci] : (ci === 0 ? 'l' : 'ctr'));
        var b = isHead || ci === 0;
        var color = isHead ? p.headInk : p.ink;
        var fill = isHead ? p.headFill : (ri % 2 === 0 ? p.rowFill : p.altFill);
        cells.push('<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' +
          '<a:p><a:pPr algn="' + algn(align) + '"><a:buNone/></a:pPr>' +
          '<a:r><a:rPr lang="ko-KR" sz="' + Math.round(size * 100) + '"' + (b ? ' b="1"' : '') + ' dirty="0">' +
          '<a:solidFill><a:srgbClr val="' + hex(color, TH.ink) + '"/></a:solidFill>' +
          '<a:latin typeface="' + esc(fontPair(TH.body).latin) + '"/><a:ea typeface="' + esc(fontPair(TH.body).ea) + '"/></a:rPr>' +
          '<a:t>' + esc(val) + '</a:t></a:r></a:p></a:txBody>' +
          '<a:tcPr marL="' + inch(0.1) + '" marR="' + inch(0.1) + '" marT="' + inch(0.03) + '" marB="' + inch(0.03) + '" anchor="ctr">' +
          '<a:lnL w="0"><a:noFill/></a:lnL><a:lnR w="0"><a:noFill/></a:lnR><a:lnT w="0"><a:noFill/></a:lnT>' +
          '<a:lnB w="6350"><a:solidFill><a:srgbClr val="' + hex(isHead ? p.headFill : p.line) + '"/></a:solidFill></a:lnB>' +
          '<a:solidFill><a:srgbClr val="' + hex(fill) + '"/></a:solidFill></a:tcPr></a:tc>');
      }
      return '<a:tr h="' + (isHead ? headH : rowH) + '">' + cells.join('') + '</a:tr>';
    }).join('');

    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Table ' + id + '"/>' +
      '<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
      '<p:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + wEmu + '" cy="' + inch(p.h) + '"/></p:xfrm>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">' +
      '<a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>' +
      cols.map(function (cw) { return '<a:gridCol w="' + cw + '"/>'; }).join('') +
      '</a:tblGrid>' + trs + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }

  function chartShape(p, rid) {
    var id = nid();
    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Chart ' + id + '"/>' +
      '<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
      '<p:xfrm><a:off x="' + inch(p.x) + '" y="' + inch(p.y) + '"/><a:ext cx="' + inch(p.w) + '" cy="' + inch(p.h) + '"/></p:xfrm>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
      '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="' + rid + '"/>' +
      '</a:graphicData></a:graphic></p:graphicFrame>';
  }

  /* ----------------------------------------------------------- 슬라이드 XML */
  function slideXml(shapes, bg) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
      '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="' + hex(bg) + '"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' +
      '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      shapes.join('') + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
  }

  /* ------------------------------------------------------------- 차트 파트 */
  var DEFAULT_PALETTE = ['2F5BD7', '2FA36B', 'E4A24A', '9A7BEA', '58B6C8', 'D9615B', '4F7CFF', '8B93A1'];

  function chartSpecOf(prim) {
    var ch = prim.chart || {};
    var type = ch.type || 'col';
    var cats = (ch.cats || []).map(String).slice(0, 14);
    var series = (ch.series || []).map(function (s, i) {
      return {
        name: s.name || ('값 ' + (i + 1)),
        values: (s.values || []).slice(0, cats.length).map(function (v) { var n = Number(v); return isFinite(n) ? n : 0; }),
        color: hex(s.color || TH.chart[i % TH.chart.length])
      };
    });
    if (!series.length) series = [{ name: '값', values: cats.map(function () { return 0; }), color: TH.chart[0] }];
    var legend = ch.legend === 'none' ? 'none' : (ch.legend || ((type === 'pie' || type === 'doughnut') ? 'right' : 'bottom'));
    return {
      type: type, title: '', catLabel: ch.catLabel || '구분', cats: cats, series: series,
      numFmt: String(ch.numFmt || '#,##0').replace(/"/g, '&quot;'), legend: legend,
      /* 화면 미리보기와 같은 기준으로 숫자를 막대 위에 표시한다 */
      dataLabels: ch.dataLabels !== undefined ? !!ch.dataLabels : (type === 'pie' || type === 'doughnut' || type === 'bar' || (type === 'col' && cats.length * series.length <= 12))
    };
  }

  function chartPartsOf(prim, idx) {
    var spec = chartSpecOf(prim);
    var parts = ATC.chartkit.partsOf(spec, idx);
    var xml = parts.chartXml;
    /* 기본 팔레트 → 테마 차트 팔레트로 치환 (파이/도넛 조각 포함) */
    DEFAULT_PALETTE.forEach(function (oldHex, i) {
      var to = TH.chart[i % TH.chart.length];
      var re = new RegExp(oldHex, 'gi');
      xml = xml.replace(re, to);
    });
    /* 축·범례·값 글자와 눈금선도 테마 색으로 (어두운 테마에서 안 보이던 문제) */
    [['475569', TH.soft], ['111827', TH.ink], ['CBD5E1', TH.border]].forEach(function (pair) {
      xml = xml.split('srgbClr val="' + pair[0] + '"').join('srgbClr val="' + pair[1] + '"');
    });
    xml = xml.replace('<c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="E2E8F0"/>', '<c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="' + TH.border + '"/>');
    /* 차트 영역 바탕/테두리를 카드 색에 맞춘다 */
    xml = xml.replace('</c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln></c:spPr>',
      '</c:chart><c:spPr><a:solidFill><a:srgbClr val="' + TH.card + '"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>');
    return { chartXml: xml, rels: parts.rels, workbook: parts.workbook };
  }

  /* --------------------------------------------------------- 테마/마스터 파트 */
  function themeXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="SnapDeck Studio">' +
      '<a:themeElements><a:clrScheme name="SnapDeck Studio">' +
      '<a:dk1><a:srgbClr val="' + TH.ink + '"/></a:dk1><a:lt1><a:srgbClr val="' + TH.bg + '"/></a:lt1>' +
      '<a:dk2><a:srgbClr val="' + TH.soft + '"/></a:dk2><a:lt2><a:srgbClr val="' + TH.surface + '"/></a:lt2>' +
      '<a:accent1><a:srgbClr val="' + TH.accent + '"/></a:accent1><a:accent2><a:srgbClr val="' + TH.accent2 + '"/></a:accent2>' +
      '<a:accent3><a:srgbClr val="' + TH.accentDeep + '"/></a:accent3><a:accent4><a:srgbClr val="' + TH.border + '"/></a:accent4>' +
      '<a:accent5><a:srgbClr val="' + TH.accentSoft + '"/></a:accent5><a:accent6><a:srgbClr val="' + TH.soft + '"/></a:accent6>' +
      '<a:hlink><a:srgbClr val="' + TH.accent + '"/></a:hlink><a:folHlink><a:srgbClr val="' + TH.soft + '"/></a:folHlink>' +
      '</a:clrScheme>' +
      '<a:fontScheme name="SnapDeck Studio"><a:majorFont><a:latin typeface="' + esc(fontPair(TH.head).latin) + '"/><a:ea typeface="' + esc(fontPair(TH.head).ea) + '"/><a:cs typeface=""/></a:majorFont>' +
      '<a:minorFont><a:latin typeface="' + esc(fontPair(TH.body).latin) + '"/><a:ea typeface="' + esc(fontPair(TH.body).ea) + '"/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="SnapDeck Studio">' +
      '<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements>' +
      '<a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  }

  var MASTER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    '<p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="548640" y="603504"/><a:ext cx="11094415" cy="676656"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR"/><a:t>제목</a:t></a:r></a:p></p:txBody></p:sp>' +
    '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" ' +
    'accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="2800" b="1"/></a:lvl1pPr></p:titleStyle>' +
    '<p:bodyStyle><a:lvl1pPr algn="l"><a:defRPr sz="1400"/></a:lvl1pPr></p:bodyStyle>' +
    '<p:otherStyle><a:lvl1pPr algn="l"><a:defRPr sz="1200"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>';

  var LAYOUT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="titleOnly" preserve="1">' +
    '<p:cSld name="Title Only"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="548640" y="603504"/><a:ext cx="11094415" cy="676656"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR"/><a:t>제목</a:t></a:r></a:p></p:txBody></p:sp>' +
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';

  var PRES_PROPS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>';

  var VIEW_PROPS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    '<p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr>' +
    '<p:gridSpacing cx="72008" cy="72008"/></p:viewPr>';

  /* ------------------------------------------------ 발표자 노트(Notes Slide) */
  var NOTES_MASTER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    '<p:cSld><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="1143000" y="685800"/><a:ext cx="4572000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
    '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="ko-KR"/></a:p></p:txBody></p:sp>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3" sz="quarter"/></p:nvPr></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
    '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:endParaRPr lang="ko-KR"/></a:p></p:txBody></p:sp>' +
    '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:notesStyle>' +
    '</p:notesMaster>';
  function notesMasterRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>' +
      '</Relationships>';
  }
  function notePara(text) {
    text = String(text === null || text === undefined ? '' : text);
    if (!text) return '<a:p><a:endParaRPr lang="ko-KR"/></a:p>';
    return '<a:p><a:r><a:rPr lang="ko-KR"/><a:t>' + esc(text) + '</a:t></a:r></a:p>';
  }
  function notesSlideXml(slide) {
    var paras = [];
    paras.push(notePara('발표자 노트'));
    String(slide.notes || '').split(/\n+/).forEach(function (line) { paras.push(notePara(line)); });
    paras.push(notePara(''));
    paras.push(notePara('발표 지침'));
    String(slide.coaching || '').split(/\n+/).forEach(function (line) { paras.push(notePara(line)); });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
      '<p:cSld><p:spTree>' +
      '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3" sz="quarter"/></p:nvPr></p:nvSpPr>' +
      '<p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>' + paras.join('') + '</p:txBody></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="4" name="Slide Number Placeholder 3"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" idx="5" sz="quarter"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
  }
  function notesSlideRels(page) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide' + page + '.xml"/>' +
      '</Relationships>';
  }

  function presentationXml(count) {
    var ids = [];
    for (var i = 0; i < count; i++) ids.push('<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>');
    var notesRid = count + 5;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      '<p:notesMasterIdLst><p:notesMasterId r:id="rId' + notesRid + '"/></p:notesMasterIdLst>' +
      '<p:sldIdLst>' + ids.join('') + '</p:sldIdLst>' +
      '<p:sldSz cx="' + SW + '" cy="' + SH + '"/>' +
      '<p:notesSz cx="6858000" cy="9144000"/>' +
      '<p:defaultTextStyle><a:defPPr><a:defRPr lang="ko-KR"/></a:defPPr></p:defaultTextStyle>' +
      '</p:presentation>';
  }

  function presentationRels(count) {
    var rels = '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>';
    for (var i = 0; i < count; i++) {
      rels += '<Relationship Id="rId' + (i + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + (i + 1) + '.xml"/>';
    }
    var base = count + 2;
    rels += '<Relationship Id="rId' + base + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>' +
      '<Relationship Id="rId' + (base + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>' +
      '<Relationship Id="rId' + (base + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>' +
      '<Relationship Id="rId' + (base + 3) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels + '</Relationships>';
  }

  function masterRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>' +
      '</Relationships>';
  }
  function layoutRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>' +
      '</Relationships>';
  }
  function slideRels(page, chartIdx, images) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
      (chartIdx ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + chartIdx + '.xml"/>' : '') +
      '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide' + page + '.xml"/>' +
      (images || []).map(function (im) {
        return '<Relationship Id="' + im.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + im.file + '"/>';
      }).join('') +
      '</Relationships>';
  }

  function contentTypes(count, chartCount, hasImages) {
    var chartDefaults = chartCount ? '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>' : '';
    var chartOverrides = '';
    for (var k = 0; k < (chartCount || 0); k++) {
      chartOverrides += '<Override PartName="/ppt/charts/chart' + (k + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';
    }
    var overrides = '';
    for (var i = 0; i < count; i++) {
      overrides += '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';
      overrides += '<Override PartName="/ppt/notesSlides/notesSlide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      chartDefaults +
      (hasImages ? '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' : '') +
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
      '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>' +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      '<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>' +
      '<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>' +
      overrides + chartOverrides +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';
  }

  function rootRels() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
  }

  function coreXml(deck) {
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(deck.title || '') + '</dc:title><dc:creator>' + esc(deck.author || 'SnapDeck Studio') + '</dc:creator>' +
      '<cp:lastModifiedBy>' + esc(deck.author || 'SnapDeck Studio') + '</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified>' +
      '</cp:coreProperties>';
  }
  function appXml(n) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
      'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>SnapDeck Studio</Application><PresentationFormat>Widescreen</PresentationFormat>' +
      '<Slides>' + n + '</Slides><Company>SnapDeck Studio</Company><AppVersion>16.0000</AppVersion></Properties>';
  }

  /* -------------------------------------------------------------- build */
  function build(deck, themeOverride) {
    TH = SD.themeFor(themeOverride || deck.themeId);
    var layouts = SD.layoutDeck(deck, TH);
    var total = layouts.length;

    var chartPrims = [], media = [];
    var plan = layouts.map(function (lay) {
      var chartIdx = 0, images = [];
      lay.prims.forEach(function (p) { if (p.t === 'chart') { chartPrims.push(p); chartIdx = chartPrims.length; } });
      lay.prims.forEach(function (p) {
        if (p.t !== 'image') return;
        var d = dataUrlParts(p.src);
        if (!d) return;
        var file = 'image' + (media.length + 1) + '.' + d.ext;
        media.push({ name: 'ppt/media/' + file, data: d.bytes });
        p.rid = 'rId' + (10 + images.length);
        images.push({ rid: p.rid, file: file });
      });
      return { lay: lay, chartIdx: chartIdx, images: images };
    });

    var files = [
      { name: '[Content_Types].xml', data: contentTypes(total, chartPrims.length, media.length > 0) },
      { name: '_rels/.rels', data: rootRels() },
      { name: 'ppt/presentation.xml', data: presentationXml(total) },
      { name: 'ppt/_rels/presentation.xml.rels', data: presentationRels(total) },
      { name: 'ppt/theme/theme1.xml', data: themeXml() },
      { name: 'ppt/slideMasters/slideMaster1.xml', data: MASTER },
      { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: masterRels() },
      { name: 'ppt/slideLayouts/slideLayout1.xml', data: LAYOUT },
      { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: layoutRels() },
      { name: 'ppt/notesMasters/notesMaster1.xml', data: NOTES_MASTER },
      { name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: notesMasterRels() },
      { name: 'ppt/presProps.xml', data: PRES_PROPS },
      { name: 'ppt/viewProps.xml', data: VIEW_PROPS },
      { name: 'docProps/core.xml', data: coreXml(deck) },
      { name: 'docProps/app.xml', data: appXml(total) }
    ];

    plan.forEach(function (item, i) {
      var page = i + 1;
      SID = 1;
      var shapes = item.lay.prims.map(function (p) {
        if (p.t === 'rect') return rectShape(p);
        if (p.t === 'ellipse') return ellipseShape(p);
        if (p.t === 'text') return textShape(p);
        if (p.t === 'table') return tableShape(p);
        if (p.t === 'chart') return chartShape(p, 'rId2');
        if (p.t === 'image' && p.rid) return pictureShape(p, p.rid);
        return '';
      });
      files.push({ name: 'ppt/slides/slide' + page + '.xml', data: slideXml(shapes, item.lay.bg) });
      files.push({ name: 'ppt/slides/_rels/slide' + page + '.xml.rels', data: slideRels(page, item.chartIdx, item.images) });
      files.push({ name: 'ppt/notesSlides/notesSlide' + page + '.xml', data: notesSlideXml(deck.slides[i] || {}) });
      files.push({ name: 'ppt/notesSlides/_rels/notesSlide' + page + '.xml.rels', data: notesSlideRels(page) });
    });

    chartPrims.forEach(function (prim, idx) {
      var parts = chartPartsOf(prim, idx + 1);
      files.push({ name: 'ppt/charts/chart' + (idx + 1) + '.xml', data: parts.chartXml });
      files.push({ name: 'ppt/charts/_rels/chart' + (idx + 1) + '.xml.rels', data: parts.rels });
      files.push({ name: 'ppt/embeddings/Microsoft_Excel_Worksheet' + (idx + 1) + '.xlsx', data: parts.workbook });
    });

    media.forEach(function (m) { files.push(m); });
    return ATC.zip.zip(files);
  }

  SDS.pptx = { build: build, chartSpecOf: chartSpecOf };
})(window);
