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
import socket
import ssl
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.tariff-watch'
AGENT = 'HannunTariffWatch/1.0'
WORKER = 'https://softm.github.io/evchargingstation-worker/data/fees.json'
# The visible EV tariff is an image. Watch its revision, never publish the image.
ASSETS = {'EV': 'https://everon-pricing.web.app/www/everon/pc.webp'}


# These sources have no confirmed automated commercial reuse path.
# HEAD checks only HTTP availability and never changes a tariff fingerprint.
RELEASE = 'https://ev.softm.net/standard-tariffs.json'
REVIEW_ONLY = {
    'HY': 'epit_terms_27',
    'NT': 'nice_terms_19',
    'GS': 'gs_noncommercial',
    'PK': 'pumpkin_terms_7_11',
}
HEAD_ONLY = {
    'HY': ('https://www.e-pit.co.kr/e-pit/traffic-guide',),
    'NT': ('https://www.nicecharger.co.kr/pages/info/pay.jsp',
           'https://nicecharger.co.kr/pages/info/pay.jsp'),
}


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


def failure(exc):
    # Do not put remote error bodies, raw exception messages or credentials in reports.
    if isinstance(exc, HTTPError):
        return f'http_{exc.code}'
    reason = exc.reason if isinstance(exc, URLError) else exc
    for cls, code in [(ssl.SSLCertVerificationError, 'certificate'), (ssl.SSLError, 'tls'),
                      (socket.gaierror, 'dns'), (TimeoutError, 'timeout'),
                      (ConnectionError, 'connection'), (PermissionError, 'robots_denied')]:
        if isinstance(reason, cls):
            return code
    if isinstance(reason, ValueError) and str(reason) in ('robots', 'no signal', 'content type', 'response'):
        return str(reason).replace(' ', '_')
    return type(exc).__name__


def robots_allowed(url, get):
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


def head(url):
    req = Request(url, method='HEAD', headers={'User-Agent': AGENT})
    with build_opener(NoRedirect).open(req, timeout=10) as res:
        if res.status != 200 or res.headers.get_content_type() != 'text/html':
            raise ValueError('response')


def availability(code, source, get=fetch, request=head):
    urls = HEAD_ONLY.get(code)
    if not urls or source != urls[0]:
        return {'status': 'not_requested'}
    attempts = []
    for url in urls:
        stage = 'robots'
        try:
            robots_allowed(url, get)
            stage = 'head'
            request(url)
            attempts.append({'url': url, 'stage': stage, 'result': 'http_200'})
            return {'status': 'reachable', 'attempts': attempts}
        except (OSError, ValueError) as exc:
            attempts.append({'url': url, 'stage': stage, 'result': failure(exc)})
            # No alternate on explicit denial, malformed policy, redirect or throttling.
            if isinstance(exc, (PermissionError, ValueError)) or (
                    isinstance(exc, HTTPError) and exc.code < 500):
                break
    return {'status': 'unavailable', 'attempts': attempts}


def compare_release(expected, get=fetch):
    # Compare our own public deployment. This does not verify the operator's current price.
    try:
        kind, body = get(RELEASE)
        data = json.loads(body)
        if (kind != 'application/json' or not isinstance(data, dict)
                or type(data.get('schemaVersion')) is not int
                or any(data.get(key) != expected[key] for key in ('schemaVersion', 'mode', 'currency', 'unit'))
                or not isinstance(data.get('operators'), list)):
            raise ValueError('response')
    except (OSError, ValueError) as exc:
        return {code: {'status': 'unavailable', 'reason': failure(exc)} for code in REVIEW_ONLY}
    result = {}
    for code in REVIEW_ONLY:
        def rows(items):
            return [row for row in items if isinstance(row, dict) and row.get('id') == code]
        local, remote = rows(expected['operators']), rows(data['operators'])
        if len(local) != 1 or len(remote) != 1 or local != remote:
            result[code] = {'status': 'mismatch'}
            continue
        digest = sha256(json.dumps(local[0]['bands'], separators=(',', ':')).encode()).hexdigest()
        result[code] = {'status': 'match', 'bandsDigest': digest}
    return result


def fingerprint(url, get=fetch):
    robots_allowed(url, get)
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


def check(code, book, previous, now, probe=fingerprint, access=availability):
    url = ASSETS.get(code, book['source'])
    if book['use'] not in ('public_fact', 'public_schedule'):
        return {'status': 'held'}, previous
    if code in REVIEW_ONLY:
        return {'status': 'held', 'reason': REVIEW_ONLY[code], 'access': access(code, url),
                'pending': previous.get('pending', False), 'lastSuccess': previous.get('checkedAt')}, previous
    try:
        if book['use'] == 'public_schedule':
            _, data = fetch(WORKER)
            digest = node('check', data)
        else:
            digest = probe(url)
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return {'status': 'unavailable', 'error': type(exc).__name__, 'reason': failure(exc),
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
        release = pool.submit(compare_release, json.loads(node('release')))
        jobs = {k: pool.submit(check, k, book, before.get(k, {}), now) for k, book in books.items()}
    deployed = release.result()
    report, state = {}, {}
    lines = ['## 요금 출처 변경 점검', now, '', '| 코드 | 요금 출처 | 마지막 출처 확인 (UTC) | 접속만 확인 | 자체 배포본 | 사유 |',
             '|---|---|---|---|---|---|']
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
        access = result.get('access', {})
        details = [result.get('reason', '')]
        if code in deployed:
            report[code]['deployment'] = deployed[code]
            if deployed[code]['status'] == 'match':
                digest = deployed[code]['bandsDigest']
                prior = saved.get('deployedBands')
                state[code] = {**saved, 'deployedBands': digest}
                deployed[code]['changed'] = bool(prior and prior != digest)
                if deployed[code]['changed']:
                    print(f'::notice::{code} local tariff bands changed on deployment')
                    details.append('배포 단가 변경')
            else:
                print(f'::warning::{code} tariff deployment {deployed[code]["status"]}')
                details.append(deployed[code].get('reason', '배포 불일치'))
            if access.get('status') == 'unavailable':
                print(f'::warning::{code} official link unavailable')
            details.extend(a['stage'] + '/' + a['result'] for a in access.get('attempts', []))
        lines.append(f'| {code} | {status} | {saved.get("checkedAt", "—")} | '
                     f'{access.get("status", "—")} | {deployed.get(code, {}).get("status", "—")} | '
                     f'{" ".join(details).strip() or "—"} |')
    (OUT / 'report.json').write_text(json.dumps({'attemptedAt': now, 'release': RELEASE, 'operators': report}, indent=2))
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
