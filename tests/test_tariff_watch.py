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
