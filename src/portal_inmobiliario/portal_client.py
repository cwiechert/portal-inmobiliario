"""HTTP access to Portal Inmobiliario: a browser's fingerprint, an optional proxy, and retries.

The portal (Mercado Libre) answers plain HTTP clients and data-centre addresses, GitHub's among
them, with a verification page instead of data. So its requests go out with the TLS and HTTP/2
fingerprint of a real browser (curl_cffi) and, in the daily job on GitHub, through the proxy in
PORTAL_PROXY_URL. Some answers are still the verification page, so every URL gets several
attempts.
"""
import logging
import os
import re
import time
from collections.abc import Callable
from urllib.parse import urlsplit

from curl_cffi import CurlError
from curl_cffi import requests as curl_requests
from dotenv import load_dotenv

from portal_inmobiliario.paths import ENV_FILE

logger = logging.getLogger(__name__)

# The proxy for the portal's requests, written as http://user:password@host:port. It is a
# secret: it lives in .env or in the GitHub secret of the same name, never in the code or in a
# log. Without it the requests go out directly, which works from a home connection.
PROXY_VARIABLE = 'PORTAL_PROXY_URL'
# The proxy is paid for by what goes through it, and it is the daily job's: its address is
# taken only on GitHub, which sets GITHUB_ACTIONS to "true" in every run, or where this
# variable is 1. Anywhere else the requests go out directly, also with the address in .env.
PROXY_SWITCH = 'PORTAL_USE_PROXY'
MAX_ATTEMPTS = 5
RETRY_PAUSE = 1             # seconds before the second attempt; each later one waits 1 s more
REQUEST_TIMEOUT = (10, 30)  # seconds to connect (through the proxy), then to get the answer
FINAL_STATUSES = (404, 410)  # the address does not exist: another attempt would say the same
HEADERS = {'accept-language': 'es-CL,es;q=0.9'}
# Where curl names the proxy's host in an error: "... over proxy HOST after 14 ms" and
# "Could not resolve proxy: HOST". It writes the host in its own spelling ("::1" for
# "0:0:0:0:0:0:0:1"), so the host is taken out by where it stands, not by what it says.
PROXY_HOST_PATTERN = re.compile(r'(over proxy |resolve proxy: )\S+')


class PortalError(RuntimeError):
    """A URL of the portal gave no usable answer in any attempt."""


class PortalGone(PortalError):
    """The portal says the address does not exist (FINAL_STATUSES): a listing taken down."""


