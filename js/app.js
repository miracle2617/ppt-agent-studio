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
    files: [],
    attachments: null,
    reading: false,
    busy: false,
    run: null,
    editing: -1,
    events: [],
    lastPptx: null,
    packGroup: 'all',
    packSearch: ''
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
    $('themeModal').hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeThemeModal() {
    $('themeModal').hidden = true;
    if ($('editor').hidden) document.body.classList.remove('no-scroll');
  }

  /* ------------------------------------------------------ 프롬프트 안내 */
  var hintTimer = null;
  function updatePromptHint() {
    var t = $('prompt').value.trim();
    if (!t) {
      $('promptHint').textContent = '주제·장수·비교 대상·필수 포함 항목을 함께 적으면 요청 완수 점검표로 하나씩 대조합니다.';
      return;
    }
    try {
      var sp = AG.parseSpec(t);
      var bits = [sp.slideCount + '장', sp.purpose.label];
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
    (state.attachments ? state.attachments.files : state.files.map(function (f) { return { name: f.name, size: f.size, ok: true, note: '' }; })).forEach(function (f) {
      var li = el('li', 'file-item' + (f.ok ? '' : ' is-error'));
      li.appendChild(el('span', 'file-kind', (f.kind || 'file').toUpperCase()));
      var main = el('span', 'file-main');
      main.appendChild(el('strong', '', f.name));
      main.appendChild(el('em', '', (f.size ? fileSize(f.size) + ' · ' : '') + (f.ok ? (f.note || '읽는 중…') : (f.error || '읽지 못했습니다'))));
      li.appendChild(main);
      ul.appendChild(li);
    });
  }

  async function readFiles(fileList) {
    var list = Array.prototype.slice.call(fileList || []);
    if (!list.length) return;
    state.files = state.files.concat(list).slice(0, 8);
    state.attachments = null;
    state.reading = true;
    renderFileList();
    try {
      var parsed = await ATC.ingest.readFiles(list);
      state.attachments = parsed;
      if (parsed.files && parsed.files.length) {
        state.files = state.files.slice(0, state.files.length - list.length).concat(parsed.files);
      }
    } catch (e) {
      toast('파일을 읽지 못했습니다: ' + (e.message || e));
    }
    state.reading = false;
    renderFileList();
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
    if (state.reading) { toast('올린 파일을 읽는 중입니다. 잠시만 기다려 주세요.'); return null; }

    state.busy = true; state.run = null; state.events = []; state.editing = -1;
    closeEditor();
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
        apiKey: $('apiKey').value.trim(),
        themeId: state.themeIsManual ? state.themeId : 'auto',
        onEvent: handleEvent
      });
      state.run = res;
      state.themeId = res.deck.themeId;
      updateThemeRow();
      afterRun(res);
    } catch (e) {
      $('deckSub').textContent = '실행 중 오류가 발생했습니다: ' + (e && e.message ? e.message : e);
      toast('실행 오류: ' + (e && e.message ? e.message : e));
      setPipeline(0);
    }
    state.busy = false;
    btn.disabled = false; btn.classList.remove('is-busy');
    btn.querySelector('.btn-label').textContent = '4개 에이전트로 PPT 만들기';
    $('runNote').textContent = '보통 10~30초 걸립니다. 실행이 끝나면 슬라이드를 클릭해 바로 편집할 수 있습니다.';
    return state.run;
  }

  function afterRun(res) {
    var deck = res.deck, qa = res.qa;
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
    toast('완성! 슬라이드 ' + deck.slides.length + '장 · 요청 완수 ' + qa.summary.pass + '/' + qa.summary.total + ' 통과');
  }

  function updateDeckMeta() {
    if (!state.run) return;
    var deck = state.run.deck, qa = state.run.qa, th = SD.themeFor(deck.themeId);
    var meta = $('deckMeta');
    meta.hidden = false;
    meta.textContent = th.name + ' · ' + deck.slides.length + '장 · 점검 ' + qa.summary.pass + '/' + qa.summary.total + (qa.summary.missing ? ' (누락 ' + qa.summary.missing + ')' : '');
  }

  var LAYOUT_NAMES = {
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
    if (state.editing >= 0 && !$('editor').hidden) renderEditor();
  }

  function onInlineEdit(slideIndex, path, text) {
    if (!state.run) return;
    if (String(text).trim() === '') return;
    AG.setPath(state.run.deck, slideIndex, path, text);
    refreshAfterEdit();
    toast('반영됨 — 슬라이드 ' + (slideIndex + 1) + ' (' + path + ')');
  }

  function openEditor(i) {
    if (!state.run) return;
    state.editing = Math.max(0, Math.min(state.run.deck.slides.length - 1, i));
    $('editor').hidden = false;
    document.body.classList.add('no-scroll');
    $('reviseInput').value = '';
    $('reviseLog').textContent = '';
    updateStepPill(3);
    renderEditor();
  }
  function closeEditor() {
    $('editor').hidden = true;
    state.editing = -1;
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
    $('edPrev').disabled = i === 0;
    $('edNext').disabled = i === deck.slides.length - 1;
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

  function reviseCurrent(text) {
    if (!state.run || state.editing < 0) return null;
    var req = String(text || '').trim();
    if (!req) { toast('수정 요청을 입력해 주세요.'); return null; }
    var res = AG.reviseSlide(state.run.deck, state.editing, req, state.run.research, state.run.spec);
    refreshAfterEdit();
    $('reviseInput').value = '';
    toast(res.applied && res.applied.length ? '수정 적용 — ' + res.applied[0] : (res.note || '변경된 내용이 없습니다.'));
    return res;
  }

  function regenerateCurrent() {
    if (!state.run || state.editing < 0) return null;
    var res = AG.regenerateSlide(state.run.deck, state.editing, state.run.research, state.run.spec);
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
    var bytes = buildPptxBytes();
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
    state.events = []; state.lastPptx = null;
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
    document.addEventListener('keydown', function (ev) {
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
    window.addEventListener('resize', function () { fitFrames(); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { fitFrames(); });
      ro.observe($('grid'));
      ro.observe($('edFrame'));
    }
  }

  function init() {
    renderThemeRow();
    renderAgentsIdle();
    bind();
    updatePromptHint();
    updateStepPill(1);
  }

  /* ------------------------------------------------------ 테스트/자동화 API */
  window.PPTAPI = {
    state: function () {
      return {
        busy: state.busy, themeId: state.themeId, themeIsManual: state.themeIsManual, editing: state.editing,
        hasDeck: !!(state.run && state.run.deck), files: state.files.length, lastPptx: state.lastPptx,
        slides: state.run ? state.run.deck.slides.length : 0
      };
    },
    setPrompt: function (t) { $('prompt').value = t; updatePromptHint(); },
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
    editSlidePath: function (i, path, text) {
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
