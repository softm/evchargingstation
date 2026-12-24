import unittest
from unittest.mock import Mock
from urllib.error import HTTPError

from server.client import OpenDataClient, CollectionError


class CollectionRecovery(unittest.TestCase):
    def test_budget_and_page_timeout(self):
        for override, expected in [(None, [30, 30, 30]), (60, [30, 60, 60])]:
            budget = Mock()
            opener = Mock(side_effect=TimeoutError())
            client = OpenDataClient("test", budget=budget, opener=opener,
                                    network_retry_timeout=override, sleeper=lambda _: None)
            with self.assertRaises(CollectionError) as failure:
                client._page("getChargerStatus", 1, {})
            self.assertEqual(failure.exception.code, "NETWORK_ERROR")
            self.assertEqual([c.kwargs["timeout"] for c in opener.call_args_list], expected)
            self.assertEqual(budget.consume.call_count, 3)

    def test_no_retry_for_forbidden(self):
        opener = Mock(side_effect=HTTPError("https://example.org", 403, "Forbidden", {}, None))
        client = OpenDataClient("test", opener=opener, network_retry_timeout=60)
        with self.assertRaises(CollectionError):
            client._page("getChargerInfo", 1, {})
        self.assertEqual(opener.call_count, 1)
