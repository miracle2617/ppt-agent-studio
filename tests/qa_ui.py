#!/usr/bin/env python3
"""SnapDeck Studio — 실제 웹앱 UI 종합 검증 (Playwright, 데스크톱 1440 + 모바일 390).

검사 항목
  · 4개 에이전트 실시간 실행 이벤트(agent-start / log / done)와 로그 표시
  · 슬라이드 그리드 · 요청 완수 점검 체크리스트 · 출처 목록
  · 슬라이드 확대 편집 + 인라인 편집(제목·KPI·표) → 모델/DOM 반영
  · 1장 자연어 부분 수정(줄이기·막대 차트·레이아웃·3열) + 1장 재생성
  · 테마 변경(기본 6 + Design-Diversity 팩) 시 내용 유지 · 디자인 재적용
  · .pptx 실제 다운로드 + ZIP/python-pptx 열림 확인
  · 첨부 CSV 기반 덱 + 필수 포함 항목 체크리스트
  · XSS(프롬프트에 <img onerror>) 무력화, 콘솔 오류 0, 가로 스크롤 0(1440/390)
  · 문체·직관화 게이트: 인코딩 URL 0 · 잘림 0 · AI 템플릿 0 · 긴 불릿 0 · 대시 억제 · 사람 푸터
  · 확장 자료원(Wikinews · Wikimedia Commons · 로컬 전용 채널 안내) · 프롬프트별 구성 다양성(4개 주제)

  python3 tests/qa_ui.py
"""
import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out')
PORT = int(os.environ.get('PORT', '8199'))
OFFLINE = os.environ.get('OFFLINE') == '1'   # 1 이면 tests/mock_web.py 의 시험용 자료를 쓴다
sys.path.insert(0, os.path.join(ROOT, 'tests'))


