#!/usr/bin/env python3
"""앱이 브라우저에서 실제로 만든 .pptx 를 꺼내 tests/out/pptx/ 에 저장한다.

  python3 tests/export_pptx.py

시나리오: (1) 스타벅스 신메뉴 캠페인 성과 9장 (2) 삼성전자 vs SK하이닉스 8장
        (3) 첨부 CSV 기반 지점 매출 9장 (4) 테마 변경 후 스타벅스 (Design-Diversity 팩)
        (5) 부분 수정(차트 변환·축약·재생성) 후 스타벅스
"""
import base64
import functools
import http.server
import json
import os
import socketserver
import sys
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'out', 'pptx')
PORT = int(os.environ.get('PORT', '8196'))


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
    os.makedirs(OUT, exist_ok=True)
    httpd = serve()
    from playwright.sync_api import sync_playwright
    errors = []

    def save(page, filename):
        b64 = page.evaluate('() => PPTAPI.buildPptxBase64()')
        data = base64.b64decode(b64)
        path = os.path.join(OUT, filename)
        with open(path, 'wb') as f:
            f.write(data)
        meta = page.evaluate('''() => {
          const d = PPTAPI.getDeck(), g = PPTAPI.geometry(), qa = PPTAPI.getQa();
          return {title: d.title, theme: d.themeId, slides: d.slides.length,
                  layouts: d.slides.map(s => s.type),
                  format: d.format ? d.format.id : null,
                  notes: d.slides.map(s => !!(s.notes && s.coaching)).filter(Boolean).length,
                  geo: {
                    bounds: g.bounds.length,
                    overlaps: g.overlaps.length,
                    overflows: g.overflows.length
                  },
                  qa: qa.summary};
        }''')
        meta['file'] = filename
        meta['bytes'] = len(data)
        print(f'  saved {filename:44s} {len(data)/1024:8.1f} KB  slides={meta["slides"]} theme={meta["theme"]} geo={meta["geo"]} qa={meta["qa"]}')
        return meta

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        if os.environ.get('OFFLINE') == '1':
            sys.path.insert(0, os.path.join(ROOT, 'tests'))
            from mock_web import install
            install(page)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')

        def run(prompt, files=None):
            page.evaluate('() => PPTAPI.setPrompt("")')
            page.evaluate('() => { const b=document.getElementById("resetBtn"); }')
            page.evaluate('(t) => PPTAPI.setPrompt(t)', prompt)
            if files:
                page.set_input_files('#file', files)
                page.wait_for_timeout(1200)
            page.evaluate('() => PPTAPI.runNow()')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=180000)
            page.wait_for_timeout(300)

        def reset():
            page.reload(wait_until='networkidle')

        results = []

        # 1) 스타벅스 캠페인 성과 9장
        print('[1] 스타벅스 신메뉴 출시 캠페인 성과 9장')
        run('스타벅스 신메뉴 출시 캠페인 성과 보고서 PPT 9장 만들어줘')
        results.append(save(page, '01_스타벅스_캠페인성과_9장.pptx'))

        # 4) 테마 변경(내용 유지) — 네이비 → 디자인 팩
        print('[4] 테마 변경 후 (내용 유지)')
        page.evaluate('() => { window.__titles = JSON.stringify(PPTAPI.getDeck().slides.map(s => s.title)); }')
        page.evaluate('() => PPTAPI.setTheme("navy")')
        page.wait_for_timeout(300)
        results.append(save(page, '04a_스타벅스_네이비테마_9장.pptx'))
        page.evaluate('() => PPTAPI.setTheme("pack:ppt-consulting-precision-grid")')
        page.wait_for_timeout(300)
        results.append(save(page, '04b_스타벅스_디자인팩_9장.pptx'))
        page.evaluate('() => PPTAPI.setTheme("pack:ppt-dark-tech")')
        page.wait_for_timeout(300)
        results.append(save(page, '04c_스타벅스_다크팩_9장.pptx'))
        # 내용이 테마 변경으로 바뀌지 않았는지 확인
        same = page.evaluate('''() => { const d = PPTAPI.getDeck(); return d.themeId === 'pack:ppt-dark-tech' && d.slides.length === 9 && JSON.stringify(d.slides.map(s => s.title)) === window.__titles; }''')
        print('   테마 변경(팩·다크) 후 내용 유지:', same)

        # 5) 부분 수정 후 다시 저장 (원래 테마로)
        print('[5] 부분 수정 후')
        page.evaluate('() => PPTAPI.setTheme("burgundy")')
        page.wait_for_timeout(200)
        page.evaluate('() => PPTAPI.editSlidePath(0, "subtitle", "공개 자료 기반으로 점검한 스타벅스 신메뉴 캠페인 성과와 4주 실행안")')
        page.evaluate('() => PPTAPI.openSlide(3)')
        page.wait_for_timeout(200)
        r1 = page.evaluate('() => PPTAPI.revise("핵심만 남기고 텍스트 줄여줘")')
        r2 = page.evaluate('() => PPTAPI.revise("막대 차트 추가해줘")')
        r3 = page.evaluate('() => PPTAPI.revise("레이아웃 바꿔줘")')
        r4 = page.evaluate('() => PPTAPI.regenerate()')
        page.wait_for_timeout(200)
        page.evaluate('() => PPTAPI.closeEditor()')
        print('   revise1:', r1.get('applied'), '| revise2:', r2.get('applied'), '| revise3:', r3.get('applied'), '| regen:', r4.get('note'))
        results.append(save(page, '05_스타벅스_편집후_9장.pptx'))
        reset()

        # 2) 삼성전자 vs SK하이닉스 8장
        print('[2] 삼성전자 vs SK하이닉스 비교 8장')
        run('삼성전자 vs SK하이닉스 비교 PPT 8장 만들어줘')
        results.append(save(page, '02_삼성전자_vs_SK하이닉스_8장.pptx'))
        # 표 슬라이드에 차트 변환 테스트 후 원복 가능한지
        page.evaluate('() => PPTAPI.openSlide(3)')
        page.wait_for_timeout(150)
        r5 = page.evaluate('() => PPTAPI.revise("도넛 차트로 바꿔줘")')
        print('   표→도넛 차트 변환:', r5.get('applied'))
        page.evaluate('() => PPTAPI.closeEditor()')
        results.append(save(page, '02b_삼성전자_vs_SK하이닉스_차트변환.pptx'))
        reset()

        # 3) 첨부 CSV 기반 지점 매출 9장
        print('[3] 첨부 CSV 기반 지점 매출 9장')
        run('지점별 상반기 매출 자료로 성과 보고 PPT 9장 만들어줘. 매출 합계, 상위 지점, 하반기 개선안 포함',
            [os.path.join(ROOT, 'tests', 'fixtures', '지점별_월별_매출_2026.csv')])
        results.append(save(page, '03_지점매출_첨부파일_9장.pptx'))

        # 6) 6대 발표 포맷 (+ 슬라이드별 발표자 노트·발표 지침)
        fmt_runs = [
            ('ted', '스타벅스 신메뉴 출시 캠페인 성과에 대한 전체 PPT를 슬라이드별로 만들어줘. 제목, 핵심, 예시, 데이터, 비유, 시각자료 제안과 CTA 마무리까지 넣어줘. TED강연처럼 구성해줘', '06_포맷_ted_9장.pptx'),
            ('deep_research', '심층 리서치로 "반도체"에 대한 PPT를 만들어 줘. 실제 통계, 사례 연구, 전문가 인용구, 예시를 넣고 신뢰할 수 있는 출처와 참고 문헌까지 포함해 설득력 있게 구성해 줘', '07_포맷_deep_research_9장.pptx'),
            ('eli10', '초보자용 "반도체" PPT를 만들어줘. 복잡한 개념을 쉬운 설명, 비유, 단계별 논리로 풀어 10살 아이도 이해할 만큼 명확하게 구성해 줘', '08_포맷_eli10_9장.pptx'),
            ('pitch', '내 비즈니스 "반려동물 원격 진료 구독 플랫폼"의 투자자용 피치덱을 만들어 줘. 문제, 해결책, 시장 규모, 제품, 수익 모델, 경쟁 우위, 재무 예측, 팀 소개와 최종 발표 대본까지 포함해 줘', '09_포맷_pitch_11장.pptx'),
            ('corporate', '스타벅스에 대한 공식 기업용 PPT를 만들어 줘. 전문적인 어조로 차트, 표, SWOT 분석, 트렌드, 전망과 데이터 기반 제안까지 넣어 이사회 보고용으로 구상해 줘', '10_포맷_corporate_9장.pptx'),
            ('storytelling', '후킹, 갈등, 여정, 인사이트, 변화 CTA 구조로 "스타벅스" PPT를 감성적이고 설득력 있게 만들어 줘', '11_포맷_storytelling_9장.pptx'),
        ]
        for fid, pr, fname in fmt_runs:
            print('[6] 발표 포맷 ' + fid)
            reset()
            run(pr)
            results.append(save(page, fname))

        browser.close()
    httpd.shutdown()
    with open(os.path.join(OUT, 'export_meta.json'), 'w') as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    print('\n콘솔/페이지 오류:', errors or '없음')
    return 0 if not errors else 1


if __name__ == '__main__':
    sys.exit(main())
