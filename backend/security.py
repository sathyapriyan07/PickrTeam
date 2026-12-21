from __future__ import annotations

import ipaddress
import os
import re
import socket
import urllib.robotparser
from urllib.parse import urljoin, urlparse

import httpx

MAX_FETCH_BYTES = int(os.getenv("MAX_FETCH_BYTES", str(10 * 1024 * 1024)))
REQUEST_TIMEOUT = float(os.getenv("REQUEST_TIMEOUT_SECONDS", "12"))
USER_AGENT = "CricketScorecardDownloader/1.0 (+public-scorecard-reader; respects robots.txt)"


def _is_disallowed_ip(addr: str) -> bool:
    ip = ipaddress.ip_address(addr)
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are supported.")
    if parsed.username or parsed.password:
        raise ValueError("URLs with embedded credentials are not allowed.")
    host = (parsed.hostname or "").lower()
    if not host or host in ("localhost",) or host.endswith((".local", ".internal")):
        raise ValueError("Local or internal hostnames are not permitted.")
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}'.") from exc
    if not infos:
        raise ValueError(f"Hostname '{host}' did not resolve.")
    for info in infos:
        addr = info[4][0]
        if _is_disallowed_ip(addr):
            raise ValueError("Target hostname resolves to a non-public IP address.")
    return parsed.geturl()


def check_robots_allowed(url: str) -> None:
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    try:
        with httpx.Client(timeout=4.0, follow_redirects=False) as client:
            resp = client.get(robots_url, headers={"User-Agent": USER_AGENT})
            if resp.status_code == 200:
                rp.parse(resp.text.splitlines())
                if not rp.can_fetch("*", url):
                    raise PermissionError(
                        f"Access restricted by robots.txt for path '{parsed.path}'."
                    )
    except PermissionError:
        raise
    except Exception:
        # Unreachable robots.txt: continue politely
        return


async def safe_fetch_text(url: str, accept: str = "text/html,application/json;q=0.9") -> tuple[str, str]:
    current = validate_public_url(url)
    check_robots_allowed(current)

    async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT, follow_redirects=False) as client:
        for _hop in range(4):
            current = validate_public_url(current)
            resp = await client.get(
                current,
                headers={"User-Agent": USER_AGENT, "Accept": accept},
            )
            if 300 <= resp.status_code < 400:
                location = resp.headers.get("location")
                if not location:
                    raise ValueError(f"Redirect HTTP {resp.status_code} missing Location header.")
                current = validate_public_url(urljoin(current, location))
                continue
            if resp.status_code in (401, 403):
                raise PermissionError(
                    f"Site declined automated access (HTTP {resp.status_code}). Upload a permitted JSON/HTML file instead."
                )
            if resp.status_code == 429:
                raise RuntimeError("Rate limited by source site (HTTP 429). Retry later.")
            resp.raise_for_status()
            raw = resp.content
            if len(raw) > MAX_FETCH_BYTES:
                raise ValueError("Response exceeds maximum allowed size.")
            return raw.decode("utf-8", errors="replace"), str(resp.url)
    raise ValueError("Too many redirects while fetching match page.")


def sanitize_filename(name: str, fallback: str = "scorecards") -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", name).strip("_")[:80]
    return cleaned or fallback


def sanitize_sheet_name(name: str, used: set[str]) -> str:
    base = re.sub(r"[\\/?*\[\]:]", " ", name).strip() or "Sheet"
    base = re.sub(r"\s+", " ", base)[:31].strip()
    candidate = base
    n = 2
    while candidate.lower() in used:
        suffix = f" ({n})"
        candidate = f"{base[: max(1, 31 - len(suffix))]}{suffix}"
        n += 1
    used.add(candidate.lower())
    return candidate


def sanitize_csv_value(value: object) -> object:
    if isinstance(value, str) and re.match(r"^[=+\-@\t\r]", value):
        return f"'{value}"
    return value