class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.webp': 'image/webp'}

    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(H, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


class Check:
    def __init__(self):
        self.items = []

    def ok(self, name, cond, detail=''):
        self.items.append({'name': name, 'ok': bool(cond), 'detail': str(detail)[:220]})
        print(('  PASS ' if cond else '  FAIL ') + name + ((' — ' + str(detail)[:160]) if detail else ''))
        return bool(cond)

    def fails(self):
        return [i for i in self.items if not i['ok']]


def scroll_ok(page):
    return page.evaluate('() => document.documentElement.scrollWidth <= window.innerWidth + 1')


def main():
    os.makedirs(OUT, exist_ok=True)
    httpd = serve()
    ck = Check()
    errors = []
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        page = ctx.new_page()
        if OFFLINE:
            from mock_web import install
            install(page)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')

        print('\n[1] 첫 화면 · 모듈')
        ck.ok('앱 제목', 'SnapDeck Studio' in page.title(), page.title())
        mods = page.evaluate('() => ({snapdeck: !!window.SDS, pptx: !!(SDS&&SDS.pptx), agents: !!(SDS&&SDS.agents), themes: SDS.snapdeck.themes().length, packs: SDS.snapdeck.packList().packs.length, themeChips: document.querySelectorAll("#themeRow .theme-chip").length})')
        ck.ok('모듈 로드 (snapdeck/pptx/agents)', mods['snapdeck'] and mods['pptx'] and mods['agents'], mods)
        ck.ok('기본 테마 6종 + 디자인 팩 60종', mods['themes'] == 6 and mods['packs'] == 60 and mods['themeChips'] == 6, mods)
        ck.ok('데스크톱 1440 가로 스크롤 0', scroll_ok(page))
        ck.ok('CSP 메타 태그', page.evaluate('() => !!document.querySelector("meta[http-equiv=\\"Content-Security-Policy\\"]")'))
        ui_txt = page.inner_text('body')
        ck.ok('자료원 한계·로컬 서버 안내 표시', all(k in ui_txt for k in ['GDELT', 'SEC EDGAR', 'arXiv', 'python/app.py']), '')
        csp = page.get_attribute('meta[http-equiv="Content-Security-Policy"]', 'content') or ''
        ck.ok('CSP에 새 공개 자료원 허용', 'wikinews.org' in csp and 'commons.wikimedia.org' in csp, '')

        print('\n[2] 프롬프트 예시 · 감지 힌트 · 파일 업로드')
        page.click('#examples button:nth-child(1)')
        ck.ok('예시 버튼 → 프롬프트 채움', '스타벅스' in page.input_value('#prompt'), page.input_value('#prompt'))
        page.wait_for_timeout(250)
        hint = page.inner_text('#promptHint')
        ck.ok('요구사항 감지 힌트(9장·캠페인)', '9장' in hint and '캠페인' in hint, hint)

        print('\n[3] 4개 에이전트 실행 (스타벅스 9장)')
        page.click('#runBtn')
        page.wait_for_timeout(600)
        ck.ok('실행 중 step2 표시 · 입력 패널 접힘', page.is_visible('#step2') and not page.is_visible('#step1'))
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        page.wait_for_timeout(600)
        ev = page.evaluate('() => PPTAPI.getEvents()')
        kinds = {}
        for e in ev:
            kinds.setdefault(e['type'], []).append(e)
        ck.ok('에이전트 4개 start/done 이벤트', len(kinds.get('agent-start', [])) == 4 and len(kinds.get('agent-done', [])) == 4,
              [e.get('agent') for e in kinds.get('agent-done', [])])
        agents_dom = page.evaluate('() => Array.from(document.querySelectorAll("#agents .agent-card")).map(c => ({id: c.dataset.agent, state: c.dataset.state, pill: c.querySelector(".agent-pill").textContent, logs: c.querySelectorAll(".log-line").length, summary: c.querySelector(".agent-summary").textContent}))')
        ck.ok('에이전트 카드 4개 완료 상태 표시', all(a['state'] == 'done' for a in agents_dom) and len(agents_dom) == 4, [(a['id'], a['logs']) for a in agents_dom])
        ck.ok('에이전트별 실시간 로그 기록', all(a['logs'] >= 2 for a in agents_dom), [a['logs'] for a in agents_dom])
        ck.ok('에이전트 요약 문구 표시', all(a['summary'] for a in agents_dom), [a['summary'][:40] for a in agents_dom])

        grid = page.evaluate('() => Array.from(document.querySelectorAll("#grid .slide-card")).map(c => ({slide: c.dataset.slide, layout: c.dataset.layout, title: c.querySelector(".sc-title").textContent, canvas: !!c.querySelector(".sd-slide")}))')
        ck.ok('슬라이드 그리드 9장 렌더', len(grid) == 9 and all(g['canvas'] for g in grid), [g['layout'] for g in grid])
        ck.ok('그리드 카드에 목적별 레이아웃 라벨', len(set(g['layout'] for g in grid)) >= 5, sorted(set(g['layout'] for g in grid)))
        ck.ok('그리드 캔버스 스케일 적용', page.evaluate('() => { const c=document.querySelector("#grid .slide-card .sd-slide"); const f=c.parentElement; return c.style.transform.indexOf("scale(") === 0 && Math.abs(parseFloat(c.style.transform.slice(6)) - f.clientWidth/1280) < 0.02; }'))

        chk = page.evaluate('() => ({n: document.querySelectorAll("#checklist .check-item").length, summary: document.querySelector("#checkSummary").textContent, pass: document.querySelectorAll("#checklist .is-pass").length, missing: document.querySelectorAll("#checklist .is-missing").length, note: document.querySelectorAll("#checklist .is-note").length})')
        ck.ok('요청 완수 점검 체크리스트 표시', chk['n'] >= 8 and chk['missing'] == 0 and chk['pass'] >= 7, chk)
        src = page.evaluate('() => ({n: document.querySelectorAll("#sources .src-item").length, count: document.querySelector("#sourceCount").textContent})')
        ck.ok('출처 목록 표시', src['n'] >= (1 if OFFLINE else 3), src)
        ck.ok('결과 화면 가로 스크롤 0', scroll_ok(page))

        print('\n[3-1] 문체·핵심 직관화 게이트 + 확장 자료원 (스타벅스 9장)')
        gate = page.evaluate('''() => { const qa=PPTAPI.getQa(), d=PPTAPI.getDeck(), r=PPTAPI.getResearch(); const it=qa.items.find(i=>i.id==='concise')||{};
          return {c: qa.copy||{}, footer: d.footer||'', label: it.label||'', status: it.status||'', gridText: document.querySelector('#grid').innerText,
            titles: d.slides.map(s=>s.title||''), providers: (r.web && r.web.providers || []).map(p=>p.id+'|'+p.label+'|'+p.status+'|'+p.count),
            logText: Array.from(document.querySelectorAll('.log-line')).map(x=>x.textContent).join(' ')}; }''')
        cc = gate['c'] or {}
        ck.ok('발표 간결성 점검 체크리스트 항목 pass', '발표 간결성' in gate['label'] and gate['status'] == 'pass', gate['label'])
        ck.ok('신규 문체 검사: 인코딩 URL(%EC% 등) 0건', cc.get('encoded') == 0, cc.get('encoded'))
        ck.ok('신규 문체 검사: 잘림(.../…) 0건', cc.get('trunc') == 0 and cc.get('layoutTrunc') == 0, (cc.get('trunc'), cc.get('layoutTrunc')))
        ck.ok('신규 문체 검사: AI 템플릿·상투어 0건', cc.get('ai') == 0, cc.get('aiHits'))
        ck.ok('신규 문체 검사: 긴 불릿(40자 초과)·장문 카드 0건 · 평균 불릿 34자 이하', len(cc.get('longBullets') or []) == 0 and len(cc.get('longCards') or []) == 0 and cc.get('avgBullet', 99) <= 34, (cc.get('avgBullet'), cc.get('maxBullet')))
        ck.ok('신규 문체 검사: 과도한 대시(—) 억제(1개 이하)', cc.get('dashes', 99) <= 1, cc.get('dashes'))
        ck.ok('사람 발표자료 푸터 (주제 · YYYY.MM, 시스템 문구 없음)', ('SnapDeck' not in gate['footer'] and '4-Agent' not in gate['footer'] and '·' in gate['footer']), gate['footer'])
        ck.ok('렌더 슬라이드에 SnapDeck/4-Agent/%EC% 없음', all(x not in gate['gridText'] for x in ['SnapDeck', '4-Agent', '%EC%']), '')
        ck.ok('슬라이드 제목에서 기계적 상투 표현 제거', all(not any(k in t for k in ['정리했다', '판단해야 한다', '확인되지 않음', '한 장으로', '한 장에', ' — ']) for t in gate['titles']), gate['titles'][:4])
        ck.ok('확장 자료원 연결 (Wikinews · Wikimedia Commons)', any(p.split('|')[0] == 'wikinews' for p in gate['providers']) and any(p.split('|')[0] == 'commons' for p in gate['providers']), gate['providers'])
        ck.ok('정적 페이지 한계·로컬 서버 채널 고지 로그', ('로컬 서버' in gate['logText'] and ('CORS' in gate['logText'] or 'GDELT' in gate['logText'])), '')

        print('\n[4] 슬라이드 확대 편집 · 인라인 편집')
        page.click('#grid .slide-card[data-slide="1"]')
        page.wait_for_timeout(400)
        ck.ok('편집기 열림 · 슬라이드 캔버스', page.is_visible('#editor') and page.locator('#edFrame .sd-slide').count() == 1, page.inner_text('#edTitle')[:60])
        editables = page.evaluate('() => document.querySelectorAll("#edFrame [contenteditable=\\"true\\"]").length')
        ck.ok('인라인 편집 가능 요소(제목·KPI·본문)', editables >= 8, editables)

        # 제목 인라인 편집
        page.evaluate('''() => {
          const el = document.querySelector('#edFrame [data-edit="title"]');
          el.focus(); el.textContent = '인라인 편집으로 바꾼 KPI 제목';
          el.dispatchEvent(new FocusEvent('blur'));
        }''')
        page.wait_for_timeout(300)
        t1 = page.evaluate('() => PPTAPI.getDeck().slides[1].title')
        ck.ok('제목 인라인 편집 → 모델 반영', t1 == '인라인 편집으로 바꾼 KPI 제목', t1)
        ck.ok('제목 인라인 편집 → 그리드 카드 갱신', '인라인 편집으로 바꾼' in page.inner_text('#grid .slide-card[data-slide="1"] .sc-title'))

        # KPI 값 인라인 편집
        page.evaluate('''() => {
          const el = document.querySelector('#edFrame [data-edit="kpis.0.value"]');
          el.focus(); el.textContent = '999.9조 원';
          el.dispatchEvent(new FocusEvent('blur'));
        }''')
        page.wait_for_timeout(300)
        k = page.evaluate('() => PPTAPI.getDeck().slides[1].kpis[0]')
        ck.ok('KPI 값 인라인 편집 → value/unit 재분리', k['value'] == '999.9조' and k['unit'] == '원', k)

        # 표 셀 인라인 편집
        page.click('#edNext'); page.click('#edNext')
        page.wait_for_timeout(350)
        ck.ok('다음 슬라이드 이동(4/9 표)', page.inner_text('#edCount').startswith('4 / 9'), page.inner_text('#edCount'))
        cell_cnt = page.evaluate('() => document.querySelectorAll("#edFrame [data-edit^=\\"table.\\"]").length')
        page.evaluate('''() => {
          const el = document.querySelector('#edFrame [data-edit="table.rows.0.1"]');
          el.focus(); el.textContent = '편집한 셀';
          el.dispatchEvent(new FocusEvent('blur'));
        }''')
        page.wait_for_timeout(300)
        tv = page.evaluate('() => PPTAPI.getDeck().slides[3].table.rows[0][1]')
        ck.ok('표 셀 인라인 편집 → 모델 반영', tv == '편집한 셀' and cell_cnt >= 10, (tv, cell_cnt))

        print('\n[5] 1장 자연어 부분 수정 · 재생성')
        r1 = page.evaluate('() => PPTAPI.revise("핵심만 남기고 텍스트 줄여줘")')
        page.wait_for_timeout(250)
        ck.ok('“핵심만 남기고 줄여줘” 적용', r1 and r1.get('ok') and len(r1.get('applied', [])) > 0, r1.get('applied'))
        ck.ok('수정 기록이 슬라이드에 저장', page.evaluate('() => (PPTAPI.getDeck().slides[3].revisions || []).length >= 1'))
        ck.ok('수정 로그 패널 표시', '줄여' in page.inner_text('#reviseLog') or '축약' in page.inner_text('#reviseLog'), page.inner_text('#reviseLog')[:80])

        r2 = page.evaluate('() => PPTAPI.revise("막대 차트 추가해줘")')
        page.wait_for_timeout(300)
        st = page.evaluate('() => { const s=PPTAPI.getDeck().slides[3]; const g=PPTAPI.geometry(); return {type: s.type, cats: s.chart && s.chart.cats, series: s.chart && s.chart.series && s.chart.series.length, bounds: g.bounds.length, overlaps: g.overlaps.length, overflows: g.overflows.length}; }')
        ck.ok('“막대 차트 추가해줘” → 차트 슬라이드 변환', r2 and r2.get('ok') and st['type'] == 'chart' and len(st['cats'] or []) >= 2 and st['series'] >= 1, (r2.get('applied'), st))
        ck.ok('차트 변환 후 기하 검사 0건', st['bounds'] == 0 and st['overlaps'] == 0 and st['overflows'] == 0, st)
        ck.ok('편집기 레이아웃 표시 변경', 'Chart' in page.inner_text('#edLayout'), page.inner_text('#edLayout')[:50])

        r3 = page.evaluate('() => PPTAPI.revise("레이아웃 바꿔줘")')
        page.wait_for_timeout(250)
        ck.ok('“레이아웃 바꿔줘” 동작', r3 and (len(r3.get('applied', [])) > 0), r3.get('applied') or r3.get('note'))

        r4 = page.evaluate('() => PPTAPI.regenerate()')
        page.wait_for_timeout(250)
        # 바꿔 넣을 자료가 없으면 '그대로 두었다'고 말해야 한다 (바꾼 척하지 않는다)
        ck.ok('이 슬라이드만 재생성', r4 and (r4.get('ok') or '그대로' in r4.get('note', '')) and page.evaluate('() => (PPTAPI.getDeck().slides[3].revisions || []).length >= 4'), r4.get('note'))
        g2 = page.evaluate('() => { const g=PPTAPI.geometry(); return {bounds:g.bounds.length, overlaps:g.overlaps.length, overflows:g.overflows.length}; }')
        ck.ok('수정·재생성 후 전체 기하 검사 0건', g2 == {'bounds': 0, 'overlaps': 0, 'overflows': 0}, g2)
        page.evaluate('() => PPTAPI.closeEditor()')
        page.wait_for_timeout(200)

        # 3열로 바꾸기 (카드 슬라이드)
        page.click('#grid .slide-card[data-slide="2"]')
        page.wait_for_timeout(300)
        r5 = page.evaluate('() => PPTAPI.revise("2열로 바꿔줘")')
        page.wait_for_timeout(200)
        r6 = page.evaluate('() => PPTAPI.revise("3열로 바꿔줘")')
        c5 = page.evaluate('() => { const s=PPTAPI.getDeck().slides[2]; return {cols: s.cols, cards: s.cards.length}; }')
        ck.ok('“2열로/3열로” 카드 그리드 열 전환', r5.get('ok') and r6.get('ok') and c5['cols'] == 3, (r5.get('applied'), r6.get('applied'), c5))
        page.evaluate('() => PPTAPI.closeEditor()')

        print('\n[6] 테마 변경 — 내용 유지 · 디자인 재적용')
        before = page.evaluate('() => PPTAPI.getDeck().slides.map(s => s.title)')
        page.evaluate('() => PPTAPI.setTheme("navy")')
        page.wait_for_timeout(400)
        after = page.evaluate('() => PPTAPI.getDeck().slides.map(s => s.title)')
        ck.ok('스냅덱 테마(네이비) 적용 · 내용 유지', page.evaluate('() => PPTAPI.getDeck().themeId') == 'navy' and before == after, page.inner_text('#themeNote'))
        page.evaluate('() => PPTAPI.setTheme("pack:ppt-consulting-precision-grid")')
        page.wait_for_timeout(500)
        after2 = page.evaluate('() => PPTAPI.getDeck().slides.map(s => s.title)')
        ck.ok('Design-Diversity 팩 적용 · 내용 유지', page.evaluate('() => PPTAPI.getDeck().themeId') == 'pack:ppt-consulting-precision-grid' and before == after2, page.inner_text('#themeNote'))
        ck.ok('팩 테마 그리드 다시 그려짐', page.locator('#grid .slide-card .sd-slide').count() == 9)
        # 테마 모달
        page.click('#themeBtn2')
        page.wait_for_timeout(500)
        ck.ok('테마 모달 — 기본 6 + 팩 60 카드', page.locator('#tmSnap .tm-card').count() == 6 and page.locator('#tmPacks .pack-card').count() == 60)
        page.fill('#packSearch', 'IR')
        page.wait_for_timeout(250)
        n_ir = page.locator('#tmPacks .pack-card').count()
        ck.ok('팩 검색 동작 (IR)', 0 < n_ir < 60, n_ir)
        page.click('#themeClose')
        page.wait_for_timeout(200)
        page.evaluate('() => PPTAPI.setTheme("burgundy")')
        page.wait_for_timeout(300)

        print('\n[7] .pptx 실제 다운로드')
        with page.expect_download(timeout=20000) as dl:
            page.click('#downloadBtn')
        d = dl.value
        dl_path = os.path.join(OUT, 'pptx', 'qa_download.pptx')
        os.makedirs(os.path.dirname(dl_path), exist_ok=True)
        d.save_as(dl_path)
        ck.ok('다운로드 파일명 .pptx', d.suggested_filename.endswith('.pptx'), d.suggested_filename)
        z_ok = zipfile.is_zipfile(dl_path)
        with zipfile.ZipFile(dl_path) as z:
            names = z.namelist()
        ck.ok('다운로드 파일 = ZIP/OOXML (slides·charts 포함)', z_ok and 'ppt/presentation.xml' in names and any(n.startswith('ppt/slides/slide') for n in names), (os.path.getsize(dl_path), len([n for n in names if n.startswith('ppt/slides/slide')])))
        try:
            from pptx import Presentation
            prs = Presentation(dl_path)
            ok_open = len(prs.slides) == 9
        except Exception as e:
            ok_open = False
            print('   python-pptx error:', e)
        ck.ok('python-pptx 로 다운로드 파일 열기 (9장)', ok_open)

        print('\n[8] XSS 무력화 (프롬프트에 <img onerror>)')
        xss_prompt = '<img src=x onerror="window.__xss=1"> 스타벅스 신메뉴 캠페인 성과 PPT 6장 만들어줘'
        page.evaluate('(t) => PPTAPI.setPrompt(t)', xss_prompt)
        page.evaluate('() => PPTAPI.runNow()')
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        page.wait_for_timeout(400)
        xss = page.evaluate('''() => ({
          hit: !!window.__xss, imgs: document.querySelectorAll('#main img').length,
          deckTitle: document.querySelector('#deckTitle').textContent,
          deckTitleImg: !!document.querySelector('#deckTitle img'),
          checklistImg: !!document.querySelector('#checklist img'),
          gridImg: !!document.querySelector('#grid img')
        })''')
        ck.ok('onerror 스크립트 실행 안 됨', not xss['hit'], xss)
        ck.ok('주입 태그가 DOM 요소로 만들어지지 않음', not xss['deckTitleImg'] and not xss['checklistImg'] and not xss['gridImg'], xss)
        ck.ok('6장 요청 반영', page.evaluate('() => PPTAPI.getDeck().slides.length') == 6, page.evaluate('() => PPTAPI.getDeck().slides.length'))

        print('\n[9] 첨부 CSV 기반 덱 + 필수 포함 체크리스트')
        page.reload(wait_until='networkidle')
        page.set_input_files('#file', os.path.join(ROOT, 'tests', 'fixtures', '지점별_월별_매출_2026.csv'))
        page.wait_for_timeout(1400)
        fl = page.inner_text('#fileList')
        ck.ok('첨부 파일 분석 완료 표시', '분석 완료' in fl and '지점별_월별_매출_2026.csv' in fl, fl.replace('\n', ' / ')[:120])
        page.evaluate('() => PPTAPI.setPrompt("지점별 상반기 매출 자료로 성과 보고 PPT 9장 만들어줘. 매출 합계, 상위 지점, 하반기 개선안 포함")')
        page.evaluate('() => PPTAPI.runNow()')
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=120000)
        page.wait_for_timeout(500)
        att = page.evaluate('''() => {
          const d=PPTAPI.getDeck(), qa=PPTAPI.getQa(), sp=PPTAPI.getSpec(), g=PPTAPI.geometry();
          return {must: sp.mustInclude.map(m=>m.keyword), items: qa.items.filter(i=>i.id.indexOf('must')===0).map(i=>i.status+'|'+i.label),
                  missing: qa.summary.missing, slides: d.slides.length, hasChart: d.slides.filter(s=>s.type==='chart').length, hasTable: d.slides.filter(s=>s.type==='table').length,
                  bounds: g.bounds.length, overlaps: g.overlaps.length, overflows: g.overflows.length,
                  kpiTitle: d.slides[1].title, total: d.slides[1].kpis && d.slides[1].kpis[0].value};
        }''')
        ck.ok('필수 포함 3개 항목 모두 pass', len(att['must']) == 3 and all(x.startswith('pass') for x in att['items']) and att['missing'] == 0, att['items'])
        ck.ok('첨부 덱: 9장 · 표 · 차트 · 기하 0건', att['slides'] == 9 and att['hasChart'] >= 1 and att['hasTable'] >= 1 and att['bounds'] == att['overlaps'] == att['overflows'] == 0, att)
        ck.ok('첨부 집계 KPI 계산값 반영(316,100)', '316,100' in (att['total'] or ''), (att['kpiTitle'], att['total']))
        ac = page.evaluate('() => ({copy: PPTAPI.getQa().copy, concise: (PPTAPI.getQa().items.find(i=>i.id==="concise")||{}).status})')
        ck.ok('첨부 덱 발표 간결성 점검 통과 (잘림·URL 인코딩·AI 어투·긴 불릿 0)', ac['concise'] == 'pass' and ac['copy'].get('encoded') == 0 and ac['copy'].get('trunc') == 0 and ac['copy'].get('ai') == 0 and len(ac['copy'].get('longBullets') or []) == 0 and len(ac['copy'].get('longCards') or []) == 0 and ac['copy'].get('layoutTrunc', 0) == 0, ac['copy'])

        print('\n[10] 모바일 390px')
        m = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = m.new_page()
        if OFFLINE:
            install(mp)
        m_err = []
        mp.on('pageerror', lambda e: m_err.append('pageerror: ' + str(e)))
        mp.on('console', lambda msg: m_err.append('console: ' + msg.text) if msg.type == 'error' else None)
        mp.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        ck.ok('모바일 홈 가로 스크롤 0 (390)', scroll_ok(mp), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        mp.evaluate('() => PPTAPI.setPrompt("삼성전자 vs SK하이닉스 비교 PPT 8장 만들어줘")')
        mp.evaluate('() => PPTAPI.runNow()')
        mp.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        mp.wait_for_timeout(600)
        ck.ok('모바일 결과 가로 스크롤 0', scroll_ok(mp), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        ck.ok('모바일 그리드 8장', mp.locator('#grid .slide-card').count() == 8)
        mc = mp.evaluate('() => ({copy: PPTAPI.getQa().copy, concise: (PPTAPI.getQa().items.find(i=>i.id==="concise")||{}).status})')
        ck.ok('삼성 vs SK하이닉스 덱 발표 간결성 점검 통과', mc['concise'] == 'pass' and mc['copy'].get('encoded') == 0 and mc['copy'].get('trunc') == 0 and mc['copy'].get('ai') == 0 and len(mc['copy'].get('longBullets') or []) == 0 and mc['copy'].get('dashes', 9) <= 1 and mc['copy'].get('layoutTrunc', 0) == 0, mc['copy'])
        mp.evaluate('() => PPTAPI.openSlide(0)')
        mp.wait_for_timeout(400)
        ck.ok('모바일 편집기 가로 스크롤 0', scroll_ok(mp), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        ck.ok('모바일 콘솔 오류 0', not m_err, m_err[:3])

        print('\n[11] 프롬프트별 구성 다양성 (시장·전략·정책·기술 4개 주제)')
        page.reload(wait_until='networkidle')   # 앞 단계의 첨부 CSV 상태를 비우고 프롬프트만으로 생성
        page.wait_for_timeout(400)
        div_prompts = [
            ('시장', '2026 국내 반도체 시장 동향과 전망 PPT 7장 만들어줘', ['MARKET SIGNAL']),
            ('전략', '신사업 진출 전략 제안서 PPT 8장 만들어줘. 시장 현황, 경쟁사, 실행 계획 포함', ['STRATEGY']),
            ('정책', '정부의 AI 규제 정책 브리핑 PPT 7장 만들어줘', ['POLICY BRIEF']),
            ('기술', '전고체 배터리 기술 소개 PPT 7장 만들어줘', ['TECH OVERVIEW'])
        ]
        sigs = {}
        for nm, pr, expects in div_prompts:
            page.evaluate('t => PPTAPI.setPrompt(t)', pr)
            page.evaluate('() => PPTAPI.runNow()')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
            page.wait_for_timeout(350)
            ds = page.evaluate('''() => { const d=PPTAPI.getDeck(), q=PPTAPI.getQa(); return {purpose: d.purpose&&d.purpose.id, sig: d.slides.map(s=>s.type+':'+(s.eyebrow||'')).join('>'), ey: d.slides.map(s=>s.eyebrow||''), copy: q.copy, concise: (q.items.find(i=>i.id==='concise')||{}).status, titles: d.slides.map(s=>s.title)}; }''')
            sigs[nm] = ds['sig']
            ck.ok('프롬프트 목적 분기 — ' + nm + ' (' + str(ds['purpose']) + ')', any(e in ds['ey'] for e in expects), ds['ey'][:8])
            ck.ok('문체 게이트 통과 — ' + nm, ds['concise'] == 'pass' and (ds['copy'] or {}).get('ai', 0) == 0 and (ds['copy'] or {}).get('encoded', 0) == 0 and (ds['copy'] or {}).get('trunc', 0) == 0 and (ds['copy'] or {}).get('layoutTrunc', 0) == 0, ds['copy'])
        ck.ok('4가지 주제가 서로 다른 슬라이드 구성·순서로 생성 (기존 비교·캠페인 포함 6종)', len(set(sigs.values())) == len(sigs), [v.replace('>', ' > ')[:110] for v in sigs.values()])

        print('\n[12] 6대 발표 포맷 · 슬라이드별 발표자 노트·지침 (칩·자동감지·웹 편집·PPTX notesSlides)')
        page.reload(wait_until='networkidle')
        page.wait_for_timeout(350)
        chips = page.evaluate('() => Array.from(document.querySelectorAll("#formatChips .format-chip")).map(b => ({id:b.dataset.format, label:b.querySelector("strong").textContent, sub:b.querySelector("small").textContent}))')
        ck.ok('발표 스타일 칩 7개 (자동 감지 + 6종)', len(chips) == 7 and [c['id'] for c in chips] == ['auto', 'ted', 'deep_research', 'eli10', 'pitch', 'corporate', 'storytelling'], [c['label'] for c in chips])
        ck.ok('포맷별 이름·설명 표시', all(c['label'] and c['sub'] for c in chips), [(c['label'], c['sub']) for c in chips])

        page.fill('#formatTopic', '인공지능 교육')
        page.click('#formatChips .format-chip[data-format="ted"]')
        page.wait_for_timeout(180)
        pf = page.input_value('#prompt')
        ck.ok('칩 클릭 → 선택 강조 + 주제가 들어간 프롬프트 예시 생성', page.evaluate('() => document.querySelector("#formatChips .format-chip.is-on").dataset.format') == 'ted' and '인공지능 교육' in pf and 'TED' in pf, pf[:100])
        ck.ok('프롬프트 힌트에 감지 스타일 표시', '완벽한 프레젠테이션' in page.inner_text('#promptHint'), page.inner_text('#promptHint')[:100])
        page.evaluate('() => PPTAPI.setPrompt("[주제]에 대한 전체 PPT를 슬라이드별로 만들어줘. TED강연처럼 구성해줘")')
        page.wait_for_timeout(180)
        ph = page.inner_text('#promptHint')
        ck.ok('[주제] 자리 교체 안내 힌트 표시', '[주제]' in ph and any(k in ph for k in ['실제 주제', '바꿔', '넣어']), ph[:100])
        page.evaluate('() => PPTAPI.setPrompt("내 비즈니스 \\"반려동물 원격 진료 구독 플랫폼\\"의 투자자용 피치덱을 만들어 줘")')
        page.wait_for_timeout(180)
        ck.ok('프롬프트 키워드로 자동 감지 (투자자용 피치덱)', page.evaluate('() => PPTAPI.getFormat()') == 'pitch' and page.evaluate('() => document.querySelector("#formatChips .format-chip.is-on").dataset.format') == 'pitch', page.evaluate('() => PPTAPI.getFormat()'))
        ck.ok('따옴표 안 아이디어를 주제로 추출', page.evaluate('() => { const sp=SDS.agents.parseSpec(document.getElementById("prompt").value, "auto"); return sp.topic; }') == '반려동물 원격 진료 구독 플랫폼', page.evaluate('() => { const sp=SDS.agents.parseSpec(document.getElementById("prompt").value, "auto"); return sp.topic; }'))

        fmt_cases = [
            ('ted', '"인공지능 교육"에 대한 전체 PPT를 슬라이드별로 만들어줘. 제목, 핵심, 예시, 데이터, 비유, 시각자료 제안과 CTA 마무리까지 넣어줘. TED강연처럼 구성해줘', '인공지능 교육', 7, 9),
            ('deep_research', '심층 리서치로 "인공지능 교육"에 대한 PPT를 만들어 줘. 실제 통계, 사례 연구, 전문가 인용구, 예시를 넣고 신뢰할 수 있는 출처와 참고 문헌까지 포함해 설득력 있게 구성해 줘', '인공지능 교육', 6, 9),
            ('eli10', '초보자용 "인공지능 교육" PPT를 만들어줘. 복잡한 개념을 쉬운 설명, 비유, 단계별 논리로 풀어 10살 아이도 이해할 만큼 명확하게 구성해 줘', '인공지능 교육', 7, 9),
            ('pitch', '내 비즈니스 "반려동물 원격 진료 구독 플랫폼"의 투자자용 피치덱을 만들어 줘. 문제, 해결책, 시장 규모, 제품, 수익 모델, 경쟁 우위, 재무 예측, 팀 소개와 최종 발표 대본까지 포함해 줘', '반려동물 원격 진료 구독 플랫폼', 10, 11),
            ('corporate', '"인공지능 교육"에 대한 공식 기업용 PPT를 만들어 줘. 전문적인 어조로 차트, 표, SWOT 분석, 트렌드, 전망과 데이터 기반 제안까지 넣어 이사회 보고용으로 구상해 줘', '인공지능 교육', 7, 9),
            ('storytelling', '후킹, 갈등, 여정, 인사이트, 변화 CTA 구조로 "인공지능 교육" PPT를 감성적이고 설득력 있게 만들어 줘', '인공지능 교육', 6, 9),
        ]
        fmt_sigs = {}
        import base64, io
        for fid, pr, topic, req_n, min_n in fmt_cases:
            page.evaluate('t => PPTAPI.setPrompt(t)', pr)
            page.wait_for_timeout(150)
            ck.ok('프롬프트 키워드 자동 감지 — ' + fid, page.evaluate('() => PPTAPI.getFormat()') == fid, page.evaluate('() => PPTAPI.getFormat()'))
            page.evaluate('() => PPTAPI.runNow()')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
            page.wait_for_timeout(300)
            d = page.evaluate('''() => { const d=PPTAPI.getDeck(), q=PPTAPI.getQa(), g=PPTAPI.geometry(), sp=PPTAPI.getSpec(); const c=q.copy||{}; return {n:d.slides.length, fmt:d.format&&d.format.id, topic:sp.topic, titles:d.slides.map(s=>s.title), roles:d.slides.map(s=>s.role), notes:d.slides.map(s=>s.notes||''), coach:d.slides.map(s=>s.coaching||''), texts:d.slides.map((s,i)=>PPTAPI.slideText(i)), gridNotes:document.querySelectorAll('#grid .slide-card .slide-card-notes').length, gridTxt:document.querySelector('#grid').innerText, summary:q.summary, fmtItem:q.items.find(i=>i.id==='format'), topicItem:q.items.find(i=>i.id==='format-topic'), notesItem:q.items.find(i=>i.id==='notes'), concise:(q.items.find(i=>i.id==='concise')||{}).status, copy:c, geo:[g.bounds.length,g.overlaps.length,g.overflows.length]}; }''')
            fmt_sigs[fid] = '>'.join(d['roles'])
            ck.ok(f'포맷 {fid} 자동 생성 — {d["topic"]} · {d["n"]}장', d['fmt'] == fid and d['topic'] == topic and d['n'] >= min_n, (d['fmt'], d['topic'], d['n'], d['titles'][:2]))
            ck.ok(f'포맷 {fid} 필수 구성 {req_n}/{req_n} · 누락 0', d['fmtItem'] and d['fmtItem']['status'] == 'pass' and (str(req_n) + '/' + str(req_n)) in d['fmtItem']['label'] and d['summary']['missing'] == 0, d['fmtItem'])
            ck.ok(f'포맷 {fid} 모든 슬라이드에 주제 텍스트 반영', d['topicItem'] and d['topicItem']['status'] == 'pass' and all(topic in t for t in d['texts']), d['topicItem'])
            ck.ok(f'포맷 {fid} 발표자 노트·지침 전 슬라이드 생성', d['notesItem'] and d['notesItem']['status'] == 'pass' and all(len(x) > 15 for x in d['notes']) and all(len(x) > 10 for x in d['coach']) and all(topic in x for x in d['notes']), (len(d['notes']), d['notes'][0][:44]))
            ck.ok(f'포맷 {fid} 문체 게이트 통과 · 기하 0건', d['concise'] == 'pass' and d['copy'].get('ai', 0) == 0 and d['copy'].get('encoded', 0) == 0 and d['copy'].get('trunc', 0) == 0 and d['copy'].get('layoutTrunc', 0) == 0 and d['copy'].get('dashes', 9) <= 1 and d['geo'] == [0, 0, 0], (d['copy'], d['geo']))
            ck.ok(f'포맷 {fid} 그리드 카드에 발표자 노트 표시', d['gridNotes'] == d['n'] and '발표자 노트' in d['gridTxt'], d['gridNotes'])
            if fid == 'pitch':
                ck.ok('피치덱: 표지~최종 발표 대본 11장 구성', d['n'] == 11 and '발표 대본' in d['titles'][-2] and d['roles'][-2] == 'script', d['titles'][-2:])
                page.evaluate('() => PPTAPI.openSlide(0)')
                page.wait_for_timeout(350)
                ck.ok('편집기 하단 발표자 노트·지침 영역', page.is_visible('#edNotes') and page.locator('#edNotesInput[contenteditable="true"]').count() == 1 and page.locator('#edCoachingInput[contenteditable="true"]').count() == 1, page.inner_text('#edNotes')[:50])
                old_note = page.evaluate('() => PPTAPI.getDeck().slides[0].notes')
                ck.ok('편집기 노트 필드에 현재 노트 표시', old_note[:20] in page.inner_text('#edNotesInput'), old_note[:30])
                new_note = '라이브에서 고친 발표자 노트: 반려동물 원격 진료 구독 플랫폼의 첫 문장을 천천히 말한다.'
                page.evaluate('''(txt) => { const el=document.getElementById('edNotesInput'); el.focus(); el.textContent=txt; el.dispatchEvent(new FocusEvent('focusout', {bubbles:true})); }''', new_note)
                page.wait_for_timeout(350)
                edited = page.evaluate('() => PPTAPI.getDeck().slides[0].notes')
                ck.ok('발표자 노트 인라인 수정 → 모델·그리드 반영', edited == new_note and new_note[:20] in page.inner_text('#grid .slide-card[data-slide="0"] .scn-text'), edited[:36])
                edited_c = '라이브에서 고친 발표 지침: 시선을 맞추고 60초에 맞춘다.'
                page.evaluate('''(txt) => { const el=document.getElementById('edCoachingInput'); el.focus(); el.textContent=txt; el.dispatchEvent(new FocusEvent('focusout', {bubbles:true})); }''', edited_c)
                page.wait_for_timeout(350)
                ck.ok('발표 지침 인라인 수정 → 모델 반영', page.evaluate('() => PPTAPI.getDeck().slides[0].coaching') == edited_c)
                b64 = page.evaluate('() => PPTAPI.buildPptxBase64()')
                zdata = zipfile.ZipFile(io.BytesIO(base64.b64decode(b64)))
                nslides = [x for x in zdata.namelist() if x.startswith('ppt/notesSlides/notesSlide') and x.endswith('.xml')]
                notes_xml = zdata.read('ppt/notesSlides/notesSlide1.xml').decode('utf-8')
                ck.ok('PPTX notesSlides 파트 11장 + [Content_Types] 등록', len(nslides) == 11 and 'notesSlide1.xml' in zdata.read('[Content_Types].xml').decode(), len(nslides))
                ck.ok('PPTX 노트 슬라이드에 편집한 노트·지침 반영', new_note in notes_xml and edited_c in notes_xml)
                pth = os.path.join(OUT, 'pptx', 'qa_format_pitch_notes.pptx')
                os.makedirs(os.path.dirname(pth), exist_ok=True)
                with open(pth, 'wb') as f:
                    f.write(base64.b64decode(b64))
                from pptx import Presentation
                prs = Presentation(pth)
                got = [prs.slides[i].notes_slide.notes_text_frame.text for i in range(len(prs.slides))]
                ck.ok('python-pptx slide.notes_slide.notes_text_frame.text 로 11장 노트 확인', len(prs.slides) == 11 and all('발표자 노트' in t and '발표 지침' in t for t in got) and new_note in got[0], [t[:22] for t in got[:2]])
                page.evaluate('() => PPTAPI.closeEditor()')
        ck.ok('6개 포맷이 서로 다른 슬라이드 구성·순서로 생성', len(set(fmt_sigs.values())) == 6, [v[:56] for v in fmt_sigs.values()])
        ck.ok('포맷 선택 후 결과 화면 가로 스크롤 0', scroll_ok(page))

        browser.close()
    httpd.shutdown()
    ck.ok('데스크톱 콘솔/페이지 오류 0', not errors, errors[:3])

    fails = ck.fails()
    print('\n총 %d개 검사 · 통과 %d · 실패 %d' % (len(ck.items), len(ck.items) - len(fails), len(fails)))
    with open(os.path.join(OUT, 'qa_ui_report.json'), 'w') as f:
        json.dump({'total': len(ck.items), 'failed': len(fails), 'items': ck.items}, f, ensure_ascii=False, indent=1)
    return 0 if not fails else 1


if __name__ == '__main__':
    sys.exit(main())
