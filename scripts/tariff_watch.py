"""Daily change signals only. No page, cookie, or private tariff table is saved."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.tariff-watch'
AGENT = 'HannunTariffWatch/1.0'
WORKER = 'https://softm.github.io/evchargingstation-worker/data/fees.json'
# The visible EV tariff is an image. Watch its revision, never publish the image.
ASSETS = {'EV': 'https://everon-pricing.web.app/www/everon/pc.webp'}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url):
    if urlsplit(url).scheme != 'https':
        raise ValueError('scheme')
    with build_opener(NoRedirect).open(Request(url, headers={'User-Agent': AGENT}), timeout=10) as res:
        data = res.read(2_000_001)
        if res.status != 200 or not data or len(data) > 2_000_000:
            raise ValueError('response')
        return res.headers.get_content_type(), data


class Visible(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.ignore = False

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.ignore = True
        elif tag == 'img':
            self.parts.append(dict(attrs).get('src') or '')

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.ignore = False

    def handle_data(self, value):
        if not self.ignore:
            self.parts.append(value)


def fingerprint(url, get=fetch):
    host = urlsplit(url).netloc
    try:
        kind, body = get('https://' + host + '/robots.txt')
        if kind != 'text/plain':
            raise ValueError('robots')
        policy = RobotFileParser()
        policy.parse(body.decode('utf-8-sig').splitlines())
        if not policy.can_fetch(AGENT, url):
            raise PermissionError('robots')
    except HTTPError as exc:
        if exc.code not in (404, 410):
            raise
    kind, body = get(url)
    if kind == 'text/html' and url not in ASSETS.values():
        parser = Visible()
        parser.feed(body.decode('utf8'))
        visible = ' '.join(' '.join(parser.parts).split())
        if not re.search('요금|단가|충전|Charging|[Pp]ricing', visible):
            raise ValueError('no signal')
        body = visible.encode()
    elif kind != 'image/webp' or url not in ASSETS.values() or body[8:12] != b'WEBP':
        raise ValueError('content type')
    return sha256(body).hexdigest()


def check(code, book, previous, now, probe=fingerprint):
    url = ASSETS.get(code, book['source'])
    if book['use'] not in ('public_fact', 'public_schedule'):
        return {'status': 'held'}, previous
    try:
        if book['use'] == 'public_schedule':
            _, data = fetch(WORKER)
            digest = node('check', data)
        else:
            digest = probe(url)
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return {'status': 'unavailable', 'error': type(exc).__name__,
                'lastSuccess': previous.get('checkedAt'), 'pending': previous.get('pending', False)}, previous
    # A source change stays visible until a reviewed revision for that operator is published.
    review = book.get('reviewedOn', 'initial')
    rates = digest if code == 'ME' else sha256(json.dumps(
        [book.get('bands'), book.get('outlet')], separators=(',', ':')).encode()).hexdigest()
    changed = bool(previous.get('rates') and previous['rates'] != rates)
    baseline = previous.get('baseline') if previous.get('review') == review else None
    pending = bool(baseline and baseline != digest)
    row = {'checkedAt': now, 'rates': rates, 'ratesChanged': changed, 'digest': digest, 'baseline': baseline or digest,
           'pending': pending, 'review': review}
    return {'status': 'review' if pending else 'same' if baseline else 'initial', **row}, row


def node(mode, data=None):
    return subprocess.run(['node', 'scripts/tariff-source.mjs', mode], cwd=ROOT,
                          input=data, stdout=subprocess.PIPE, check=True).stdout.decode().strip()


def main():
    OUT.mkdir(exist_ok=True)
    cache = OUT / 'state.json'
    before = json.loads(cache.read_text()) if cache.exists() else {}
    now = datetime.now(timezone.utc).isoformat(timespec='seconds')
    books = json.loads(node('list'))
    with ThreadPoolExecutor(4) as pool:
        jobs = {k: pool.submit(check, k, book, before.get(k, {}), now) for k, book in books.items()}
    report, state = {}, {}
    lines = ['## 요금 출처 변경 점검', now, '', '| 코드 | 상태 | 마지막 성공 (UTC) |', '|---|---|---|']
    for code, job in jobs.items():
        result, saved = job.result()
        state[code] = saved
        report[code] = {**result, 'url': WORKER if code == 'ME' else ASSETS.get(code, books[code]['source'])}
        status = result['status']
        if result.get('pending') or status == 'unavailable':
            print(f'::warning::{code} tariff source {status}')
        if result.get('ratesChanged'):
            print(f'::notice::{code} published rate revision detected')
            status += ' · 표준 단가 변경'
        lines.append(f'| {code} | {status} | {saved.get("checkedAt", "—")} |')
    (OUT / 'report.json').write_text(json.dumps({'attemptedAt': now, 'operators': report}, indent=2))
    tmp = cache.with_suffix('.tmp')
    tmp.write_text(json.dumps(state))
    tmp.replace(cache)
    print('\n'.join(lines))
    if 'GITHUB_STEP_SUMMARY' in os.environ:
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as f:
            print('\n'.join(lines), file=f)
    if not any(r.get('checkedAt') for r in report.values()):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
