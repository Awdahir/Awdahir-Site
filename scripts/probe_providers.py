#!/usr/bin/env python3
"""Temporary probe: which price sources answer from GitHub's runners, and how fast?

Reads public endpoints once each and prints one line per test. Writes nothing and uses no secrets.
Used only on the probe-providers branch to choose fallback sources for the market data job.
"""
import datetime
import json
import time

import requests

UA_BOT = "ie-suite-data-refresh/1.0 (daily market-data job for a static site; +https://github.com/Awdahir/Awdahir-Site)"
UA_WEB = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
          "Chrome/131.0.0.0 Safari/537.36")
WEB = {"User-Agent": UA_WEB, "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9"}
NAS = dict(WEB, Origin="https://www.nasdaq.com", Referer="https://www.nasdaq.com/")

today = datetime.datetime.now(datetime.timezone.utc).date()
frm = (today - datetime.timedelta(days=35)).isoformat()
frm_c = frm.replace("-", "")
to = today.isoformat()
to_c = to.replace("-", "")


def tail_csv(text, n=2):
    lines = [x for x in text.strip().splitlines() if x.strip()]
    return " || ".join(lines[:1] + lines[-n:])


def show_nasdaq_chart(text):
    d = json.loads(text).get("data") or {}
    chart = d.get("chart")
    rows = [p["z"] for p in (chart or []) if isinstance(p, dict) and isinstance(p.get("z"), dict)]
    return "chart rows=%d last=%s" % (len(rows), [(r.get("dateTime"), r.get("close")) for r in rows[-2:]])


def show_nasdaq_hist(text):
    d = json.loads(text).get("data") or {}
    rows = (d.get("tradesTable") or {}).get("rows") or []
    return "historical rows=%d newest=%s" % (len(rows), rows[:2])


def show_yahoo(text):
    res = json.loads(text)["chart"]["result"][0]
    ts, q = res["timestamp"], res["indicators"]["quote"][0]
    out = [(datetime.datetime.fromtimestamp(t, datetime.timezone.utc).strftime("%Y-%m-%d"),
            round(c, 2) if c else None) for t, c in zip(ts[-3:], q["close"][-3:])]
    return "rows=%d last=%s" % (len(ts), out)


def show_keys(text):
    j = json.loads(text)
    d = j.get("data") if isinstance(j, dict) else None
    return "keys=%s data_keys=%s" % (list(j.keys())[:8], list(d.keys())[:10] if isinstance(d, dict) else type(d).__name__)


def show_av(text):
    j = json.loads(text)
    ts = j.get("Time Series (Daily)")
    return ("rows=%d" % len(ts)) if ts else ("no series: %s" % str(j)[:140])


def show_td(text):
    j = json.loads(text)
    v = j.get("values")
    return ("rows=%d newest=%s" % (len(v), v[0])) if v else ("no values: %s" % str(j)[:140])


def show_csv(text):
    return tail_csv(text)


TESTS = [
    ("control: Cboe VIX history csv", "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv", WEB, show_csv),
    ("nasdaq chart SPY, bot UA (what the job sends)",
     "https://api.nasdaq.com/api/quote/SPY/chart?assetclass=etf&fromdate=%s&todate=%s&limit=9999" % (frm, to),
     {"User-Agent": UA_BOT, "Accept": "*/*"}, show_nasdaq_chart),
    ("nasdaq chart SPY, browser headers",
     "https://api.nasdaq.com/api/quote/SPY/chart?assetclass=etf&fromdate=%s&todate=%s&limit=9999" % (frm, to),
     NAS, show_nasdaq_chart),
    ("nasdaq historical SPY, browser headers",
     "https://api.nasdaq.com/api/quote/SPY/historical?assetclass=etf&fromdate=%s&limit=9999&todate=%s" % (frm, to),
     NAS, show_nasdaq_hist),
    ("nasdaq info SPY, browser headers", "https://api.nasdaq.com/api/quote/SPY/info?assetclass=etf", NAS, show_keys),
    ("stooq SPY csv", "https://stooq.com/q/d/l/?s=spy.us&i=d&d1=%s&d2=%s" % (frm_c, to_c), WEB, show_csv),
    ("stooq HYG csv", "https://stooq.com/q/d/l/?s=hyg.us&i=d&d1=%s&d2=%s" % (frm_c, to_c), WEB, show_csv),
    ("stooq.pl SPY csv", "https://stooq.pl/q/d/l/?s=spy.us&i=d&d1=%s&d2=%s" % (frm_c, to_c), WEB, show_csv),
    ("yahoo query1 SPY 1mo", "https://query1.finance.yahoo.com/v8/finance/chart/SPY?range=1mo&interval=1d", WEB, show_yahoo),
    ("yahoo query2 HYG 1mo", "https://query2.finance.yahoo.com/v8/finance/chart/HYG?range=1mo&interval=1d", WEB, show_yahoo),
    ("fred SP500 csv", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=SP500&cosd=%s" % frm, WEB, show_csv),
    ("cboe delayed chart SPY", "https://cdn.cboe.com/api/global/delayed_quotes/charts/historical/SPY.json", WEB, show_keys),
    ("alphavantage demo key (IBM)", "https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=IBM&apikey=demo", WEB, show_av),
    ("twelvedata demo key (AAPL)", "https://api.twelvedata.com/time_series?symbol=AAPL&interval=1day&outputsize=5&apikey=demo", WEB, show_td),
]

print("probe date (UTC):", today.isoformat(), "| window from", frm, flush=True)
for name, url, headers, shower in TESTS:
    t0 = time.time()
    try:
        r = requests.get(url, headers=headers, timeout=(10, 25))
        dt = time.time() - t0
        body = r.text
        try:
            info = shower(body) if r.status_code == 200 else body[:140].replace("\n", " ")
        except Exception as e:  # keep probing whatever one parser does
            info = "parse error %s: %s | %s" % (type(e).__name__, e, body[:120].replace("\n", " "))
        print("%-46s HTTP %s %5.1fs %7d B server=%s | %s" % (name, r.status_code, dt, len(body), r.headers.get("server", "-"), info), flush=True)
    except Exception as e:
        print("%-46s FAILED after %.1fs  %s: %s" % (name, time.time() - t0, type(e).__name__, str(e)[:110]), flush=True)
