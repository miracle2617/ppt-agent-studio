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
