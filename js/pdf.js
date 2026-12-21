/* ==========================================================================
   문서 자동화 · pdf.js
   브라우저에서 .pdf 글자를 직접 뽑는다 — 외부 CDN·라이브러리 없음
   · PDF 바이너리에서 obj / stream ... endstream 을 찾아
   · FlateDecode 는 DecompressionStream('deflate') 로 풀고
   · BT ... ET 안의 Tj / TJ / ' / " 를 읽어 줄 단위로 모은다
   · 글꼴은 ToUnicode CMap(bfchar·bfrange) → UTF-16BE → PDFDocEncoding 순서로 해석
   · 글자 레이어가 없는 스캔 PDF 는 hasText=false 로 돌려준다 (꾸며내지 않는다)
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});

  function bytesOf(buf) {
    if (buf instanceof Uint8Array) return buf;
    if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
    if (buf && buf.buffer) return new Uint8Array(buf.buffer, buf.byteOffset || 0, buf.byteLength || 0);
    return new Uint8Array(0);
  }

  /* 1바이트 = 1글자 문자열 (PDF 구조를 그대로 인덱싱하려고) */
  function latin1(bytes) {
    var out = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length)));
    }
    return out;
  }

  var inflateOk = typeof global.DecompressionStream === 'function';

  async function inflate(bytes) {
    if (!inflateOk) throw new Error('이 브라우저는 PDF 압축 해제를 지원하지 않습니다.');
    var ds = new global.DecompressionStream('deflate');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  /* ------------------------------------------------------------ 객체 찾기 */
  function scanObjects(s) {
    var objs = {}, order = [];
    var re = /(^|[^\d])(\d{1,7})\s+(\d{1,5})\s+obj\b/g;
    var m;
    while ((m = re.exec(s)) !== null) {
      var num = Number(m[2]);
      var bodyStart = m.index + m[0].length;
      var end = s.indexOf('endobj', bodyStart);
      if (end < 0) end = s.length;
      var body = s.slice(bodyStart, end);
      var stIdx = body.search(/\bstream\b/);
      var dict = stIdx >= 0 ? body.slice(0, stIdx) : body;
      var stream = null;
      if (stIdx >= 0) {
        var p = bodyStart + stIdx + 6;
        if (s.charAt(p) === '\r') p += 1;
        if (s.charAt(p) === '\n') p += 1;
        var endS = s.indexOf('endstream', p);
        if (endS < 0) endS = end;
        var lenM = /\/Length\s+(\d+)/.exec(dict);
        var len = lenM ? Number(lenM[1]) : (endS - p);
        if (!isFinite(len) || len < 0 || p + len > endS + 2) len = endS - p;
        stream = { start: p, end: p + len };
      }
      objs[num] = { num: num, dict: dict, stream: stream, start: bodyStart };
      order.push(num);
      re.lastIndex = Math.max(re.lastIndex, end);
    }
    return { objs: objs, order: order };
  }

  /* 사전에서 키 값(참조·이름·숫자·배열)을 꺼낸다 */
  function dictGet(dict, key) {
    var re = new RegExp('/' + key + '(?![A-Za-z0-9])\\s*([\\s\\S]{0,220})');
    var m = re.exec(dict || '');
    if (!m) return null;
    return m[1];
  }

  function refOf(text) {
    if (text === null) return null;
    var m = /^\s*(\d{1,7})\s+(\d{1,5})\s+R/.exec(text);
    return m ? Number(m[1]) : null;
  }

  function nameOf(text) {
    if (text === null) return null;
    var m = /^\s*\/([^\s\/\[\]<>()]+)/.exec(text);
    return m ? m[1] : null;
  }

  function refList(text) {
    var out = [], re = /(\d{1,7})\s+\d{1,5}\s+R/g, m;
    while ((m = re.exec(text || '')) !== null) out.push(Number(m[1]));
    return out;
  }

  /* ------------------------------------------------------------ 스트림 풀기 */
  var cache = {};

  async function decodeStream(bytes, objs, self, depth) {
    var dict = self.dict || '';
    var raw = bytes.subarray(self.stream.start, self.stream.end);
    var filters = [];
    var fm = /\/Filter\s*(\[[^\]]*\]|\/[A-Za-z0-9]+)/.exec(dict);
    if (fm) {
      var names = fm[1].match(/\/[A-Za-z0-9]+/g) || [];
      names.forEach(function (x) { filters.push(x.slice(1)); });
    }
    var data = raw;
    for (var i = 0; i < filters.length; i++) {
      var f = filters[i];
      if (f === 'FlateDecode' || f === 'Fl') {
        try { data = await inflate(data); } catch (e) { return null; }
      } else if (f === 'ASCIIHexDecode' || f === 'AHx') {
        var hex = latin1(data).replace(/[^0-9A-Fa-f]/g, '');
        if (hex.length % 2) hex += '0';
        var out = new Uint8Array(hex.length / 2);
        for (var k = 0; k < out.length; k++) out[k] = parseInt(hex.substr(k * 2, 2), 16);
        data = out;
      } else if (f === 'ASCII85Decode' || f === 'A85') {
        data = ascii85(latin1(data));
      } else {
        /* DCTDecode·JPXDecode 같은 이미지 필터 — 글자가 아님 */
        return null;
      }
    }
    var predicted = /\/Predictor\s+(\d+)/.exec(dict);
    if (predicted && Number(predicted[1]) >= 10) data = unpredict(data);
    return data;
  }

  function ascii85(s) {
    var t = String(s).replace(/\s/g, '');
    if (t.slice(0, 2) === '<~') t = t.slice(2);
    var end = t.indexOf('~>');
    if (end >= 0) t = t.slice(0, end);
    var out = [], i = 0;
    while (i < t.length) {
      if (t[i] === 'z') { out.push(0, 0, 0, 0); i += 1; continue; }
      var chunk = t.slice(i, i + 5), pad = 0;
      while (chunk.length < 5) { chunk += 'u'; pad += 1; }
      var v = 0;
      for (var j = 0; j < 5; j++) v = v * 85 + (chunk.charCodeAt(j) - 33);
      var b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
      for (var k = 0; k < 4 - pad; k++) out.push(b[k]);
      i += 5;
    }
    return new Uint8Array(out);
  }

  function unpredict(data) {
    /* PNG predictor — 표 행마다 앞에 필터 바이트가 붙는다. 글자 추출에는 영향이 적어 앞 바이트만 제거 */
    var out = new Uint8Array(data.length);
    var n = 0;
    for (var i = 0; i < data.length; i++) {
      var tag = data[i];
      if (tag <= 4 && (i === 0 || data[i - 1] === 0x0a || out[n - 1] === 0x0a)) { continue; }
      out[n++] = data[i];
    }
    return out.subarray(0, n);
  }

  /* ------------------------------------------------------------ 글꼴 해석 */
  var CP1252 = {
    0x80: '\u20AC', 0x82: '\u201A', 0x83: '\u0192', 0x84: '\u201E', 0x85: '\u2026', 0x86: '\u2020',
    0x87: '\u2021', 0x88: '\u02C6', 0x89: '\u2030', 0x8a: '\u0160', 0x8b: '\u2039', 0x8c: '\u0152',
    0x8e: '\u017D', 0x91: '\u2018', 0x92: '\u2019', 0x93: '\u201C', 0x94: '\u201D', 0x95: '\u2022',
    0x96: '\u2013', 0x97: '\u2014', 0x98: '\u02DC', 0x99: '\u2122', 0x9a: '\u0161', 0x9b: '\u203A',
    0x9c: '\u0153', 0x9e: '\u017E', 0x9f: '\u0178'
  };

  function pdfDocDecode(code) {
    if (code >= 0x20 && code <= 0x7e) return String.fromCharCode(code);
    if (CP1252[code]) return CP1252[code];
    if (code === 9 || code === 10 || code === 13) return String.fromCharCode(code);
    if (code >= 0xa0) return String.fromCharCode(code);
    return '';
  }

  function utf16be(bytes) {
    var out = '';
    for (var i = 0; i + 1 < bytes.length; i += 2) {
      var code = (bytes[i] << 8) | bytes[i + 1];
      if (code === 0) continue;
      out += String.fromCharCode(code);
    }
    return out;
  }

  function hexToBytes(hex) {
    var h = String(hex || '').replace(/[^0-9A-Fa-f]/g, '');
    if (h.length % 2) h += '0';
    var out = new Uint8Array(h.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }

  function bytesToHex(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out.toLowerCase();
  }

  function parseToUnicode(text) {
    var map = {};
    var charBlocks = text.match(/beginbfchar([\s\S]*?)endbfchar/g) || [];
    charBlocks.forEach(function (block) {
      var re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>/g, m;
      while ((m = re.exec(block)) !== null) {
        map[m[1].toLowerCase()] = hexToBytes(m[2]);
      }
    });
    var rangeBlocks = text.match(/beginbfrange([\s\S]*?)endbfrange/g) || [];
    rangeBlocks.forEach(function (block) {
      var re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g, m;
      while ((m = re.exec(block)) !== null) {
        var from = parseInt(m[1], 16), to = parseInt(m[2], 16);
        if (!isFinite(from) || !isFinite(to) || to < from || to - from > 65535) continue;
        var width = m[1].length;
        if (m[3].charAt(0) === '[') {
          var items = m[3].match(/<[0-9A-Fa-f]*>/g) || [];
          items.forEach(function (it, i) {
            var code = from + i;
            var key = code.toString(16).toLowerCase();
            while (key.length < width) key = '0' + key;
            map[key] = hexToBytes(it.slice(1, -1));
          });
        } else {
          var dst = hexToBytes(m[3].slice(1, -1));
          for (var c = from; c <= to; c++) {
            var key2 = c.toString(16).toLowerCase();
            while (key2.length < width) key2 = '0' + key2;
            var inc = new Uint8Array(dst);
            if (inc.length) {
              var carry = c - from;
              inc[inc.length - 1] = (inc[inc.length - 1] + carry) & 0xff;
            }
            map[key2] = inc;
          }
        }
      }
    });
    return map;
  }

  function fontFromDict(dict, objs, getStream) {
    var sub = nameOf(dictGet(dict, 'Subtype')) || '';
    var enc = nameOf(dictGet(dict, 'Encoding')) || '';
    var tuRef = refOf(dictGet(dict, 'ToUnicode'));
    var font = { twoByte: sub === 'Type0' && enc !== 'WinAnsiEncoding', tu: null, enc: enc, sub: sub };
    if (tuRef && objs[tuRef]) return { font: font, tuRef: tuRef };
    return { font: font, tuRef: null };
  }

  async function loadFont(dict, objs, getStream) {
    var parsed = fontFromDict(dict, objs, getStream);
    var font = parsed.font;
    if (parsed.tuRef && objs[parsed.tuRef] && objs[parsed.tuRef].stream) {
      try {
        var bytes = await getStream(parsed.tuRef);
        if (bytes) {
          var cmap = latin1(bytes);
          font.tu = parseToUnicode(cmap);
          if (!font.twoByte) {
            var keys = Object.keys(font.tu);
            if (keys.length && keys[0].length > 2) font.twoByte = true;
          }
          /* CMap 의 코드 길이로 1/2바이트 판단 (한글 PDF 는 대부분 Identity-H) */
          var codespace = /begincodespacerange\s*<([0-9A-Fa-f]+)>/.exec(cmap);
          if (codespace && codespace[1].length >= 4) font.twoByte = true;
          if (/Identity-H|Identity-V/.test(cmap)) font.twoByte = true;
        }
      } catch (e) { font.tu = null; }
    }
    var desc = dictGet(dict, 'FontDescriptor');
    if (!font.tu && desc) {
      var fdRef = refOf(desc);
      if (fdRef && objs[fdRef]) {
        var fd = objs[fdRef].dict || '';
        var flags = /\/Flags\s+(\d+)/.exec(fd);
        font.symbolic = !!(flags && (Number(flags[1]) & 4));
      }
    }
    return font;
  }

  function decodeGlyphs(bytes, font) {
    var out = '', unknown = 0;
    if (font.twoByte) {
      for (var i = 0; i + 1 < bytes.length; i += 2) {
        var key = bytesToHex(bytes.subarray(i, i + 2));
        var dst = font.tu && font.tu[key];
        if (dst) {
          out += utf16be(dst);
        } else if (font.tu) {
          unknown += 1;
        } else {
          /* ToUnicode 가 없으면 유니코드로 볼 수 없다 — 글리프 번호를 글자로 바꾸지 않는다 */
          unknown += 1;
        }
      }
      return { text: out, unknown: unknown };
    }
    for (var j = 0; j < bytes.length; j++) {
      var k2 = (bytes[j] < 16 ? '0' : '') + bytes[j].toString(16);
      var t = font.tu && (font.tu[k2] || font.tu['00' + k2]);
      if (t) out += utf16be(t);
      else out += pdfDocDecode(bytes[j]);
    }
    return { text: out, unknown: unknown };
  }

  /* ------------------------------------------------------------ 내용 해석 */
  function tokenize(s) {
    var out = [], i = 0, n = s.length;
    while (i < n) {
      var c = s.charAt(i);
      if (c === '%') { while (i < n && s.charAt(i) !== '\n' && s.charAt(i) !== '\r') i += 1; continue; }
      if (c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\u0000') { i += 1; continue; }
      if (c === '(') {
        var depth = 1, j = i + 1, buf = '';
        while (j < n && depth > 0) {
          var ch = s.charAt(j);
          if (ch === '\\') {
            var nx = s.charAt(j + 1);
            if (nx === 'n') { buf += '\n'; j += 2; continue; }
            if (nx === 'r') { buf += '\r'; j += 2; continue; }
            if (nx === 't') { buf += '\t'; j += 2; continue; }
            if (nx === 'b') { buf += '\b'; j += 2; continue; }
            if (nx === 'f') { buf += '\f'; j += 2; continue; }
            if (nx === '(' || nx === ')' || nx === '\\') { buf += nx; j += 2; continue; }
            if (/[0-7]/.test(nx)) {
              var oct = nx; j += 2;
              while (oct.length < 3 && /[0-7]/.test(s.charAt(j))) { oct += s.charAt(j); j += 1; }
              buf += String.fromCharCode(parseInt(oct, 8) & 0xff); continue;
            }
            if (nx === '\n') { j += 2; continue; }
            if (nx === '\r') { j += 2; if (s.charAt(j) === '\n') j += 1; continue; }
            buf += nx; j += 2; continue;
          }
          if (ch === '(') depth += 1;
          if (ch === ')') { depth -= 1; if (depth === 0) { j += 1; break; } }
          buf += ch; j += 1;
        }
        out.push({ t: 'str', v: buf });
        i = j; continue;
      }
      if (c === '<') {
        if (s.charAt(i + 1) === '<') { out.push({ t: 'dict' }); i += 2; continue; }
        var k = s.indexOf('>', i);
        if (k < 0) { i += 1; continue; }
        out.push({ t: 'hex', v: s.slice(i + 1, k).replace(/\s/g, '') });
        i = k + 1; continue;
      }
      if (c === '>') { i += (s.charAt(i + 1) === '>' ? 2 : 1); continue; }
      if (c === '[') { out.push({ t: 'arr' }); i += 1; continue; }
      if (c === ']') { out.push({ t: 'arrEnd' }); i += 1; continue; }
      if (c === '/') {
        var nm = /^\/([^\s\/\[\]<>(){}%]*)/.exec(s.slice(i));
        if (nm) { out.push({ t: 'name', v: nm[1] }); i += nm[0].length; continue; }
        i += 1; continue;
      }
      var num = /^[+-]?(?:\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (num) { out.push({ t: 'num', v: parseFloat(num[0]) }); i += num[0].length; continue; }
      var op = /^[A-Za-z'"*]+/.exec(s.slice(i));
      if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
      i += 1;
    }
    return out;
  }

  function charWidth(ch, size) {
    var c = ch.charCodeAt(0);
    if (c === 9) return size * 0.7;
    if (c === 32) return size * 0.28;
    if (c >= 0x1100 && c <= 0xd7a3) return size * 0.96;
    if (c >= 0x3000 && c <= 0x9fff) return size * 0.95;
    if (c >= 0xff00 && c <= 0xff60) return size * 0.9;
    return size * 0.52;
  }

  function estWidth(text, size) {
    var w = 0;
    for (var i = 0; i < text.length; i++) w += charWidth(text.charAt(i), size);
    return w;
  }

  /** 조각들을 x 간격에 따라 이어 붙인다 — 표 칸은 ' | ' 로 구분한다 */
  function joinParts(parts) {
    var out = '', prev = null;
    parts.forEach(function (p) {
      if (!p || !p.text) return;
      if (prev) {
        var est = prev.x + estWidth(prev.text, prev.size);
        var gap = p.x - est;
        if (gap > prev.size * 0.9) out += '  |  ';
        else if (gap > prev.size * 0.18) out += ' ';
      }
      out += p.text;
      prev = p;
    });
    return out;
  }

  function numTok(tok, dflt) {
    if (tok && tok.t === 'num' && isFinite(tok.v)) return tok.v;
    return dflt === undefined ? 0 : dflt;
  }

  async function interpretPage(content, fonts, objs, getStream, xobjects, depth) {
    var lines = [];
    var cur = null;
    var state = { font: null, size: 12, leading: 0, x: 0, y: 0, ctm: { x: 0, y: 0 } };
    var stack = [];
    var arr = null;
    var ctmStack = [];

    function flush() {
      if (!cur || !cur.parts.length) { cur = null; return; }
      var text = joinParts(cur.parts).replace(/\s+$/g, '');
      if (text.replace(/[\s|]/g, '')) lines.push({ text: text.trim(), size: cur.size, x: cur.x, y: cur.y });
      cur = null;
    }
    function put(text) {
      if (!text) return;
      var size = state.size || 12;
      var ax = state.ctm.x + state.x;
      var ay = state.ctm.y + state.y;
      var tol = Math.max(1.2, size * 0.5);
      if (cur && Math.abs(ay - cur.y) > tol) flush();
      if (!cur) cur = { y: ay, size: size, parts: [], x: ax };
      cur.parts.push({ text: text, x: ax, size: size });
      cur.size = Math.max(cur.size, size);
      state.x += estWidth(text, size);
    }
    function show(str) {
      var bytes = new Uint8Array(str.length);
      for (var q = 0; q < str.length; q++) bytes[q] = str.charCodeAt(q) & 0xff;
      var dec = state.font ? decodeGlyphs(bytes, state.font) : { text: latin1(bytes) };
      if (!dec.text) { state.x += estWidth(' ', state.size); return; }
      put(dec.text);
    }

    var tokens = tokenize(content);
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (tk.t === 'op') {
        var o = tk.v;
        if (o === 'q') { ctmStack.push({ x: state.ctm.x, y: state.ctm.y }); }
        else if (o === 'Q') { var prev = ctmStack.pop(); if (prev) state.ctm = prev; }
        else if (o === 'cm') {
          var ca = numTok(stack[stack.length - 6]);
          var cd = numTok(stack[stack.length - 3]);
          var ce = numTok(stack[stack.length - 2]);
          var cf = numTok(stack[stack.length - 1]);
          /* 순수 이동 행렬(1 0 0 1 x y)은 페이지 절대 좌표로 본다 */
          if (ca === 1 && cd === 1) state.ctm = { x: ce, y: cf };
          else state.ctm = { x: state.ctm.x + ce, y: state.ctm.y + cf };
        } else if (o === 'Tf') {
          var size = stack[stack.length - 1];
          var nmName = stack[stack.length - 2];
          state.size = size && size.t === 'num' && size.v !== 0 ? Math.abs(size.v) : state.size;
          state.font = nmName && nmName.t === 'name' ? (fonts[nmName.v] || null) : null;
        } else if (o === 'Td' || o === 'TD') {
          var tx = numTok(stack[stack.length - 2]);
          var ty = numTok(stack[stack.length - 1]);
          if (o === 'TD') state.leading = -ty;
          state.x += tx;
          state.y += ty;
        } else if (o === 'Tm') {
          var f = numTok(stack[stack.length - 1]);
          var e = numTok(stack[stack.length - 2]);
          state.x = e;
          state.y = f;
        } else if (o === 'T*') {
          state.y -= state.leading || state.size * 1.2;
        } else if (o === 'TL') {
          state.leading = numTok(stack[stack.length - 1], state.leading);
        } else if (o === 'Tj') {
          var arg = stack[stack.length - 1];
          if (arg && arg.t === 'str') show(arg.v);
          else if (arg && arg.t === 'hex') show(latin1Hex(arg.v));
        } else if (o === "'" || o === '"') {
          state.y -= state.leading || state.size * 1.2;
          var a2 = stack[stack.length - 1];
          if (a2 && a2.t === 'str') show(a2.v);
        } else if (o === 'TJ') {
          var list = stack[stack.length - 1];
          var items = list && list.t === 'array' ? list.v : [];
          items.forEach(function (item) {
            if (item.t === 'str') show(item.v);
            else if (item.t === 'hex') show(latin1Hex(item.v));
            else if (item.t === 'num' && item.v < -180 && cur) cur.parts.push({ text: ' ', x: state.ctm.x + state.x, size: state.size });
          });
        } else if (o === 'BT') {
          state.x = 0;
          state.y = 0;
        } else if (o === 'ET') {
          /* 줄은 좌표가 바뀔 때 넘긴다 */
        } else if (o === 'Do') {
          var nameTok = stack[stack.length - 1];
          if (nameTok && nameTok.t === 'name' && xobjects && xobjects[nameTok.v] && depth < 3) {
            var xo = xobjects[nameTok.v];
            var xb = await getStream(xo);
            if (xb) {
              flush();
              var sub = await interpretPage(latin1(xb), fonts, objs, getStream, xobjects, depth + 1);
              lines = lines.concat(sub);
            }
          }
        }
        stack = [];
        continue;
      }
      if (tk.t === 'arr') { arr = []; continue; }
      if (tk.t === 'arrEnd') { if (arr) stack.push({ t: 'array', v: arr }); arr = null; continue; }
      if (tk.t === 'dict') continue;
      if (arr) { arr.push(tk); continue; }
      stack.push(tk);
    }
    flush();
    /* PDF 좌표는 아래에서 위 — 위에서 아래로 정렬해 읽기 순서로 만든다 */
    lines.sort(function (a, b) { return (b.y - a.y) || (a.x - b.x); });
    return lines;
  }

  function latin1Hex(hex) {
    var bytes = hexToBytes(hex);
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return out;
  }

  function dictBlockAt(text, idx) {
    var brace = text.indexOf('<<', idx);
    if (brace < 0) return '';
    var depth = 0, end = brace;
    for (var i = brace; i < text.length - 1; i += 1) {
      if (text.charAt(i) === '<' && text.charAt(i + 1) === '<') { depth += 1; i += 1; continue; }
      if (text.charAt(i) === '>' && text.charAt(i + 1) === '>') {
        depth -= 1; i += 1;
        if (depth === 0) { end = i; break; }
      }
    }
    return text.slice(brace, end + 1);
  }

  /** /Font 뒤의 사전 — 직접 적혔거나(<< /F1 5 0 R >>) 객체를 가리키는(1 0 R) 경우 모두 */
  function nameRefMap(text, key, objs) {
    var out = {};
    var idx = text.indexOf('/' + key);
    if (idx < 0) return out;
    var after = text.slice(idx + key.length + 1);
    var block = '';
    if (/^\s*<</.test(after)) {
      block = dictBlockAt(text, idx);
    } else {
      var ref = refOf(after);
      if (ref && objs && objs[ref]) block = objs[ref].dict || '';
    }
    if (!block) return out;
    var re = /\/([^\s\/\[\]<>(){}]+)\s+(\d{1,7})\s+\d{1,5}\s+R/g, m;
    while ((m = re.exec(block)) !== null) out[m[1]] = Number(m[2]);
    return out;
  }

  function fontMapOf(resourcesText, objs) {
    return nameRefMap(resourcesText, 'Font', objs);
  }

  function xobjectMapOf(resourcesText, objs) {
    return nameRefMap(resourcesText, 'XObject', objs);
  }

  function resolvedResources(pageDict, objs) {
    var direct = pageDict.indexOf('/Resources');
    if (direct >= 0) {
      var brace = pageDict.indexOf('<<', direct);
      if (brace >= 0 && brace < direct + 30) {
        /* 페이지에 직접 적힌 Resources */
        var depth = 0, end = brace;
        for (var i = brace; i < pageDict.length - 1; i += 1) {
          if (pageDict.charAt(i) === '<' && pageDict.charAt(i + 1) === '<') { depth += 1; i += 1; continue; }
          if (pageDict.charAt(i) === '>' && pageDict.charAt(i + 1) === '>') {
            depth -= 1; i += 1;
            if (depth === 0) { end = i; break; }
          }
        }
        return pageDict.slice(brace, end + 1);
      }
      var rref = refOf(pageDict.slice(direct).replace('/Resources', ''));
      if (rref && objs[rref]) return objs[rref].dict || '';
    }
    /* 페이지 트리에서 상속된 Resources */
    var parent = refOf(dictGet(pageDict, 'Parent'));
    var guard = 0;
    while (parent && objs[parent] && guard < 8) {
      var pd = objs[parent].dict || '';
      var pi = pd.indexOf('/Resources');
      if (pi >= 0) {
        var rref2 = refOf(pd.slice(pi).replace('/Resources', ''));
        if (rref2 && objs[rref2]) return objs[rref2].dict || '';
      }
      parent = refOf(dictGet(pd, 'Parent'));
      guard += 1;
    }
    return '';
  }

  async function pageContents(pageObj, objs, getStream) {
    var d = pageObj.dict || '';
    var raw = dictGet(d, 'Contents');
    if (raw === null) return '';
    var refs = refList(raw);
    var parts = [];
    for (var i = 0; i < refs.length; i++) {
      var b = await getStream(refs[i]);
      if (b) parts.push(latin1(b));
    }
    if (!parts.length) {
      var inline = /\/Contents\s*\[([\s\S]*?)\]/.exec(d);
      if (inline) {
        refList(inline[1]).forEach(function () {});
      }
    }
    return parts.join('\n');
  }

  function pageOrder(objs, order) {
    /* /Type /Pages 의 Kids 순서를 따라간다. 실패하면 객체 번호 순 */
    var pages = [];
    var root = null;
    order.forEach(function (num) {
      var d = objs[num].dict || '';
      if (/\/Type\s*\/Pages/.test(d) && !/\/Parent/.test(d)) root = num;
    });
    function walk(num, depth) {
      if (!objs[num] || depth > 12) return;
      var d = objs[num].dict || '';
      if (/\/Type\s*\/Page(?![s])/.test(d)) { pages.push(num); return; }
      var kids = /\/Kids\s*\[([\s\S]*?)\]/.exec(d);
      if (!kids) return;
      refList(kids[1]).forEach(function (k) { walk(k, depth + 1); });
    }
    if (root !== null) walk(root, 0);
    if (pages.length) return pages;
    return order.filter(function (num) {
      var d = objs[num].dict || '';
      return /\/Type\s*\/Page(?![s])/.test(d);
    });
  }

  function cleanText(s) {
    return String(s || '')
      .replace(/\u0000/g, '')
      .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  /**
   * ArrayBuffer → { pages:[{lines, text}], text, hasText, pageCount, fontsMissing }
   */
  async function read(buffer) {
    var bytes = bytesOf(buffer);
    if (bytes.length < 8 || latin1(bytes.subarray(0, 5)) !== '%PDF-') {
      throw new Error('PDF 파일이 아닙니다 (파일 앞부분에 %PDF 가 없습니다).');
    }
    var s = latin1(bytes);
    var scanned = scanObjects(s);
    var objs = scanned.objs, order = scanned.order;
    cache = {};

    async function getStream(num) {
      if (!objs[num] || !objs[num].stream) return null;
      if (cache[num] !== undefined) return cache[num];
      var out = await decodeStream(bytes, objs, objs[num], 0);
      cache[num] = out;
      return out;
    }

    var pageNums = pageOrder(objs, order);
    var pages = [];
    var fontsMissing = 0;

    for (var pi = 0; pi < pageNums.length; pi++) {
      var pd = objs[pageNums[pi]].dict || '';
      var content = await pageContents(objs[pageNums[pi]], objs, getStream);
      var resourcesText = resolvedResources(pd, objs);
      var refMap = fontMapOf(resourcesText, objs);
      var fonts = {};
      for (var fname in refMap) {
        if (!Object.prototype.hasOwnProperty.call(refMap, fname)) continue;
        var fRef = refMap[fname];
        if (!objs[fRef]) continue;
        fonts[fname] = await loadFont(objs[fRef].dict || '', objs, getStream);
      }
      var xoRefs = xobjectMapOf(resourcesText, objs);
      var xobjects = {};
      Object.keys(xoRefs).forEach(function (k) { xobjects[k] = xoRefs[k]; });
      var lines = content ? await interpretPage(content, fonts, objs, getStream, xobjects, 0) : [];
      lines = lines.map(function (l) { return { text: cleanText(l.text), size: l.size, x: l.x, y: l.y }; })
        .filter(function (l) { return l.text; });
      var text = lines.map(function (l) { return l.text; }).join('\n');
      if (!text.trim()) {
        var fontKeys = Object.keys(fonts);
        var noUnicode = fontKeys.filter(function (k) { return fonts[k].twoByte && !fonts[k].tu; }).length;
        if (noUnicode) fontsMissing += 1;
      }
      pages.push({ number: pi + 1, lines: lines, text: text });
    }

    var docText = pages.map(function (p) { return p.text; }).join('\n\n');
    return {
      pages: pages,
      pageCount: pages.length,
      text: docText,
      hasText: docText.replace(/\s/g, '').length > 20,
      glyphOnlyPages: fontsMissing
    };
  }

  ATC.pdfRead = {
    read: read,
    _tokenize: tokenize,
    _interpret: interpretPage,
    /* 테스트·다른 모듈용 */
    _parseToUnicode: parseToUnicode,
    supported: inflateOk
  };
})(window);
