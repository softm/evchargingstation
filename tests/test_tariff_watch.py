import unittest
from scripts.tariff_watch import check, fingerprint


class TariffWatch(unittest.TestCase):
    def test_no_call_for_held_sources_and_no_reset_on_error(self):
        book = dict(source='https://example.org/price', use='permission')
        self.assertEqual(check('PL', book, {}, 'now', self.fail)[0]['status'], 'held')
        book['use'] = 'public_fact'
        _, first = check('PI', book, {}, 't1', lambda _: 'old')
        result, changed = check('PI', book, first, 't2', lambda _: 'new')
        self.assertEqual(result['status'], 'review')
        self.assertEqual(check('PI', book, changed, 't3', lambda _: 'new')[0]['status'], 'review')

        def offline(url):
            raise TimeoutError()

        result, saved = check('PI', book, changed, 't4', offline)
        self.assertEqual(saved, changed)
        self.assertTrue(result['pending'])
        self.assertEqual(result['lastSuccess'], 't2')
        book['bands'] = [[0, 30, 300, 400]]
        self.assertTrue(check('PI', book, saved, 't5', lambda _: 'new')[0]['ratesChanged'])
        book['reviewedOn'] = '2026-12-31'
        self.assertEqual(check('PI', book, saved, 't5', lambda _: 'new')[0]['status'], 'initial')

    def test_robots_and_non_content_changes(self):
        url = 'https://example.org/price'
        with self.assertRaises(PermissionError):
            fingerprint(url, lambda _: ('text/plain', b'User-agent: *\nDisallow: /price'))

        def digest(amount, script):
            return fingerprint(url, lambda path: ('text/plain', b'User-agent: *\nAllow: /')
                if path.endswith('robots.txt') else ('text/html',
                f'요금 {amount}<script>{script}</script>'.encode()))

        self.assertEqual(digest(300, 'a'), digest(300, 'b'))
        self.assertNotEqual(digest(300, 'a'), digest(301, 'a'))


class ReviewedSources(unittest.TestCase):
    def test_no_price_body_or_timestamp_for_review_only_sources(self):
        from scripts.tariff_watch import HEAD_ONLY, REVIEW_ONLY, availability
        previous = {'checkedAt': 'old', 'baseline': 'v1', 'pending': True}
        for code in ('HY', 'NT', 'GS', 'PK'):
            url = HEAD_ONLY[code][0] if code in HEAD_ONLY else 'https://example.org/'
            requests = []

            def robots(target):
                self.assertTrue(target.endswith('/robots.txt'))
                return 'text/plain', b'User-agent: *\nAllow: /'

            def access(key, source):
                return availability(key, source, robots, requests.append)

            result, saved = check(code, {'use': 'public_fact', 'source': url},
                                  previous, 'now', self.fail, access)
            self.assertEqual(saved, previous)
            self.assertTrue(result['pending'])
            self.assertNotIn('checkedAt', result)
            self.assertEqual(result['status'], 'held')
            self.assertEqual(result['reason'], REVIEW_ONLY[code])
            self.assertEqual(requests, [url] if code in HEAD_ONLY else [])
            self.assertEqual(result['access']['status'], 'reachable' if requests else 'not_requested')

    def test_nice_alias_requires_its_own_robots_and_only_on_network_error(self):
        from urllib.error import HTTPError, URLError
        from scripts.tariff_watch import HEAD_ONLY, availability
        main, alternate = HEAD_ONLY['NT']
        calls = []

        def robots(url):
            calls.append(url)
            raise HTTPError(url, 404, 'not found', {}, None)

        def request(url):
            calls.append(url)
            if url == main:
                raise URLError(TimeoutError('private text'))

        result = availability('NT', main, robots, request)
        self.assertEqual(calls, ['https://www.nicecharger.co.kr/robots.txt', main,
                                 'https://nicecharger.co.kr/robots.txt', alternate])
        self.assertEqual(result['status'], 'reachable')
        self.assertEqual(result['attempts'][0]['result'], 'timeout')
        self.assertNotIn('private text', str(result))
        self.assertEqual(availability('NT', main+'?x', self.fail, self.fail)['status'], 'not_requested')
        for response in [('text/html', b'<body></body>'), ('text/plain', b'User-agent: *\nDisallow: /')]:
            denied = availability('NT', main, lambda _: response, self.fail)
            self.assertEqual(denied['status'], 'unavailable')
            self.assertEqual(len(denied['attempts']), 1)
        for status in [302, 403, 429]:
            def blocked(url):
                raise HTTPError(url, status, 'blocked', {}, None)
            self.assertEqual(len(availability('NT', main, robots, blocked)['attempts']), 1)

    def test_head_does_not_read_body_or_accept_notice_mime(self):
        from unittest.mock import patch
        from scripts.tariff_watch import HEAD_ONLY, head
        with patch('scripts.tariff_watch.build_opener') as opener:
            send = opener.return_value.open
            res = send.return_value.__enter__.return_value
            res.status = 200
            res.headers.get_content_type.return_value = 'text/html'
            head(HEAD_ONLY['HY'][0])
            self.assertEqual(send.call_args.args[0].get_method(), 'HEAD')
            res.read.assert_not_called()
            res.headers.get_content_type.return_value = 'application/json'
            with self.assertRaises(ValueError):
                head(HEAD_ONLY['HY'][0])

    def test_only_own_release_is_compared_and_duplicate_missing_or_wrong_amounts_fail(self):
        from scripts.tariff_watch import RELEASE, compare_release, node
        import copy
        import json
        base = json.loads(node('release'))

        def read(url):
            self.assertEqual(url, RELEASE)
            return 'application/json', json.dumps(remote).encode()

        remote = copy.deepcopy(base)
        result = compare_release(base, read)
        self.assertEqual(set(result), {'HY','NT','PK','GS'})
        self.assertTrue(all(r['status']=='match' for r in result.values()))
        rows = {row['id']:row for row in remote['operators']}
        remote['operators'].append(rows['GS'])
        remote['operators'].remove(rows['HY'])
        rows['NT']['bands'][0][2] += 1
        result = compare_release(base, read)
        self.assertEqual(result['PK']['status'], 'match')
        for code in ('NT','HY','GS'):
            self.assertEqual(result[code], {'status':'mismatch'})
        remote['unit'] = 'minute'
        self.assertTrue(all(r['status']=='unavailable' for r in compare_release(base, read).values()))
