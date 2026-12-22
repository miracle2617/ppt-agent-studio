#!/usr/bin/env python3
"""라이브(GitHub Pages) 검증 — 실제 배포 URL을 Playwright로 구동한다.

  python3 tests/qa_live.py [base_url]
  기본 base_url = https://miracle2617.github.io/ppt-agent-studio/

검사: HTTP 200 · 리소스 4xx/5xx 0 · 콘솔/페이지 오류 0 · 데스크톱(1440) 홈/실행/그리드/편집기/
      부분 수정/테마 모달/디자인 팩 적용/PPTX 실제 다운로드+열기 · 모바일(390) 홈/그리드/편집기/가로 스크롤 0
      + 문체·간결성 게이트(인코딩 URL·잘림·AI 어투·긴 불릿·대시·사람 푸터) · 확장 자료원(Wikinews·Commons)
      + 배포본 프롬프트별 구성 다양성(정책 브리핑·시장 동향)
스크린샷: docs/screenshots/live/
"""
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'docs', 'screenshots', 'live')
OUT = os.path.join(ROOT, 'tests', 'out')
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'https://miracle2617.github.io/ppt-agent-studio/')
if not BASE.endswith('/'):
    BASE += '/'


class Check:
    def __init__(self):
        self.items = []

    def ok(self, name, cond, detail=''):
        self.items.append({'name': name, 'ok': bool(cond), 'detail': str(detail)[:240]})
        print(('  PASS ' if cond else '  FAIL ') + name + ((' — ' + str(detail)[:180]) if detail else ''))
        return bool(cond)

    def fails(self):
        return [i for i in self.items if not i['ok']]


def scroll_ok(page):
    return page.evaluate('() => document.documentElement.scrollWidth <= window.innerWidth + 1')


