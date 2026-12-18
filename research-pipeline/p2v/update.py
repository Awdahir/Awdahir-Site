#!/usr/bin/env python3
"""Refresh the saved data behind the Bitcoin P2V page (data/p2v/).

Run once a day by .github/workflows/refresh-p2v.yml. The page itself brings the saved numbers up to the current
hour in the visitor's browser, so this job only keeps that gap short and keeps the history honest.

  1. Adds the hourly closes that finished since the saved data ends (Bitstamp BTC/USD; a label is the hour's END, UTC).
  2. Adds the median time past of every new block 144 * k (mempool.space, Blockstream as a backup): the model's "steps".
  3. Runs the model over the whole history (p2v_model.py) and writes data/p2v/p2v.json.

Rules it keeps:
  * One price source. If Bitstamp does not answer, or disagrees with the saved hours it overlaps by more than 2 percent,
    nothing is written and the run fails, so a bad feed never reaches the site.
  * An hour with no candle repeats the previous close (the page does the same).
  * Readings of earlier hours must not move: a change of more than two storage steps in anything older than three
    days means the code or the data changed under us, and the run fails instead of publishing it.
  * If there is nothing new, no file is touched.

Usage:  python research-pipeline/p2v/update.py [--root .] [--skip-if-fresh-hours N] [--now UNIX] [--dry-run]
Needs numpy. Standard library for the rest.
"""
import argparse
import base64
import csv
import gzip
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import p2v_model as M  # noqa: E402

HOUR, DAY = 3600, 86400
BITSTAMP = "https://www.bitstamp.net/api/v2/ohlc/btcusd/"
MEMPOOL = "https://mempool.space/api"
BLOCKSTREAM = "https://blockstream.info/api"
USER_AGENT = "immigranteconomist-p2v-refresh/1.0 (+https://immigranteconomist.com)"

OVERLAP_HOURS = 48          # saved hours that are fetched again and compared
MAX_OVERLAP_DIFF = 0.02     # largest tolerated difference between saved and fetched close (2 percent)
MAX_FEED_LAG_HOURS = 3      # newest finished candle may be at most this far behind the clock
CONFIRMATIONS = 6           # a step block must be this deep before it counts
STABLE_AFTER_HOURS = 72     # readings older than this must not change between runs
STABLE_TOLERANCE = 2        # in storage steps of 1 / V_SCALE
STEP_BLOCKS = M.PARAMS["step_blocks"]


class UpdateError(RuntimeError):
    pass


# ------------------------------------------------------------------ network

def fetch(url, timeout=30, tries=3):
    """GET a URL and return the body as bytes. Tests replace this function."""
    last = None
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json, text/plain"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            last = e
            if e.code not in (429, 500, 502, 503, 504):
                break
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
        time.sleep(2 * (3 ** attempt))
    raise UpdateError(f"could not read {url}: {last}")


def get_json(url):
    try:
        return json.loads(fetch(url))
    except ValueError as e:
        raise UpdateError(f"{url} did not return JSON: {e}")


# ------------------------------------------------------------------ files

def read_hourly(path):
    with gzip.open(path, "rt", newline="") as f:
        rows = list(csv.reader(f))
    if rows[0] != ["label", "close"]:
        raise UpdateError(f"{path}: unexpected header {rows[0]}")
    T = np.array([int(r[0]) for r in rows[1:]], dtype="int64")
    P = np.array([float(r[1]) for r in rows[1:]], dtype=float)
    return T, P


def store_price(x):
    """Prices are stored with 2 decimals from 100 up and 6 below, like the seed file."""
    return round(float(x), 2) if x >= 100 else round(float(x), 6)


def write_atomic(path, data):
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(data)
    os.replace(tmp, path)


def hourly_bytes(T, P):
    text = io.StringIO()
    w = csv.writer(text, lineterminator="\n")
    w.writerow(["label", "close"])
    for t, p in zip(T.tolist(), P.tolist()):
        w.writerow([t, repr(store_price(p))])
    raw = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=raw, compresslevel=9, mtime=0) as g:
        g.write(text.getvalue().encode("ascii"))
    return raw.getvalue()


