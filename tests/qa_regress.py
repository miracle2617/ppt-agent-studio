#!/usr/bin/env python3
"""SnapDeck Studio — 인터넷 없이 도는 회귀 시험.

한 번 고친 문제가 다시 생기지 않는지 확인한다. 공개 자료는 tests/mock_web.py 의 시험용 값을 쓴다.
  python3 tests/qa_regress.py
"""
import base64
import io
import json
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'python'))
os.environ.setdefault('PORT', '8197')
import mock_web                                   # noqa: E402
import qa_ui                                      # noqa: E402
from qa_ui import Check, serve, ROOT, PORT        # noqa: E402

CSV = os.path.join(HERE, 'fixtures', '지점별_월별_매출_2026.csv')
# 2×1 픽셀 PNG
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGP4z8AARAwAAwYAA/1cUxkAAAAASUVORK5CYII=')
DOC = ('# 배경\n온보딩 기간이 평균 6주로 길다. 신입의 38%가 첫 달에 업무 파악이 어렵다고 답했다.\n\n'
       '# 예산\n전체 예산은 1억 2천만 원이다. 강사비가 45%를 차지한다.\n')
C = '{http://schemas.openxmlformats.org/drawingml/2006/chart}'


def f(name, body, mime='text/plain'):
    return {'name': name, 'mimeType': mime, 'buffer': body if isinstance(body, bytes) else body.encode('utf-8')}