def main():
    os.makedirs(SHOTS, exist_ok=True)
    os.makedirs(os.path.join(OUT, 'pptx'), exist_ok=True)
    from playwright.sync_api import sync_playwright
    ck = Check()
    errors = []
    bad_resp = []

    def watch(page, tag):
        page.on('pageerror', lambda e: errors.append(tag + ' pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append(tag + ' console: ' + m.text) if m.type == 'error' else None)

    def on_response(r):
        if r.status >= 400:
            bad_resp.append((r.status, r.url))

    def shot(page, name, full=False):
        path = os.path.join(SHOTS, name)
        page.screenshot(path=path, full_page=full)
        print('  shot', os.path.relpath(path, ROOT))

    print('LIVE URL:', BASE)
    with sync_playwright() as p:
        b = p.chromium.launch()

        print('\n[A] 데스크톱 1440')
        ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1.5, accept_downloads=True)
        page = ctx.new_page()
        watch(page, 'desktop')
        page.on('response', on_response)
        resp = page.goto(BASE, wait_until='networkidle')
        ck.ok('라이브 URL HTTP 200', resp is not None and resp.status == 200, resp.status if resp else 'no response')
        ck.ok('앱 제목', 'SnapDeck Studio' in page.title(), page.title())
        page.wait_for_timeout(500)
        shot(page, 'live-01-home.png', full=True)
        ck.ok('데스크톱 홈 가로 스크롤 0', scroll_ok(page))
        mods = page.evaluate('() => ({themes: SDS.snapdeck.themes().length, packs: SDS.snapdeck.packList().packs.length, chips: document.querySelectorAll("#themeRow .theme-chip").length})')
        ck.ok('테마 6 + 팩 60 로드', mods['themes'] == 6 and mods['packs'] == 60 and mods['chips'] == 6, mods)
        ui_txt = page.inner_text('body')
        ck.ok('자료원 한계·로컬 서버 안내 표시', all(k in ui_txt for k in ['GDELT', 'SEC EDGAR', 'arXiv', 'python/app.py']), '')
        csp = page.get_attribute('meta[http-equiv="Content-Security-Policy"]', 'content') or ''
        ck.ok('CSP에 새 공개 자료원 허용', 'wikinews.org' in csp and 'commons.wikimedia.org' in csp, '')

        # 실행
        page.evaluate('() => PPTAPI.setPrompt("스타벅스 신메뉴 출시 캠페인 성과 보고서 PPT 9장 만들어줘")')
        page.click('#runBtn')
        page.wait_for_timeout(700)
        ck.ok('실행 중 파이프라인 표시', page.is_visible('#step2') and not page.is_visible('#step1'))
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        page.wait_for_timeout(800)
        ev = page.evaluate('() => PPTAPI.getEvents()')
        starts = [e for e in ev if e['type'] == 'agent-start']
        dones = [e for e in ev if e['type'] == 'agent-done']
        ck.ok('4개 에이전트 실행 완료 이벤트', len(starts) == 4 and len(dones) == 4, [e.get('agent') for e in dones])
        grid = page.evaluate('() => Array.from(document.querySelectorAll("#grid .slide-card")).map(c => c.dataset.layout)')
        ck.ok('그리드 뷰 9장 렌더', len(grid) == 9 and len(set(grid)) >= 5, grid)
        chk = page.evaluate('() => ({n: document.querySelectorAll("#checklist .check-item").length, pass: document.querySelectorAll("#checklist .is-pass").length, missing: document.querySelectorAll("#checklist .is-missing").length, note: document.querySelectorAll("#checklist .is-note").length})')
        ck.ok('요청 완수 점검 체크리스트', chk['n'] >= 8 and chk['missing'] == 0, chk)
        ck.ok('결과 화면 가로 스크롤 0', scroll_ok(page))
        gate = page.evaluate('''() => { const qa=PPTAPI.getQa(), d=PPTAPI.getDeck(), r=PPTAPI.getResearch(); const it=qa.items.find(i=>i.id==='concise')||{};
          return {c: qa.copy||{}, footer: d.footer||'', label: it.label||'', status: it.status||'', gridText: document.querySelector('#grid').innerText,
            titles: d.slides.map(s=>s.title||''), sig: d.slides.map(s=>s.type+':'+(s.eyebrow||'')).join('>'),
            providers: (r.web && r.web.providers || []).map(p=>p.id+'|'+p.label+'|'+p.status+'|'+p.count),
            logText: Array.from(document.querySelectorAll('.log-line')).map(x=>x.textContent).join(' ')}; }''')
        lc = gate['c'] or {}
        ck.ok('발표 간결성 점검 체크리스트 항목 pass', '발표 간결성' in gate['label'] and gate['status'] == 'pass', gate['label'])
        ck.ok('라이브 문체 게이트: 인코딩 URL 0 · 잘림 0 · AI 어투 0 · 긴 불릿/카드 0 · 대시 1개 이하',
              lc.get('encoded') == 0 and lc.get('trunc') == 0 and lc.get('layoutTrunc') == 0 and lc.get('ai') == 0 and len(lc.get('longBullets') or []) == 0 and len(lc.get('longCards') or []) == 0 and lc.get('dashes', 9) <= 1 and lc.get('avgBullet', 99) <= 34, lc)
        ck.ok('사람 발표자료 푸터 (주제 · YYYY.MM)', ('SnapDeck' not in gate['footer'] and '4-Agent' not in gate['footer'] and '·' in gate['footer']), gate['footer'])
        ck.ok('렌더 슬라이드에 SnapDeck/4-Agent/%EC% 없음', all(x not in gate['gridText'] for x in ['SnapDeck', '4-Agent', '%EC%']), '')
        ck.ok('라이브 확장 자료원 연결 (Wikinews · Wikimedia Commons)', any(p.split('|')[0] == 'wikinews' for p in gate['providers']) and any(p.split('|')[0] == 'commons' for p in gate['providers']), gate['providers'])
        ck.ok('정적 배포 한계·로컬 서버 채널 고지 로그', ('로컬 서버' in gate['logText'] and ('CORS' in gate['logText'] or 'GDELT' in gate['logText'])), '')
        starbucks_sig = gate['sig']
        shot(page, 'live-02-grid.png', full=True)

        # 편집기
        page.click('#grid .slide-card[data-slide="1"]')
        page.wait_for_timeout(500)
        ck.ok('편집기 열림 · 인라인 편집 요소', page.is_visible('#editor') and page.evaluate('() => document.querySelectorAll("#edFrame [contenteditable=\\"true\\"]").length') >= 8)
        shot(page, 'live-03-editor-kpi.png')
        page.evaluate('''() => {
          const el = document.querySelector('#edFrame [data-edit="title"]');
          el.focus(); el.textContent = '라이브에서 바꾼 KPI 제목'; el.dispatchEvent(new FocusEvent('blur'));
        }''')
        page.wait_for_timeout(300)
        ck.ok('인라인 제목 편집 → 모델 반영', page.evaluate('() => PPTAPI.getDeck().slides[1].title') == '라이브에서 바꾼 KPI 제목')

        # 부분 수정 (표 슬라이드 → 막대 차트)
        page.evaluate('() => PPTAPI.openSlide(3)')
        page.wait_for_timeout(400)
        r1 = page.evaluate('() => PPTAPI.revise("핵심만 남기고 텍스트 줄여줘")')
        r2 = page.evaluate('() => PPTAPI.revise("막대 차트 추가해줘")')
        page.wait_for_timeout(400)
        st = page.evaluate('() => { const s=PPTAPI.getDeck().slides[3]; const g=PPTAPI.geometry(); return {type: s.type, cats: s.chart && s.chart.cats, bounds: g.bounds.length, overlaps: g.overlaps.length, overflows: g.overflows.length}; }')
        ck.ok('자연어 부분 수정(줄이기→막대 차트) 후 기하 0건', r1.get('ok') and r2.get('ok') and st['type'] == 'chart' and len(st['cats'] or []) >= 2 and st['bounds'] == st['overlaps'] == st['overflows'] == 0, st)
        shot(page, 'live-04-editor-revised.png')
        page.evaluate('() => PPTAPI.closeEditor()')
        page.wait_for_timeout(300)

        # 테마 모달 + 팩 적용
        page.click('#themeBtn2')
        page.wait_for_timeout(700)
        ck.ok('테마 모달(기본 6 · 팩 60)', page.locator('#tmSnap .tm-card').count() == 6 and page.locator('#tmPacks .pack-card').count() == 60)
        shot(page, 'live-05-theme-modal.png')
        page.click('#tmPacks .pack-card[data-pack="ppt-consulting-precision-grid"]')
        page.wait_for_timeout(800)
        ck.ok('디자인 팩 적용 · 내용 유지', page.evaluate('() => PPTAPI.getDeck().themeId') == 'pack:ppt-consulting-precision-grid' and page.evaluate('() => PPTAPI.getDeck().slides.length') == 9, page.inner_text('#themeNote'))
        shot(page, 'live-06-pack-theme.png', full=True)
        page.evaluate('() => PPTAPI.setTheme("burgundy")')
        page.wait_for_timeout(400)

        # 실제 다운로드
        with page.expect_download(timeout=20000) as dl:
            page.click('#downloadBtn')
        d = dl.value
        dl_path = os.path.join(OUT, 'pptx', 'live_download.pptx')
        d.save_as(dl_path)
        with zipfile.ZipFile(dl_path) as z:
            names = z.namelist()
        ok_zip = 'ppt/presentation.xml' in names and len([n for n in names if n.startswith('ppt/slides/slide')]) == 9
        ck.ok('PPTX 실제 다운로드(.pptx · 9장 ZIP/OOXML)', d.suggested_filename.endswith('.pptx') and ok_zip, (d.suggested_filename, os.path.getsize(dl_path)))
        opened = False
        try:
            from pptx import Presentation
            opened = len(Presentation(dl_path).slides) == 9
        except Exception as e:
            print('   python-pptx error:', e)
        ck.ok('다운로드 PPTX python-pptx 열기 OK', opened)
        ck.ok('데스크톱 리소스 4xx/5xx 0', not bad_resp, bad_resp[:3])

        print('\n[A-2] 배포본 프롬프트별 구성 다양성 (정책 브리핑 · 시장 동향)')
        for nm, pr, expect, shotname in [
            ('정책', '정부의 AI 규제 정책 브리핑 PPT 7장 만들어줘', 'POLICY BRIEF', 'live-11-live-policy-diversity.png'),
            ('시장', '2026 국내 반도체 시장 동향과 전망 PPT 7장 만들어줘', 'MARKET SIGNAL', 'live-12-live-market-diversity.png'),
        ]:
            page.evaluate('t => PPTAPI.setPrompt(t)', pr)
            page.evaluate('() => PPTAPI.runNow()')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
            page.wait_for_timeout(500)
            dv = page.evaluate('''() => { const d=PPTAPI.getDeck(), q=PPTAPI.getQa(); return {n:d.slides.length, ey:d.slides.map(s=>s.eyebrow||''), sig:d.slides.map(s=>s.type+':'+(s.eyebrow||'')).join('>'), title:d.slides[0].title, copy:q.copy, concise:(q.items.find(i=>i.id==='concise')||{}).status}; }''')
            ck.ok('라이브 목적별 구성 — ' + nm + ' (' + str(dv['n']) + '장 · ' + str(dv['title']) + ')', dv['n'] == 7 and any(e == expect for e in dv['ey']), dv['ey'][:6])
            ck.ok('라이브 문체 게이트 — ' + nm, dv['concise'] == 'pass' and (dv['copy'] or {}).get('ai', 0) == 0 and (dv['copy'] or {}).get('encoded', 0) == 0 and (dv['copy'] or {}).get('trunc', 0) == 0 and (dv['copy'] or {}).get('layoutTrunc', 0) == 0 and (dv['copy'] or {}).get('dashes', 9) <= 1, dv['copy'])
            ck.ok('라이브 구성 다양성 — ' + nm + ' 덱은 캠페인 덱과 다른 순서', dv['sig'] != starbucks_sig, dv['sig'][:120])
            shot(page, shotname, full=True)

        print('\n[A-3] 라이브 6대 포맷 · 슬라이드별 발표자 노트 · PPTX notesSlides')
        page.goto(BASE, wait_until='networkidle')
        page.wait_for_timeout(400)
        live_chips = page.evaluate('() => Array.from(document.querySelectorAll("#formatChips .format-chip")).map(b => b.dataset.format)')
        ck.ok('라이브 발표 스타일 칩 7개 (자동 감지 + 6종)', live_chips == ['auto', 'ted', 'deep_research', 'eli10', 'pitch', 'corporate', 'storytelling'], live_chips)
        page.fill('#formatTopic', '인공지능 교육')
        page.click('#formatChips .format-chip[data-format="ted"]')
        page.wait_for_timeout(200)
        ck.ok('라이브 칩 클릭 → 주제 반영 프롬프트 예시', '인공지능 교육' in page.input_value('#prompt') and 'TED' in page.input_value('#prompt'), page.input_value('#prompt')[:80])
        live_formats = [
            ('pitch', '내 비즈니스 "반려동물 원격 진료 구독 플랫폼"의 투자자용 피치덱을 만들어 줘. 문제, 해결책, 시장 규모, 제품, 수익 모델, 경쟁 우위, 재무 예측, 팀 소개와 최종 발표 대본까지 포함해 줘', '반려동물 원격 진료 구독 플랫폼', 11, 'PITCH · FINAL SCRIPT', 'live-13-live-format-pitch.png', 10),
            ('ted', '"스타벅스"에 대한 전체 PPT를 슬라이드별로 만들어줘. 제목, 핵심, 예시, 데이터, 비유, 시각자료 제안과 CTA 마무리까지 넣어줘. TED강연처럼 구성해줘', '스타벅스', 9, 'TED · VISUAL', 'live-14-live-format-ted.png', 7),
            ('corporate', '"스타벅스"에 대한 공식 기업용 PPT를 만들어 줘. 전문적인 어조로 차트, 표, SWOT 분석, 트렌드, 전망과 데이터 기반 제안까지 넣어 이사회 보고용으로 구상해 줘', '스타벅스', 9, 'SWOT MATRIX', 'live-15-live-format-corporate-swot.png', 7),
            ('storytelling', '후킹, 갈등, 여정, 인사이트, 변화 CTA 구조로 "스타벅스" PPT를 감성적이고 설득력 있게 만들어 줘', '스타벅스', 9, 'STORY · CTA', 'live-16-live-format-storytelling.png', 6),
        ]
        live_sigs = {}
        for fid, pr, topic, min_n, must_ey, shotname, req_n in live_formats:
            page.evaluate('t => PPTAPI.setPrompt(t)', pr)
            page.wait_for_timeout(150)
            ck.ok('라이브 자동 감지 — ' + fid, page.evaluate('() => PPTAPI.getFormat()') == fid, page.evaluate('() => PPTAPI.getFormat()'))
            page.evaluate('() => PPTAPI.runNow()')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
            page.wait_for_timeout(600)
            dv = page.evaluate('''() => { const d=PPTAPI.getDeck(), q=PPTAPI.getQa(), g=PPTAPI.geometry(), sp=PPTAPI.getSpec(); const c=q.copy||{}; return {n:d.slides.length, fmt:d.format&&d.format.id, topic:sp.topic, ey:d.slides.map(s=>s.eyebrow||''), roles:d.slides.map(s=>s.role), titles:d.slides.map(s=>s.title), notes:d.slides.map(s=>s.notes||''), coach:d.slides.map(s=>s.coaching||''), texts:d.slides.map((s,i)=>PPTAPI.slideText(i)), gridNotes:document.querySelectorAll('#grid .slide-card .slide-card-notes').length, fmtItem:q.items.find(i=>i.id==='format'), topicItem:q.items.find(i=>i.id==='format-topic'), notesItem:q.items.find(i=>i.id==='notes'), concise:(q.items.find(i=>i.id==='concise')||{}).status, missing:q.summary.missing, copy:c, geo:[g.bounds.length,g.overlaps.length,g.overflows.length]}; }''')
            live_sigs[fid] = '>'.join(dv['roles'])
            ck.ok(f'라이브 {fid} 생성 — {dv["topic"]} · {dv["n"]}장', dv['fmt'] == fid and dv['topic'] == topic and dv['n'] >= min_n, (dv['fmt'], dv['topic'], dv['n'], dv['titles'][:2]))
            ck.ok(f'라이브 {fid} 필수 구성 {req_n}/{req_n} · 누락 0', dv['fmtItem'] and dv['fmtItem']['status'] == 'pass' and (str(req_n) + '/' + str(req_n)) in dv['fmtItem']['label'] and dv['missing'] == 0, dv['fmtItem'])
            ck.ok(f'라이브 {fid} 필수 섹션 eyebrow 포함 ({must_ey})', must_ey in dv['ey'], dv['ey'])
            ck.ok(f'라이브 {fid} 모든 슬라이드 주제·노트·지침', dv['topicItem'] and dv['topicItem']['status'] == 'pass' and dv['notesItem'] and dv['notesItem']['status'] == 'pass' and all(topic in t for t in dv['texts']) and all(topic in x for x in dv['notes']) and all(len(x) > 10 for x in dv['notes']) and all(len(x) > 10 for x in dv['coach']), (dv['topicItem'] and dv['topicItem']['status'], dv['notesItem'] and dv['notesItem']['status']))
            ck.ok(f'라이브 {fid} 문체 게이트 · 기하 0건', dv['concise'] == 'pass' and dv['copy'].get('ai', 0) == 0 and dv['copy'].get('encoded', 0) == 0 and dv['copy'].get('trunc', 0) == 0 and dv['copy'].get('layoutTrunc', 0) == 0 and dv['copy'].get('dashes', 9) <= 1 and dv['geo'] == [0, 0, 0], (dv['copy'], dv['geo']))
            ck.ok(f'라이브 {fid} 그리드 발표자 노트 표시', dv['gridNotes'] == dv['n'] and dv['gridNotes'] > 0, dv['gridNotes'])
            shot(page, shotname, full=True)
            if fid == 'pitch':
                page.click('#grid .slide-card[data-slide="0"]')
                page.wait_for_timeout(500)
                ck.ok('라이브 편집기 발표자 노트·지침 영역 표시', page.is_visible('#edNotes') and page.locator('#edNotesInput[contenteditable="true"]').count() == 1, page.inner_text('#edNotes')[:50])
                shot(page, 'live-17-live-notes-editor.png')
                new_note = '라이브 편집기에서 고친 발표자 노트: 반려동물 원격 진료 구독 플랫폼의 문제부터 말한다.'
                page.evaluate('''(txt) => { const el=document.getElementById('edNotesInput'); el.focus(); el.textContent=txt; el.dispatchEvent(new FocusEvent('focusout', {bubbles:true})); }''', new_note)
                page.wait_for_timeout(400)
                ck.ok('라이브 발표자 노트 인라인 수정 → 모델 반영', page.evaluate('() => PPTAPI.getDeck().slides[0].notes') == new_note, page.evaluate('() => PPTAPI.getDeck().slides[0].notes')[:40])
                page.evaluate('() => PPTAPI.closeEditor()')
                page.wait_for_timeout(200)
                with page.expect_download(timeout=20000) as dl:
                    page.click('#downloadBtn')
                dd = dl.value
                lpath = os.path.join(OUT, 'pptx', 'live_format_pitch.pptx')
                dd.save_as(lpath)
                zf = zipfile.ZipFile(lpath)
                nparts = [x for x in zf.namelist() if x.startswith('ppt/notesSlides/notesSlide') and x.endswith('.xml')]
                ck.ok('라이브 피치덱 PPTX 다운로드 + notesSlides 11파트', dd.suggested_filename.endswith('.pptx') and len(nparts) == 11, (dd.suggested_filename, len(nparts)))
                try:
                    from pptx import Presentation
                    prs = Presentation(lpath)
                    nt = [prs.slides[i].notes_slide.notes_text_frame.text for i in range(len(prs.slides))]
                    ck.ok('라이브 PPTX python-pptx 노트 11장 + 편집 반영', len(prs.slides) == 11 and all('발표자 노트' in t and '발표 지침' in t for t in nt) and new_note in nt[0], [t[:20] for t in nt[:2]])
                except Exception as e:
                    ck.ok('라이브 PPTX python-pptx 노트 확인', False, str(e)[:120])
                page.goto(BASE, wait_until='networkidle')
                page.wait_for_timeout(400)
        ck.ok('라이브 4개 핵심 포맷이 서로 다른 슬라이드 구성', len(set(live_sigs.values())) == 4, [v[:60] for v in live_sigs.values()])

        print('\n[B] 모바일 390')
        m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = m.new_page()
        watch(mp, 'mobile')
        mp.goto(BASE, wait_until='networkidle')
        mp.wait_for_timeout(400)
        shot(mp, 'live-07-mobile-home.png', full=True)
        ck.ok('모바일 홈 가로 스크롤 0', scroll_ok(mp), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        mp.evaluate('() => PPTAPI.setPrompt("삼성전자 vs SK하이닉스 비교 PPT 8장 만들어줘")')
        mp.evaluate('() => PPTAPI.runNow()')
        mp.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        mp.wait_for_timeout(700)
        ck.ok('모바일 그리드 8장 · 가로 스크롤 0', mp.locator('#grid .slide-card').count() == 8 and scroll_ok(mp), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        mm = mp.evaluate('() => ({copy: PPTAPI.getQa().copy, concise: (PPTAPI.getQa().items.find(i=>i.id==="concise")||{}).status})')
        ck.ok('모바일 삼성 vs SK하이닉스 덱 문체 게이트 통과', mm['concise'] == 'pass' and mm['copy'].get('encoded') == 0 and mm['copy'].get('trunc') == 0 and mm['copy'].get('ai') == 0 and len(mm['copy'].get('longBullets') or []) == 0 and mm['copy'].get('dashes', 9) <= 1 and mm['copy'].get('layoutTrunc', 0) == 0, mm['copy'])
        shot(mp, 'live-08-mobile-grid.png', full=True)
        mp.evaluate('() => PPTAPI.openSlide(4)')
        mp.wait_for_timeout(500)
        ck.ok('모바일 편집기 가로 스크롤 0', scroll_ok(mp) and mp.is_visible('#editor'), mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        shot(mp, 'live-09-mobile-editor.png')
        ck.ok('모바일 테마 모달 열림', (mp.evaluate('() => PPTAPI.closeEditor()'), mp.click('#themeBtn2'), mp.wait_for_timeout(500), mp.locator('#tmSnap .tm-card').count() == 6)[3])
        shot(mp, 'live-10-mobile-theme-modal.png')

        b.close()

    ck.ok('전체 콘솔/페이지 오류 0', not errors, errors[:5])
    fails = ck.fails()
    print('\n총 %d개 검사 · 통과 %d · 실패 %d' % (len(ck.items), len(ck.items) - len(fails), len(fails)))
    with open(os.path.join(OUT, 'live_report.json'), 'w') as f:
        json.dump({'url': BASE, 'total': len(ck.items), 'failed': len(fails), 'items': ck.items}, f, ensure_ascii=False, indent=1)
    return 0 if not fails else 1


if __name__ == '__main__':
    sys.exit(main())
