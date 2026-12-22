#!/usr/bin/env python3
"""SnapDeck Studio — 로컬 실행기

  python3 python/app.py --port 8080            # GitHub Pages 와 같은 정적 앱을 로컬에서 연다

저장소 루트를 그대로 서빙하므로 브라우저에서는 http://127.0.0.1:8080/ 이 앱이다.
같은 서버가 /api/search 를 열어 두므로, 브라우저 CORS 로는 닿지 않는 구글 뉴스까지
검색해 문서에 넣는다. (앱은 X-Docauto-Search: 1 헤더를 보고 이 경로를 쓸지 정한다.)
"""
import argparse
import concurrent.futures
import datetime
import functools
import html
import http.server
import io
import json
import os
import re
import socketserver
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

UA = 'ppt-agent-studio/1.0 (local search; +https://github.com/miracle2617/ppt-agent-studio)'
CACHE = {}
CACHE_TTL = 600
CACHE_MAX = 200
LANGS = ('ko', 'en')
DART_KEY = os.environ.get('DART_API_KEY', '').strip()


# --------------------------------------------------------------------- HTTP
def http_get(url: str, timeout: float = 8.0) -> str:
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json, text/xml, text/html;q=0.8'})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        raw = res.read()
    for enc in ('utf-8', 'euc-kr', 'cp949'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', 'replace')


def http_get_bytes(url: str, timeout: float = 8.0) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json, text/xml, text/html;q=0.8'})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return res.read()


def get_json(url: str, timeout: float = 8.0):
    return json.loads(http_get(url, timeout))


# ----------------------------------------------------------------- 수치 추출
UNIT = re.compile(r'(%|％|퍼센트|조|억|만|천|달러|원|엔|위안|유로|명|개|건|대|톤|배|포인트)')
VALUE = re.compile(r'([0-9][0-9,.]*)\s*(%|％|퍼센트|조|억|만|천|달러|원|엔|위안|유로|명|개|건|대|톤|배|포인트)')
HINT = re.compile(r'(점유율|규모|매출|성장|생산|수출|수입|투자|판매|비중|증가|감소|전망|상승|하락|market|revenue|share|growth|billion|million)', re.I)
WEAK = {'시장', '기업', '산업', '동향', '전망', '현황', '규모', '자료', '보고서', '분석', '조사'}


def sentences(text: str):
    parts = re.split(r'(?<=[.!?。])\s+|\n+', text or '')
    return [p.strip() for p in parts if p.strip()]


def figures_from(text: str, source: dict, cap: int = 4, keywords=None):
    words = [w for w in (keywords or []) if len(str(w)) >= 2]
    out = []
    for sent in sentences(text):
        if len(sent) < 14 or len(sent) > 200:
            continue
        if not VALUE.search(sent):
            continue
        nums = re.findall(r'[0-9][0-9,.]*', sent)
        if not any(len(n.replace(',', '').replace('.', '')) >= 2 for n in nums):
            continue
        score = sum((1 if w in WEAK else 3) for w in words if w in sent) + (1 if HINT.search(sent) else 0)
        if score < 2:
            continue
        m = VALUE.search(sent)
        out.append({
            'label': sent[:118],
            'value': (m.group(1) + m.group(2)) if m else nums[0],
            'source': source.get('title', ''),
            'url': source.get('url', ''),
            'provider': source.get('provider', ''),
            '_score': score,
        })
    out.sort(key=lambda x: -x['_score'])
    for item in out:
        item.pop('_score', None)
    return out[:cap]


# ------------------------------------------------------------------ Wikipedia
def wiki_search(lang: str, q: str, limit: int = 3):
    url = ('https://%s.wikipedia.org/w/api.php?action=query&list=search&srsearch=%s'
           '&srlimit=%d&srnamespace=0&format=json' % (lang, urllib.parse.quote(q), limit))
    data = get_json(url)
    return [x['title'] for x in (data.get('query', {}).get('search') or [])]


def wiki_page(lang: str, title: str):
    url = ('https://%s.wikipedia.org/w/api.php?action=query&prop=extracts|info&explaintext=1'
           '&exsectionformat=plain&redirects=1&inprop=url&titles=%s&format=json'
           % (lang, urllib.parse.quote(title)))
    data = get_json(url)
    pages = data.get('query', {}).get('pages') or {}
    page = next(iter(pages.values()), None)
    if not page or 'missing' in page or not page.get('extract'):
        return None
    return {
        'title': page.get('title') or title,
        'url': page.get('fullurl') or 'https://%s.wikipedia.org/wiki/%s' % (lang, urllib.parse.quote(title)),
        'text': page['extract'],
        'lang': lang,
    }


# --------------------------------------------------------------- Google 뉴스
def google_news(q: str, lang: str = 'ko'):
    hl, gl, ceid = ('ko', 'KR', 'KR:ko') if lang == 'ko' else ('en-US', 'US', 'US:en')
    url = 'https://news.google.com/rss/search?q=%s&hl=%s&gl=%s&ceid=%s' % (urllib.parse.quote(q), hl, gl, ceid)
    raw = http_get(url, timeout=9)
    root = ET.fromstring(raw)
    items = []
    for node in root.iter('item'):
        title = (node.findtext('title') or '').strip()
        link = (node.findtext('link') or '').strip()
        pub = (node.findtext('pubDate') or '').strip()
        source = node.findtext('source') or ''
        if not title or not link:
            continue
        date = ''
        m = re.search(r'(\d{1,2})\s+(\w{3})\s+(\d{4})', pub)
        if m:
            months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
            mon = months.index(m.group(2)) + 1 if m.group(2) in months else 0
            if mon:
                date = '%s-%02d-%02d' % (m.group(3), mon, int(m.group(1)))
        items.append({
            'provider': '뉴스' + ('(%s)' % html.unescape(source) if source else ''),
            'title': html.unescape(title),
            'url': link,
            'snippet': ('구글 뉴스 · ' + html.unescape(source)).strip(' ·'),
            'date': date,
        })
    return items[:6]


# -------------------------------------------------------------- GDELT 뉴스
# 브라우저 CORS 가 막혀 있어(정적 GitHub Pages) 로컬 서버에서만 부른다.
def gdelt(q: str, lang: str = 'ko'):
    query = q if lang != 'en' else q
    url = ('https://api.gdeltproject.org/api/v2/doc/doc?query=%s&mode=artlist&maxrecords=8&format=json&sort=hybridrel'
           % urllib.parse.quote(query))
    try:
        data = get_json(url, timeout=10)
    except urllib.error.HTTPError as exc:
        raise RuntimeError('HTTP %d · GDELT 호출 제한(5초당 1회) 또는 일시 오류' % exc.code)
    out = []
    for a in (data.get('articles') or []):
        title = html.unescape((a.get('title') or '').strip())
        link = (a.get('url') or '').strip()
        if not title or not link:
            continue
        sd = a.get('seendate') or ''
        m = re.match(r'(\d{4})(\d{2})(\d{2})', sd)
        date = '%s-%s-%s' % m.groups() if m else ''
        dom = a.get('domain') or ''
        out.append({
            'provider': 'GDELT' + ('(%s)' % dom if dom else ''),
            'title': title,
            'url': link,
            'snippet': ('GDELT 뉴스 · ' + dom).strip(' ·'),
            'date': date,
        })
    return out[:6]


# ------------------------------------------------------------ SEC EDGAR 공시
# efts.sec.gov 전체검색 — 브라우저 CORS 가 막혀 로컬 서버에서만 부른다.
def sec_filings(q: str):
    tokens = [w for w in re.findall(r'[A-Za-z0-9][A-Za-z0-9.&\-]{1,}', q) if len(w) >= 3]
    if not tokens:
        return []
    phrase = '"%s"' % ' '.join(tokens[:3])
    url = 'https://efts.sec.gov/LATEST/search-index?q=%s' % urllib.parse.quote(phrase)
    data = get_json(url, timeout=12)
    hits = (((data.get('hits') or {}).get('hits')) or [])[:5]
    out = []
    for h in hits:
        src = h.get('_source') or {}
        names = src.get('display_names') or []
        form = src.get('form') or src.get('root_forms') or ''
        date = (src.get('file_date') or '')[:10]
        hd = (h.get('_id') or '')
        acc, _, fn = hd.partition(':')
        ciks = src.get('ciks') or []
        link = ''
        if ciks and acc and fn:
            link = 'https://www.sec.gov/Archives/edgar/data/%d/%s/%s' % (int(ciks[0]), acc.replace('-', ''), fn)
        if not link:
            link = 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company=' + urllib.parse.quote(tokens[0])
        title = ('%s · %s' % (html.unescape(names[0]) if names else tokens[0], form or 'SEC filing')).strip(' ·')
        out.append({
            'provider': 'SEC EDGAR',
            'title': title,
            'url': link,
            'snippet': ('SEC 공시 · ' + (form or 'filing') + (' · ' + date if date else '')).strip(' ·'),
            'date': date,
        })
    return out


# -------------------------------------------------------------------- arXiv
# export.arxiv.org 은 브라우저 CORS 가 막혀 로컬 서버에서만 부른다.
def arxiv(q: str):
    terms = re.findall(r'[A-Za-z][A-Za-z0-9\-]{2,}', q)
    if not terms:
        return []
    search = ' AND '.join('all:%s' % t for t in terms[:3])
    url = ('https://export.arxiv.org/api/query?search_query=%s&max_results=4&sortBy=submittedDate&sortOrder=descending'
           % urllib.parse.quote(search))
    raw = http_get(url, timeout=12)
    root = ET.fromstring(raw)
    ns = {'a': 'http://www.w3.org/2005/Atom'}
    out = []
    for e in root.findall('a:entry', ns):
        title = re.sub(r'\s+', ' ', (e.findtext('a:title', default='', namespaces=ns) or '')).strip()
        link = (e.findtext('a:id', default='', namespaces=ns) or '').strip()
        summary = re.sub(r'\s+', ' ', (e.findtext('a:summary', default='', namespaces=ns) or '')).strip()
        pub = (e.findtext('a:published', default='', namespaces=ns) or '')[:10]
        if not title or not link:
            continue
        out.append({'provider': 'arXiv', 'title': title[:180], 'url': link, 'snippet': summary[:220], 'date': pub})
    return out[:4]


# ---------------------------------------------------------- OpenDART (선택)
# DART_API_KEY 환경변수가 있을 때만 동작한다. 키가 없으면 호출하지 않는다.
_DART_CORPS = None


def _dart_corps():
    global _DART_CORPS
    if _DART_CORPS is not None:
        return _DART_CORPS
    raw = http_get_bytes('https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=' + urllib.parse.quote(DART_KEY), timeout=12)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        xml = z.read(z.namelist()[0]).decode('utf-8', 'replace')
    root = ET.fromstring(xml)
    _DART_CORPS = [((el.findtext('corp_name') or '').strip(), (el.findtext('corp_code') or '').strip()) for el in root.findall('list')]
    return _DART_CORPS


def open_dart(q: str):
    if not DART_KEY:
        return []
    words = [w for w in q.split() if len(w) >= 2]
    picked = []
    for name, code in _dart_corps():
        if code and name and any(w in name for w in words):
            picked.append((name, code))
            if len(picked) >= 2:
                break
    out = []
    today = datetime.date.today()
    bgn = (today - datetime.timedelta(days=540)).strftime('%Y%m%d')
    end = today.strftime('%Y%m%d')
    for name, code in picked:
        d = get_json('https://opendart.fss.or.kr/api/list.json?crtfc_key=%s&corp_code=%s&bgn_de=%s&end_de=%s&page_count=5&sort=date&sort_m=desc'
                     % (urllib.parse.quote(DART_KEY), code, bgn, end), timeout=12)
        for row in (d.get('list') or [])[:3]:
            rcept = row.get('rcept_no') or ''
            out.append({
                'provider': 'OpenDART',
                'title': '%s · %s' % (name, row.get('report_nm') or '공시'),
                'url': 'https://dart.fss.or.kr/dsaf001/main.do?rcpNo=' + rcept,
                'snippet': 'OpenDART 공시 · ' + (row.get('rcept_dt') or ''),
                'date': (row.get('rcept_dt') or '')[:4] + '-' + (row.get('rcept_dt') or '')[4:6] + '-' + (row.get('rcept_dt') or '')[6:8] if row.get('rcept_dt') else '',
            })
    return out[:6]


# -------------------------------------------------------------------- OpenAlex
def openalex(q: str, limit: int = 4):
    url = 'https://api.openalex.org/works?search=%s&per-page=%d&mailto=docauto@users.noreply.github.com' % (
        urllib.parse.quote(q), limit * 3)
    data = get_json(url, timeout=10)
    token = q.split()[0].lower() if q.split() else ''
    out = []
    for work in (data.get('results') or []):
        if len(out) >= limit:
            break
        title = (work.get('display_name') or '').strip()
        if not title:
            continue
        if token and token not in title.lower():
            continue
        host = (((work.get('primary_location') or {}).get('source') or {}).get('display_name') or '')
        out.append({
            'provider': 'OpenAlex',
            'title': title,
            'url': work.get('doi') or ((work.get('primary_location') or {}).get('landing_page_url') or work.get('id') or ''),
            'snippet': host,
            'date': str(work.get('publication_year') or ''),
        })
    return out


# ------------------------------------------------------------- DuckDuckGo HTML
def ddg(q: str):
    for base in ('https://html.duckduckgo.com/html/?q=', 'https://lite.duckduckgo.com/lite/?q='):
        try:
            raw = http_get(base + urllib.parse.quote(q), timeout=8)
        except Exception:
            continue
        hits = []
        for m in re.finditer(r'class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', raw, re.S):
            link = html.unescape(m.group(1))
            title = html.unescape(re.sub('<[^>]+>', '', m.group(2))).strip()
            if 'uddg=' in link:
                link = urllib.parse.unquote(link.split('uddg=')[-1].split('&')[0])
            if title:
                hits.append({'provider': 'DuckDuckGo', 'title': title, 'url': link, 'snippet': '', 'date': ''})
        if not hits:
            for m in re.finditer(r'<a[^>]+class="result-link"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', raw, re.S):
                title = html.unescape(re.sub('<[^>]+>', '', m.group(2))).strip()
                if title:
                    hits.append({'provider': 'DuckDuckGo', 'title': title,
                                 'url': html.unescape(m.group(1)), 'snippet': '', 'date': ''})
        if hits:
            return hits[:5]
    return []


# -------------------------------------------------------------------- 검색
_channel_cache = {}


def _cached(name, key, fn, ttl=300):
    k = (name, key)
    now = time.time()
    hit = _channel_cache.get(k)
    if hit and now - hit[0] < ttl:
        return hit[1]
    val = fn()
    _channel_cache[k] = (now, val)
    return val


def _wiki_channel(q, lang):
    titles = wiki_search(lang, q, 3)
    items, figs = [], []
    for t in titles[:2]:
        try:
            page = wiki_page(lang, t)
        except Exception:
            page = None
        if not page:
            continue
        lead = ' '.join(sentences(page['text'])[:3])
        items.append({
            'provider': '위키백과', 'title': page['title'], 'url': page['url'],
            'snippet': (lead or page['text'])[:260], 'date': '',
        })
        figs += figures_from(page['text'], {'title': page['title'], 'url': page['url'], 'provider': '위키백과'},
                             4, q.split() + ['시장', '점유율', '매출', '수출'])
    return items, figs


def _news_channel(q, lang):
    news = google_news(q, lang)
    figs = []
    for n in news[:3]:
        figs += figures_from(n['title'], {'title': n['title'], 'url': n['url'], 'provider': n['provider']}, 1, q.split())
    return news, figs


def search(q: str, lang: str = 'ko'):
    # lang 은 접속할 주소에 들어가므로 정해 둔 값만 쓴다
    lang = lang if lang in LANGS else 'ko'
    q = q[:200]
    key = (q, lang)
    now = time.time()
    hit = CACHE.get(key)
    if hit and now - hit[0] < CACHE_TTL:
        return hit[1]

    items, figures, providers = [], [], []

    def note(label, found, err=''):
        providers.append({'label': label, 'count': len(found), 'error': err})

    # 공개 자료원 총망라 — 위키백과 · 구글 뉴스 · GDELT · SEC EDGAR · arXiv · OpenDART · OpenAlex · DuckDuckGo
    channels = [
        ('위키백과', lambda: _cached('wiki', (q, lang), lambda: _wiki_channel(q, lang))),
        ('구글 뉴스', lambda: _cached('gnews', (q, lang), lambda: _news_channel(q, lang))),
        ('GDELT', lambda: _cached('gdelt', (q, lang), lambda: (gdelt(q, lang), []))),
        ('SEC EDGAR', lambda: _cached('sec', q, lambda: (sec_filings(q), []))),
        ('arXiv', lambda: _cached('arxiv', q, lambda: (arxiv(q), []))),
        ('OpenDART', lambda: _cached('dart', q, lambda: (open_dart(q), []))) if DART_KEY else None,
        ('OpenAlex', lambda: _cached('openalex', q, lambda: (openalex(q), []))),
        ('DuckDuckGo', lambda: _cached('ddg', q, lambda: (ddg(q), []))),
    ]
    channels = [c for c in channels if c]
    pool = concurrent.futures.ThreadPoolExecutor(max_workers=6)
    futs = [(label, pool.submit(fn)) for label, fn in channels]
    for label, fut in futs:
        try:
            got, figs = fut.result(timeout=18)
            note(label, got)
            items += got
            figures += (figs or [])
        except Exception as exc:
            note(label, [], str(exc)[:80])
    pool.shutdown(wait=False)

    seen, ordered = set(), []
    for it in items:
        k = it.get('url') or it.get('title')
        if not k or k in seen:
            continue
        seen.add(k)
        ordered.append(it)

    result = {
        'ok': True,
        'query': q,
        'lang': lang,
        'items': ordered[:28],
        'figures': figures[:16],
        'stats': [],
        'providers': providers,
    }
    if len(CACHE) >= CACHE_MAX:
        for old in sorted(CACHE, key=lambda k: CACHE[k][0])[:CACHE_MAX // 4]:
            CACHE.pop(old, None)
    CACHE[key] = (now, result)
    return result


# ------------------------------------------------------------------- 서버
class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Docauto-Search', '1')
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write('  %s\n' % (fmt % args))

    def _json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == '/api/search':
            query = urllib.parse.parse_qs(parsed.query)
            q = (query.get('q') or [''])[0].strip()
            lang = (query.get('lang') or ['ko'])[0]
            if not q:
                self._json({'ok': False, 'error': 'q 가 필요합니다'}, 400)
                return
            try:
                self._json(search(q, lang))
            except Exception as exc:
                self._json({'ok': False, 'error': str(exc)[:160], 'items': [], 'figures': [], 'stats': []}, 200)
            return
        if parsed.path == '/api/health':
            self._json({'ok': True, 'search': True})
            return
        if self._hidden(parsed.path):
            self.send_error(404)
            return
        super().do_GET()

    @staticmethod
    def _hidden(path):
        # .git 같은 숨김 폴더는 내보내지 않는다
        parts = urllib.parse.unquote(path).replace('\\', '/').split('/')
        return any(p.startswith('.') for p in parts if p)

    def do_HEAD(self):
        if self._hidden(urllib.parse.urlparse(self.path).path):
            self.send_error(404)
            return
        super().do_HEAD()


def serve(port: int = 8080, host: str = '127.0.0.1') -> None:
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer((host, port), functools.partial(Handler, directory=ROOT))
    print(f'SnapDeck Studio → http://{host}:{port}/  (Ctrl+C 로 종료)')
    print(f'  웹검색 API → http://{host}:{port}/api/search?q=반도체+시장')
    print('  로컬 전용 채널: 구글 뉴스 · GDELT · SEC EDGAR · arXiv' + (' · OpenDART' if DART_KEY else ' (OpenDART 는 DART_API_KEY 설정 시)'))
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n종료합니다.')
    finally:
        httpd.server_close()


def main() -> int:
    ap = argparse.ArgumentParser(description='SnapDeck Studio 로컬 실행기 (정적 앱 + 뉴스/위키 검색 API)')
    # 예전 안내문의 'serve' 를 붙여도 그대로 동작한다
    ap.add_argument('command', nargs='?', choices=['serve'], help=argparse.SUPPRESS)
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--host', default='127.0.0.1')
    args = ap.parse_args()
    serve(args.port, args.host)
    return 0


if __name__ == '__main__':
    sys.exit(main())
