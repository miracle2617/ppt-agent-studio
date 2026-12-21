#!/usr/bin/env python3
"""README·검증용 화면 캡처 — 실제 앱(로컬 서버 또는 인자로 준 URL)을 Playwright 로 구동해 찍는다.

  python3 tests/shots.py [base_url]
"""
import functools
import http.server
import os
import socketserver
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'screenshots')
PORT = int(os.environ.get('PORT', '8198'))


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


def shot(page, name, full=False):
    path = os.path.join(OUT, name)
    page.screenshot(path=path, full_page=full)
    print('  shot', name)
    return path


def main():
    os.makedirs(OUT, exist_ok=True)
    local = len(sys.argv) < 2
    if local:
        httpd = serve()
        base = f'http://127.0.0.1:{PORT}/'
    else:
        base = sys.argv[1] if sys.argv[1].endswith('/') else sys.argv[1] + '/'
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1.5)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.goto(base, wait_until='networkidle')
        page.wait_for_timeout(400)
        shot(page, '01-home.png', full=True)

        # 스타벅스 캠페인 성과 9장
        page.evaluate('() => PPTAPI.setPrompt("스타벅스 신메뉴 출시 캠페인 성과 보고서 PPT 9장 만들어줘")')
        page.wait_for_timeout(200)
        shot(page, '02-home-ready.png', full=False)
        page.click('#runBtn')
        page.wait_for_timeout(900)
        shot(page, '03-agents-running.png', full=False)
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        page.wait_for_timeout(900)
        shot(page, '04-result-grid.png', full=True)
        # 그리드 뷰 영역만
        page.locator('.workspace-grid').scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        shot(page, '05-grid-and-checklist.png', full=False)

        # 편집기 — KPI 슬라이드
        page.evaluate('() => PPTAPI.openSlide(1)')
        page.wait_for_timeout(500)
        shot(page, '06-editor-kpi.png', full=False)
        # 편집기 — 표 슬라이드 + 자연어 수정
        page.evaluate('() => PPTAPI.openSlide(3)')
        page.wait_for_timeout(400)
        shot(page, '07-editor-table.png', full=False)
        page.fill('#reviseInput', '막대 차트 추가해줘')
        page.click('#reviseBtn')
        page.wait_for_timeout(600)
        shot(page, '08-editor-revised-chart.png', full=False)
        # 줄이기
        page.fill('#reviseInput', '핵심만 남기고 텍스트 줄여줘')
        page.click('#reviseBtn')
        page.wait_for_timeout(500)
        page.evaluate('() => PPTAPI.closeEditor()')
        page.wait_for_timeout(300)

        # 테마 모달 + 디자인 팩 적용
        page.click('#themeBtn2')
        page.wait_for_timeout(600)
        shot(page, '09-theme-modal.png', full=False)
        page.evaluate('() => { document.querySelector("#packSearch").value = "컨설팅"; document.querySelector("#packSearch").dispatchEvent(new Event("input")); }')
        page.wait_for_timeout(300)
        shot(page, '10-theme-modal-packs.png', full=False)
        page.click('#themeClose')
        page.wait_for_timeout(200)
        page.evaluate('() => PPTAPI.setTheme("pack:ppt-consulting-precision-grid")')
        page.wait_for_timeout(700)
        shot(page, '11-pack-theme-grid.png', full=True)
        page.evaluate('() => PPTAPI.setTheme("navy")')
        page.wait_for_timeout(600)
        shot(page, '12-navy-theme-grid.png', full=False)
        page.evaluate('() => PPTAPI.setTheme("pack:ppt-dark-tech")')
        page.wait_for_timeout(600)
        shot(page, '12b-dark-pack-grid.png', full=False)
        page.evaluate('() => PPTAPI.setTheme("burgundy")')
        page.wait_for_timeout(300)

        # 실제 다운로드 확인
        with page.expect_download(timeout=15000) as dl:
            page.click('#downloadBtn')
        d = dl.value
        dpath = os.path.join(ROOT, 'tests', 'out', 'pptx', 'download_check.pptx')
        os.makedirs(os.path.dirname(dpath), exist_ok=True)
        d.save_as(dpath)
        print('  download:', d.suggested_filename, os.path.getsize(dpath), 'bytes')

        # 모바일 390px
        m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = m.new_page()
        mp.on('pageerror', lambda e: errors.append('mobile pageerror: ' + str(e)))
        mp.on('console', lambda msg: errors.append('mobile console: ' + msg.text) if msg.type == 'error' else None)
        mp.goto(base, wait_until='networkidle')
        mp.wait_for_timeout(400)
        shot(mp, '13-mobile-home.png', full=True)
        print('  mobile home scrollWidth/innerWidth:',
              mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        mp.evaluate('() => PPTAPI.setPrompt("삼성전자 vs SK하이닉스 비교 PPT 8장 만들어줘")')
        mp.evaluate('() => PPTAPI.runNow()')
        mp.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
        mp.wait_for_timeout(800)
        shot(mp, '14-mobile-grid.png', full=True)
        print('  mobile result scrollWidth/innerWidth:',
              mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))
        mp.evaluate('() => PPTAPI.openSlide(4)')
        mp.wait_for_timeout(500)
        shot(mp, '15-mobile-editor.png', full=False)
        print('  mobile editor scrollWidth/innerWidth:',
              mp.evaluate('() => [document.documentElement.scrollWidth, window.innerWidth]'))

        # 첨부 CSV 화면
        page.evaluate('() => location.reload()')
        page.wait_for_load_state('networkidle')
        page.set_input_files('#file', os.path.join(ROOT, 'tests', 'fixtures', '지점별_월별_매출_2026.csv'))
        page.wait_for_timeout(1200)
        page.evaluate('() => PPTAPI.setPrompt("지점별 상반기 매출 자료로 성과 보고 PPT 9장 만들어줘. 매출 합계, 상위 지점, 하반기 개선안 포함")')
        shot(page, '16-attach-home.png', full=True)
        page.evaluate('() => PPTAPI.runNow()')
        page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=120000)
        page.wait_for_timeout(800)
        shot(page, '17-attach-result.png', full=True)

        b.close()
    if local:
        httpd.shutdown()
    print('콘솔/페이지 오류:', errors or '없음')
    return 0 if not errors else 1


if __name__ == '__main__':
    sys.exit(main())
