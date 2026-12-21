#!/usr/bin/env python3
"""개발용 스모크 — 로컬 정적 서버를 띄우고 Playwright 로 앱을 실제 구동한다."""
import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8177'))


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


def main():
    httpd = serve()
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 1440, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        print('title:', pg.title())
        print('modules:', pg.evaluate("() => ({snapdeck: !!window.SDS, pptx: !!(SDS&&SDS.pptx), agents: !!(SDS&&SDS.agents), themes: SDS.snapdeck.themes().length, packs: SDS.snapdeck.packList().packs.length})"))
        which = sys.argv[1] if len(sys.argv) > 1 else 'starbucks'
        prompt = {
            'starbucks': '스타벅스 신메뉴 출시 캠페인 성과 보고서 PPT 9장 만들어줘',
            'compare': '삼성전자 vs SK하이닉스 비교 PPT 8장 만들어줘',
            'attach': '지점별 상반기 매출 자료로 성과 보고 PPT 9장 만들어줘. 매출 합계, 상위 지점, 하반기 개선안 포함',
            'market': '2026년 반도체 시장 동향과 주요 기업 전략 PPT 10장 만들어줘',
        }[which]
        pg.evaluate('(t) => PPTAPI.setPrompt(t)', prompt)
        if which == 'attach':
            pg.set_input_files('#file', os.path.join(ROOT, 'tests', 'fixtures', '지점별_월별_매출_2026.csv'))
            pg.wait_for_timeout(1500)
        t0 = time.time()
        pg.evaluate('() => PPTAPI.runNow()')
        pg.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=120000)
        print('run took %.1fs' % (time.time() - t0))
        info = pg.evaluate('''() => {
          const d = PPTAPI.getDeck(), sp = PPTAPI.getSpec(), qa = PPTAPI.getQa(), r = PPTAPI.getResearch(), g = PPTAPI.geometry();
          return {
            spec: {topic: sp.topic, title: sp.title, count: sp.slideCount, purpose: sp.purpose.id, compare: sp.compare, must: sp.mustInclude.map(m=>m.keyword)},
            deck: {title: d.title, theme: d.themeId, slides: d.slides.map(s => ({type: s.type, cols: s.cols, title: s.title, kpis: s.kpis && s.kpis.map(k=>k.value+(k.unit||'')), cards: s.cards && s.cards.length, chart: s.chart && {type:s.chart.type, cats:s.chart.cats, series:s.chart.series.map(x=>x.name+':'+x.values.join(','))}, rows: s.table && s.table.rows.length, timeline: s.timeline && s.timeline.length}))},
            layouts: PPTAPI.layouts(),
            geo: {bounds: g.bounds.length, overlaps: g.overlaps.length, overflows: g.overflows.length, detail: g.overlaps.slice(0,3).concat(g.overflows.slice(0,3))},
            qa: {summary: qa.summary, items: qa.items.map(i=>i.status+' | '+i.label+' | '+i.evidence)},
            research: {figures: (r.figures||[]).length, sources: (r.sources||[]).length, compare: r.compare && r.compare.rows.length, gaps: r.gaps, attachments: {tables: r.attachments.tables.length, stats: r.attachments.stats.length}},
            checklistDom: document.querySelectorAll('#checklist .check-item').length,
            slideCards: document.querySelectorAll('#grid .slide-card').length,
            events: PPTAPI.getEvents().length
          };
        }''')
        print(json.dumps(info, ensure_ascii=False, indent=1)[:9000])
        print('errors:', errors[:10])
        b.close()
        httpd.shutdown()
        return 0 if not errors else 1


if __name__ == '__main__':
    sys.exit(main())