def read_steps(path):
    with open(path, newline="") as f:
        rows = list(csv.reader(f))
    if rows[0] != ["height", "time"]:
        raise UpdateError(f"{path}: unexpected header {rows[0]}")
    h = np.array([int(r[0]) for r in rows[1:]], dtype="int64")
    t = np.array([int(r[1]) for r in rows[1:]], dtype="int64")
    if not (h == STEP_BLOCKS * np.arange(1, len(h) + 1)).all():
        raise UpdateError("step-times.csv must hold block 144, 288, 432 ... with nothing missing")
    if not (np.diff(t) > 0).all():
        raise UpdateError("step times must increase")
    return t


def steps_bytes(t):
    text = io.StringIO()
    w = csv.writer(text, lineterminator="\n")
    w.writerow(["height", "time"])
    for i, x in enumerate(t.tolist()):
        w.writerow([STEP_BLOCKS * (i + 1), x])
    return text.getvalue().encode("ascii")


# ------------------------------------------------------------------ hourly closes

def fetch_candles(first_open, now_floor):
    """Finished hourly candles from Bitstamp, oldest first: {label: close}. A candle's label is its open time + 1 hour."""
    out = {}
    cur = first_open
    for _ in range(60):
        doc = get_json(f"{BITSTAMP}?step=3600&limit=1000&start={cur}")
        try:
            rows = doc["data"]["ohlc"]
        except (KeyError, TypeError):
            raise UpdateError("Bitstamp answered in a shape this script does not know")
        if not rows:
            break
        top = cur
        for r in rows:
            o = int(r["timestamp"])
            c = float(r["close"])
            if o % HOUR or not (c > 0):
                raise UpdateError(f"Bitstamp sent a bad candle: {r}")
            if o + HOUR <= now_floor:
                out[o + HOUR] = c
            top = max(top, o)
        if top + HOUR >= now_floor:
            break
        cur = top + HOUR
    return out


def merge_hours(T, P, fresh, now_floor):
    """Saved hours with the overlap re-checked and the new finished hours appended. Returns (T, P, number_added)."""
    if not fresh:
        raise UpdateError("Bitstamp returned no finished hourly candles")
    newest = max(fresh)
    if newest < now_floor - MAX_FEED_LAG_HOURS * HOUR:
        raise UpdateError(f"Bitstamp's newest finished hour ({newest}) is more than {MAX_FEED_LAG_HOURS} hours behind")
    last = int(T[-1])
    lo = last - (OVERLAP_HOURS - 1) * HOUR
    P = P.copy()
    seen = 0
    worst = 0.0
    for lab in range(lo, last + 1, HOUR):
        if lab in fresh:
            i = int(np.searchsorted(T, lab))
            new = store_price(fresh[lab])
            worst = max(worst, abs(new / P[i] - 1.0))
            P[i] = new
            seen += 1
    if seen == 0:
        raise UpdateError("none of the fetched candles overlaps the saved hours, so the feed cannot be checked")
    if worst > MAX_OVERLAP_DIFF:
        raise UpdateError(f"Bitstamp differs from the saved closes by {worst * 100:.1f} percent; refusing to publish")
    add_t, add_p = [], []
    prev = float(P[-1])
    for lab in range(last + HOUR, newest + 1, HOUR):
        prev = store_price(fresh[lab]) if lab in fresh else prev
        add_t.append(lab)
        add_p.append(prev)
    if add_t:
        T = np.concatenate([T, np.array(add_t, dtype="int64")])
        P = np.concatenate([P, np.array(add_p, dtype=float)])
    return T, P, len(add_t)


# ------------------------------------------------------------------ block steps

def tip_height():
    for base in (MEMPOOL, BLOCKSTREAM):
        try:
            return int(fetch(f"{base}/blocks/tip/height").decode().strip())
        except (UpdateError, ValueError):
            continue
    raise UpdateError("could not read the Bitcoin chain height from mempool.space or Blockstream")


def block_mediantime(height):
    sources = ((f"{MEMPOOL}/v1/blocks/{height}", "mempool.space"), (f"{BLOCKSTREAM}/blocks/{height}", "Blockstream"))
    for url, _name in sources:
        try:
            blocks = get_json(url)
            for b in blocks:
                if int(b["height"]) == height:
                    return int(b["mediantime"])
        except (UpdateError, KeyError, TypeError, ValueError):
            continue
    raise UpdateError(f"could not read the median time of block {height}")


