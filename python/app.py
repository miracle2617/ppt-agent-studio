#!/usr/bin/env python3
"""SnapDeck Studio — 로컬 실행기

  python3 python/app.py --port 8080            # GitHub Pages 와 같은 정적 앱을 로컬에서 연다

저장소 루트를 그대로 서빙하므로 브라우저에서는 http://127.0.0.1:8080/ 이 앱이다.
같은 서버가 /api/search 를 열어 두므로, 브라우저 CORS 로는 닿지 않는 구글 뉴스까지
검색해 문서에 넣는다. (앱은 X-Docauto-Search: 1 헤더를 보고 이 경로를 쓸지 정한다.)
"""
import argparse
import functools
import html
import http.server
import json
import os
import re
import socketserver
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

UA = 'ppt-agent-studio/1.0 (local search; +https://github.com/miracle2617/ppt-agent-studio)'
CACHE = {}
CACHE_TTL = 600
CACHE_MAX = 200
LANGS = ('ko', 'en')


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

    try:
        titles = wiki_search(lang, q, 3)
        pages = []
        for t in titles[:2]:
            try:
                page = wiki_page(lang, t)
                if page:
                    pages.append(page)
            except Exception:
                pass
        wiki_items = []
        for page in pages:
            lead = ' '.join(sentences(page['text'])[:3])
            wiki_items.append({
                'provider': '위키백과',
                'title': page['title'],
                'url': page['url'],
                'snippet': (lead or page['text'])[:260],
                'date': '',
            })
            figures += figures_from(page['text'], {'title': page['title'], 'url': page['url'], 'provider': '위키백과'},
                                    4, q.split() + ['시장', '점유율', '매출', '수출'])
        note('위키백과', wiki_items)
        items += wiki_items
    except Exception as exc:
        note('위키백과', [], str(exc)[:80])

    try:
        news = google_news(q, lang)
        note('구글 뉴스', news)
        items += news
        for n in news[:3]:
            figures += figures_from(n['title'], {'title': n['title'], 'url': n['url'], 'provider': n['provider']}, 1, q.split())
    except Exception as exc:
        note('구글 뉴스', [], str(exc)[:80])

    try:
        works = openalex(q)
        note('OpenAlex', works)
        items += works
    except Exception as exc:
        note('OpenAlex', [], str(exc)[:80])

    try:
        web = ddg(q)
        note('DuckDuckGo', web)
        items += web
    except Exception as exc:
        note('DuckDuckGo', [], str(exc)[:80])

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
        'items': ordered[:16],
        'figures': figures[:12],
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
