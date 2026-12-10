#!/usr/bin/env python3
"""Temporary probe 2: run the real adapters live and compare each primary source with Yahoo on shared dates."""
import datetime
import sys
import time

sys.path.insert(0, "research-pipeline")
import fetch_data as fd  # noqa: E402

today = datetime.datetime.now(datetime.timezone.utc).date()
ctx = fd.Ctx(today, {}, None, None, None)
since = (today - datetime.timedelta(days=45)).isoformat()
print("probe 2 | now UTC", ctx.now_utc.isoformat(timespec="seconds"), "| since", since, flush=True)


def run(pid, cfg):
    t0 = time.time()
    try:
        rows = fd.PROVIDERS[pid](dict(cfg, provider=pid), since, ctx)
        rows = [r for r in rows if r.get("date") and r["date"] >= since]
        return rows, time.time() - t0, None
    except Exception as e:  # keep probing
        return None, time.time() - t0, "%s: %s" % (type(e).__name__, str(e)[:200])


def closes(rows):
    return {r["date"]: r["c"] for r in rows if r.get("c")}


def compare(sym, pid, cfg, ytick):
    a, ta, ea = run(pid, dict(cfg, symbol=sym))
    b, tb, eb = run("yahoo", {"symbol": sym, "ticker": ytick})
    print("== %-6s %s: %s | yahoo %s: %s" % (
        sym, pid, ("%d rows, last %s, %.1fs" % (len(a), a[-1]["date"], ta)) if a else ("FAILED %.1fs %s" % (ta, ea)),
        ytick, ("%d rows, last %s, %.1fs" % (len(b), b[-1]["date"], tb)) if b else ("FAILED %.1fs %s" % (tb, eb)), ), flush=True)
    if a and b:
        ca, cb = closes(a), closes(b)
        shared = sorted(set(ca) & set(cb))
        gaps = sorted(((abs(cb[d] / ca[d] - 1) * 100, d, ca[d], cb[d]) for d in shared), reverse=True)
        print("   shared=%d  largest gaps (pct, date, primary, yahoo): %s" % (
            len(shared), [(round(g, 4), d, p, y) for g, d, p, y in gaps[:3]]), flush=True)


for s in ("SPY", "QQQ", "HYG", "IEF", "RSP"):
    compare(s, "nasdaq", {"ticker": s}, s)
compare("VIX", "cboe", {"ticker": "VIX_History.csv"}, "^VIX")
compare("VIX3M", "cboe", {"ticker": "VIX3M_History.csv"}, "^VIX3M")
compare("BTC", "blockchain", {"ticker": "market-price"}, "BTC-USD")

t0 = time.time()
try:
    rows = fd.PROVIDERS["altme_fng"]({"symbol": "SENT", "ticker": "fng", "provider": "altme_fng"}, since, ctx)
    print("== SENT altme_fng: %d rows, last %s %s, %.1fs" % (len(rows), rows[-1]["date"], rows[-1]["c"], time.time() - t0), flush=True)
except Exception as e:
    print("== SENT altme_fng FAILED %.1fs %s: %s" % (time.time() - t0, type(e).__name__, str(e)[:200]), flush=True)
