/* ==========================================================================
   문서 자동화 · image.js
   사진 업로드 → 문서에 넣을 수 있는 표준 이미지(JPEG/PNG 바이트 + 크기)로 만든다
   · 브라우저 Canvas 로 긴 변 1600px 까지 줄이고, 투명이 필요한 PNG 는 PNG 유지
   · 썸네일(data URL)은 화면 미리보기용. 문서에는 원본 해상도 바이트가 들어간다.
   ========================================================================== */
(function (global) {
  'use strict';
  var ATC = (global.ATC = global.ATC || {});

  function readAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result || '')); };
      fr.onerror = function () { reject(new Error('사진을 읽지 못했습니다.')); };
      fr.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('사진을 열지 못했습니다. JPG·PNG 형식으로 다시 저장해 올려 주세요.')); };
      img.src = src;
    });
  }

  function toBlob(canvas, mime, quality) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (b) {
          if (!b) { reject(new Error('사진을 변환하지 못했습니다.')); return; }
          resolve(b);
        }, mime, quality);
      } else {
        try {
          var data = canvas.toDataURL(mime, quality).split(',')[1];
          var bin = atob(data);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(new Blob([arr], { type: mime }));
        } catch (e) { reject(e); }
      }
    });
  }

  function canvasOf(img, w, h) {
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  }

  async function fromBlob(blob, name) {
    var url = await readAsDataUrl(blob);
    var img = await loadImage(url);
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('사진 크기를 읽지 못했습니다.');

    var maxSide = 1600;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var outW = Math.max(1, Math.round(w * scale));
    var outH = Math.max(1, Math.round(h * scale));

    var rawExt = String(name || '').split('.').pop().toLowerCase();
    var keepPng = rawExt === 'png' || /png/i.test(blob.type || '');
    var mime = keepPng ? 'image/png' : 'image/jpeg';
    var canvas = canvasOf(img, outW, outH);
    var outBlob = await toBlob(canvas, mime, keepPng ? undefined : 0.86);
    /* PNG 가 너무 크면 JPEG 로 (문서 용량 보호) */
    if (keepPng && outBlob.size > 1400 * 1024) {
      mime = 'image/jpeg';
      outBlob = await toBlob(canvas, mime, 0.86);
    }
    var buf = await outBlob.arrayBuffer();
    var bytes = new Uint8Array(buf);

    var tScale = Math.min(1, 360 / Math.max(w, h));
    var thumbCanvas = canvasOf(img, Math.round(w * tScale), Math.round(h * tScale));
    var thumb = thumbCanvas.toDataURL('image/jpeg', 0.7);

    return {
      id: 'img-' + Math.random().toString(36).slice(2, 8),
      name: name || '사진',
      mime: mime,
      ext: mime === 'image/png' ? 'png' : 'jpg',
      width: outW,
      height: outH,
      srcWidth: w,
      srcHeight: h,
      bytes: bytes,
      sizeKb: Math.round(bytes.length / 1024),
      dataUrl: mime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86),
      thumb: thumb,
      caption: ''
    };
  }

  async function fromFile(file) {
    if (!file) throw new Error('사진 파일이 없습니다.');
    var name = file.name || '사진';
    var ext = (name.split('.').pop() || '').toLowerCase();
    if (/heic|heif/.test(ext) || /heic|heif/i.test(file.type || '')) {
      throw new Error('아이폰 HEIC 사진은 브라우저가 열지 못합니다. 사진 앱에서 JPG로 저장(공유 → 이미지 저장)한 뒤 올려 주세요.');
    }
    return fromBlob(file, name);
  }

  /** 문서에 넣을 비율 유지 크기 계산 */
  function fit(images, maxW, maxH, gap) {
    var out = [];
    var g = gap || 0;
    images.forEach(function (img, i) {
      var ratio = img.width / img.height || 1;
      var w = maxW, h = w / ratio;
      if (h > maxH) { h = maxH; w = h * ratio; }
      out.push({ img: img, w: Math.round(w), h: Math.round(h), x: 0, y: 0, gap: g });
    });
    return out;
  }

  ATC.image = {
    fromFile: fromFile,
    fromBlob: fromBlob,
    fit: fit
  };
})(window);