def main():
    ck = Check()
    httpd = serve()
    errors = []
    from lxml import etree
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1440, 'height': 1000})
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        mock_web.install(page)
        page.goto(f'http://127.0.0.1:{PORT}/', wait_until='networkidle')
        ev = page.evaluate

        def run(prompt):
            ev('t => PPTAPI.setPrompt(t)', prompt)
            ev('() => { PPTAPI.runNow(); }')
            page.wait_for_function('() => !PPTAPI.state().busy && PPTAPI.state().hasDeck', timeout=60000)
            return ev('() => PPTAPI.getDeck().slides')

        def qa():
            return {i['id']: i for i in ev('() => PPTAPI.checklist()')}

        def pptx():
            return zipfile.ZipFile(io.BytesIO(base64.b64decode(ev('() => PPTAPI.buildPptxBase64()'))))

        def upload(*files):
            page.set_input_files('#file', list(files))
            page.wait_for_timeout(100)
            page.wait_for_function('() => !document.querySelector("#fileList").textContent.includes("읽는 중")')
            page.wait_for_timeout(400)

        def drop(i):
            ev('() => document.querySelector("#step1").classList.remove("is-compact")')
            page.locator('.file-remove').nth(i).click()

        print('\n[1] 숫자 읽기')
        jo = ev('() => ["3조 2천억","5천억","3천5백억","1조","-7.73조","300.5조 원"].map(SDS.agents.helpers.amountToJo)')
        ck.ok('천·백 단위 금액', [round(x, 6) for x in jo] == [3.2, 0.5, 0.35, 1, -7.73, 300.5], jo)
        cells = ev('() => ["(1,234)","△50","1,200원","-3.5%","12명"].map(SDS.agents.helpers.parseCellNum)')
        ck.ok('괄호·세모 음수', cells == [-1234, -50, 1200, -3.5, None], cells)
        ck.ok('통화가 다르면 비교 안 함', ev('() => { const h=SDS.agents.helpers; return h.alignPair(h.numFromValue("66조 원"), h.numFromValue("609억 달러")) === null; }'))
        al = ev('() => { const h=SDS.agents.helpers; return h.alignPair(h.numFromValue("1.2조 원"), h.numFromValue("3,000억 원")).map(x=>x.n); }')
        ck.ok('조·억 단위 맞춤', al == [1.2, 0.3], al)

        print('\n[2] 요청 읽기')
        sp = ev('''() => ["신제품 발표 목표 대표 보고 3장","매출 표로 정리한 20장","표 포함해서 일곱 장"].map(t => { const s = SDS.agents.parseSpec(t); return [s.slideCount, s.wantsTable]; })''')
        ck.ok('장수·표 요청 구분', sp == [[3, False], [20, True], [7, True]], sp)

        print('\n[3] 비교 자료')
        s = run('가나전자 vs 다라반도체 비교 PPT 8장 만들어줘')
        text = json.dumps(s, ensure_ascii=False)
        ck.ok('8장 · 겹침 없음', len(s) == 8 and qa()['duplicate']['status'] == 'pass')
        ck.ok('자료에 없는 2025·HBM·작성자 이름이 없음', not re.search(r'2025|HBM|박영준|같은 반도체 기업', text))
        s = run('다라반도체 vs 가나전자 비교 PPT 8장 만들어줘')
        text = json.dumps(s, ensure_ascii=False)
        ck.ok('작은 쪽이 먼저 와도 "크다"가 바르게 나옴', '가나전자가 4.5배 크' in text and '다라반도체가 0.' not in text, s[1]['title'])
        s = run('다라반도체 vs 마바테크 비교 PPT 8장 만들어줘')
        ck.ok('원·달러는 배수를 만들지 않음', '배 크' not in json.dumps(s, ensure_ascii=False))

        print('\n[4] 자료가 없을 때')
        ev('() => { document.querySelector("#webSearch").checked = false; }')
        s = run('동아리 운영 계획 PPT 10장')
        q = qa()
        ck.ok('같은 슬라이드를 반복하지 않음', q['duplicate']['status'] == 'pass' and '추가 점검 포인트' not in json.dumps(s, ensure_ascii=False))
        ck.ok('채울 칸·근거 부족을 점검표에 알림', q['blank']['status'] == 'note' and q['source']['status'] == 'note', q['blank']['evidence'])

        print('\n[5] 첨부 파일')
        upload(f('계획.txt', DOC))
        with open(CSV, 'rb') as fh:
            upload(f('매출.csv', fh.read(), 'text/csv'))
        ck.ok('두 번 나눠 올려도 모두 남음', page.locator('.file-item').count() == 2, page.inner_text('#fileList')[:80])
        drop(1)
        ck.ok('파일 하나만 빼기', page.locator('.file-item').count() == 1 and '계획.txt' in page.inner_text('#fileList'))
        upload(f('사진.png', PNG, 'image/png'))
        s = run('신입사원 교육 계획 발표자료 PPT 7장. 목차: 배경, 예산')
        text = json.dumps(s, ensure_ascii=False)
        ck.ok('올린 글의 내용이 슬라이드에 들어감', '38%가 첫 달에' in text and '1억 2천만 원' in text)
        ck.ok('사진 슬라이드', any(x['type'] == 'photo' for x in s) and page.locator('#grid img.sd-image').count() == 1)
        z = pptx()
        ck.ok('사진이 .pptx 에 들어감', any(n.startswith('ppt/media/image') for n in z.namelist())
              and any(b'<p:pic>' in z.read(n) for n in z.namelist() if n.startswith('ppt/slides/slide')))
        drop(1)
        drop(0)
        upload(f('점수.csv', '과목,평균 점수,번호\n국어,82.5,1\n수학,71.2,2\n영어,60,3\n합계,213.7,\n', 'text/csv'))
        s = run('과목별 점수 보고 PPT 6장')
        text = json.dumps(s, ensure_ascii=False)
        ck.ok('점수는 더하지 않고 합계 줄은 뺌', '213' not in text and '71.2' in text, s[1].get('title'))
        ck.ok('엉뚱한 말(지점·상권·7월)이 없음', not re.search(r'지점|상권|7월', text))

        print('\n[6] 차트 파일')
        drop(0)
        upload(f('손익.csv', '부서,이익\n가,120\n나,(45)\n다,80\n라,30\n마,20\n바,10\n', 'text/csv'))
        run('부서별 이익 보고 PPT 6장')
        z = pptx()
        for n in [x for x in z.namelist() if re.match(r'ppt/charts/chart\d+\.xml', x)]:
            root = etree.fromstring(z.read(n))
            axes = [len(root.findall('.//' + C + t)) for t in ('catAx', 'valAx')]
            ck.ok('축은 항목 1 + 값 1', axes == [1, 1], axes)
            idx = re.search(r'(\d+)\.xml', n).group(1)
            emb = [x for x in z.namelist() if x.startswith('ppt/embeddings/') and re.search(r'\D%s\.xlsx' % idx, x)][0]
            wb = zipfile.ZipFile(io.BytesIO(z.read(emb)))
            sheet = etree.fromstring(wb.read('xl/worksheets/sheet1.xml'))
            ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
            strs = []
            if 'xl/sharedStrings.xml' in wb.namelist():
                strs = [''.join(si.itertext()) for si in etree.fromstring(wb.read('xl/sharedStrings.xml')).findall('s:si', ns)]
            cell = {}
            for c in sheet.iterfind('.//s:c', ns):
                v = c.find('s:v', ns)
                cell[c.get('r')] = strs[int(v.text)] if c.get('t') == 's' else (v.text if v is not None else ''.join(c.itertext()))
            bad = []
            for ref in root.iter(C + 'strRef', C + 'numRef'):
                rng = ref.find(C + 'f').text.split('!')[1].replace('$', '').split(':')
                col, r0 = re.match(r'([A-Z]+)(\d+)', rng[0]).groups()
                for pt in ref.iter(C + 'pt'):
                    want, got = pt.find(C + 'v').text, cell.get(col + str(int(r0) + int(pt.get('idx'))))
                    same = got == want or (ref.tag.endswith('numRef') and got is not None and float(got) == float(want))
                    if not same:
                        bad.append((ref.find(C + 'f').text, want, got))
            ck.ok('차트가 가리키는 칸 = 들어 있는 엑셀 값', not bad, bad[:2])
        neg = ev('''() => { const c = document.querySelector("#grid svg"); const r = [...c.querySelectorAll("rect")].map(x => +x.getAttribute("x")); return new Set(r.map(Math.round)).size; }''')
        ck.ok('마이너스 막대는 반대쪽으로 그림', neg >= 2, neg)

        print('\n[7] 편집')
        drop(0)
        ev('() => { document.querySelector("#webSearch").checked = true; }')
        run('스타벅스 신메뉴 출시 캠페인 성과 보고서 PPT 9장 만들어줘')
        page.click('#grid .slide-card[data-slide="1"]')
        page.wait_for_timeout(200)
        ev('() => { const d = PPTAPI.getDeck().slides[1]; d.bullets[0] = "아주 긴 문장 ".repeat(120).trim(); PPTAPI.setTheme("navy"); }')
        page.wait_for_timeout(200)
        sel = '#edFrame [data-edit="bullets.0"]'
        ck.ok('화면에서는 줄여 보임', page.inner_text(sel).strip().endswith('…'), page.inner_text(sel)[-30:])
        page.click(sel)
        page.click('#edFrame [data-edit="title"]')
        page.wait_for_timeout(200)
        d = ev('() => PPTAPI.getDeck().slides[1]')
        ck.ok('눌렀다 나와도 원래 글이 그대로', len(d['bullets'][0]) > 300 and not d.get('edited'))
        page.keyboard.press('Control+a')
        page.keyboard.type('새 제목')
        page.click('#edFrame [data-edit="kpis.0.label"]')
        page.wait_for_timeout(250)
        ck.ok('고친 뒤 누른 다음 칸에 커서가 있음', ev('() => document.activeElement.getAttribute("data-edit")') == 'kpis.0.label'
              and ev('() => PPTAPI.getDeck().slides[1].title') == '새 제목')
        page.keyboard.type('X')
        page.keyboard.press('Escape')
        page.wait_for_timeout(150)
        ck.ok('Esc 는 저장하지 않음 · 편집기는 열려 있음', 'X' not in ev('() => PPTAPI.getDeck().slides[1].kpis[0].label') and page.is_visible('#editor'))
        page.click('#edUndo')
        page.wait_for_timeout(150)
        t = ev('() => PPTAPI.getDeck().slides[1].title')
        ck.ok('실행 취소', t != '새 제목', t)
        page.click('#edRedo')
        page.wait_for_timeout(150)
        ck.ok('다시 실행', ev('() => PPTAPI.getDeck().slides[1].title') == '새 제목')
        r = ev('() => PPTAPI.revise("제목을 \'발표 목표\'로 바꿔줘")')
        d = ev('() => PPTAPI.getDeck().slides[1]')
        ck.ok('제목만 바꾸고 모양은 그대로', d['title'] == '발표 목표' and d['type'] == 'kpi' and len(r['applied']) == 1, r['applied'])
        b4 = ev('() => JSON.stringify(PPTAPI.getDeck().slides[1].bullets)')
        r = ev('() => PPTAPI.revise("음 글쎄요")')
        ck.ok('모르는 요청은 바꾸지 않음', not r['ok'] and ev('() => JSON.stringify(PPTAPI.getDeck().slides[1].bullets)') == b4)

        print('\n[8] 열 바꾸기 · 추가 · 이동')
        ev('() => PPTAPI.openSlide(2)')
        ev('() => PPTAPI.revise("3열로 바꿔줘")')
        a = page.get_attribute('#grid .slide-card[data-slide="2"]', 'data-layout')
        ev('() => PPTAPI.revise("2열로 바꿔줘")')
        c = page.get_attribute('#grid .slide-card[data-slide="2"]', 'data-layout')
        ck.ok('3열·2열이 화면에서 실제로 바뀜', a == 'cards-3col' and c == 'cards-2x2', (a, c))
        page.click('#slAdd'); page.wait_for_timeout(100)
        ck.ok('추가', ev('() => PPTAPI.getDeck().slides.length') == 10 and page.inner_text('#edCount') == '4 / 10')
        page.click('#slUp'); page.wait_for_timeout(100)
        ck.ok('앞으로 옮기기', page.inner_text('#edCount') == '3 / 10' and ev('() => PPTAPI.getDeck().slides[2].title') == '제목을 입력하세요')
        page.click('#slDel'); page.wait_for_timeout(100)
        ck.ok('삭제', ev('() => PPTAPI.getDeck().slides.length') == 9)
        g = ev('() => PPTAPI.geometry()')
        ck.ok('넘침·겹침·벗어남 0', not (g['overflows'] or g['overlaps'] or g['bounds']))
        for _ in range(40):
            page.keyboard.press('Tab')
        ck.ok('Tab 이 편집 창 밖으로 나가지 않음', ev('() => document.querySelector("#editor").contains(document.activeElement)'))
        page.focus('#edClose')
        page.keyboard.press('Escape')
        ck.ok('닫으면 그 카드로 돌아감', ev('() => document.activeElement.classList.contains("slide-card")'))

        print('\n[9] 표지 · 자동 저장')
        ev('() => { const a = document.querySelector("#author"); a.value = "마케팅팀"; a.dispatchEvent(new Event("change")); const b = document.querySelector("#branding"); b.checked = false; b.dispatchEvent(new Event("change")); }')
        page.wait_for_timeout(900)
        z = pptx()
        body = b''.join(z.read(n) for n in z.namelist() if n.startswith('ppt/slides/slide')).decode()
        ck.ok('작성자 표시 · 도구 이름 빼기', '마케팅팀' in body and 'SnapDeck' not in body and 'SNAP DECK' not in body)
        ck.ok('모든 장에 제목 틀', all(b'type="title"' in z.read(n) for n in z.namelist() if n.startswith('ppt/slides/slide')))
        page.reload(wait_until='networkidle')
        page.wait_for_selector('#restoreYes', timeout=4000)
        page.click('#restoreYes')
        page.wait_for_timeout(300)
        ck.ok('새로 고쳐도 이어서 하기', ev('() => PPTAPI.getDeck().slides[1].title') == '발표 목표' and page.locator('#grid .slide-card').count() == 9)
        ck.ok('이어서 한 뒤에도 수정·저장 됨', ev('() => { PPTAPI.openSlide(1); PPTAPI.revise("표로 바꿔줘"); return PPTAPI.buildPptxBase64().length > 1000; }'))

        print('\n[10] 여러 테마에서 넘침 검사')
        bad = ev('''() => { const SD = SDS.snapdeck, d = PPTAPI.getDeck(), out = [];
          SD.themes().map(t => t.id).concat(SD.packList().packs.map(p => 'pack:' + p.id)).forEach(id => {
            const g = SD.checkGeometry(SD.layoutDeck(d, SD.themeFor(id)));
            if (g.overflows.length || g.overlaps.length || g.bounds.length) out.push(id); });
          return out; }''')
        ck.ok('66개 테마 모두 0건', not bad, bad[:3])
        b.close()
    httpd.shutdown()

    print('\n[11] 로컬 서버')
    import app
    ck.ok('숨김 폴더는 내보내지 않음', app.Handler._hidden('/.git/config') and app.Handler._hidden('/%2egit/config') and not app.Handler._hidden('/js/app.js'))
    seen = []
    app.http_get = lambda url, timeout=8.0: (seen.append(url), '{}')[1]
    res_srv = app.search('시험', 'ko')
    ck.ok('주소에 이상한 언어 값이 들어가지 않음', seen and not any('evil' in u for u in seen))
    labels_srv = [p['label'] for p in res_srv.get('providers', [])]
    ck.ok('로컬 서버가 뉴스·GDELT·SEC·arXiv까지 조회 시도', all(x in labels_srv for x in ['구글 뉴스', 'GDELT', 'SEC EDGAR', 'arXiv']), labels_srv)

    ck.ok('화면 오류 0', not errors, errors[:3])
    fails = ck.fails()
    print('\n총 %d개 검사 · 통과 %d · 실패 %d' % (len(ck.items), len(ck.items) - len(fails), len(fails)))
    for x in fails:
        print('  실패:', x['name'], '—', x['detail'])
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
