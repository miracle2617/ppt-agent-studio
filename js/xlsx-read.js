/* ==========================================================================
   문서 자동화 · xlsx-read.js
   브라우저에서 .xlsx/.xlsm/.docx 를 직접 읽는다 — ZIP 해제 + OOXML 파싱
   · DecompressionStream('deflate-raw') 사용 (Chrome 80+ / Safari 16.4+ / Edge)
   · 네임스페이스 접두사(x:workbook, x:row …)·ZIP 경로 대소문자·상대경로 모두 허용
   · 공유문자열(리치텍스트)·인라인문자열·수식 결과/오류·날짜 서식(serial)·1904 체계 처리
   · 지원하지 않는 브라우저에서는 명확히 실패를 알린다 (거짓 파싱 없음)
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;

  function u16(dv, o) { return dv.getUint16(o, true); }
  function u32(dv, o) { return dv.getUint32(o, true); }

  /* --------------------------------------------------------------- unzip */
  async function inflateRaw(bytes) {
    if (typeof global.DecompressionStream !== 'function') {
      throw new Error('이 브라우저는 압축 해제(DecompressionStream)를 지원하지 않습니다. CSV로 저장해 올려 주세요.');
    }
    var ds = new global.DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  function normalizePath(p) {
    var parts = String(p === null || p === undefined ? '' : p).replace(/\\/g, '/').split('/');
    var out = [];
    parts.forEach(function (seg) {
      if (!seg || seg === '.') return;
      if (seg === '..') { out.pop(); return; }
      out.push(seg);
    });
    return out.join('/');
  }

  async function unzip(buffer) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    /* EOCD 찾기 (마지막 66KB) */
    var eocd = -1;
    var min = Math.max(0, bytes.length - 66000);
    for (var i = bytes.length - 22; i >= min; i--) {
      if (u32(dv, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 구조를 찾지 못했습니다(.xlsx 파일이 맞는지 확인).');
    var count = u16(dv, eocd + 10);
    var cdOffset = u32(dv, eocd + 16);
    var files = {}, order = [];
    var p = cdOffset;
    for (var n = 0; n < count; n++) {
      if (u32(dv, p) !== 0x02014b50) break;
      var method = u16(dv, p + 10);
      var compSize = u32(dv, p + 20);
      var nameLen = u16(dv, p + 28);
      var extraLen = u16(dv, p + 30);
      var commentLen = u16(dv, p + 32);
      var localOff = u32(dv, p + 42);
      var name = new TextDecoder('utf-8').decode(bytes.subarray(p + 46, p + 46 + nameLen));
      if (u32(dv, localOff) === 0x04034b50) {
        var lNameLen = u16(dv, localOff + 26);
        var lExtraLen = u16(dv, localOff + 28);
        var dataStart = localOff + 30 + lNameLen + lExtraLen;
        var raw = bytes.subarray(dataStart, dataStart + compSize);
        if (method === 0) files[name] = raw;
        else if (method === 8) files[name] = await inflateRaw(raw);
        if (files[name]) order.push(name);
      }
      p += 46 + nameLen + extraLen + commentLen;
    }
    files.__order = order;
    return files;
  }

  /** 대소문자·슬래시를 무시하고 ZIP 안의 파일을 찾는다 */
  function fileOf(files, path) {
    if (!files) return null;
    if (files[path]) return files[path];
    var want = normalizePath(path).toLowerCase();
    var keys = files.__order || Object.keys(files);
    for (var i = 0; i < keys.length; i++) {
      if (normalizePath(keys[i]).toLowerCase() === want) return files[keys[i]];
    }
    return null;
  }

  /** Relationship Target → 실제 ZIP 경로 */
  function resolveTarget(baseDir, target) {
    var t = String(target || '');
    if (/^[a-z]+:\/\//i.test(t)) return '';
    if (t.charAt(0) === '/') return normalizePath(t);
    return normalizePath((baseDir ? baseDir + '/' : '') + t);
  }

  /* ------------------------------------------------------------- parsing */
  function text(bytes) {
    return new TextDecoder('utf-8').decode(bytes || new Uint8Array());
  }

  function isParserError(doc) {
    if (!doc || !doc.documentElement) return true;
    var name = String(doc.documentElement.nodeName || '').toLowerCase();
    if (name === 'parsererror') return true;
    var errs = doc.getElementsByTagName('parsererror');
    return !!(errs && errs.length);
  }

  function parseXml(str) {
    var doc = new DOMParser().parseFromString(str, 'application/xml');
    return isParserError(doc) ? null : doc;
  }

  /** 접두사가 선언되지 않은 XML(x:row)도 읽도록 접두사를 떼고 다시 파싱한다 */
  function dePrefixed(str) {
    return String(str)
      .replace(/<(\/?)([A-Za-z_][\w.\-]*):/g, '<$1')
      .replace(/\s(?!xmlns)([A-Za-z_][\w.\-]*):([A-Za-z_][\w.\-]*)\s*=/g, ' $2=');
  }

  function parseXmlLoose(str) {
    var doc = parseXml(str);
    if (doc) return doc;
    var fixed = dePrefixed(str);
    var doc2 = parseXml(fixed);
    if (doc2) return doc2;
    throw new Error('XML 을 해석하지 못했습니다. 파일이 손상되었거나 지원하지 않는 형식입니다.');
  }

  function localName(node) {
    if (!node) return '';
    return node.localName || String(node.nodeName || '').split(':').pop();
  }

  /** 네임스페이스 접두사가 붙어 있어도 이름으로 요소를 찾는다 */
  function tags(node, name) {
    if (!node) return [];
    var list = null;
    try { list = node.getElementsByTagNameNS('*', name); } catch (e) { list = null; }
    if (list && list.length) return Array.prototype.slice.call(list);
    var plain = node.getElementsByTagName(name);
    if (plain && plain.length) return Array.prototype.slice.call(plain);
    var all = node.getElementsByTagName('*');
    var out = [];
    for (var i = 0; i < all.length; i++) if (localName(all[i]) === name) out.push(all[i]);
    return out;
  }

  function childrenNamed(node, name) {
    var out = [];
    if (!node) return out;
    var kids = node.childNodes || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].nodeType === 1 && localName(kids[i]) === name) out.push(kids[i]);
    }
    return out;
  }

  /** r:id / Id / Target 처럼 접두사가 붙은 속성도 읽는다 */
  function attr(node, name) {
    if (!node) return null;
    var v = node.getAttribute(name);
    if (v !== null && v !== undefined) return v;
    var attrs = node.attributes || [];
    for (var i = 0; i < attrs.length; i++) {
      var an = attrs[i].name || '';
      var ln = attrs[i].localName || an.split(':').pop();
      if (ln === name || an === name) return attrs[i].value;
    }
    return null;
  }

  function colIndex(ref) {
    var m = String(ref || '').match(/^([A-Za-z]+)/);
    if (!m) return -1;
    var s = m[1].toUpperCase(), n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
  }

  /** <si>/<is> 안의 텍스트 — 리치텍스트 여러 조각을 붙이고 발음기호(rPh)는 뺀다 */
  function richText(node) {
    var out = '';
    (function walk(el) {
      var kids = el.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.nodeType !== 1) continue;
        var ln = localName(k);
        if (ln === 'rPh' || ln === 'phoneticPr') continue;
        if (ln === 't') { out += k.textContent; continue; }
        walk(k);
      }
    })(node);
    return out;
  }

  function sharedStrings(files) {
    var part = fileOf(files, 'xl/sharedStrings.xml');
    if (!part) return [];
    var doc = parseXmlLoose(text(part));
    var sis = tags(doc, 'si');
    var out = [];
    for (var i = 0; i < sis.length; i++) out.push(richText(sis[i]));
    return out;
  }

  var BUILTIN_DATE = { '14': 1, '15': 1, '16': 1, '17': 1, '18': 1, '19': 1, '20': 1, '21': 1, '22': 1, '27': 1, '28': 1, '29': 1, '30': 1, '31': 1, '36': 1, '45': 1, '46': 1, '47': 1, '50': 1, '51': 1, '52': 1, '53': 1, '54': 1, '55': 1, '56': 1, '57': 1, '58': 1 };

  function looksDateCode(code) {
    var c = String(code || '').replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
    if (!/[ymd]/i.test(c)) return false;
    if (/#|0\.0/.test(c)) return false;
    return /(y{2,}|d{1,2}|m{1,2})/i.test(c);
  }

  function dateStyles(files) {
    var part = fileOf(files, 'xl/styles.xml');
    if (!part) return {};
    var doc;
    try { doc = parseXmlLoose(text(part)); } catch (e) { return {}; }
    var fmts = {};
    var numFmts = tags(doc, 'numFmt');
    for (var i = 0; i < numFmts.length; i++) {
      fmts[attr(numFmts[i], 'numFmtId')] = attr(numFmts[i], 'formatCode') || '';
    }
    var xfDoc = tags(doc, 'cellXfs')[0];
    var map = {};
    if (!xfDoc) return map;
    var xfs = tags(xfDoc, 'xf');
    for (var k = 0; k < xfs.length; k++) {
      var id = attr(xfs[k], 'numFmtId') || '0';
      var code = fmts[id] || '';
      map[String(k)] = !!(BUILTIN_DATE[id] || looksDateCode(code));
    }
    return map;
  }

  function serialToDate(n, date1904) {
    var days = date1904 ? n + 1462 : n;
    var ms = Math.round((days - 25569) * 86400 * 1000);
    var d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    return d;
  }

  function sheetRows(doc, sst, dateMap, date1904) {
    var rows = [];
    var trs = tags(doc, 'row');
    for (var r = 0; r < trs.length; r++) {
      var cells = tags(trs[r], 'c');
      var arr = [];
      var seq = 0;
      for (var c = 0; c < cells.length; c++) {
        var cell = cells[c];
        var idx = colIndex(attr(cell, 'r'));
        if (idx < 0) idx = seq;
        seq = idx + 1;
        var t = attr(cell, 't') || '';
        var vNode = childrenNamed(cell, 'v')[0] || tags(cell, 'v')[0];
        var val = '';
        if (t === 's') {
          var si = Number(vNode && vNode.textContent);
          val = sst[si] === undefined ? '' : sst[si];
        } else if (t === 'inlineStr') {
          var isNode = childrenNamed(cell, 'is')[0];
          val = isNode ? richText(isNode) : (vNode ? vNode.textContent : '');
        } else if (t === 'str' || t === 'e' || t === 'd') {
          val = vNode ? vNode.textContent : '';
          if (t === 'd' && val) {
            var pd = C.parseDate(val);
            if (pd) val = C.fmtDate(pd);
          }
        } else if (t === 'b') {
          val = vNode ? (String(vNode.textContent) === '1' ? 'TRUE' : 'FALSE') : '';
        } else if (vNode) {
          var raw = String(vNode.textContent);
          var num = Number(raw);
          if (raw !== '' && isFinite(num)) {
            var sIdx = attr(cell, 's');
            if (sIdx && dateMap[sIdx] && num > 1000 && num < 100000) {
              var d = serialToDate(num, date1904);
              val = d ? C.fmtDate(d) : raw;
            } else {
              val = num;
            }
          } else val = raw;
        }
        while (arr.length < idx) arr.push('');
        arr[idx] = val;
      }
      if (arr.some(function (x) { return String(x).trim() !== ''; })) rows.push(arr);
    }
    return rows;
  }

  function sheetTable(doc, sst, dateMap, name, date1904) {
    var rows = sheetRows(doc, sst, dateMap, date1904);
    if (!rows.length) return null;

    /* 병합 셀로 제목만 있는 위쪽 행을 건너뛰고 실제 표 헤더를 찾는다 */
    var headIdx = C.pickHeaderRow(rows, 12);
    var headers = rows[headIdx].map(function (x, i) { return String(x).trim() || ('열' + (i + 1)); });
    var seen = {};
    headers = headers.map(function (x) {
      if (seen[x]) { seen[x] += 1; return x + ' ' + seen[x]; }
      seen[x] = 1; return x;
    });
    var width = headers.length;
    var body = rows.slice(headIdx + 1).map(function (row) {
      var out = [];
      for (var i = 0; i < width; i++) out.push(row[i] === undefined ? '' : row[i]);
      return out;
    }).filter(function (row) { return row.some(function (x) { return String(x).trim() !== ''; }); });

    var title = headIdx > 0 ? rows.slice(0, headIdx).map(function (row) {
      return row.filter(function (x) { return String(x).trim() !== ''; }).join(' ');
    }).filter(Boolean).join(' · ') : '';

    return { name: name, headers: headers, rows: body, title: title, headerRow: headIdx + 1 };
  }

  /** ArrayBuffer → [{name, headers, rows}] */
  async function readXlsx(buffer) {
    var files = await unzip(buffer);
    var wbBytes = fileOf(files, 'xl/workbook.xml');
    if (!wbBytes) throw new Error('.xlsx 안에서 workbook.xml 을 찾지 못했습니다.');
    var sst = sharedStrings(files);
    var dateMap = dateStyles(files);
    var doc = parseXmlLoose(text(wbBytes));
    var date1904 = false;
    var wbPr = tags(doc, 'workbookPr')[0];
    if (wbPr) {
      var d1904 = attr(wbPr, 'date1904');
      date1904 = d1904 === '1' || d1904 === 'true';
    }
    var sheets = tags(doc, 'sheet');
    var relBytes = fileOf(files, 'xl/_rels/workbook.xml.rels');
    var relDoc = relBytes ? parseXmlLoose(text(relBytes)) : null;
    var relMap = {};
    if (relDoc) {
      var rels = tags(relDoc, 'Relationship');
      for (var i = 0; i < rels.length; i++) relMap[attr(rels[i], 'Id')] = attr(rels[i], 'Target');
    }
    var out = [];
    for (var s = 0; s < sheets.length; s++) {
      var rid = attr(sheets[s], 'id') || attr(sheets[s], 'r:id');
      var target = relMap[rid] || ('worksheets/sheet' + (s + 1) + '.xml');
      var path = resolveTarget('xl', target);
      var part = fileOf(files, path);
      if (!part && !relMap[rid]) part = fileOf(files, 'xl/worksheets/sheet' + (s + 1) + '.xml');
      if (!part) continue;
      var sheetDoc;
      try { sheetDoc = parseXmlLoose(text(part)); } catch (e) { continue; }
      var table = sheetTable(sheetDoc, sst, dateMap, attr(sheets[s], 'name') || ('시트' + (s + 1)), date1904);
      if (table && table.rows.length) out.push(table);
    }
    if (!out.length) throw new Error('읽을 수 있는 데이터 행이 없습니다.');
    return out;
  }

  function tableToTsv(table) {
    var lines = [table.headers.join('\t')];
    table.rows.forEach(function (r) { lines.push(r.join('\t')); });
    return lines.join('\n');
  }

  ATC.xlsxRead = {
    readXlsx: readXlsx,
    tableToTsv: tableToTsv,
    supported: typeof global.DecompressionStream === 'function',
    /* 다른 모듈(.docx 읽기 등)이 함께 쓰는 OOXML 유틸 */
    unzip: unzip,
    fileOf: fileOf,
    resolveTarget: resolveTarget,
    parseXmlLoose: parseXmlLoose,
    tags: tags,
    childrenNamed: childrenNamed,
    localName: localName,
    attr: attr,
    text: text,
    richText: richText
  };
})(window);
