/* ==========================================================================
   SNAPDECK STUDIO · app.js
   3단 흐름 UI — ① 프롬프트/자료 → ② 4개 에이전트 실시간 실행 + 그리드 +
   요청 완수 점검 → ③ 슬라이드 확대 편집(인라인·자연어 부분 수정·재생성) +
   네이티브 .pptx 다운로드.
   · 모든 사용자 입력은 textContent 로만 화면에 쓴다(XSS 방지).
   · API 키는 메모리(입력칸)에만 있고 어디에도 저장·기록하지 않는다.
   ========================================================================== */
(function () {
  'use strict';
  var SDS = window.SDS, ATC = window.ATC, SD = SDS.snapdeck, AG = SDS.agents;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text !== undefined && text !== null) d.textContent = String(text);
    return d;
  }
  function safeName(s) {
    return String(s || 'snapdeck').replace(/[\\/:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, '_').slice(0, 48) || 'snapdeck';
  }

  var state = {
    themeId: 'burgundy',
    themeIsManual: false,
    formatId: 'auto',
    files: [],
    attachments: null,
    reading: false,
    busy: false,
    run: null,
    editing: -1,
    events: [],
    lastPptx: null,
    packGroup: 'all',
    packSearch: '',
    undo: [], redo: [],
    readToken: 0
  };

  /* ------------------------------------------------------------ 테마 UI */
  function updateThemeRow() {
    var builtin = null;
    if (state.themeId.indexOf('pack:') !== 0) builtin = state.themeId;
    Array.prototype.forEach.call($('themeRow').children, function (btn) {
      var on = btn.getAttribute('data-theme') === builtin;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    var th = SD.themeFor(state.themeId);
    var note = $('themeNote');
    if (th.source === 'pack') note.textContent = 'Design-Diversity 팩 · ' + th.name;
    else note.textContent = th.name + (state.themeIsManual ? ' · 직접 선택' : ' · 스냅덱 기본 테마');
  }

  function renderThemeRow() {
    var row = $('themeRow');
    row.textContent = '';
    SD.themes().forEach(function (th) {
      var b = el('button', 'theme-chip');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('data-theme', th.id);
      b.title = th.tagline;
      var sw = el('span', 'swatch');
      ['accent', 'bg', 'surface', 'ink'].forEach(function (k) {
        var dot = el('i');
        dot.style.background = '#' + th[k];
        sw.appendChild(dot);
      });
      b.appendChild(sw);
      b.appendChild(el('span', 'theme-name', th.name));
      b.addEventListener('click', function () { selectTheme(th.id, true); });
      row.appendChild(b);
    });
    updateThemeRow();
  }

  function selectTheme(id, manual) {
    if (manual) { state.themeIsManual = true; }
    state.themeId = id;
    updateThemeRow();
    if (state.run && state.run.deck) {
      if (state.run.deck.themeId !== id) pushHistory();
      state.run.deck.themeId = id;
      refreshAfterEdit();
      toast('테마 적용 — ' + SD.themeFor(id).name + ' (내용 유지, 디자인만 다시 적용)');
    }
  }

  /* ---------------------------------------------------------- 테마 모달 */
  function renderThemeModal() {
    var snap = $('tmSnap');
    snap.textContent = '';
    SD.themes().forEach(function (th) {
      var b = el('button', 'tm-card');
      b.type = 'button';
      b.setAttribute('data-theme', th.id);
      var sw = el('span', 'tm-swatch');
      sw.style.background = 'linear-gradient(135deg, #' + th.accent + ' 0 46%, #' + th.bg + ' 46% 74%, #' + th.surface + ' 74%)';
      b.appendChild(sw);
      b.appendChild(el('strong', '', th.name));
      b.appendChild(el('em', '', th.tagline));
      if (state.themeId === th.id) b.classList.add('is-on');
      b.addEventListener('click', function () { selectTheme(th.id, true); closeThemeModal(); });
      snap.appendChild(b);
    });

    var groups = SD.packList();
    var gWrap = $('packGroups');
    gWrap.textContent = '';
    var all = [{ id: 'all', label: '전체 60' }].concat(groups.groups || []);
    all.forEach(function (g) {
      var b = el('button', 'group-chip' + (state.packGroup === g.id ? ' is-on' : ''), g.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { state.packGroup = g.id; renderPackList(); });
      gWrap.appendChild(b);
    });
    renderPackList();
  }

  function renderPackList() {
    var wrap = $('tmPacks');
    wrap.textContent = '';
    Array.prototype.forEach.call($('packGroups').children, function (b, i) {
      var id = i === 0 ? 'all' : (SD.packList().groups[i - 1] || {}).id;
      b.classList.toggle('is-on', id === state.packGroup);
    });
    var q = state.packSearch.trim().toLowerCase();
    var list = SD.packList().packs.filter(function (p) {
      if (state.packGroup !== 'all' && p.group !== state.packGroup) return false;
      if (!q) return true;
      var hay = [p.name, p.summary, p.id, p.family, p.group].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    list.forEach(function (p) {
      var b = el('button', 'pack-card');
      b.type = 'button';
      b.setAttribute('data-pack', p.id);
      b.title = p.summary || p.name;
      var img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      img.src = p.thumb || ('assets/packs/' + p.id + '.webp');
      img.addEventListener('error', function () { img.style.visibility = 'hidden'; });
      b.appendChild(img);
      b.appendChild(el('strong', '', p.name));
      var meta = el('em', '', p.mode === 'dark' ? '다크' : '라이트');
      b.appendChild(meta);
      if (state.themeId === 'pack:' + p.id) b.classList.add('is-on');
      b.addEventListener('click', function () { selectTheme('pack:' + p.id, true); closeThemeModal(); });
      wrap.appendChild(b);
    });
    $('packEmpty').hidden = list.length > 0;
  }

  function openThemeModal() {
    state.packGroup = 'all'; state.packSearch = ''; $('packSearch').value = '';
    renderThemeModal();
    openDialog($('themeModal'), $('themeClose'));
  }
  function closeThemeModal() {
    closeDialog($('themeModal'), $('packBtn'));
    if ($('editor').hidden) document.body.classList.remove('no-scroll');
  }

  /* ------------------------------------------------ 발표 스타일(6대 포맷) */
  function formatList() { return (AG.formats || []); }
  function updateFormatChips() {
    var wrap = $('formatChips');
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.children, function (b) {
      var on = b.getAttribute('data-format') === state.formatId;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  function renderFormatChips() {
    var wrap = $('formatChips');
    if (!wrap) return;
    wrap.textContent = '';
    var auto = el('button', 'format-chip');
    auto.type = 'button';
    auto.setAttribute('role', 'radio');
    auto.setAttribute('data-format', 'auto');
    auto.appendChild(el('small', '', 'AUTO'));
    auto.appendChild(el('strong', '', '자동 감지'));
    auto.appendChild(el('em', '', '프롬프트 키워드로 6가지 스타일 중 선택'));
    auto.addEventListener('click', function () { setFormat('auto', false); toast('자동 감지 — 프롬프트 속 키워드로 스타일을 고릅니다.'); });
    wrap.appendChild(auto);
    formatList().forEach(function (f) {
      var b = el('button', 'format-chip');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('data-format', f.id);
      b.title = f.desc || f.sub || '';
      b.appendChild(el('small', '', f.sub || 'STYLE'));
      b.appendChild(el('strong', '', f.label));
      b.appendChild(el('em', '', f.desc || ''));
      b.addEventListener('click', function () { setFormat(f.id, true); });
      wrap.appendChild(b);
    });
    updateFormatChips();
  }
  function setFormat(id, fillPrompt) {
    state.formatId = id || 'auto';
    updateFormatChips();
    if (id && id !== 'auto' && fillPrompt !== false) {
      var topic = $('formatTopic') ? $('formatTopic').value.trim() : '';
      var text = AG.fillFormatPrompt(id, topic);
      if (text) $('prompt').value = text;
      updatePromptHint(true);
      try {
        $('prompt').focus();
        $('prompt').setSelectionRange($('prompt').value.length, $('prompt').value.length);
      } catch (e) { /* ignore */ }
    }
  }
  function syncFormatFromPrompt() {
    var det = AG.detectFormat ? AG.detectFormat($('prompt').value) : null;
    state.formatId = det ? det.id : 'auto';
    updateFormatChips();
  }

  /* ------------------------------------------------------ 프롬프트 안내 */
  var hintTimer = null;
  function updatePromptHint(skipSync) {
    var t = $('prompt').value.trim();
    if (!skipSync && AG.detectFormat) syncFormatFromPrompt();
    if (!t) {
      $('promptHint').textContent = '주제·장수·비교 대상·필수 포함 항목을 함께 적으면 요청 완수 점검표로 하나씩 대조합니다.';
      return;
    }
    if (AG.hasTopicPlaceholder && AG.hasTopicPlaceholder(t)) {
      $('promptHint').textContent = '안내 — [주제] 또는 [아이디어] 자리에 실제 주제를 넣어 주세요. 예: "인공지능 교육"에 대한 전체 PPT를…';
      return;
    }
    try {
      var sp = AG.parseSpec(t, state.formatId);
      var bits = [sp.slideCount + '장', sp.purpose.label];
      if (sp.format) bits.push('스타일 ' + sp.format.label + ' (' + sp.format.sub + ')');
      if (sp.compare.length >= 2) bits.push(sp.compare.join(' vs '));
      if (sp.outline.length) bits.push('목차 ' + sp.outline.length + '개');
      if (sp.mustInclude.length) bits.push('필수 항목 ' + sp.mustInclude.length + '개');
      if (sp.themeHint) bits.push('테마 ' + sp.themeHint);
      $('promptHint').textContent = '감지됨 — ' + bits.join(' · ');
    } catch (e) {
      $('promptHint').textContent = '요청을 읽는 중…';
    }
  }

  /* ------------------------------------------------------ 파일 읽기 */
  function fileSize(b) {
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
    return Math.round(b / 1024 / 1024 * 10) / 10 + ' MB';
  }
  function renderFileList() {
    var ul = $('fileList');
    ul.textContent = '';
    if (!state.files.length) return;
    if (state.attachments) {
      var info = (state.attachments.tables || []).length + '개 표 · ' + (state.attachments.docs || []).length + '개 문서 · ' + (state.attachments.images || []).length + '장 사진';
      var summary = el('li', 'file-summary');
      summary.textContent = '분석 완료 — ' + info + ((state.attachments.errors || []).length ? ' · 읽지 못한 파일 ' + state.attachments.errors.length + '개' : '');
      ul.appendChild(summary);
    }
    (state.attachments ? state.attachments.files : state.files.map(function (f) { return { name: f.name, size: f.size, ok: true, note: '' }; })).forEach(function (f, fi) {
      var li = el('li', 'file-item' + (f.ok ? '' : ' is-error'));
      li.appendChild(el('span', 'file-kind', (f.kind || 'file').toUpperCase()));
      var main = el('span', 'file-main');
      main.appendChild(el('strong', '', f.name));
      main.appendChild(el('em', '', (f.size ? fileSize(f.size) + ' · ' : '') + (f.ok ? (f.note || '읽는 중…') : (f.error || '읽지 못했습니다'))));
      li.appendChild(main);
      if (state.attachments) {
        var rm = el('button', 'file-remove', '✕');
        rm.type = 'button';
        rm.setAttribute('aria-label', f.name + ' 빼기');
        rm.title = '이 파일 빼기';
        rm.addEventListener('click', function () { removeFile(fi); });
        li.appendChild(rm);
      }
      ul.appendChild(li);
    });
  }

  /* 파일마다 따로 읽어 묶음(parts)으로 들고 있는다.
     → 두 번에 나눠 올려도 먼저 올린 자료가 남고, 하나씩 뺄 수 있다. */
  var MAX_FILES = 8, MAX_MB = 40, fileParts = [], readQueue = Promise.resolve();
  function rebuildAttachments() {
    if (!fileParts.length) { state.attachments = null; state.files = []; return; }
    var out = { tables: [], docs: [], images: [], files: [], errors: [] };
    fileParts.forEach(function (p) {
      ['tables', 'docs', 'images', 'files', 'errors'].forEach(function (k) { out[k] = out[k].concat(p[k] || []); });
    });
    state.attachments = out;
    state.files = out.files;
  }
  function removeFile(i) {
    if (state.reading || state.busy) { toast('작업이 끝난 뒤 뺄 수 있습니다.'); return; }
    fileParts.splice(i, 1);
    rebuildAttachments();
    renderFileList();
  }
  function readFiles(fileList) {
    var list = Array.prototype.slice.call(fileList || []);
    if (!list.length) return readQueue;
    if (state.busy) { toast('PPT를 만드는 중입니다. 끝난 뒤 올려 주세요.'); return readQueue; }
    var token = state.readToken;
    state.reading = true;
    readQueue = readQueue.then(async function () {
      for (var i = 0; i < list.length; i++) {
        if (token !== state.readToken) return;
        var fl = list[i];
        if (fileParts.length >= MAX_FILES) { toast('파일은 ' + MAX_FILES + '개까지 올릴 수 있습니다. ' + (list.length - i) + '개는 넣지 않았습니다.'); break; }
        if (fileParts.some(function (p) { var x = p.files[0]; return x && x.ok && x.name === fl.name && x.size === fl.size; })) { toast('이미 올린 파일입니다 — ' + fl.name); continue; }
        var part;
        if (fl.size > MAX_MB * 1024 * 1024) {
          var msg = '파일이 너무 큽니다 (' + MAX_MB + 'MB까지)';
          part = { tables: [], docs: [], images: [], errors: [{ name: fl.name, message: msg }], files: [{ name: fl.name, size: fl.size, ok: false, kind: 'file', error: msg }] };
        } else {
          try { part = await ATC.ingest.readFiles([fl]); }
          catch (e) { part = { tables: [], docs: [], images: [], errors: [{ name: fl.name, message: String(e.message || e) }], files: [{ name: fl.name, size: fl.size, ok: false, kind: 'file', error: String(e.message || e) }] }; }
        }
        if (token !== state.readToken) return;
        fileParts.push(part);
        rebuildAttachments();
        renderFileList();
      }
    }).then(function () { if (token === state.readToken) state.reading = false; });
    return readQueue;
  }

  /* ------------------------------------------------------ 에이전트 UI */
  function renderAgentsIdle() {
    var wrap = $('agents');
    wrap.textContent = '';
    AG.AGENTS.forEach(function (a) {
      var card = el('article', 'agent-card');
      card.setAttribute('data-agent', a.id);
      card.setAttribute('data-state', 'idle');
      var top = el('div', 'agent-top');
      top.appendChild(el('span', 'agent-no', a.no));
      top.appendChild(el('span', 'agent-pill', '대기'));
      card.appendChild(top);
      var nm = el('div', 'agent-name');
      nm.appendChild(el('strong', '', a.name));
      nm.appendChild(el('em', '', a.en));
      card.appendChild(nm);
      card.appendChild(el('p', 'agent-desc', a.desc));
      card.appendChild(el('p', 'agent-summary', ''));
      var log = el('ol', 'agent-log');
      card.appendChild(log);
      wrap.appendChild(card);
    });
    $('pipelineFill').style.width = '0%';
  }

  function agentCard(id) {
    return $('agents').querySelector('.agent-card[data-agent="' + id + '"]');
  }
  function setPipeline(pct) { $('pipelineFill').style.width = Math.max(0, Math.min(100, pct)) + '%'; }

  function handleEvent(evt) {
    state.events.push(evt);
    if (evt.type === 'agent-start') {
      var idx = AG.AGENTS.findIndex(function (a) { return a.id === evt.agent; });
      var card = agentCard(evt.agent);
      if (card) {
        card.setAttribute('data-state', 'working');
        card.querySelector('.agent-pill').textContent = '실행 중…';
        card.querySelector('.agent-log').textContent = '';
        card.querySelector('.agent-summary').textContent = '';
      }
      setPipeline(Math.max(4, idx * 25 + 6));
      updateStepPill(2);
    } else if (evt.type === 'agent-log') {
      var c2 = agentCard(evt.agent);
      if (!c2) return;
      var ol = c2.querySelector('.agent-log');
      var li = el('li', 'log-line' + (evt.tone ? ' tone-' + evt.tone : ''), evt.text);
      ol.appendChild(li);
      while (ol.children.length > 90) ol.removeChild(ol.firstChild);
      ol.scrollTop = ol.scrollHeight;
    } else if (evt.type === 'agent-done') {
      var idx2 = AG.AGENTS.findIndex(function (a) { return a.id === evt.agent; });
      var c3 = agentCard(evt.agent);
      if (c3) {
        c3.setAttribute('data-state', 'done');
        c3.querySelector('.agent-pill').textContent = '완료 · ' + (evt.ms >= 1000 ? (evt.ms / 1000).toFixed(1) + 's' : evt.ms + 'ms');
        c3.querySelector('.agent-summary').textContent = evt.summary || '';
      }
      setPipeline((idx2 + 1) * 25);
    }
  }

  function updateStepPill(active) {
    Array.prototype.forEach.call(document.querySelectorAll('.step-pill'), function (p) {
      var n = Number(p.getAttribute('data-step'));
      p.classList.toggle('is-active', n === active);
      p.classList.toggle('is-done', n < active);
    });
  }

  /* ------------------------------------------------------ 실행 */
  async function runPipeline() {
    if (state.busy) return null;
    var prompt = $('prompt').value.trim();
    if (!prompt) { toast('만들 PPT 요청을 먼저 적어 주세요.'); $('prompt').focus(); return null; }
    if (AG.hasTopicPlaceholder && AG.hasTopicPlaceholder(prompt)) {
      updatePromptHint();
      toast('[주제] 또는 [아이디어] 자리에 실제 주제를 넣어 주세요. 예: "인공지능 교육"');
      $('prompt').focus();
      return null;
    }
    if (state.reading) { toast('올린 파일을 읽는 중입니다. 잠시만 기다려 주세요.'); return null; }

    var prev = state.run;
    closeEditor();
    state.busy = true; state.run = null; state.events = []; state.editing = -1;
    hideRestore();
    var btn = $('runBtn');
    btn.disabled = true; btn.classList.add('is-busy');
    btn.querySelector('.btn-label').textContent = '4개 에이전트 실행 중…';
    $('runNote').textContent = '자료조사가 공개 API를 병렬로 조회합니다. 보통 10~30초면 끝납니다.';

    $('step2').hidden = false;
    $('step1').classList.add('is-compact');
    $('resetBtn').hidden = false;
    $('downloadBtn').disabled = true;
    $('deckTitle').textContent = '4개 에이전트가 차례로 만듭니다';
    $('deckSub').textContent = '요청을 읽고 자료를 찾는 중…';
    $('deckMeta').hidden = true;
    $('grid').textContent = '';
    $('emptyGrid').hidden = false;
    $('emptyGrid').querySelector('p').textContent = '에이전트가 슬라이드를 만들면 여기에 카드 그리드로 표시됩니다.';
    $('slideCount').textContent = '0장';
    $('checklist').textContent = '';
    $('sources').textContent = '';
    $('checkSummary').textContent = '실행 중'; $('checkSummary').className = 'pill muted';
    $('sourceCount').textContent = '0';
    renderAgentsIdle();
    setPipeline(2);
    updateStepPill(2);
    try { $('step2').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }

    try {
      var res = await AG.run(prompt, state.attachments, {
        useWeb: $('webSearch').checked,
        format: state.formatId || 'auto',
        apiKey: $('apiKey').value.trim(),
        themeId: state.themeIsManual ? state.themeId : 'auto',
        author: $('author').value.trim(),
        branding: $('branding').checked,
        onEvent: handleEvent
      });
      /* 다시 만들어도 앞서 고친 PPT는 '실행 취소'로 되찾을 수 있다 */
      if (prev) { state.undo.push(snapshotOf(prev)); state.redo = []; }
      state.run = res;
      state.themeId = res.deck.themeId;
      updateThemeRow();
      afterRun(res);
    } catch (e) {
      $('deckSub').textContent = '실행 중 오류가 발생했습니다: ' + (e && e.message ? e.message : e);
      toast('실행 오류: ' + (e && e.message ? e.message : e));
      setPipeline(0);
      if (prev) { state.run = prev; state.themeId = prev.deck.themeId; updateThemeRow(); showRun(); toast('새로 만들지 못해 이전 PPT를 그대로 두었습니다.'); }
    }
    state.busy = false;
    btn.disabled = false; btn.classList.remove('is-busy');
    btn.querySelector('.btn-label').textContent = '4개 에이전트로 PPT 만들기';
    $('runNote').textContent = '보통 10~30초 걸립니다. 실행이 끝나면 슬라이드를 클릭해 바로 편집할 수 있습니다.';
    return state.run;
  }

  function showRun() {
    var res = state.run, deck = res.deck;
    $('step2').hidden = false; $('resetBtn').hidden = false;
    $('deckTitle').textContent = deck.title;
    $('deckSub').textContent = res.spec.purpose.label + ' · 청중 ' + res.spec.audience.label + ' · ' + res.spec.tone;
    updateDeckMeta();
    renderGrid();
    renderChecklist();
    renderSources();
    $('downloadBtn').disabled = false;
    $('emptyGrid').hidden = true;
    updateStepPill(2);
    setTimeout(fitFrames, 30);
    updateHistoryButtons();
    saveDraft();
  }
  function afterRun(res) {
    var deck = res.deck, qa = res.qa;
    showRun();
    toast('완성! 슬라이드 ' + deck.slides.length + '장 · 요청 완수 ' + qa.summary.pass + '/' + qa.summary.total + ' 통과');
  }

  function updateDeckMeta() {
    if (!state.run) return;
    var deck = state.run.deck, qa = state.run.qa, th = SD.themeFor(deck.themeId);
    var meta = $('deckMeta');
    meta.hidden = false;
    meta.textContent = th.name + ' · ' + deck.slides.length + '장 · 점검 ' + qa.summary.pass + '/' + qa.summary.total + (qa.summary.missing ? ' (누락 ' + qa.summary.missing + ')' : '');
  }

  /* ------------------------------------------- 실행 취소 · 다시 실행 */
  var MAX_HISTORY = 40;
  function cloneSlides(slides) {
    /* 사진 데이터는 크므로 복사하지 않고 같은 것을 가리킨다 */
    return slides.map(function (sl) {
      var img = sl.image, c = JSON.parse(JSON.stringify(Object.assign({}, sl, { image: undefined })));
      if (img) c.image = img;
      return c;
    });
  }
  function snapshotOf(run) {
    return { run: run, slides: cloneSlides(run.deck.slides), themeId: run.deck.themeId, title: run.deck.title, countEdited: !!run.deck.countEdited };
  }
  function pushHistory() {
    if (!state.run) return;
    state.undo.push(snapshotOf(state.run));
    if (state.undo.length > MAX_HISTORY) state.undo.shift();
    state.redo = [];
    updateHistoryButtons();
  }
  function applySnapshot(s) {
    state.run = s.run;
    var d = state.run.deck;
    d.slides = cloneSlides(s.slides); d.themeId = s.themeId; d.title = s.title; d.countEdited = s.countEdited;
    state.themeId = s.themeId;
    updateThemeRow();
    if (state.editing >= d.slides.length) state.editing = d.slides.length - 1;
    $('deckTitle').textContent = d.title;
    refreshAfterEdit();
  }
  function undo() {
    if (!state.run || state.busy || !state.undo.length) return false;
    state.redo.push(snapshotOf(state.run));
    applySnapshot(state.undo.pop());
    updateHistoryButtons();
    toast('실행 취소했습니다');
    return true;
  }
  function redo() {
    if (!state.run || state.busy || !state.redo.length) return false;
    state.undo.push(snapshotOf(state.run));
    applySnapshot(state.redo.pop());
    updateHistoryButtons();
    toast('다시 실행했습니다');
    return true;
  }
  function updateHistoryButtons() {
    ['undoBtn', 'edUndo'].forEach(function (id) { $(id).disabled = !state.undo.length; });
    ['redoBtn', 'edRedo'].forEach(function (id) { $(id).disabled = !state.redo.length; });
  }

  /* ------------------------------------------- 슬라이드 추가·복제·이동·삭제 */
  var MAX_DECK = 40;
  function slideOp(op, kind) {
    if (!state.run || state.busy || state.editing < 0) return false;
    var sl = state.run.deck.slides, i = state.editing, n = sl.length, cur = sl[i];
    var isCover = cur.type === 'cover', isEnd = cur.type === 'closing';
    var to = i;
    if (op === 'add' || op === 'dup') {
      if (n >= MAX_DECK) { toast('슬라이드는 ' + MAX_DECK + '장까지 만들 수 있습니다.'); return false; }
      if (op === 'dup' && (isCover || isEnd)) { toast('표지와 마무리는 복제하지 않습니다.'); return false; }
      pushHistory();
      var item = op === 'dup' ? cloneSlides([cur])[0] : AG.blankSlide(kind);
      item.edited = true;
      to = isEnd ? i : i + 1;
      sl.splice(to, 0, item);
    } else if (op === 'del') {
      if (n <= 1) { toast('마지막 한 장은 지울 수 없습니다.'); return false; }
      pushHistory();
      sl.splice(i, 1);
      to = Math.min(i, sl.length - 1);
    } else {
      to = op === 'up' ? i - 1 : i + 1;
      if (to < 0 || to >= n) return false;
      if (isCover || isEnd || sl[to].type === 'cover' || sl[to].type === 'closing') { toast('표지는 맨 앞, 마무리는 맨 뒤에 둡니다.'); return false; }
      pushHistory();
      sl.splice(i, 1); sl.splice(to, 0, cur);
    }
    if (op !== 'up' && op !== 'down') state.run.deck.countEdited = true;
    state.editing = to;
    refreshAfterEdit();
    toast({ add: '새 슬라이드를 넣었습니다', dup: '슬라이드를 복제했습니다', del: '슬라이드를 지웠습니다 — 실행 취소로 되돌릴 수 있습니다', up: '앞으로 옮겼습니다', down: '뒤로 옮겼습니다' }[op]);
    return true;
  }

  /* ------------------------------------------- 자동 저장 (이 브라우저 안에만) */
  var DB = 'snapdeck-studio', STORE = 'draft', saveTimer = null;
  function withStore(mode, fn) {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no indexedDB')); return; }
      var rq = window.indexedDB.open(DB, 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE); };
      rq.onerror = function () { reject(rq.error); };
      rq.onsuccess = function () {
        var db = rq.result, tx = db.transaction(STORE, mode), r = fn(tx.objectStore(STORE));
        tx.oncomplete = function () { db.close(); resolve(r && r.result); };
        tx.onerror = tx.onabort = function () { db.close(); reject(tx.error); };
      };
    });
  }
  function setSaveNote(t) { $('saveNote').textContent = t; }
  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!state.run || state.busy) return;
      var r = state.run;
      var json;
      try {
        json = JSON.stringify({ v: 1, at: Date.now(), prompt: $('prompt').value, author: $('author').value, branding: $('branding').checked, themeIsManual: state.themeIsManual,
          run: { spec: r.spec, research: r.research, deck: Object.assign({}, r.deck, { spec: undefined }), qa: r.qa } });
      } catch (e) { setSaveNote('자동 저장을 하지 못했습니다'); return; }
      withStore('readwrite', function (s) { return s.put(json, 'last'); })
        .then(function () { setSaveNote('이 브라우저에 자동 저장됨'); })
        .catch(function () { setSaveNote('이 브라우저에서는 자동 저장이 되지 않습니다'); });
    }, 400);
  }
  function clearDraft() {
    clearTimeout(saveTimer);
    setSaveNote('');
    return withStore('readwrite', function (s) { return s.delete('last'); }).catch(function () { /* 저장소가 없으면 지울 것도 없다 */ });
  }
  var pendingDraft = null;
  function hideRestore() { $('restoreBar').hidden = true; pendingDraft = null; }
  function offerRestore() {
    return withStore('readonly', function (s) { return s.get('last'); }).then(function (json) {
      if (!json || state.run || state.busy) return;
      var d = JSON.parse(json);
      if (d.v !== 1 || !d.run || !d.run.deck || !(d.run.deck.slides || []).length) return;
      pendingDraft = d;
      $('restoreText').textContent = '지난번에 만든 PPT가 있습니다 — ' + (d.run.deck.title || '') + ' · ' + d.run.deck.slides.length + '장 · ' + new Date(d.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      $('restoreBar').hidden = false;
    }).catch(function () { /* 자동 저장을 못 쓰는 브라우저 */ });
  }
  function restoreDraft() {
    var d = pendingDraft;
    if (!d) return false;
    hideRestore();
    state.run = d.run;
    state.run.deck.spec = d.run.spec;
    state.run.design = computeDesign();
    state.themeId = d.run.deck.themeId; state.themeIsManual = !!d.themeIsManual;
    state.undo = []; state.redo = [];
    $('prompt').value = d.prompt || ''; $('author').value = d.author || ''; $('branding').checked = d.branding !== false;
    updateThemeRow(); updatePromptHint();
    $('step1').classList.add('is-compact');
    showRun();
    toast('지난번 PPT를 불러왔습니다');
    return true;
  }

  var LAYOUT_NAMES = {
    'cards-1col': 'Card', 'photo': 'Photo',
    'cover': 'Cover', 'kpi-summary': 'KPI Summary', 'cards-2col': '2-Col Card Grid', 'cards-3col': '3-Col Card Grid',
    'cards-2x2': '2×2 Card Grid', 'chart-insight': 'Chart + Insight', 'comparison-table': 'Comparison Table',
    'timeline-roadmap': 'Timeline / Roadmap', 'closing-action': 'Closing Action'
  };
  function layoutOfSlide(slide, deck, i) {
    var lay = SD.layoutSlide(slide, deck, i, SD.themeFor(deck.themeId));
    return lay.layout;
  }

  function renderGrid() {
    var grid = $('grid');
    grid.textContent = '';
    if (!state.run) return;
    var deck = state.run.deck, theme = SD.themeFor(deck.themeId);
    $('slideCount').textContent = deck.slides.length + '장';
    deck.slides.forEach(function (slide, i) {
      var lay = layoutOfSlide(slide, deck, i);
      var card = el('article', 'slide-card');
      card.setAttribute('data-slide', String(i));
      card.setAttribute('data-layout', lay);
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', (i + 1) + '번 슬라이드 — ' + (slide.title || '') + ' · 편집하려면 누르세요');
      var frame = el('div', 'slide-frame');
      frame.appendChild(SD.renderSlide(slide, deck, i, theme, {}));
      card.appendChild(frame);
      var foot = el('div', 'slide-card-foot');
      foot.appendChild(el('span', 'sc-no', SD.util.pad2(i + 1)));
      foot.appendChild(el('span', 'sc-title', slide.title || slide.eyebrow || ''));
      foot.appendChild(el('span', 'sc-layout', LAYOUT_NAMES[lay] || lay));
      card.appendChild(foot);
      if (slide.notes) {
        var nb = el('div', 'slide-card-notes');
        nb.appendChild(el('span', 'scn-label', '발표자 노트 · 발표 지침'));
        nb.appendChild(el('span', 'scn-text', slide.notes));
        if (slide.coaching) nb.appendChild(el('span', 'scn-coach', '지침: ' + slide.coaching));
        card.appendChild(nb);
      }
      if (slide.edited || (slide.revisions && slide.revisions.length)) {
        var flag = el('span', 'sc-edited', '수정됨');
        card.appendChild(flag);
      }
      card.addEventListener('click', function () { openEditor(i); });
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openEditor(i); }
      });
      grid.appendChild(card);
    });
    setTimeout(fitFrames, 20);
  }

  function renderChecklist() {
    var ul = $('checklist');
    ul.textContent = '';
    if (!state.run || !state.run.qa) return;
    var qa = state.run.qa;
    var icons = { pass: '✓', note: '△', missing: '✗' };
    qa.items.forEach(function (it) {
      var li = el('li', 'check-item is-' + it.status);
      li.appendChild(el('span', 'ci-icon', icons[it.status] || '·'));
      var box = el('div', 'ci-box');
      box.appendChild(el('p', 'ci-label', it.label));
      if (it.evidence) box.appendChild(el('p', 'ci-ev', it.evidence));
      li.appendChild(box);
      ul.appendChild(li);
    });
    var pill = $('checkSummary');
    pill.textContent = '통과 ' + qa.summary.pass + '/' + qa.summary.total + (qa.summary.note ? ' · 확인 ' + qa.summary.note : '') + (qa.summary.missing ? ' · 누락 ' + qa.summary.missing : '');
    pill.className = 'pill ' + (qa.summary.missing ? 'warn' : (qa.summary.note ? 'ok-soft' : 'ok'));
  }

  function renderSources() {
    var ul = $('sources');
    ul.textContent = '';
    if (!state.run) return;
    var srcs = (state.run.research.sources || []);
    $('sourceCount').textContent = String(srcs.length);
    if (!srcs.length) {
      ul.appendChild(el('li', 'src-empty', '공개 출처 없음 — 첨부 자료 또는 요청 프레임만 사용했습니다.'));
      return;
    }
    srcs.slice(0, 16).forEach(function (x) {
      var li = el('li', 'src-item');
      li.appendChild(el('span', 'src-prov', x.provider || '자료'));
      if (/^https?:\/\//.test(x.url || '')) {
        var a = document.createElement('a');
        a.href = x.url;
        a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = x.title || x.url;
        li.appendChild(a);
      } else {
        li.appendChild(el('span', 'src-file', x.title || '첨부 파일'));
      }
      ul.appendChild(li);
    });
  }

  /* ------------------------------------------------------ 스케일 맞춤 */
  function fitOneFrame(frame) {
    var canvas = frame.querySelector('.sd-slide');
    if (!canvas) return;
    var w = frame.clientWidth;
    if (!w) return;
    var scale = w / (SD.SLIDE_W * SD.PX);
    canvas.style.transform = 'scale(' + scale + ')';
  }
  function fitFrames() {
    var frames = document.querySelectorAll('.slide-frame');
    Array.prototype.forEach.call(frames, fitOneFrame);
  }

  /* ------------------------------------------------------ 편집기 */
  function computeDesign() {
    var deck = state.run.deck;
    var theme = SD.themeFor(deck.themeId);
    var layouts = SD.layoutDeck(deck, theme);
    var geo = SD.checkGeometry(layouts);
    var layoutCount = {};
    layouts.forEach(function (l) { layoutCount[l.layout] = (layoutCount[l.layout] || 0) + 1; });
    return { theme: theme, layouts: layouts, geo: geo, layoutCount: layoutCount };
  }

  function refreshAfterEdit() {
    if (!state.run || !state.run.deck) return;
    var res = state.run;
    var design = computeDesign();
    res.design = design;
    var qa = AG.verify(res.spec, res.deck, res.research, design, function () {});
    res.qa = qa;
    renderGrid();
    renderChecklist();
    renderSources();
    updateDeckMeta();
    updateHistoryButtons();
    saveDraft();
    if (state.editing >= 0 && !$('editor').hidden) renderEditor();
  }

  function onInlineEdit(slideIndex, path, text) {
    if (!state.run) return;
    var empty = String(text).trim() === '';
    if (empty) toast('빈칸으로는 저장하지 않습니다. 원래 글로 되돌렸습니다.');
    else {
      pushHistory();
      AG.setPath(state.run.deck, slideIndex, path, text);
      toast('반영됨 — 슬라이드 ' + (slideIndex + 1));
    }
    /* 다음 칸을 바로 누른 경우: 다시 그린 뒤에도 그 칸에 커서를 둔다 */
    setTimeout(function () {
      var a = document.activeElement;
      var next = a && a.getAttribute && $('edFrame').contains(a) ? a.getAttribute('data-edit') : '';
      refreshAfterEdit();
      if (!next || state.editing !== slideIndex) return;
      Array.prototype.some.call($('edFrame').querySelectorAll('[data-edit]'), function (n) {
        if (n.getAttribute('data-edit') !== next) return false;
        n.focus();
        var sel = window.getSelection(), rg = document.createRange();
        rg.selectNodeContents(n); rg.collapse(false);
        sel.removeAllRanges(); sel.addRange(rg);
        return true;
      });
    }, 0);
  }

  /* 창이 열려 있는 동안 Tab 이 창 밖으로 나가지 않게, 닫으면 원래 자리로 */
  var returnFocus = [];
  function openDialog(box, first) {
    returnFocus.push(document.activeElement);
    box.hidden = false;
    document.body.classList.add('no-scroll');
    if (first) first.focus({ preventScroll: true });
  }
  function closeDialog(box, fallback) {
    if (box.hidden) return;
    box.hidden = true;
    var back = returnFocus.pop();
    if (!back || !document.contains(back) || back === document.body) back = fallback;
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  function trapTab(ev) {
    var box = !$('themeModal').hidden ? $('themeModal') : (!$('editor').hidden ? $('editor') : null);
    if (!box) return;
    var list = Array.prototype.filter.call(box.querySelectorAll('button, input, a[href], [tabindex="0"]'), function (n) { return !n.disabled && n.offsetParent !== null; });
    if (!list.length) return;
    var a = document.activeElement, first = list[0], last = list[list.length - 1];
    if (!box.contains(a)) { ev.preventDefault(); first.focus(); }
    else if (ev.shiftKey && a === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && a === last) { ev.preventDefault(); first.focus(); }
  }

  function openEditor(i) {
    if (!state.run) return;
    state.editing = Math.max(0, Math.min(state.run.deck.slides.length - 1, i));
    if ($('editor').hidden) openDialog($('editor'), $('edClose'));
    $('reviseInput').value = '';
    $('reviseLog').textContent = '';
    updateStepPill(3);
    renderEditor();
  }
  function closeEditor() {
    var last = state.editing;
    var focused = document.activeElement;
    /* 쓰던 칸이 있으면 먼저 저장한다 */
    if (focused && $('edFrame').contains(focused)) focused.blur();
    state.editing = -1;
    closeDialog($('editor'), $('grid').querySelector('.slide-card[data-slide="' + last + '"]'));
    if ($('themeModal').hidden) document.body.classList.remove('no-scroll');
    if (state.run) { fitFrames(); updateStepPill(2); }
  }

  function renderEditor() {
    if (!state.run || state.editing < 0) return;
    var deck = state.run.deck, i = state.editing, slide = deck.slides[i], theme = SD.themeFor(deck.themeId);
    var lay = layoutOfSlide(slide, deck, i);
    $('edTitle').textContent = (i + 1) + '번 슬라이드 — ' + (slide.title || slide.eyebrow || '');
    $('edCount').textContent = (i + 1) + ' / ' + deck.slides.length;
    $('edLayout').textContent = (LAYOUT_NAMES[lay] || lay) + ' · ' + theme.name + ' · 텍스트·표·KPI 인라인 편집 가능';
    var frame = $('edFrame');
    frame.textContent = '';
    frame.appendChild(SD.renderSlide(slide, deck, i, theme, { onEdit: onInlineEdit }));
    if ($('edNotesInput')) {
      $('edNotesInput').textContent = slide.notes || '';
      $('edCoachingInput').textContent = slide.coaching || '';
    }
    $('edPrev').disabled = i === 0;
    $('edNext').disabled = i === deck.slides.length - 1;
    var fixed = slide.type === 'cover' || slide.type === 'closing';
    $('slDup').disabled = fixed;
    $('slUp').disabled = fixed || i === 0 || deck.slides[i - 1].type === 'cover';
    $('slDown').disabled = fixed || i >= deck.slides.length - 1 || deck.slides[i + 1].type === 'closing';
    $('slDel').disabled = deck.slides.length <= 1;
    renderReviseLog(slide);
    setTimeout(function () { fitOneFrame(frame); }, 10);
  }

  function renderReviseLog(slide) {
    var box = $('reviseLog');
    box.textContent = '';
    var revs = (slide.revisions || []).slice(-4).reverse();
    revs.forEach(function (r) {
      var d = el('div', 'rev-item');
      d.appendChild(el('span', 'rev-time', r.at || ''));
      var body = el('div', 'rev-body');
      body.appendChild(el('p', 'rev-req', '“' + (r.request || '') + '”'));
      (r.applied || []).forEach(function (a) { body.appendChild(el('p', 'rev-ok', '✓ ' + a)); });
      (r.notes || []).forEach(function (n) { body.appendChild(el('p', 'rev-note', '· ' + n)); });
      d.appendChild(body);
      box.appendChild(d);
    });
  }

  function commitNoteEdit(field) {
    if (!state.run || state.editing < 0) return;
    var key = field.getAttribute('data-edit');
    if (key !== 'notes' && key !== 'coaching') return;
    var sl = state.run.deck.slides[state.editing];
    if (!sl) return;
    var text = String(field.innerText || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) {
      toast('빈칸으로는 저장하지 않습니다. 원래 글로 되돌렸습니다.');
      field.textContent = sl[key] || '';
      return;
    }
    if ((sl[key] || '') === text) return;
    pushHistory();
    AG.setPath(state.run.deck, state.editing, key, text);
    refreshAfterEdit();
    toast((key === 'notes' ? '발표자 노트' : '발표 지침') + ' 반영 — 슬라이드 ' + (state.editing + 1));
  }

  function reviseCurrent(text) {
    if (!state.run || state.editing < 0) return null;
    var req = String(text || '').trim();
    if (!req) { toast('수정 요청을 입력해 주세요.'); return null; }
    pushHistory();
    var res = AG.reviseSlide(state.run.deck, state.editing, req, state.run.research, state.run.spec);
    if (!(res.applied || []).length) state.undo.pop();
    refreshAfterEdit();
    if ((res.applied || []).length) $('reviseInput').value = '';
    toast(res.applied && res.applied.length ? '수정 적용 — ' + res.applied[0] : (res.note || '변경된 내용이 없습니다.'));
    return res;
  }

  function regenerateCurrent() {
    if (!state.run || state.editing < 0) return null;
    pushHistory();
    var res = AG.regenerateSlide(state.run.deck, state.editing, state.run.research, state.run.spec);
    if (!res.ok) state.undo.pop();
    refreshAfterEdit();
    toast(res.note || '이 슬라이드만 다시 생성했습니다.');
    return res;
  }

  /* ------------------------------------------------------ PPTX 다운로드 */
  function buildPptxBytes() {
    if (!state.run || !state.run.deck) return null;
    return SDS.pptx.build(state.run.deck, state.run.deck.themeId);
  }
  function downloadPptx() {
    var bytes;
    try { bytes = buildPptxBytes(); } catch (e) { toast('파일을 만들지 못했습니다: ' + (e.message || e)); return null; }
    if (!bytes) { toast('먼저 PPT를 만들어 주세요.'); return null; }
    var deck = state.run.deck;
    var d = new Date();
    var stamp = d.getFullYear() + SD.util.pad2(d.getMonth() + 1) + SD.util.pad2(d.getDate());
    var name = safeName(deck.title) + '_' + stamp + '.pptx';
    var blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    state.lastPptx = { name: name, size: bytes.length };
    toast('PPTX 내려받기 — ' + name + ' (' + Math.round(bytes.length / 1024) + ' KB)');
    return state.lastPptx;
  }

  /* ------------------------------------------------------ 공통 */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); t.hidden = true; }, 3200);
  }

  function resetAll() {
    if (state.busy) { toast('에이전트가 실행 중입니다.'); return; }
    if (state.run && !window.confirm('만든 슬라이드를 지우고 새로 시작할까요?')) return;
    state.run = null; state.editing = -1; state.files = []; state.attachments = null; state.themeIsManual = false; state.themeId = 'burgundy';
    state.formatId = 'auto'; if ($('formatTopic')) $('formatTopic').value = ''; updateFormatChips();
    state.events = []; state.lastPptx = null; state.undo = []; state.redo = [];
    state.readToken += 1; state.reading = false; fileParts = []; readQueue = Promise.resolve();
    clearDraft(); hideRestore(); updateHistoryButtons();
    $('prompt').value = ''; $('apiKey').value = '';
    $('fileList').textContent = '';
    $('step2').hidden = true;
    $('step1').classList.remove('is-compact');
    $('resetBtn').hidden = true;
    updateThemeRow();
    updatePromptHint();
    renderAgentsIdle();
    updateStepPill(1);
    try { $('step1').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------ 이벤트 바인딩 */
  function bind() {
    $('prompt').addEventListener('input', function () {
      clearTimeout(hintTimer);
      hintTimer = setTimeout(updatePromptHint, 120);
    });
    $('prompt').addEventListener('keydown', function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); runPipeline(); }
    });
    $('clearPrompt').addEventListener('click', function () { $('prompt').value = ''; updatePromptHint(); $('prompt').focus(); });
    Array.prototype.forEach.call($('examples').children, function (b) {
      b.addEventListener('click', function () {
        $('prompt').value = b.getAttribute('data-fill') || '';
        updatePromptHint();
        $('prompt').focus();
      });
    });
    $('file').addEventListener('change', function (ev) {
      readFiles(ev.target.files);
      ev.target.value = '';
    });
    var drop = $('drop');
    ['dragenter', 'dragover'].forEach(function (t) {
      drop.addEventListener(t, function (ev) { ev.preventDefault(); drop.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (t) {
      drop.addEventListener(t, function (ev) { ev.preventDefault(); drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (ev) {
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length) readFiles(ev.dataTransfer.files);
    });
    $('runBtn').addEventListener('click', function () { runPipeline(); });
    $('resetBtn').addEventListener('click', resetAll);
    $('editPromptBtn').addEventListener('click', function () {
      $('step1').classList.remove('is-compact');
      updateStepPill(1);
      try { $('step1').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
      $('prompt').focus();
    });
    $('downloadBtn').addEventListener('click', function () { downloadPptx(); });
    $('packBtn').addEventListener('click', openThemeModal);
    $('themeBtn2').addEventListener('click', openThemeModal);
    $('edThemeBtn').addEventListener('click', openThemeModal);
    $('themeClose').addEventListener('click', closeThemeModal);
    $('themeBackdrop').addEventListener('click', closeThemeModal);
    $('packSearch').addEventListener('input', function () { state.packSearch = $('packSearch').value; renderPackList(); });
    $('undoBtn').addEventListener('click', undo); $('edUndo').addEventListener('click', undo);
    $('redoBtn').addEventListener('click', redo); $('edRedo').addEventListener('click', redo);
    $('slAdd').addEventListener('click', function () { slideOp('add', $('slKind').value); });
    $('slDup').addEventListener('click', function () { slideOp('dup'); });
    $('slUp').addEventListener('click', function () { slideOp('up'); });
    $('slDown').addEventListener('click', function () { slideOp('down'); });
    $('slDel').addEventListener('click', function () { slideOp('del'); });
    $('restoreYes').addEventListener('click', restoreDraft);
    $('restoreNo').addEventListener('click', function () { hideRestore(); clearDraft(); });
    /* 작성자·도구 이름 표시는 만든 뒤에도 바로 바뀐다 */
    function syncMeta() {
      if (!state.run) return;
      state.run.deck.author = $('author').value.trim();
      state.run.deck.branding = $('branding').checked;
      refreshAfterEdit();
    }
    $('author').addEventListener('change', syncMeta);
    $('branding').addEventListener('change', syncMeta);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Tab') { trapTab(ev); return; }
      var t = ev.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (!typing && state.run && $('themeModal').hidden) {
        var key = String(ev.key).toLowerCase();
        if ((ev.ctrlKey || ev.metaKey) && key === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return; }
        if ((ev.ctrlKey || ev.metaKey) && key === 'y') { ev.preventDefault(); redo(); return; }
        if (!$('editor').hidden && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
          if (ev.key === 'ArrowLeft') { ev.preventDefault(); $('edPrev').click(); return; }
          if (ev.key === 'ArrowRight') { ev.preventDefault(); $('edNext').click(); return; }
        }
      }
      if (ev.key !== 'Escape') return;
      if (!$('themeModal').hidden) { closeThemeModal(); return; }
      if (!$('editor').hidden) closeEditor();
    });
    $('editorBackdrop').addEventListener('click', closeEditor);
    $('edClose').addEventListener('click', closeEditor);
    $('edPrev').addEventListener('click', function () { if (state.editing > 0) { state.editing -= 1; $('reviseLog').textContent = ''; renderEditor(); } });
    $('edNext').addEventListener('click', function () {
      if (state.run && state.editing < state.run.deck.slides.length - 1) { state.editing += 1; $('reviseLog').textContent = ''; renderEditor(); }
    });
    $('reviseBtn').addEventListener('click', function () { reviseCurrent($('reviseInput').value); });
    $('reviseInput').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); reviseCurrent($('reviseInput').value); } });
    Array.prototype.forEach.call($('reviseChips').children, function (b) {
      b.addEventListener('click', function () { $('reviseInput').value = b.getAttribute('data-r') || ''; reviseCurrent($('reviseInput').value); });
    });
    $('regenBtn').addEventListener('click', function () { regenerateCurrent(); });
    ['edNotesInput', 'edCoachingInput'].forEach(function (id) {
      var f = $(id);
      if (!f) return;
      f.addEventListener('focusout', function () { commitNoteEdit(f); });
      f.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          if (state.run && state.editing >= 0) {
            var k = f.getAttribute('data-edit');
            f.textContent = (state.run.deck.slides[state.editing] || {})[k] || '';
          }
          f.blur();
        }
      });
    });
    window.addEventListener('resize', function () { fitFrames(); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { fitFrames(); });
      ro.observe($('grid'));
      ro.observe($('edFrame'));
    }
  }

  function init() {
    renderThemeRow();
    renderFormatChips();
    renderAgentsIdle();
    bind();
    updatePromptHint();
    updateStepPill(1);
    updateHistoryButtons();
    offerRestore();
  }

  /* ------------------------------------------------------ 테스트/자동화 API */
  window.PPTAPI = {
    state: function () {
      return {
        busy: state.busy, themeId: state.themeId, themeIsManual: state.themeIsManual, editing: state.editing,
        formatId: state.formatId,
        hasDeck: !!(state.run && state.run.deck), files: state.files.length, lastPptx: state.lastPptx,
        slides: state.run ? state.run.deck.slides.length : 0
      };
    },
    setPrompt: function (t) { $('prompt').value = t; updatePromptHint(); },
    setFormat: function (id) { setFormat(id, true); return state.formatId; },
    applyFormatExample: function (id, topic) {
      if ($('formatTopic')) $('formatTopic').value = topic || '';
      setFormat(id, true);
      return $('prompt').value;
    },
    getFormat: function () { return state.formatId; },
    formats: function () { return formatList().map(function (f) { return { id: f.id, label: f.label, sub: f.sub, desc: f.desc, sample: f.sample }; }); },
    setTheme: function (id) { state.themeIsManual = true; selectTheme(id, true); },
    runNow: function () { return runPipeline(); },
    getDeck: function () { return state.run && state.run.deck; },
    getSpec: function () { return state.run && state.run.spec; },
    getResearch: function () { return state.run && state.run.research; },
    getQa: function () { return state.run && state.run.qa; },
    getEvents: function () { return state.events; },
    geometry: function () { return state.run ? computeDesign().geo : null; },
    layouts: function () {
      if (!state.run) return [];
      return SD.layoutDeck(state.run.deck, SD.themeFor(state.run.deck.themeId)).map(function (l) { return { layout: l.layout, prims: l.prims.length }; });
    },
    openSlide: function (i) { openEditor(i); },
    closeEditor: function () { closeEditor(); },
    revise: function (text) { return reviseCurrent(text); },
    regenerate: function () { return regenerateCurrent(); },
    undo: undo, redo: redo, slideOp: slideOp, restore: restoreDraft,
    editSlidePath: function (i, path, text) {
      pushHistory();
      AG.setPath(state.run.deck, i, path, text);
      refreshAfterEdit();
      return true;
    },
    buildPptxBase64: function () {
      var bytes = buildPptxBytes();
      return bytes ? ATC.zip.base64(bytes) : null;
    },
    downloadPptx: function () { return downloadPptx(); },
    checklist: function () { return state.run && state.run.qa ? state.run.qa.items : []; },
    slideText: function (i) { return state.run ? SD.slideText(state.run.deck.slides[i]) : ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