def add_steps(steps, now):
    """Append the step times of blocks 144 * k that are not saved yet and are deep enough."""
    tip = tip_height()
    out = steps.tolist()
    nxt = STEP_BLOCKS * (len(out) + 1)
    added = 0
    while nxt + CONFIRMATIONS <= tip:
        mt = block_mediantime(nxt)
        gap = mt - out[-1]
        if not (3 * HOUR <= gap <= 14 * DAY) or mt > now:
            raise UpdateError(f"block {nxt} has an odd median time {mt} ({gap} s after the step before)")
        out.append(mt)
        nxt += STEP_BLOCKS
        added += 1
    return np.array(out, dtype="int64"), added


# ------------------------------------------------------------------ model run

def stored_series(doc):
    return np.frombuffer(base64.b64decode(doc["v"]), dtype="<i2")


def check_stable(o, old_doc):
    """Readings of old hours must come out the same as in the file already published."""
    old = stored_series(old_doc).astype(int)
    g0 = int(np.where(o["good"])[0][0])
    if int(o["T"][g0]) != int(old_doc["first"]):
        raise UpdateError("the first reading moved")
    new = np.rint(o["V"][g0:] * M.V_SCALE).astype(int)
    keep = len(old) - STABLE_AFTER_HOURS
    if keep > 0:
        worst = int(np.abs(new[:keep] - old[:keep]).max())
        if worst > STABLE_TOLERANCE:
            raise UpdateError(f"old readings changed by up to {worst} storage steps; refusing to publish")


def run(root, now=None, skip_if_fresh_hours=0, dry_run=False, log=print):
    now = int(time.time() if now is None else now)
    now_floor = now - now % HOUR
    d = os.path.join(root, "data", "p2v")
    p_hourly, p_steps, p_json = (os.path.join(d, n) for n in ("hourly.csv.gz", "step-times.csv", "p2v.json"))

    T, P = read_hourly(p_hourly)
    steps = read_steps(p_steps)
    if skip_if_fresh_hours and int(T[-1]) >= now_floor - skip_if_fresh_hours * HOUR:
        log(f"Saved data already reaches {T[-1]}, within {skip_if_fresh_hours} hours of now; nothing to do.")
        return False

    first_open = int(T[-1]) - (OVERLAP_HOURS - 1) * HOUR - HOUR       # open time of the first overlapping candle
    fresh = fetch_candles(first_open, now_floor)
    T2, P2, n_hours = merge_hours(T, P, fresh, now_floor)
    steps2, n_steps = add_steps(steps, now)
    changed_overlap = not np.array_equal(P2[: len(P)], P)
    if n_hours == 0 and n_steps == 0 and not changed_overlap:
        log("Nothing new: no finished hours and no new step blocks.")
        return False

    o = M.compute(T2, P2, steps2)
    try:
        with open(p_json) as f:
            old_doc = json.load(f)
    except (OSError, ValueError):
        old_doc = None
    if old_doc is not None:
        check_stable(o, old_doc)
    doc = M.export_site(o, generated=now)
    chk = doc["check"]
    if not np.isfinite([chk["percentile"], chk["V"], chk["A"], chk["m"], chk["sigma"]]).all():
        raise UpdateError("the latest reading is not a number")
    if not (0 <= chk["percentile"] <= 100):
        raise UpdateError("the latest percentile is outside 0 to 100")
    log(f"+{n_hours} hours (now through {int(T2[-1])}), +{n_steps} step blocks; latest percentile {chk['percentile']:.2f}, "
        f"V {chk['V']:.3f}, price {P2[-1]:,.2f}, A {chk['A']:,.2f}")
    if dry_run:
        log("Dry run: nothing written.")
        return True
    # steps and hours first, the JSON built from them last
    write_atomic(p_hourly, hourly_bytes(T2, P2))
    write_atomic(p_steps, steps_bytes(steps2))
    write_atomic(p_json, json.dumps(doc, separators=(",", ":"), allow_nan=False).encode("ascii"))
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".", help="repository root (default: current directory)")
    ap.add_argument("--now", type=int, default=None, help="pretend this is the current unix time (for tests)")
    ap.add_argument("--skip-if-fresh-hours", type=int, default=0,
                    help="do nothing if the saved data already reaches within this many hours of now")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    try:
        run(a.root, a.now, a.skip_if_fresh_hours, a.dry_run)
    except UpdateError as e:
        print(f"P2V refresh failed: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