class PortalClient:
    """A browser-like session with the portal that tries each URL several times.

    `browser` is the browser curl_cffi imitates: its TLS and HTTP/2 fingerprint and its
    headers, user agent included, so the portal answers with the page for that browser.
    """

    def __init__(self, browser: str = 'chrome'):
        load_dotenv(ENV_FILE)
        self._browser = browser
        use_proxy = os.getenv('GITHUB_ACTIONS') == 'true' or os.getenv(PROXY_SWITCH) == '1'
        self._proxy = (os.getenv(PROXY_VARIABLE, '').strip() or None) if use_proxy else None
        self._secrets = _secrets(self._proxy)
        self._session = self._open()
        self._answers = self._attempts = 0
        if self._proxy:
            route = 'through the proxy'
        elif use_proxy:
            route = f'directly ({PROXY_VARIABLE} is not set)'
        else:
            route = f'directly (the proxy is used only on GitHub, or with {PROXY_SWITCH}=1)'
        logger.info('Portal requests as %s, %s', browser, route)

    def __enter__(self) -> 'PortalClient':
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def close(self) -> None:
        self._session.close()
        logger.info(
            'Portal (%s): %d answers in %d attempts', self._browser, self._answers, self._attempts
        )

    @property
    def attempts(self) -> int:
        """The requests sent so far: every attempt, whatever came of it."""
        return self._attempts

    def get[T](
        self,
        url: str,
        read: Callable[[curl_requests.Response], T],
        *,
        headers: dict[str, str] | None = None,
        attempts: int = MAX_ATTEMPTS,
    ) -> T:
        """GET `url` and return `read(response)`, trying up to `attempts` times.

        An attempt fails on a network or proxy error, on any status other than 200, and when
        `read` raises ValueError: that is how it says the answer is not what the URL should
        give (usually the verification page). Raises PortalError when every attempt fails,
        and at once, as PortalGone, when the portal says the address does not exist.
        """
        problem = ''
        for attempt in range(1, attempts + 1):
            self._attempts += 1
            try:
                result = self._attempt(url, read, headers)
            except ValueError as error:
                problem = self._scrub(str(error))
            else:
                self._answers += 1
                return result

            logger.info('Attempt %d of %d failed for %s (%s)', attempt, attempts, url, problem)
            # A new session is a new connection, which a rotating proxy sends out from another
            # address, and it drops the cookies that came with the failed answer.
            self._session.close()
            self._session = self._open()
            if attempt < attempts:
                time.sleep(RETRY_PAUSE * attempt)
        raise PortalError(f'No usable answer from {url} in {attempts} attempts; last: {problem}')

    def _attempt[T](
        self,
        url: str,
        read: Callable[[curl_requests.Response], T],
        headers: dict[str, str] | None,
    ) -> T:
        """One try at `url`; ValueError with the reason when its answer cannot be used."""
        try:
            response = self._session.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
        except CurlError as error:  # every network, proxy and curl error
            raise ValueError(str(error)) from None
        if response.status_code in FINAL_STATUSES:
            raise PortalGone(f'HTTP {response.status_code} from {url}')
        try:
            if response.status_code != 200:
                raise ValueError('not a 200')
            return read(response)
        except ValueError as error:
            raise ValueError(f'{error}: {describe(response)}') from None

    def _open(self) -> curl_requests.Session:
        # Without trust_env=False curl would take a proxy from HTTPS_PROXY or ALL_PROXY where
        # this client says it goes out directly, and name that address in its errors.
        return curl_requests.Session(
            impersonate=self._browser, proxy=self._proxy, trust_env=False, headers=HEADERS,
        )

    def _scrub(self, message: str) -> str:
        """Take the proxy's address out of an error text: curl names it in some of its errors."""
        # An address curl cannot read is quoted whole, password included, and cut at the
        # length limit of its messages, so no search for the address would find it there.
        cut = message.find('Unsupported proxy')
        if cut != -1:
            message = message[:cut] + f'the proxy address in {PROXY_VARIABLE} cannot be read'
        message = PROXY_HOST_PATTERN.sub(r'\1<proxy>', message)
        # Whatever the capitals: curl repeats the host as it was written, urlsplit lowers it.
        for secret in self._secrets:
            message = re.sub(re.escape(secret), '<proxy>', message, flags=re.IGNORECASE)
        return message


def _secrets(proxy: str | None) -> list[str]:
    """The proxy's address and the parts of it that must not reach a log, longest first."""
    if not proxy:
        return []
    try:
        parts = urlsplit(proxy if '://' in proxy else f'http://{proxy}')
        host_and_port = parts.netloc.rpartition('@')[2]
        pieces = {
            proxy, parts.netloc, host_and_port, parts.username, parts.password, parts.hostname,
        }
    except ValueError:
        # urlsplit refuses some addresses that curl accepts (a bracket in the password):
        # the same pieces, cut by hand.
        netloc = proxy.rpartition('://')[2].partition('/')[0]
        credentials, _, host_and_port = netloc.rpartition('@')
        user, _, password = credentials.partition(':')
        host = host_and_port.rpartition(':')[0]
        pieces = {proxy, netloc, host_and_port, user, password, host}
    return sorted((piece for piece in pieces if piece), key=len, reverse=True)


def describe(response: curl_requests.Response) -> str:
    """What an answer that cannot be used looks like, for the log."""
    return (
        f'HTTP {response.status_code} from {response.url[:120]}, '
        f'content type {response.headers.get("content-type")!r}, '
        f'firewall action {response.headers.get("x-amzn-waf-action")!r}, '
        f'{len(response.content)} bytes, starting with {response.text[:200]!r}'
    )
