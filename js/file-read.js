/* ==========================================================================
   문서 자동화 · file-read.js
   업로드 파일 읽기 — 인코딩 자동 판별 + .docx 문서 읽기 + 파일 종류 판별
   · 한국 Excel/ERP 가 저장한 EUC-KR(CP949) CSV 도 한글이 깨지지 않는다
   · UTF-8 BOM / UTF-16LE·BE / EUC-KR 자동 판별
   · .docx 는 ZIP 안 word/document.xml 에서 문단·표를 순서대로 뽑는다
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;

  function toBytes(buf) {
    if (buf instanceof Uint8Array) return buf;
    if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
    if (buf && buf.buffer) return new Uint8Array(buf.buffer, buf.byteOffset || 0, buf.byteLength || 0);
    return new Uint8Array(0);
  }

  function decodeWith(bytes, label) {
    try { return new TextDecoder(label).decode(bytes); } catch (e) { return null; }
  }

  function countBad(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) if (s.charCodeAt(i) === 0xfffd) n += 1;
    return n;
  }

  /**
   * 바이트 → 글자. BOM 우선, 없으면 UTF-8 로 읽고 깨짐 문자()가 있으면 EUC-KR 로 다시 읽는다.
   * @returns {{text:string, encoding:string, replaced:number}}
   */
  function decodeText(buf) {
    var bytes = toBytes(buf);
    if (!bytes.length) return { text: '', encoding: '빈 파일', replaced: 0 };

    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return { text: decodeWith(bytes.subarray(3), 'utf-8') || '', encoding: 'UTF-8 (BOM)', replaced: 0 };
    }
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      var le = decodeWith(bytes.subarray(2), 'utf-16le');
      if (le !== null) return { text: le, encoding: 'UTF-16LE', replaced: countBad(le) };
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      var be = decodeWith(bytes.subarray(2), 'utf-16be');
      if (be !== null) return { text: be, encoding: 'UTF-16BE', replaced: countBad(be) };
    }

    var utf8 = decodeWith(bytes, 'utf-8') || '';
    var bad = countBad(utf8);
    if (bad === 0) return { text: utf8, encoding: 'UTF-8', replaced: 0 };

    /* 깨짐이 있으면 한국어 레거시 인코딩으로 다시 읽는다 (euc-kr 라벨이 CP949 를 포함한다) */
    var euckr = decodeWith(bytes, 'euc-kr');
    if (euckr !== null) {
      var badKr = countBad(euckr);
      if (badKr < bad) return { text: euckr, encoding: 'EUC-KR/CP949', replaced: badKr };
    }
    /* 한글 코드가 아예 없는 경우(중국어 GB18030 등) 마지막 시도 */
    var gb = decodeWith(bytes, 'gb18030');
    if (gb !== null && countBad(gb) < bad) return { text: gb, encoding: 'GB18030', replaced: countBad(gb) };
    return { text: euckr !== null && countBad(euckr) <= bad ? euckr : utf8, encoding: 'EUC-KR/CP949', replaced: Math.min(bad, euckr === null ? bad : countBad(euckr)) };
  }

  function isZip(bytes) {
    return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07);
  }

  function isImageBytes(bytes) {
    if (!bytes || bytes.length < 8) return false;
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;   /* PNG */
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;                        /* JPEG */
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true;                        /* GIF */
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;                                             /* BMP */
    if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return true; /* WEBP */
    return false;
  }

  function looksBinary(bytes) {
    var n = Math.min(bytes.length, 2048);
    var nul = 0;
    for (var i = 0; i < n; i++) if (bytes[i] === 0) nul += 1;
    return nul > n * 0.1;
  }

  /* --------------------------------------------------------------- .docx */
  function paraText(el) {
    var out = '';
    (function walk(node) {
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k.nodeType !== 1) continue;
        var ln = ATC.xlsxRead.localName(k);
        if (ln === 'del' || ln === 'instrText') continue;      /* 변경 추적 삭제분·필드 코드 제외 */
        if (ln === 't') { out += k.textContent; continue; }
        if (ln === 'tab') { out += '\t'; continue; }
        if (ln === 'br' || ln === 'cr') { out += '\n'; continue; }
        walk(k);
      }
    })(el);
    return out.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  }

  function headingLevel(p) {
    var pPr = ATC.xlsxRead.childrenNamed(p, 'pPr')[0];
    if (!pPr) return 0;
    var st = ATC.xlsxRead.childrenNamed(pPr, 'pStyle')[0];
    var val = st ? String(ATC.xlsxRead.attr(st, 'val') || '') : '';
    var m = val.match(/^(?:heading|Heading|제목)\s*([1-6])$/) || val.match(/^([1-6])$/);
    if (m) return Number(m[1]);
    if (/title|Title$/.test(val)) return 1;
    return 0;
  }

  function docxTable(el) {
    var trs = ATC.xlsxRead.childrenNamed(el, 'tr');
    var matrix = [];
    trs.forEach(function (tr) {
      var cells = ATC.xlsxRead.childrenNamed(tr, 'tc');
      var row = cells.map(function (tc) {
        var ps = ATC.xlsxRead.childrenNamed(tc, 'p');
        var txt = ps.map(paraText).filter(function (s) { return s !== ''; }).join(' ');
        if (!txt) {
          /* 표 안에 또 다른 표가 있는 경우 */
          var inner = ATC.xlsxRead.childrenNamed(tc, 'tbl')[0];
          if (inner) {
            var sub = docxTable(inner);
            txt = sub.headers.concat(sub.rows.map(function (r) { return r.join(' '); })).join(' ');
          }
        }
        return txt;
      });
      if (row.some(function (x) { return String(x).trim() !== ''; })) matrix.push(row);
    });
    if (!matrix.length) return null;
    var headIdx = C.pickHeaderRow(matrix, 3);
    var headers = matrix[headIdx].map(function (x, i) { return String(x).trim() || ('열' + (i + 1)); });
    var width = headers.length;
    var body = matrix.slice(headIdx + 1).map(function (r) {
      var out = [];
      for (var i = 0; i < width; i++) out.push(r[i] === undefined ? '' : r[i]);
      return out;
    });
    return { headers: headers, rows: body, title: headIdx > 0 ? matrix.slice(0, headIdx).map(function (r) { return r.join(' '); }).join(' ') : '' };
  }

  /**
   * .docx ArrayBuffer → {blocks, tables, text, paragraphs}
   * blocks 는 문서 순서(문단·표)를 유지한다.
   */
  async function readDocx(buffer) {
    var files = await ATC.xlsxRead.unzip(buffer);
    var part = ATC.xlsxRead.fileOf(files, 'word/document.xml');
    if (!part) throw new Error('.docx 안에서 document.xml 을 찾지 못했습니다. Word 문서가 맞는지 확인해 주세요.');
    var doc = ATC.xlsxRead.parseXmlLoose(ATC.xlsxRead.text(part));
    var body = doc.documentElement;
    var blocks = [], tables = [];

    (function walk(node) {
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i];
        if (el.nodeType !== 1) continue;
        var ln = ATC.xlsxRead.localName(el);
        if (ln === 'tbl') {
          var t = docxTable(el);
          if (t && t.rows.length) {
            var table = { name: '표 ' + (tables.length + 1), headers: t.headers, rows: t.rows, title: t.title };
            tables.push(table);
            blocks.push({ type: 'table', table: table });
          } else if (t) {
            blocks.push({ type: 'p', text: t.headers.join(' ') });
          }
          continue;
        }
        if (ln === 'p') {
          var txt = paraText(el);
          if (txt) blocks.push({ type: 'p', text: txt, level: headingLevel(el) });
          continue;
        }
        if (ln === 'del' || ln === 'sectPr' || ln === 'footnoteReference') continue;
        walk(el);
      }
    })(body);

    /* 스타일이 없는 문서도 소제목을 찾을 수 있게: 1~30자 한 줄 + 뒤에 문단 */
    var paragraphs = blocks.filter(function (b) { return b.type === 'p'; });
    if (!paragraphs.some(function (p) { return p.level; })) {
      paragraphs.forEach(function (p, i) {
        var t = p.text;
        if (t.length <= 30 && !/[.。!?]$/.test(t) && i + 1 < paragraphs.length && !paragraphs[i + 1].level) {
          if (i === 0 || /^\d+[.)]/.test(t) || /^(Ⅰ|Ⅱ|Ⅲ|Ⅳ|Ⅴ|[가-힣]\s?\.)/.test(t)) p.level = 2;
        }
      });
    }

    var textAll = blocks.map(function (b) { return b.type === 'table' ? b.table.rows.map(function (r) { return r.join('\t'); }).join('\n') : b.text; }).join('\n');
    return { blocks: blocks, tables: tables, paragraphs: paragraphs, text: textAll, kind: 'docx' };
  }

  /* --------------------------------------------------------------- .pptx */
  /** 슬라이드 XML → {title, paragraphs, tables} */
  function slideContent(doc) {
    var paragraphs = [], tables = [], title = '';

    function paraTextOf(p) {
      var out = '';
      var ts = ATC.xlsxRead.tags(p, 't');
      ts.forEach(function (t, i) {
        if (i) out += '';
        out += t.textContent;
      });
      if (!out.trim()) {
        /* 줄바꿈 전용 문단 */
        var brs = ATC.xlsxRead.tags(p, 'br');
        if (brs.length) return '';
      }
      return out.replace(/\u00a0/g, ' ').replace(/\s+$/g, '');
    }

    function tableOf(tblEl) {
      var trs = ATC.xlsxRead.tags(tblEl, 'tr');
      var matrix = [];
      trs.forEach(function (tr) {
        var cells = ATC.xlsxRead.tags(tr, 'tc');
        var row = cells.map(function (tc) {
          var ps = ATC.xlsxRead.tags(tc, 'p');
          return ps.map(function (p) {
            return ATC.xlsxRead.tags(p, 't').map(function (t) { return t.textContent; }).join('');
          }).filter(Boolean).join(' ').trim();
        });
        if (row.some(function (x) { return x !== ''; })) matrix.push(row);
      });
      if (!matrix.length) return null;
      var headIdx = C.pickHeaderRow(matrix, 3);
      var headers = matrix[headIdx].map(function (x, i) { return String(x).trim() || ('열' + (i + 1)); });
      var width = headers.length;
      var body = matrix.slice(headIdx + 1).map(function (r) {
        var out = [];
        for (var i = 0; i < width; i++) out.push(r[i] === undefined ? '' : r[i]);
        return out;
      });
      return { headers: headers, rows: body, title: headIdx > 0 ? matrix.slice(0, headIdx).map(function (r) { return r.join(' '); }).join(' ') : '' };
    }

    /* 제목 자리(placeholder)를 먼저 찾는다 */
    var shapes = ATC.xlsxRead.tags(doc, 'sp');
    shapes.forEach(function (sp) {
      var ph = ATC.xlsxRead.tags(sp, 'ph')[0];
      var type = ph ? String(ATC.xlsxRead.attr(ph, 'type') || '') : '';
      var isTitle = type === 'title' || type === 'ctrTitle';
      var texts = [];
      ATC.xlsxRead.tags(sp, 'p').forEach(function (p) {
        var t = paraTextOf(p);
        if (t.trim()) texts.push(t.trim());
      });
      if (isTitle && !title && texts.length) title = texts[0];
    });

    /* 슬라이드 순서대로 도형을 훑는다 */
    var tree = ATC.xlsxRead.tags(doc, 'spTree')[0] || doc;
    (function walk(node) {
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i];
        if (el.nodeType !== 1) continue;
        var ln = ATC.xlsxRead.localName(el);
        if (ln === 'tbl') {
          var tb = tableOf(el);
          if (tb && tb.rows.length) tables.push(tb);
          continue;
        }
        if (ln === 'sp') {
          ATC.xlsxRead.tags(el, 'p').forEach(function (p) {
            var t = paraTextOf(p);
            if (t.trim()) paragraphs.push(t.trim());
          });
          continue;
        }
        if (ln === 'graphicFrame' || ln === 'grpSp' || ln === 'spTree' || ln === 'graphic' || ln === 'graphicData') walk(el);
        else if (!/^(nvSpPr|spPr|txBody|ph|xfrm|off|ext|prstGeom|cNvPr|nvPr|blipFill|ln)$/.test(ln)) walk(el);
      }
    })(tree);

    if (!title) {
      /* 제목 자리가 없으면 첫 문단을 제목으로 */
      title = paragraphs.length ? paragraphs[0] : '';
    }
    return { title: title, paragraphs: paragraphs, tables: tables };
  }

  /**
   * .pptx ArrayBuffer → {blocks, tables, paragraphs, text, slides, kind}
   * 슬라이드 번호 순서(sldIdLst → rels) 를 지켜 읽는다.
   */
  async function readPptx(buffer) {
    var files = await ATC.xlsxRead.unzip(buffer);
    var presBytes = ATC.xlsxRead.fileOf(files, 'ppt/presentation.xml');
    if (!presBytes) throw new Error('.pptx 안에서 presentation.xml 을 찾지 못했습니다. PowerPoint 파일이 맞는지 확인해 주세요.');
    var pres = ATC.xlsxRead.parseXmlLoose(ATC.xlsxRead.text(presBytes));
    var relBytes = ATC.xlsxRead.fileOf(files, 'ppt/_rels/presentation.xml.rels');
    var relDoc = relBytes ? ATC.xlsxRead.parseXmlLoose(ATC.xlsxRead.text(relBytes)) : null;
    var relMap = {};
    if (relDoc) {
      ATC.xlsxRead.tags(relDoc, 'Relationship').forEach(function (r) {
        relMap[ATC.xlsxRead.attr(r, 'Id')] = ATC.xlsxRead.attr(r, 'Target');
      });
    }
    var paths = [];
    ATC.xlsxRead.tags(pres, 'sldId').forEach(function (idEl) {
      var rid = ATC.xlsxRead.attr(idEl, 'id');
      var target = relMap[rid];
      if (!target) return;
      paths.push(ATC.xlsxRead.resolveTarget('ppt', target));
    });
    if (!paths.length) {
      paths = (files.__order || []).filter(function (p) { return /^ppt\/slides\/slide\d+\.xml$/i.test(p); })
        .sort(function (a, b) { return Number((a.match(/(\d+)\.xml$/) || [])[1] || 0) - Number((b.match(/(\d+)\.xml$/) || [])[1] || 0); });
    }

    var blocks = [], tables = [], slides = [], paragraphs = [];
    paths.forEach(function (path, idx) {
      var part = ATC.xlsxRead.fileOf(files, path);
      if (!part) return;
      var doc;
      try { doc = ATC.xlsxRead.parseXmlLoose(ATC.xlsxRead.text(part)); } catch (e) { return; }
      var info = slideContent(doc);
      var title = info.title || ('슬라이드 ' + (idx + 1));
      var bullets = info.paragraphs.filter(function (t) { return t !== title; });
      var slide = { number: idx + 1, title: title, lines: bullets, tables: info.tables };
      slides.push(slide);
      blocks.push({ type: 'p', text: title, level: 1 });
      paragraphs.push({ type: 'p', text: title, level: 1, slide: idx + 1 });
      bullets.forEach(function (t) {
        blocks.push({ type: 'p', text: t, bullet: true });
        paragraphs.push({ type: 'p', text: t, bullet: true, slide: idx + 1 });
      });
      info.tables.forEach(function (t) {
        var table = { name: '표 ' + (tables.length + 1), headers: t.headers, rows: t.rows, title: t.title || '' };
        tables.push(table);
        blocks.push({ type: 'table', table: table });
        slide.tables[slide.tables.indexOf(t)] = table;
      });
    });

    if (!slides.length) throw new Error('.pptx 안에서 슬라이드를 찾지 못했습니다.');
    var textAll = blocks.map(function (b) {
      return b.type === 'table' ? b.table.rows.map(function (r) { return r.join('\t'); }).join('\n') : b.text;
    }).join('\n');
    return {
      blocks: blocks, tables: tables, paragraphs: paragraphs, text: textAll, slides: slides, kind: 'pptx',
      title: (slides[0] && slides[0].title) || ''
    };
  }

  /* ---------------------------------------------------------------- .pdf */
  function looksHeading(line, bodySize, nextLines) {
    var t = String(line.text || '').trim();
    if (!t || t.length > 60) return false;
    if (line.size >= bodySize * 1.12) return true;
    if (/^(제\s*\d+\s*[장절부]|[ⅠⅡⅢⅣⅤⅥ]|\d+[.)]\s*\S|[①-⑩]|[□○■●◆▪])/.test(t)) return t.length <= 46;
    if (/[.。]$/.test(t)) return false;
    if (t.length <= 22 && nextLines && nextLines.length && nextLines[0].text.length > t.length * 2 && line.size >= bodySize * 0.98) return true;
    return false;
  }

  function splitRow(text) {
    var cells = String(text).split(/\s*\|\s*/).map(function (c) { return c.trim(); });
    return cells.length >= 2 && cells.filter(Boolean).length >= 2 ? cells : null;
  }

  /** PDF 추출 결과 → 문서 분석이 쓰는 문서 객체 (소제목·문단·표) */
  function pdfToDoc(pdf, name) {
    var pages = pdf.pages || [];
    var allSizes = [];
    pages.forEach(function (p) {
      p.lines.forEach(function (l) { if (l.text.length >= 8) allSizes.push(l.size); });
    });
    allSizes.sort(function (a, b) { return a - b; });
    var bodySize = allSizes.length ? allSizes[Math.floor(allSizes.length / 2)] : 11;

    var blocks = [], paragraphs = [], tables = [];
    var curHeading = '';

    function pushParagraph(text, bullet, page) {
      var item = { type: 'p', text: text, bullet: !!bullet, level: 0, heading: curHeading, page: page };
      paragraphs.push(item);
      blocks.push(item);
    }

    pages.forEach(function (page, pi) {
      var lines = (page.lines || []).slice();
      var i = 0;
      while (i < lines.length) {
        var line = lines[i];
        var cells = splitRow(line.text);
        /* 표: ' | ' 로 나뉜 줄이 2줄 이상 이어지면 표로 본다 */
        if (cells) {
          var matrix = [], j = i;
          while (j < lines.length) {
            var row = splitRow(lines[j].text);
            if (!row || Math.abs(row.length - cells.length) > 1) break;
            matrix.push(row);
            j += 1;
          }
          if (matrix.length >= 2) {
            var width = Math.max.apply(null, matrix.map(function (r) { return r.length; }));
            matrix = matrix.map(function (r) {
              var out = r.slice();
              while (out.length < width) out.push('');
              return out;
            });
            var table = {
              name: '표 ' + (tables.length + 1),
              headers: matrix[0].map(function (x, k) { return String(x).trim() || ('열' + (k + 1)); }),
              rows: matrix.slice(1),
              title: curHeading || '',
              fromPdf: true,
              page: page.number
            };
            tables.push(table);
            blocks.push({ type: 'table', table: table });
            i = j;
            continue;
          }
        }

        var next = lines.slice(i + 1, i + 3).map(function (l) { return l; });
        var isHead = looksHeading(line, bodySize, next);
        if (pi === 0 && i === 0) isHead = true;
        if (isHead) {
          curHeading = line.text;
          var head = { type: 'p', text: line.text, level: 1, page: page.number };
          paragraphs.push(head);
          blocks.push(head);
          i += 1;
          continue;
        }
        var bullet = /^([-•·▪◦○□■]|\d+[.)]\s|[①-⑩]\s?)/.test(line.text);
        var txt = line.text.replace(/^([-•·▪◦○□■])\s*/, '').trim();
        if (txt) pushParagraph(txt, bullet, page.number);
        i += 1;
      }
    });

    /* PDF 는 줄마다 끊기므로 같은 소제목 아래 연속된 문장 줄은 한 문단으로 잇는다 */
    var merged = [];
    paragraphs.forEach(function (p) {
      var last = merged.length ? merged[merged.length - 1] : null;
      var joinable = last && !p.level && !last.level && !p.bullet && !last.bullet && last.heading === p.heading &&
        !/[.!?。]$/.test(last.text) && last.text.length < 380;
      if (joinable) last.text = (last.text + ' ' + p.text).replace(/\s+/g, ' ').trim();
      else merged.push({ type: 'p', text: p.text, bullet: p.bullet, level: p.level, heading: p.heading, page: p.page });
    });
    paragraphs = merged;
    blocks = merged.slice();

    var textAll = pdf.text || paragraphs.map(function (p) { return p.text; }).join('\n');
    return {
      blocks: blocks,
      tables: tables,
      paragraphs: paragraphs,
      text: textAll,
      kind: 'pdf',
      pageCount: pdf.pageCount || pages.length,
      pages: pages.map(function (p) { return { number: p.number, text: p.text, lines: p.lines }; }),
      glyphOnly: pdf.glyphOnlyPages || 0,
      title: (paragraphs.length && paragraphs[0].level ? paragraphs[0].text : '') || String(name || '').replace(/\.[^.]+$/, ''),
      name: name
    };
  }

  async function readPdf(buffer, name) {
    if (!ATC.pdfRead) throw new Error('PDF 읽기 모듈을 불러오지 못했습니다. 새로 고침 후 다시 시도해 주세요.');
    var res = await ATC.pdfRead.read(buffer);
    if (!res.hasText) {
      var err = new Error('스캔된 이미지 PDF입니다. 페이지 사진으로 올리시거나 API 키로 읽을 수 있습니다.');
      err.code = 'PDF_SCANNED';
      err.pageCount = res.pageCount;
      throw err;
    }
    return pdfToDoc(res, name);
  }

  /* ------------------------------------------------------------ 텍스트 문서 */
  function textDoc(name, rawText) {
    var t = String(rawText || '').replace(/\r\n?/g, '\n');
    var lines = t.split('\n');
    var blocks = [];
    var buf = [];
    var inTable = false;

    function flush() {
      if (!buf.length) return;
      var joined = buf.join('\n').trim();
      if (joined) blocks.push({ type: 'p', text: joined });
      buf = [];
    }

    lines.forEach(function (line) {
      var isTableLine = /\|/.test(line) && /^\s*\|?/.test(line);
      var isMdBorder = /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line);
      if (isTableLine) {
        if (!inTable) { flush(); inTable = true; }
        return;
      }
      if (inTable) { inTable = false; }
      var m = line.match(/^(#{1,6})\s+(.*)$/);
      var numbered = line.match(/^(\d+)[.)]\s+\S/);
      if (m) { flush(); blocks.push({ type: 'p', text: m[2].trim(), level: m[1].length }); return; }
      if (/^\s*([-*•·]|\d+[.)])\s+/.test(line)) {
        flush();
        blocks.push({ type: 'p', text: line.replace(/^\s*([-*•·]|\d+[.)])\s+/, ''), bullet: true });
        return;
      }
      if (!line.trim()) { flush(); if (blocks.length && blocks[blocks.length - 1].type !== 'br') blocks.push({ type: 'br' }); return; }
      buf.push(line);
      if (numbered && buf.length === 1) { /* 번호 소제목도 문단으로 유지 */ }
    });
    flush();

    var paragraphs = blocks.filter(function (b) { return b.type === 'p'; });
    /* 소제목 추정: 짧은 한 줄 뒤에 긴 문단이 오는 경우 */
    paragraphs.forEach(function (p, i) {
      if (p.level || p.bullet) return;
      var next = paragraphs[i + 1];
      if (p.text.length <= 30 && !/[.。!?]$/.test(p.text) && next && next.text.length > p.text.length * 2) p.level = 2;
    });

    return { blocks: blocks, tables: [], paragraphs: paragraphs, text: t, kind: 'text', name: name };
  }

  ATC.fileRead = {
    decodeText: decodeText,
    readDocx: readDocx,
    readPptx: readPptx,
    readPdf: readPdf,
    pdfToDoc: pdfToDoc,
    textDoc: textDoc,
    isZip: isZip,
    isImageBytes: isImageBytes,
    looksBinary: looksBinary,
    toBytes: toBytes
  };
})(window);
