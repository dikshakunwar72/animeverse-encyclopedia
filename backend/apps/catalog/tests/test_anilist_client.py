from unittest import mock

import requests
from django.test import SimpleTestCase

from apps.catalog.services.anilist import AniListClient, AniListError


def response(status=200, json=None, headers=None, text=None):
    r = mock.Mock(status_code=status, headers=headers or {})
    if text is not None:
        r.json.side_effect = ValueError("not json")
    else:
        r.json.return_value = json
    return r


@mock.patch("apps.catalog.services.anilist.time.sleep")
class AniListClientTests(SimpleTestCase):
    def make(self, *responses, **kw):
        session = mock.Mock(headers={})
        session.post.side_effect = list(responses)
        return AniListClient(min_interval=0, session=session, **kw), session

    def test_returns_data(self, sleep):
        c, _ = self.make(response(json={"data": {"Page": 1}}))
        self.assertEqual(c.query("q"), {"Page": 1})

    def test_retries_network_errors_then_succeeds(self, sleep):
        c, session = self.make(requests.ConnectionError("down"), response(json={"data": {"ok": True}}))
        self.assertEqual(c.query("q"), {"ok": True})
        self.assertEqual(session.post.call_count, 2)
        sleep.assert_called_once_with(5)

    def test_does_not_wait_after_the_last_attempt(self, sleep):
        c, session = self.make(requests.ConnectionError("down"), requests.ConnectionError("down"), max_retries=2)
        with self.assertRaises(AniListError):
            c.query("q")
        self.assertEqual(session.post.call_count, 2)
        sleep.assert_called_once_with(5)  # between the attempts only

    def test_rate_limit_on_last_attempt_fails_fast_with_the_wait(self, sleep):
        c, _ = self.make(response(429, headers={"Retry-After": "30"}), max_retries=1)
        with self.assertRaisesRegex(AniListError, "30 seconds"):
            c.query("q")
        sleep.assert_not_called()

    def test_unreadable_response_is_a_provider_error(self, sleep):
        c, _ = self.make(response(text="<html>maintenance</html>"))
        with self.assertRaisesRegex(AniListError, "unreadable"):
            c.query("q")

    def test_graphql_errors_are_raised(self, sleep):
        c, _ = self.make(response(json={"errors": [{"message": "Bad query"}]}))
        with self.assertRaisesRegex(AniListError, "Bad query"):
            c.query("q")

    def test_timeout_is_passed_to_requests(self, sleep):
        c, session = self.make(response(json={"data": {}}), timeout=15)
        c.query("q")
        self.assertEqual(session.post.call_args.kwargs["timeout"], 15)
