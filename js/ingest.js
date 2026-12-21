/* ==========================================================================
   문서 자동화 · ingest.js
   올린 파일 → 표(tables) · 문서(docs) · 사진(images)
   · .xlsx/.xlsm(다중 시트) · .csv/.tsv(EUC-KR·CP949 자동 판별) · .json · .md · .txt
   · .docx(문단·표) · .pptx(슬라이드·표) · .pdf(글자 레이어)
   · 사진(.png/.jpg/.webp/.gif/.bmp) — 문서에 그대로 삽입
   · 확장자가 틀려도 파일 내용(서명)으로 다시 판별한다.
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});
  var C = ATC.core;

  var IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

  function extOf(name) {
    var m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  function looksPdfName(bytes) {
    return bytes.length > 5 && String.fromCharCode.apply(null, bytes.subarray(0, 5)) === '%PDF-';
  }

  /* 텍스트 안의 표를 표로 뽑는다 — CSV(쉼표·세미콜론) · TSV · 마크다운 표 */
  function parseTextTables(name, text) {
    var out = [];
    var src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

    /* 1) 구분자가 분명한 경우 (쉼표·탭·세미콜론) — 한 번에 CSV 로 읽는다 */
    var delim = C.detectDelimiter(src);
    var lines = src.split('\n').filter(function (l) { return l.trim() !== ''; });
    var hits = lines.slice(0, 30).filter(function (l) { return l.split(delim).length >= 2; }).length;
    if (lines.length >= 2 && hits >= Math.min(2, lines.length)) {
      var rows = C.parseDelimited(src, delim).map(function (r) {
        return r.map(function (x) { return String(x).trim(); });
      });
      var width = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      if (width >= 2 && rows.length >= 2) {
        rows = rows.map(function (r) { while (r.length < width) r.push(''); return r; });
        out.push({ name: name + ' · 표 1', source: name, headers: rows[0], rows: rows.slice(1) });
        return out;
      }
    }

    /* 2) 마크다운 표 · 탭으로 정렬된 글 */
    var block = [];
    function flush() {
      if (block.length < 2) { block = []; return; }
      var body = block.filter(function (l) { return !/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l); });
      var rows = body.map(function (line) {
        return line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/\t|\s*\|\s*/).map(function (x) { return x.trim(); });
      });
      var width = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      if (width >= 2 && rows.length >= 2) {
        rows = rows.map(function (r) { while (r.length < width) r.push(''); return r; });
        out.push({ name: name + ' · 표 ' + (out.length + 1), source: name, headers: rows[0], rows: rows.slice(1) });
      }
      block = [];
    }
    src.split('\n').forEach(function (line) {
      if (/\t/.test(line) || /^\s*\|.*\|\s*$/.test(line)) block.push(line);
      else flush();
    });
    flush();
    return out;
  }

  /**
   * files: File[] (input[type=file] 또는 드래그한 파일)
   * → { tables, docs, images, files, errors }
   */
  async function readFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    var result = { tables: [], docs: [], images: [], files: [], errors: [] };

    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var name = f.name || ('업로드 ' + (i + 1));
      var ext = extOf(name);
      var info = { name: name, kind: 'text', encoding: '', size: f.size || 0, ok: true, note: '' };
      try {
        if (ext === 'xlsx' || ext === 'xlsm' || ext === 'xltx') {
          if (!ATC.xlsxRead || !ATC.xlsxRead.supported) throw new Error('.xlsx 는 최신 브라우저에서 읽습니다. CSV 로 저장해 올려 주세요.');
          var sheets = await ATC.xlsxRead.readXlsx(await f.arrayBuffer());
          sheets.forEach(function (s) {
            result.tables.push({ name: name + ' · ' + s.name, headers: s.headers, rows: s.rows, source: name, sheet: s.name, title: s.title || '' });
          });
          info.kind = 'xlsx';
          info.note = '시트 ' + sheets.length + '개';
        } else if (ext === 'xls' || ext === 'xlsb') {
          throw new Error('구형 .xls 는 지원하지 않습니다. Excel에서 .xlsx 또는 CSV 로 저장해 올려 주세요.');
        } else if (ext === 'docx' || ext === 'docm') {
          var doc = await ATC.fileRead.readDocx(await f.arrayBuffer());
          doc.name = name; doc.source = name;
          result.docs.push(doc);
          doc.tables.forEach(function (t) {
            result.tables.push({ name: name + ' · ' + t.name, headers: t.headers, rows: t.rows, source: name, fromDoc: true, sheet: t.name, title: t.title || '' });
          });
          info.kind = 'docx';
          info.note = '문단 ' + doc.paragraphs.length + '개 · 표 ' + doc.tables.length + '개';
        } else if (ext === 'pptx' || ext === 'potx' || ext === 'ppsx') {
          var pd = await ATC.fileRead.readPptx(await f.arrayBuffer());
          pd.name = name; pd.source = name;
          result.docs.push(pd);
          pd.tables.forEach(function (t) {
            result.tables.push({ name: name + ' · ' + t.name, headers: t.headers, rows: t.rows, source: name, fromDoc: true, sheet: t.name, title: t.title || '' });
          });
          info.kind = 'pptx';
          info.note = '슬라이드 ' + pd.slides.length + '장 · 표 ' + pd.tables.length + '개';
        } else if (ext === 'ppt') {
          throw new Error('구형 .ppt 는 지원하지 않습니다. PowerPoint에서 .pptx 로 저장해 올려 주세요.');
        } else if (ext === 'pdf') {
          var pdoc = await ATC.fileRead.readPdf(await f.arrayBuffer(), name);
          pdoc.source = name; pdoc.name = name;
          result.docs.push(pdoc);
          pdoc.tables.forEach(function (t) {
            result.tables.push({ name: name + ' · ' + (t.name || '표'), headers: t.headers, rows: t.rows, source: name, fromDoc: true, sheet: t.name || '표', title: t.title || '' });
          });
          info.kind = 'pdf';
          info.note = 'PDF ' + pdoc.pageCount + '쪽 · 문단 ' + pdoc.paragraphs.length + '개';
        } else if (ext === 'doc') {
          throw new Error('구형 .doc 은 지원하지 않습니다. Word에서 .docx 로 저장해 올려 주세요.');
        } else if (IMAGE_EXT.indexOf(ext) >= 0 || /^image\//.test(f.type || '')) {
          if (!ATC.image) throw new Error('사진 기능을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
          var img = await ATC.image.fromFile(f);
          result.images.push(img);
          info.kind = 'image';
          info.note = img.width + '×' + img.height + ' 사진';
        } else {
          var bytes = new Uint8Array(await f.arrayBuffer());
          if (ATC.image && ATC.fileRead.isImageBytes && ATC.fileRead.isImageBytes(bytes)) {
            var img2 = await ATC.image.fromBlob(new Blob([bytes]), name);
            result.images.push(img2);
            info.kind = 'image';
            info.note = img2.width + '×' + img2.height + ' 사진';
          } else if (ATC.fileRead.isZip(bytes)) {
            var zfiles = await ATC.xlsxRead.unzip(bytes);
            if (ATC.xlsxRead.fileOf(zfiles, 'xl/workbook.xml')) {
              var sheets2 = await ATC.xlsxRead.readXlsx(bytes);
              sheets2.forEach(function (s) {
                result.tables.push({ name: name + ' · ' + s.name, headers: s.headers, rows: s.rows, source: name, sheet: s.name, title: s.title || '' });
              });
              info.kind = 'xlsx';
            } else if (ATC.xlsxRead.fileOf(zfiles, 'word/document.xml')) {
              var d2 = await ATC.fileRead.readDocx(bytes);
              d2.name = name; d2.source = name;
              result.docs.push(d2);
              d2.tables.forEach(function (t) {
                result.tables.push({ name: name + ' · ' + t.name, headers: t.headers, rows: t.rows, source: name, fromDoc: true, sheet: t.name, title: t.title || '' });
              });
              info.kind = 'docx';
            } else if (ATC.xlsxRead.fileOf(zfiles, 'ppt/presentation.xml')) {
              var p2 = await ATC.fileRead.readPptx(bytes);
              p2.name = name; p2.source = name;
              result.docs.push(p2);
              p2.tables.forEach(function (t) {
                result.tables.push({ name: name + ' · ' + t.name, headers: t.headers, rows: t.rows, source: name, fromDoc: true, sheet: t.name, title: t.title || '' });
              });
              info.kind = 'pptx';
            } else {
              throw new Error('압축(ZIP) 파일이라 표로 읽을 수 없습니다. Excel·Word·PowerPoint 파일이면 그대로 올려 주세요.');
            }
          } else if (looksPdfName(bytes)) {
            var pdoc2 = await ATC.fileRead.readPdf(bytes, name);
            pdoc2.source = name; pdoc2.name = name;
            result.docs.push(pdoc2);
            info.kind = 'pdf';
            info.note = 'PDF ' + pdoc2.pageCount + '쪽';
          } else if (ATC.fileRead.looksBinary(bytes)) {
            throw new Error('글자로 읽을 수 없는 파일입니다(압축·실행 파일 등). Excel·Word·CSV·TXT·사진 파일을 올려 주세요.');
          } else {
            var dec = ATC.fileRead.decodeText(bytes);
            var txt = dec.text;
            info.encoding = dec.encoding;
            if (!txt.trim()) throw new Error('파일 내용이 비어 있습니다.');
            var tables2 = parseTextTables(name, txt);
            if (tables2.length) {
              tables2.forEach(function (t) { result.tables.push(t); });
              info.kind = 'table';
              info.note = '행 ' + tables2.reduce(function (a, t) { return a + t.rows.length; }, 0) + '개';
            } else {
              var docText = ATC.fileRead.textDoc(name, txt);
              docText.source = name; docText.name = name;
              result.docs.push(docText);
              info.kind = 'doc';
              info.note = '문단 ' + docText.paragraphs.length + '개';
            }
          }
        }
      } catch (e) {
        info.ok = false;
        info.error = e.message || String(e);
        result.errors.push({ name: name, message: info.error });
      }
      result.files.push(info);
    }
    return result;
  }

  ATC.ingest = { readFiles: readFiles, parseTextTables: parseTextTables, extOf: extOf };
})(window);
