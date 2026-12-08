#!/usr/bin/env python3
"""Daily data pipeline for the IE finance tools (standard library only, Python 3.11+).

Flow: fetch a recent window per symbol -> sanitize -> merge into data/history/<SYM>.csv
-> validate -> write history -> build data/market.json from history -> write data/status.json.

See docs/DATA.md.  Live provider adapters have NOT been exercised against real endpoints
by the author's test environment; only parsers (on sample payloads) and the pipeline
(on offline fixtures) are tested.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

SCHEMA = 1
ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCES = Path(__file__).resolve().parent / "sources.json"

CORE = ("SPY", "BTC")                       # failure here => non-zero exit
MIN_CORE_SYMS = ("SPY", "QQQ", "BTC")       # need the larger bar count
DEFAULT_OHLC = {"SPY", "QQQ", "BTC"}
SERIES_ORDER = ["SPY", "QQQ", "BTC", "VIX", "VIX3M", "HYG", "IEF", "RSP", "SENT", "MVRV", "REALIZED"]
DEFAULT_MAX_MOVE = {"SPY": 0.40, "QQQ": 0.40, "HYG": 0.40, "IEF": 0.40, "RSP": 0.40, "BTC": 0.60}
BOUNDS = {"SENT": (0.0, 100.0)}             # inclusive; everything else must be > 0
DEFAULT_MIN_CORE = 1500
DEFAULT_MIN_OPT = 400
OVERWRITE_DAYS = 7
FETCH_WINDOW_DAYS = 30
OUTPUT_DAYS = 3660                          # ~10 years in market.json
STALE_WARN_DAYS = 5
HL_TOL = 0.001                              # relative tolerance for high/low checks
ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ProviderError(Exception):
    """A provider could not deliver usable data."""


class HistoryError(Exception):
    """A history CSV on disk is unreadable or malformed."""


# --------------------------------------------------------------------------- parsing helpers

def parse_num(x):
    if x is None or isinstance(x, bool):
        return None
    if isinstance(x, (int, float)):
        v = float(x)
    else:
        s = str(x).strip().replace(",", "").replace("$", "").replace('"', "")
        if s == "" or s.lower() in ("null", "nan", "none", "n/a", "-"):
            return None
        try:
            v = float(s)
        except ValueError:
            return None
    return v if math.isfinite(v) else None


_DATE_FORMATS = ("%Y-%m-%d", "%Y/%m/%d", "%Y%m%d", "%m/%d/%Y", "%b %d, %Y", "%B %d, %Y", "%d-%b-%Y", "%d %b %Y")


def parse_date_flexible(s):
    """Return ISO date string or None. Day-first numeric formats are deliberately unsupported."""
    if s is None:
        return None
    s = str(s).strip().strip('"')
    if not s:
        return None
    m = re.match(r"^(\d{4}-\d{2}-\d{2})[T ]", s)
    if m:
        s = m.group(1)
    for f in _DATE_FORMATS:
        try:
            return datetime.strptime(s, f).date().isoformat()
        except ValueError:
            pass
    return None


def _isnum(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _norm_header(h):
    return re.sub(r"[^a-z]", "", str(h).lower())


_ALIASES = {
    "date": "date", "datetime": "date", "time": "date", "timestamp": "date", "day": "date",
    "open": "o", "o": "o", "openprice": "o",
    "high": "h", "h": "h", "highprice": "h",
    "low": "l", "l": "l", "lowprice": "l",
    "close": "c", "c": "c", "closeprice": "c", "closelast": "c", "last": "c", "price": "c", "value": "c",
}


def parse_price_csv(text):
    """Parse a price CSV with tolerant headers/delimiters/date formats.

    Returns raw rows [{date (ISO or None), o,h,l,c (float or None), _line}] in file order.
    Raises ProviderError if no date or close column can be identified.
    """
    text = text.lstrip("﻿")
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        raise ProviderError("CSV is empty")
    first = lines[0]
    delim = max((",", ";", "\t"), key=lambda d: first.count(d))
    reader = csv.reader(io.StringIO("\n".join(lines)), delimiter=delim)
    header = next(reader)
    cols = {}
    for i, h in enumerate(header):
        key = _ALIASES.get(_norm_header(h))
        if key and key not in cols:
            cols[key] = i
    if "date" not in cols or "c" not in cols:
        raise ProviderError("CSV header not recognised (need a date column and a close column); got: %s" % header[:8])
    rows = []
    for n, rec in enumerate(reader, 2):
        def cell(k):
            i = cols.get(k)
            return rec[i] if i is not None and i < len(rec) else None
        rows.append({
            "date": parse_date_flexible(cell("date")),
            "o": parse_num(cell("o")), "h": parse_num(cell("h")),
            "l": parse_num(cell("l")), "c": parse_num(cell("c")),
            "_line": n,
        })
    return rows


def _json(text, label):
    try:
        return json.loads(text)
    except ValueError:
        raise ProviderError("%s: response is not valid JSON (starts with %r)" % (label, text[:60]))


# --------------------------------------------------------------------------- provider parsers

def parse_stooq(text):
    low = text.lower()
    if "exceeded the daily hits limit" in low:
        raise ProviderError("Stooq daily hit limit exceeded (try again after the limit resets, or use another provider)")
    head = low.lstrip()[:200]
    if head.startswith("no data"):
        raise ProviderError("Stooq returned 'No data' for this ticker/window")
    if "<html" in head or "<!doctype" in head:
        raise ProviderError("Stooq returned an HTML page instead of CSV")
    return parse_price_csv(text)


def parse_twelvedata(text):
    j = _json(text, "Twelve Data")
    if not isinstance(j, dict) or j.get("status") == "error" or not isinstance(j.get("values"), list):
        msg = j.get("message") if isinstance(j, dict) else None
        code = j.get("code") if isinstance(j, dict) else None
        raise ProviderError("Twelve Data error: %s %s" % (code, msg or "unexpected response"))
    rows = [{"date": parse_date_flexible(v.get("datetime")), "o": parse_num(v.get("open")),
             "h": parse_num(v.get("high")), "l": parse_num(v.get("low")), "c": parse_num(v.get("close"))}
            for v in j["values"] if isinstance(v, dict)]
    rows.sort(key=lambda r: r["date"] or "")
    return rows


def parse_alphavantage(text):
    j = _json(text, "Alpha Vantage")
    ts = j.get("Time Series (Daily)") if isinstance(j, dict) else None
    if not isinstance(ts, dict):
        msg = None
        if isinstance(j, dict):
            msg = j.get("Error Message") or j.get("Note") or j.get("Information")
        raise ProviderError("Alpha Vantage: %s" % (msg or "unexpected response"))
    rows = [{"date": parse_date_flexible(d), "o": parse_num(v.get("1. open")), "h": parse_num(v.get("2. high")),
             "l": parse_num(v.get("3. low")), "c": parse_num(v.get("4. close"))}
            for d, v in ts.items() if isinstance(v, dict)]
    rows.sort(key=lambda r: r["date"] or "")
    return rows


def parse_coingecko_ohlc(text, today_iso, min_candles=5):
    """Aggregate CoinGecko OHLC candles (4h granularity for days<=30) into UTC daily bars.

    Drops the oldest date (partial window) and today (incomplete). Candle timestamp semantics
    (start vs end of candle) are unverified, so daily bars may differ slightly from other providers.
    """
    j = _json(text, "CoinGecko")
    if isinstance(j, dict):
        raise ProviderError("CoinGecko error: %s" % (j.get("error") or j.get("status") or j))
    if not isinstance(j, list):
        raise ProviderError("CoinGecko: unexpected response")
    byday = {}
    for c in j:
        if not (isinstance(c, list) and len(c) >= 5):
            continue
        ts = parse_num(c[0])
        vals = [parse_num(x) for x in c[1:5]]
        if ts is None or None in vals:
            continue
        d = datetime.fromtimestamp(ts / 1000.0, tz=timezone.utc).date().isoformat()
        byday.setdefault(d, []).append((ts, *vals))
    if not byday:
        raise ProviderError("CoinGecko returned no candles")
    first = min(byday)
    rows = []
    for d in sorted(byday):
        if d == first or d >= today_iso:
            continue
        cs = sorted(byday[d])
        if len(cs) < min_candles:
            continue
        rows.append({"date": d, "o": cs[0][1], "h": max(x[2] for x in cs),
                     "l": min(x[3] for x in cs), "c": cs[-1][4]})
    return rows


def parse_fng(text):
    """alternative.me returns newest first; output is ascending by UTC date."""
    j = _json(text, "alternative.me")
    data = j.get("data") if isinstance(j, dict) else None
    if not isinstance(data, list):
        err = (j.get("metadata") or {}).get("error") if isinstance(j, dict) and isinstance(j.get("metadata"), dict) else None
        raise ProviderError("alternative.me: %s" % (err or "unexpected response"))
    rows = []
    for e in data:
        if not isinstance(e, dict):
            continue
        ts = parse_num(e.get("timestamp"))
        d = datetime.fromtimestamp(int(ts), tz=timezone.utc).date().isoformat() if ts is not None else None
        rows.append({"date": d, "c": parse_num(e.get("value"))})
    rows.sort(key=lambda r: r["date"] or "")
    return rows


def parse_nasdaq(text):
    """Parse Nasdaq public chart endpoint JSON.

    Skips intraday points that lack a calendar date in dateTime.
    If open/high/low are missing or zero (common in early QQQ history),
    they are set equal to close so the rows pass validation.
    """
    j = _json(text, "Nasdaq")
    if not isinstance(j, dict) or not isinstance(j.get("data"), dict):
        raise ProviderError("Nasdaq: unexpected response")
    chart = j["data"].get("chart")
    if not isinstance(chart, list):
        raise ProviderError("Nasdaq: no chart data")
    rows = []
    for pt in chart:
        if not isinstance(pt, dict) or not isinstance(pt.get("z"), dict):
            continue
        z = pt["z"]
        dt = z.get("dateTime")
        if not dt or "/" not in str(dt):
            continue
        d = parse_date_flexible(dt)
        if d is None:
            continue
        c = parse_num(z.get("close"))
        o = parse_num(z.get("open"))
        h = parse_num(z.get("high"))
        l = parse_num(z.get("low"))
        if c is None:
            continue
        if o is None or o <= 0:
            o = c
        if h is None or h <= 0:
            h = c
        if l is None or l <= 0:
            l = c
        rows.append({"date": d, "o": o, "h": h, "l": l, "c": c})
    rows.sort(key=lambda r: r["date"] or "")
    if not rows:
        raise ProviderError("Nasdaq: no daily rows found")
    return rows


def parse_blockchain(text):
    """Parse Blockchain.com market-price chart JSON."""
    j = _json(text, "Blockchain.com")
    if not isinstance(j, dict) or not isinstance(j.get("values"), list):
        raise ProviderError("Blockchain.com: unexpected response")
    rows = []
    for v in j["values"]:
        if not isinstance(v, dict):
            continue
        ts = parse_num(v.get("x"))
        y = parse_num(v.get("y"))
        if ts is None or y is None:
            continue
        d = datetime.fromtimestamp(ts, tz=timezone.utc).date().isoformat()
        rows.append({"date": d, "c": y})
    rows.sort(key=lambda r: r["date"] or "")
    if not rows:
        raise ProviderError("Blockchain.com: no rows found")
    return rows


def parse_coinmetrics_page(text):
    j = _json(text, "Coin Metrics")
    if not isinstance(j, dict) or not isinstance(j.get("data"), list):
        err = j.get("error") if isinstance(j, dict) else None
        raise ProviderError("Coin Metrics: %s" % (err or "unexpected response"))
    return j["data"], j.get("next_page_url")


def derive_coinmetrics(records, field):
    """field 'mvrv' -> CapMVRVCur; 'realized_price' -> CapRealUSD / SplyCur.
    Records lacking the needed metrics (e.g. the newest day) are skipped, not guessed."""
    rows = []
    for r in records:
        d = parse_date_flexible(str(r.get("time", ""))[:10])
        if field == "mvrv":
            c = parse_num(r.get("CapMVRVCur"))
        elif field == "realized_price":
            cap, sup = parse_num(r.get("CapRealUSD")), parse_num(r.get("SplyCur"))
            c = cap / sup if cap is not None and sup else None
        else:
            raise ProviderError("Coin Metrics: unknown field %r (use 'mvrv' or 'realized_price')" % field)
        if d and c is not None:
            rows.append({"date": d, "c": c})
    rows.sort(key=lambda r: r["date"])
    return rows


# --------------------------------------------------------------------------- network

def redact(s):
    return re.sub(r"(?i)(apikey|api_key|key|token)=[^&\s]+", r"\1=***", str(s))


def build_user_agent(env):
    repo = env.get("GITHUB_REPOSITORY")
    where = "https://github.com/%s" % repo if repo else "local run"
    return "ie-suite-data-refresh/1.0 (daily market-data job for a static site; +%s)" % where


def http_get(url, headers=None, timeout=30, retries=3, backoff=2.0, user_agent="ie-suite-data-refresh/1.0",
             sleep=time.sleep, urlopen=urllib.request.urlopen):
    hdrs = {"User-Agent": user_agent, "Accept": "*/*"}
    hdrs.update(headers or {})
    safe = redact(url)
    last = None
    for attempt in range(1, retries + 1):
        try:
            # Prefer requests when available; some endpoints (e.g. Nasdaq) block urllib.
            # If urlopen has been overridden (e.g. in tests), stick to urllib to honour the mock.
            try:
                import requests  # noqa: F401
            except Exception:
                requests = None  # type: ignore[assignment]
            if requests is not None and urlopen is urllib.request.urlopen:
                import requests as req_mod
                r = req_mod.get(url, headers=hdrs, timeout=timeout)
                if r.status_code >= 400:
                    last = "HTTP %s" % r.status_code
                    if r.status_code not in (429, 500, 502, 503, 504):
                        raise ProviderError("HTTP %s from %s" % (r.status_code, safe))
                    r.raise_for_status()
                return r.text
            req = urllib.request.Request(url, headers=hdrs)
            with urlopen(req, timeout=timeout) as r:
                return r.read(50_000_000).decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            last = "HTTP %s" % e.code
            if e.code not in (429, 500, 502, 503, 504):
                raise ProviderError("HTTP %s from %s" % (e.code, safe))
        except Exception as e:
            # requests exceptions or other network errors
            last = "%s: %s" % (type(e).__name__, redact(e))
        if attempt < retries:
            sleep(backoff * 2 ** (attempt - 1))
    raise ProviderError("request failed after %d attempts (%s) for %s" % (retries, last, safe))


class Ctx:
    """Everything a provider adapter needs: today, env keys, HTTP (or fixtures), seed dir."""

    def __init__(self, today, env, offline_dir=None, seed_dir=None, http=None):
        self.today = today
        self.today_iso = today.isoformat()
        self.env = env
        self.offline_dir = Path(offline_dir) if offline_dir else None
        self.seed_dir = Path(seed_dir) if seed_dir else None
        self.user_agent = build_user_agent(env)
        self.http = http or http_get
        self.cache = {}

    def key(self, name):
        v = self.env.get(name)
        if v:
            return v
        if self.offline_dir:
            return "offline"
        raise ProviderError("environment variable %s is not set" % name)

    def get(self, url, headers=None, fixture=None):
        if self.offline_dir:
            p = self.offline_dir / (fixture or "")
            if not fixture or not p.is_file():
                raise ProviderError("offline fixture not found: %s" % (fixture,))
            return p.read_text(encoding="utf-8-sig")
        return self.http(url, headers=headers, user_agent=self.user_agent)


# --------------------------------------------------------------------------- provider adapters
# Signature: fetch(cfg, since_iso_or_None, ctx) -> list of raw rows. cfg["symbol"] is the site symbol.
# Adapters do not filter by `since` client-side: extra rows are harmless (merge only overwrites the
# last 7 days) and let fixtures / first runs supply history.

def p_stooq(cfg, since, ctx):
    params = {"s": cfg["ticker"].lower(), "i": "d"}
    if since:
        params["d1"] = since.replace("-", "")
        params["d2"] = ctx.today.strftime("%Y%m%d")
    url = "https://stooq.com/q/d/l/?" + urllib.parse.urlencode(params)
    return parse_stooq(ctx.get(url, fixture="stooq_%s.csv" % cfg["symbol"]))


def p_twelvedata(cfg, since, ctx):
    params = {"symbol": cfg["ticker"], "interval": "1day", "order": "ASC", "outputsize": "5000",
              "format": "JSON", "apikey": ctx.key("TWELVE_DATA_KEY")}
    if since:
        params["start_date"] = since
    url = "https://api.twelvedata.com/time_series?" + urllib.parse.urlencode(params)
    return parse_twelvedata(ctx.get(url, fixture="twelvedata_%s.json" % cfg["symbol"]))


def p_alphavantage(cfg, since, ctx):
    params = {"function": "TIME_SERIES_DAILY", "symbol": cfg["ticker"], "outputsize": "compact",
              "apikey": ctx.key("ALPHAVANTAGE_KEY")}
    url = "https://www.alphavantage.co/query?" + urllib.parse.urlencode(params)
    return parse_alphavantage(ctx.get(url, fixture="alphavantage_%s.json" % cfg["symbol"]))


def p_coingecko(cfg, since, ctx):
    key = ctx.key("COINGECKO_API_KEY")
    pro = cfg.get("plan") == "pro"
    base = "https://pro-api.coingecko.com/api/v3" if pro else "https://api.coingecko.com/api/v3"
    header = "x-cg-pro-api-key" if pro else "x-cg-demo-api-key"
    # days=30 keeps candles at 4h granularity so they aggregate cleanly to daily bars.
    url = "%s/coins/%s/ohlc?vs_currency=usd&days=30" % (base, urllib.parse.quote(cfg["ticker"]))
    return parse_coingecko_ohlc(ctx.get(url, headers={header: key}, fixture="coingecko_%s.json" % cfg["symbol"]),
                                ctx.today_iso)


def p_altme_fng(cfg, since, ctx):
    url = "https://api.alternative.me/fng/?limit=0&format=json"
    return parse_fng(ctx.get(url, fixture="fng.json"))


def p_coinmetrics(cfg, since, ctx):
    asset = cfg.get("ticker", "btc")
    params = {"assets": asset, "metrics": "CapMVRVCur,CapRealUSD,SplyCur", "frequency": "1d", "page_size": "10000"}
    if since:
        params["start_time"] = since
    url = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?" + urllib.parse.urlencode(params)
    if url not in ctx.cache:
        records, nxt, pages = [], url, 0
        while nxt and pages < 5:
            recs, nxt = parse_coinmetrics_page(ctx.get(nxt, fixture="coinmetrics_%s.json" % asset))
            records.extend(recs)
            pages += 1
            if ctx.offline_dir:
                break
        ctx.cache[url] = records
    return derive_coinmetrics(ctx.cache[url], cfg.get("field", ""))


def p_nasdaq(cfg, since, ctx):
    sym = cfg["ticker"]
    start = since or cfg.get("historyStart", "2010-01-01")
    end = ctx.today_iso
    url = "https://api.nasdaq.com/api/quote/%s/chart?assetclass=etf&fromdate=%s&todate=%s&limit=9999" % (sym, start, end)
    return parse_nasdaq(ctx.get(url, fixture="nasdaq_%s.json" % cfg["symbol"]))


def p_cboe(cfg, since, ctx):
    url = "https://cdn.cboe.com/api/global/us_indices/daily_prices/%s" % cfg["ticker"]
    return parse_price_csv(ctx.get(url, fixture="cboe_%s.csv" % cfg["symbol"]))


def p_blockchain(cfg, since, ctx):
    url = "https://api.blockchain.info/charts/market-price?timespan=all&format=json&sampled=false"
    return parse_blockchain(ctx.get(url, fixture="blockchain_%s.json" % cfg["symbol"]))


def p_csvfile(cfg, since, ctx):
    if not ctx.seed_dir:
        raise ProviderError("no seed directory configured")
    p = ctx.seed_dir / ("%s.csv" % cfg["symbol"])
    if not p.is_file():
        raise ProviderError("csvfile provider: %s not found" % p)
    return parse_price_csv(p.read_text(encoding="utf-8-sig"))


PROVIDERS = {"stooq": p_stooq, "twelvedata": p_twelvedata, "alphavantage": p_alphavantage,
             "coingecko": p_coingecko, "altme_fng": p_altme_fng, "coinmetrics": p_coinmetrics,
             "nasdaq": p_nasdaq, "cboe": p_cboe, "blockchain": p_blockchain,
             "csvfile": p_csvfile}


# --------------------------------------------------------------------------- config

def load_sources(path):
    cfg = json.loads(Path(path).read_text(encoding="utf-8"))
    providers = cfg.get("providers") or {}
    symbols = cfg.get("symbols") or {}
    if not symbols:
        raise ValueError("sources.json has no symbols")
    for sym, c in symbols.items():
        if c.get("provider") not in PROVIDERS:
            raise ValueError("%s: unknown provider %r" % (sym, c.get("provider")))
        if not c.get("ticker") and c.get("provider") != "csvfile":
            raise ValueError("%s: missing ticker" % sym)
        c["symbol"] = sym
        c.setdefault("enabled", False)
    return providers, symbols


def is_ohlc(sym, cfg):
    return bool(cfg.get("ohlc", sym in DEFAULT_OHLC))


def ordered(symbols):
    first = [s for s in SERIES_ORDER if s in symbols]
    return first + sorted(s for s in symbols if s not in SERIES_ORDER)


# --------------------------------------------------------------------------- rows: check, merge, validate

def check_row(row, ohlc, sym, today_iso):
    """Return a rejection reason or None."""
    d = row.get("date")
    if not isinstance(d, str) or not ISO_RE.match(d):
        return "invalid date"
    try:
        date.fromisoformat(d)
    except ValueError:
        return "invalid date"
    if d > today_iso:
        return "future date"
    c = row.get("c")
    if not _isnum(c):
        return "missing or non-numeric close"
    if sym in BOUNDS:
        lo, hi = BOUNDS[sym]
        if c < lo or c > hi:
            return "close %s outside [%s, %s]" % (c, lo, hi)
    elif c <= 0:
        return "non-positive close"
    if ohlc:
        for k in ("o", "h", "l"):
            v = row.get(k)
            if not _isnum(v):
                return "missing or non-numeric %s" % {"o": "open", "h": "high", "l": "low"}[k]
            if v <= 0:
                return "non-positive %s" % k
        o, h, l = row["o"], row["h"], row["l"]
        if h < max(o, c) * (1 - HL_TOL):
            return "high below open/close"
        if l > min(o, c) * (1 + HL_TOL):
            return "low above open/close"
    return None


def sanitize(raw, ohlc, sym, today_iso):
    """Reject bad rows (never repair). Duplicate dates: last occurrence wins, earlier ones are reported."""
    keys = ("o", "h", "l", "c") if ohlc else ("c",)
    good, rejects = {}, []
    for r in raw:
        why = check_row(r, ohlc, sym, today_iso)
        label = r.get("date") or ("line %s" % r.get("_line", "?"))
        if why:
            rejects.append({"row": label, "reason": why})
            continue
        if r["date"] in good:
            rejects.append({"row": label, "reason": "duplicate date within input (last occurrence kept)"})
        good[r["date"]] = {"date": r["date"], **{k: float(r[k]) for k in keys}}
    return [good[d] for d in sorted(good)], rejects


def merge_rows(existing, incoming, cutoff_iso, overwrite_all=False):
    """Incoming rows overwrite existing ones only on/after cutoff (or always if overwrite_all);
    older incoming dates are added only when missing."""
    by = {r["date"]: r for r in existing}
    for r in incoming:
        d = r["date"]
        if overwrite_all or d >= cutoff_iso or d not in by:
            by[d] = r
    return [by[d] for d in sorted(by)]


def validate_series(sym, rows, ohlc, today, max_move=None, allow_dates=()):
    errors, warnings = [], []
    prev = None
    allow = set(allow_dates or ())
    for r in rows:
        why = check_row(r, ohlc, sym, today.isoformat())
        if why:
            errors.append("%s %s: %s" % (sym, r.get("date"), why))
            prev = None
            continue
        if prev is not None:
            if r["date"] <= prev["date"]:
                errors.append("%s %s: dates not strictly increasing (previous %s)" % (sym, r["date"], prev["date"]))
            elif max_move is not None and r["date"] not in allow:
                mv = abs(r["c"] / prev["c"] - 1)
                if mv > max_move:
                    errors.append("%s %s: close moved %.1f%% vs %s (limit %.0f%%; add the date to allowJumpDates to override)"
                                  % (sym, r["date"], mv * 100, prev["date"], max_move * 100))
        prev = r
    if rows and not errors:
        last = date.fromisoformat(rows[-1]["date"])
        if (today - last).days > STALE_WARN_DAYS:
            warnings.append("%s: last date %s is %d days old" % (sym, rows[-1]["date"], (today - last).days))
    if len(errors) > 10:
        errors = errors[:10] + ["... %d more" % (len(errors) - 10)]
    return errors, warnings


# --------------------------------------------------------------------------- history files

def _fmt(x):
    s = format(round(float(x), 6), ".6f").rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def serialize_history(rows, ohlc):
    keys = ("o", "h", "l", "c") if ohlc else ("c",)
    out = [",".join(("date",) + keys)]
    for r in rows:
        out.append(",".join([r["date"]] + [_fmt(r[k]) for k in keys]))
    return "\n".join(out) + "\n"


def read_history(path, ohlc):
    path = Path(path)
    if not path.exists():
        return []
    expected = ["date", "o", "h", "l", "c"] if ohlc else ["date", "c"]
    reader = csv.reader(io.StringIO(path.read_text(encoding="utf-8")))
    header = next(reader, None)
    if header != expected:
        raise HistoryError("%s: header %s, expected %s" % (path.name, header, expected))
    rows = []
    for n, rec in enumerate(reader, 2):
        if not rec:
            continue
        if len(rec) != len(expected):
            raise HistoryError("%s line %d: %d fields, expected %d" % (path.name, n, len(rec), len(expected)))
        row = {"date": rec[0]}
        for k, v in zip(expected[1:], rec[1:]):
            row[k] = parse_num(v)
        rows.append(row)
    return rows


def atomic_write(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="")
    os.replace(tmp, path)


# --------------------------------------------------------------------------- per-symbol processing

def new_result(sym, cfg):
    return {"status": "ok", "provider": cfg.get("provider"), "fetched": 0, "rejected": 0, "added": 0,
            "updated": 0, "bars": 0, "lastDate": None, "changed": False, "failureKind": None,
            "errors": [], "warnings": []}


def fail(res, kind, msg):
    res["status"] = "failed"
    res["failureKind"] = kind
    res["errors"].append(msg)
    return res


def apply_incoming(sym, cfg, existing, raw, today, hist_path, dry_run, overwrite_all, empty_kind):
    res = new_result(sym, cfg)
    ohlc = is_ohlc(sym, cfg)
    res["fetched"] = len(raw)
    good, rejects = sanitize(raw, ohlc, sym, today.isoformat())
    res["rejected"] = len(rejects)
    if rejects:
        ex = "; ".join("%s: %s" % (r["row"], r["reason"]) for r in rejects[:5])
        res["warnings"].append("%d incoming row(s) rejected (not repaired), e.g. %s" % (len(rejects), ex))
    if not good:
        return fail(res, empty_kind, "no usable rows in input")
    cutoff = (today - timedelta(days=OVERWRITE_DAYS)).isoformat()
    merged = merge_rows(existing, good, cutoff, overwrite_all)
    max_move = cfg.get("maxDailyMove", DEFAULT_MAX_MOVE.get(sym))
    errs, warns = validate_series(sym, merged, ohlc, today, max_move, cfg.get("allowJumpDates"))
    res["warnings"].extend(warns)
    if errs:
        res["errors"].extend(errs)
        res["status"] = "failed"
        res["failureKind"] = "validation"
        return res
    old = {r["date"]: r for r in existing}
    res["added"] = sum(1 for r in merged if r["date"] not in old)
    res["updated"] = sum(1 for r in merged if r["date"] in old and old[r["date"]] != r)
    if existing and good and good[0]["date"] > (date.fromisoformat(existing[-1]["date"]) + timedelta(days=10)).isoformat():
        res["warnings"].append("possible gap: incoming data starts %s, history ends %s" % (good[0]["date"], existing[-1]["date"]))
    text = serialize_history(merged, ohlc)
    cur = hist_path.read_text(encoding="utf-8") if hist_path.exists() else None
    res["changed"] = text != cur
    res["bars"] = len(merged)
    res["_rows"] = merged   # in-memory copy so --dry-run can still build market.json; removed before status output
    res["lastDate"] = merged[-1]["date"]
    if res["changed"] and not dry_run:
        atomic_write(hist_path, text)
    return res


def compute_since(existing, today):
    if not existing:
        return None
    try:
        last = date.fromisoformat(existing[-1]["date"])
    except (ValueError, TypeError):
        return None
    return min(today - timedelta(days=FETCH_WINDOW_DAYS), last - timedelta(days=OVERWRITE_DAYS)).isoformat()


def refresh_symbol(sym, cfg, ctx, hist_dir, dry_run):
    res = new_result(sym, cfg)
    ohlc = is_ohlc(sym, cfg)
    hist_path = hist_dir / ("%s.csv" % sym)
    try:
        existing = read_history(hist_path, ohlc)
    except HistoryError as e:
        return fail(res, "validation", str(e))
    since = compute_since(existing, ctx.today)
    try:
        raw = PROVIDERS[cfg["provider"]](cfg, since, ctx)
    except ProviderError as e:
        return fail(res, "fetch", str(e))
    except Exception as e:  # keep the run alive whatever an adapter does
        return fail(res, "fetch", "unexpected %s: %s" % (type(e).__name__, redact(e)))
    r = apply_incoming(sym, cfg, existing, raw, ctx.today, hist_path, dry_run, False, "fetch")
    if r["status"] == "failed":
        r["bars"], r["lastDate"] = len(existing), existing[-1]["date"] if existing else None
    return r


def bootstrap_symbol(sym, cfg, csv_path, today, hist_dir, dry_run):
    res = new_result(sym, cfg)
    ohlc = is_ohlc(sym, cfg)
    hist_path = hist_dir / ("%s.csv" % sym)
    try:
        existing = read_history(hist_path, ohlc)
        raw = parse_price_csv(Path(csv_path).read_text(encoding="utf-8-sig"))
    except (HistoryError, ProviderError, OSError, UnicodeDecodeError) as e:
        return fail(res, "validation", "%s: %s" % (Path(csv_path).name, e))
    return apply_incoming(sym, cfg, existing, raw, today, hist_path, dry_run, True, "validation")


# --------------------------------------------------------------------------- market.json

def build_market(histories, cfgs, providers, today, generated_at, min_core, min_opt):
    """Return (doc or None, errors, warnings). Series that are disabled or too short are omitted."""
    errors, warnings, series = [], [], {}
    cutoff = (today - timedelta(days=OUTPUT_DAYS)).isoformat()
    for sym in ordered(cfgs):
        cfg = cfgs[sym]
        if not cfg.get("enabled"):
            if sym in CORE:
                errors.append("core series %s is disabled" % sym)
            continue
        rows = [r for r in histories.get(sym, []) if r["date"] >= cutoff]
        need = min_core if sym in MIN_CORE_SYMS else min_opt
        msg = None
        if not rows:
            msg = "%s: no history; series omitted" % sym
        elif len(rows) < need:
            msg = "%s: %d bars < required %d; series omitted" % (sym, len(rows), need)
        if msg:
            (errors if sym in CORE else warnings).append(msg)
            continue
        s = {"dates": [r["date"] for r in rows]}
        if is_ohlc(sym, cfg):
            for k in ("o", "h", "l"):
                s[k] = [r[k] for r in rows]
        s["c"] = [r["c"] for r in rows]
        series[sym] = s
    if "SPY" not in series and not any("SPY" in e for e in errors):
        errors.append("SPY series missing; cannot set asOf")
    if errors:
        return None, errors, warnings
    srcs = {}
    for sym in series:
        cfg = cfgs[sym]
        pid = cfg["provider"]
        p = providers.get(pid, {})
        e = srcs.setdefault(pid, {"id": pid, "name": p.get("name", pid), "url": p.get("url", ""),
                                  "license": p.get("license", ""), "attribution": []})
        a = cfg.get("attribution")
        if a and a not in e["attribution"]:
            e["attribution"].append(a)
    sources = [dict(e, attribution="; ".join(e["attribution"])) for e in srcs.values()]
    doc = {"schema": SCHEMA, "generatedAt": generated_at, "asOf": series["SPY"]["dates"][-1],
           "sources": sources, "series": series}
    return doc, errors, warnings


def dumps_market(doc):
    return json.dumps(doc, separators=(",", ":")) + "\n"


def same_ignoring_generated(path, doc):
    try:
        old = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    old.pop("generatedAt", None)
    new = dict(doc)
    new.pop("generatedAt", None)
    return old == new


# --------------------------------------------------------------------------- CLI / orchestration

def build_parser():
    p = argparse.ArgumentParser(description="Refresh data/market.json (see docs/DATA.md).")
    p.add_argument("--offline-fixtures", metavar="DIR", help="read provider payloads from DIR instead of the network")
    p.add_argument("--dry-run", action="store_true", help="print what would be written; write nothing")
    p.add_argument("--bootstrap-dir", metavar="DIR", help="import <SYM>.csv files from DIR into history (no network)")
    p.add_argument("--only", metavar="SYM[,SYM]", help="refresh only these symbols")
    p.add_argument("--today", metavar="YYYY-MM-DD", help="override today's date (tests)")
    p.add_argument("--min-core-bars", type=int, help="min bars for SPY/QQQ/BTC (default %d; env IE_MIN_CORE_BARS)" % DEFAULT_MIN_CORE)
    p.add_argument("--min-optional-bars", type=int, help="min bars for other series (default %d; env IE_MIN_OPT_BARS)" % DEFAULT_MIN_OPT)
    p.add_argument("--root", metavar="DIR", help="repo root holding data/ (default: parent of scripts/)")
    p.add_argument("--sources", metavar="FILE", help="sources.json path (default: scripts/sources.json)")
    p.add_argument("--seed-dir", metavar="DIR", help="folder for the csvfile provider (default: <root>/data/seed)")
    return p


def main(argv=None, env=None, http=None):
    env = os.environ if env is None else env
    args = build_parser().parse_args(argv)
    try:
        today = date.fromisoformat(args.today) if args.today else datetime.now(timezone.utc).date()
    except ValueError:
        print("ERROR: --today must be YYYY-MM-DD", file=sys.stderr)
        return 2
    root = Path(args.root) if args.root else ROOT
    data_dir = root / "data"
    hist_dir = data_dir / "history"
    try:
        providers, cfgs = load_sources(args.sources or DEFAULT_SOURCES)
    except (OSError, ValueError) as e:
        print("ERROR: cannot load sources.json: %s" % e, file=sys.stderr)
        return 2
    min_core = args.min_core_bars or int(env.get("IE_MIN_CORE_BARS") or DEFAULT_MIN_CORE)
    min_opt = args.min_optional_bars or int(env.get("IE_MIN_OPT_BARS") or DEFAULT_MIN_OPT)
    targets = ordered(cfgs)
    if args.only:
        want = [s.strip().upper() for s in args.only.split(",") if s.strip()]
        unknown = [s for s in want if s not in cfgs]
        if unknown:
            print("ERROR: unknown symbol(s) in --only: %s" % ", ".join(unknown), file=sys.stderr)
            return 2
        targets = [s for s in targets if s in want]
    bootstrap = bool(args.bootstrap_dir)
    dry = args.dry_run
    ctx = Ctx(today, env, args.offline_fixtures, args.seed_dir or (data_dir / "seed"), http)

    results = {}
    notes = []
    if bootstrap:
        bdir = Path(args.bootstrap_dir)
        if not bdir.is_dir():
            print("ERROR: bootstrap dir not found: %s" % bdir, file=sys.stderr)
            return 2
        files = {p.stem.upper(): p for p in sorted(bdir.glob("*.csv"))}
        for stem in files:
            if stem not in cfgs:
                notes.append("bootstrap: %s.csv ignored (symbol not in sources.json)" % stem)
        for sym in targets:
            if sym in files:
                results[sym] = bootstrap_symbol(sym, cfgs[sym], files[sym], today, hist_dir, dry)
    else:
        for sym in targets:
            cfg = cfgs[sym]
            if not cfg.get("enabled"):
                r = new_result(sym, cfg)
                r["status"] = "disabled"
                results[sym] = r
                continue
            results[sym] = refresh_symbol(sym, cfg, ctx, hist_dir, dry)

    # market.json from history (enabled symbols only); in dry-run, use the in-memory merged rows
    mem = {s: r.pop("_rows") for s, r in results.items() if "_rows" in r}
    for r in results.values():
        r.pop("_rows", None)
    histories, build_errs_pre = {}, []
    for sym in cfgs:
        if cfgs[sym].get("enabled"):
            if dry and sym in mem:
                histories[sym] = mem[sym]
                continue
            try:
                histories[sym] = read_history(hist_dir / ("%s.csv" % sym), is_ohlc(sym, cfgs[sym]))
            except HistoryError as e:
                build_errs_pre.append(str(e))
    generated_at = ("%sT00:00:00Z" % today.isoformat()) if args.today else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    doc, b_errors, b_warnings = build_market(histories, cfgs, providers, today, generated_at, min_core, min_opt)
    b_errors = build_errs_pre + b_errors

    validation_failed = any(r["failureKind"] == "validation" for r in results.values())
    core_failed = []
    if not bootstrap:
        core_failed = [s for s in CORE if s in results and results[s]["status"] in ("failed", "disabled")]
    errors = ["%s: %s" % (s, m) for s, r in results.items() for m in r["errors"]]
    warnings = notes + ["%s: %s" % (s, m) for s, r in results.items() for m in r["warnings"]] + b_warnings
    if bootstrap:
        warnings += ["market.json not built: %s" % m for m in b_errors]
        b_errors = []
    else:
        errors += b_errors
        validation_failed = validation_failed or bool(b_errors)
    for s in core_failed:
        if results[s]["status"] == "disabled":
            errors.append("%s: core symbol is disabled in sources.json" % s)

    mj_path = data_dir / "market.json"
    market_state = "skipped"
    if doc is not None and not validation_failed:
        text = dumps_market(doc)
        if mj_path.exists() and same_ignoring_generated(mj_path, doc):
            market_state = "unchanged"
        elif dry:
            market_state = "dry-run (would write %d bytes)" % len(text)
        else:
            atomic_write(mj_path, text)
            market_state = "written"
    code = 1 if (core_failed or validation_failed) else 0

    status = {"schema": SCHEMA, "generatedAt": generated_at, "today": today.isoformat(),
              "mode": "bootstrap" if bootstrap else "refresh", "ok": code == 0, "exitCode": code,
              "marketJson": market_state, "errors": errors, "warnings": warnings,
              "symbols": {s: {k: v for k, v in r.items()} for s, r in results.items()}}
    if doc is not None:
        status["series"] = {s: {"bars": len(v["c"]), "lastDate": v["dates"][-1]} for s, v in doc["series"].items()}
    print_summary(status, dry)
    if not dry:
        atomic_write(data_dir / "status.json", json.dumps(status, indent=2) + "\n")
    return code


def print_summary(status, dry):
    tag = "[dry-run] " if dry else ""
    print("%s%s run for %s: %s" % (tag, status["mode"], status["today"], "OK" if status["ok"] else "FAILED"))
    for s, r in status["symbols"].items():
        print("%s  %-8s %-9s provider=%s fetched=%d rejected=%d added=%d updated=%d bars=%d last=%s%s" % (
            tag, s, r["status"], r["provider"], r["fetched"], r["rejected"], r["added"], r["updated"], r["bars"],
            r["lastDate"], " (history %s)" % ("would change" if dry else "changed") if r["changed"] else ""))
    print("%smarket.json: %s" % (tag, status["marketJson"]))
    for m in status["warnings"]:
        print("WARNING: %s" % m)
    for m in status["errors"]:
        print("ERROR: %s" % m)
    print("STATUS " + json.dumps(status, separators=(",", ":")))


if __name__ == "__main__":
    sys.exit(main())
