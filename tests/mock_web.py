"""인터넷 없이 시험하기 위한 가짜 공개 자료 응답.

여기 있는 회사와 숫자는 모두 시험용으로 지어낸 값이다. 앱에는 들어가지 않는다.
  from mock_web import install
  install(page)      # page.goto 전에 부른다
"""
import json
import urllib.parse

KRW, USD = 'Q202040', 'Q4917'
#          매출, 영업이익, 순이익, 직원 수, 설립, 통화, 기준 연도
COMPANIES = {
    '가나전자': ('Q900001', 300.5e12, 32.7e12, 34.4e12, 129000, 1969, KRW, 2024),
    '다라반도체': ('Q900002', 66.2e12, 23.5e12, 19.8e12, 32000, 1983, KRW, 2024),
    '마바테크': ('Q900003', 60.9e9, 33.0e9, 29.8e9, 29600, 1993, USD, 2024),
}
PAGES = {
    '스타벅스': '스타벅스는 시험용 글에서 1971년에 문을 연 커피 전문점이다. 여러 나라에 매장을 두고 커피와 음료를 판매한다.\n'
              '== 매장 현황 ==\n2015년 매장 수는 23043개로 집계되었다고 이 글은 적는다. 2020년 매장 수는 32660개로 집계되었다고 적는다. 2024년 매장 수는 40199개로 집계되었다고 적는다.\n'
              '== 재무 ==\n2024년 매출은 361억 달러로 집계되었다고 이 시험용 글은 적는다. 영업이익은 54억 달러로 집계되었다고 함께 적는다.\n'
              '== 멤버십 ==\n리워드 멤버십 회원은 3430만 명으로 집계되었다고 이 시험용 글은 적는다. 회원은 별을 모아 음료로 바꿀 수 있다고 설명한다.\n'
              '== 제품 ==\n계절마다 새로운 음료를 내놓으며 커피와 차와 디저트를 함께 판매한다고 이 시험용 글은 설명한다.\n',
    '반도체': '반도체는 전기가 잘 통하는 물질과 통하지 않는 물질의 중간 성질을 가진 물질이라고 이 시험용 글은 설명한다.\n'
             '== 시장 ==\n세계 반도체 시장 규모는 6270억 달러로 집계되었다고 이 시험용 글은 적는다. 전년보다 19.1% 성장했다고 함께 적는다.\n'
             '== 산업 ==\nDRAM 시장 점유율은 가나전자 41%, 다라반도체 35%로 집계되었다고 이 시험용 글은 적는다.\n'
             '== 기술 ==\n회로를 더 가늘게 그리는 기술과 여러 층으로 쌓는 기술이 함께 발전하고 있다고 이 시험용 글은 설명한다.\n',
}
for _n, _c in COMPANIES.items():
    PAGES[_n] = (f'{_n}는 시험용으로 지어낸 회사이며 {_c[5]}년에 설립되었다고 적혀 있다. 여러 제품을 만들어 판매한다고 설명한다.\n'
                 f'== 사업 ==\n{_n}의 주요 사업은 부품 제조와 판매이며 직원은 {_c[4]}명으로 집계되었다고 이 시험용 글은 적는다.\n')


def _amount(v, unit, year):
    return {'rank': 'normal', 'mainsnak': {'snaktype': 'value', 'datavalue': {'value': {
        'amount': '+%d' % v, 'unit': 'http://www.wikidata.org/entity/' + unit if unit else '1'}}},
        'qualifiers': {'P585': [{'datavalue': {'value': {'time': '+%d-00-00T00:00:00Z' % year}}}]}}


def _entity(name):
    q, rev, op, net, emp, born, cur, year = COMPANIES[name]
    return q, {'labels': {'ko': {'value': name}}, 'descriptions': {'ko': {'value': '시험용 기업'}}, 'claims': {
        'P2139': [_amount(rev, cur, year)], 'P3362': [_amount(op, cur, year)], 'P2295': [_amount(net, cur, year)],
        'P1128': [_amount(emp, '', year)],
        'P571': [{'rank': 'normal', 'mainsnak': {'snaktype': 'value', 'datavalue': {'value': {'time': '+%d-01-01T00:00:00Z' % born}}}}]}}


def _pick(term, names):
    return [n for n in names if n in term or term in n]


def respond(url):
    u = urllib.parse.urlparse(url)
    q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
    host = u.netloc
    if host == 'ko.wikipedia.org':
        if q.get('list') == 'search':
            return {'query': {'search': [{'title': t} for t in _pick(q['srsearch'], PAGES)]}}
        t = q.get('titles', '')
        if t in PAGES:
            return {'query': {'pages': {'1': {'title': t, 'extract': PAGES[t], 'fullurl': 'https://ko.wikipedia.org/wiki/' + urllib.parse.quote(t)}}}}
        return {'query': {'pages': {'-1': {'title': t, 'missing': ''}}}}
    if host == 'en.wikipedia.org':
        return {'query': {'search': [], 'pages': {'-1': {'missing': ''}}}}
    if host == 'www.wikidata.org':
        if q.get('action') == 'wbsearchentities':
            return {'search': [{'id': COMPANIES[n][0], 'label': n, 'description': '시험용 기업', 'concepturi': 'http://www.wikidata.org/entity/' + COMPANIES[n][0]}
                               for n in _pick(q['search'], COMPANIES)]}
        ents = {}
        for i in q.get('ids', '').split('|'):
            if i == KRW: ents[i] = {'labels': {'ko': {'value': '대한민국 원'}}}
            elif i == USD: ents[i] = {'labels': {'ko': {'value': '미국 달러'}}}
            else:
                for n in COMPANIES:
                    if COMPANIES[n][0] == i: ents[i] = _entity(n)[1]
        return {'entities': ents}
    if host == 'api.worldbank.org':
        v = 1.87e12 if 'NY.GDP.MKTP.CD' in u.path else 2.0
        return [{}, [{'date': '2024', 'value': v}]]
    if host == 'api.openalex.org': return {'results': []}
    if host == 'api.crossref.org': return {'message': {'items': []}}
    if host == 'hn.algolia.com': return {'hits': []}
    return {}


def install(page):
    def handle(route):
        url = route.request.url
        if url.startswith('http://127.0.0.1') or url.startswith('data:') or url.startswith('blob:'):
            route.continue_()
            return
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                      body=json.dumps(respond(url), ensure_ascii=False))
    page.route('**/*', handle)
