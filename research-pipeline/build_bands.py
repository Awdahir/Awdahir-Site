#!/usr/bin/env python3
"""Build data/bands.json from history CSVs.

Reads data/history/BTC.csv (close-only) and data/history/QQQ.csv (OHLC)
and writes data/bands.json in the window.IE_BANDS_DATA shape.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read_history(path: Path, ohlc: bool):
    expected = ["date", "o", "h", "l", "c"] if ohlc else ["date", "c"]
    rows = []
    with path.open(newline="") as f:
        reader = csv.reader(f)
        header = next(reader, None)
        if header != expected:
            raise ValueError("%s: header %s, expected %s" % (path.name, header, expected))
        for rec in reader:
            if not rec:
                continue
            row: dict = {"date": rec[0]}
            for k, v in zip(expected[1:], rec[1:]):
                row[k] = float(v)
            rows.append(row)
    return rows


def build_bands(root: Path, generated_at: str):
    hist_dir = root / "data" / "history"
    btc_rows = read_history(hist_dir / "BTC.csv", ohlc=False)
    qqq_rows = read_history(hist_dir / "QQQ.csv", ohlc=True)

    # Filter to anchors
    btc_rows = [r for r in btc_rows if r["date"] >= "2010-07-18"]
    qqq_rows = [r for r in qqq_rows if r["date"] >= "1999-03-10"]

    if not btc_rows:
        raise ValueError("BTC history is empty")
    if not qqq_rows:
        raise ValueError("QQQ history is empty")

    doc = {
        "meta": {
            "generatedAt": generated_at,
            "retrieved": generated_at[:10],
            "completedThrough": btc_rows[-1]["date"],
            "staticSnapshot": False,
            "methodNote": "Daily close data from Blockchain.com (BTC) and Nasdaq (QQQ); refreshed by GitHub Actions."
        },
        "assets": {
            "BTC-USD": {
                "name": "Bitcoin / USD",
                "shortName": "Bitcoin",
                "currency": "USD",
                "anchor": "2010-07-18",
                "source": "Blockchain.com Market Price (USD)",
                "sourceUrl": "https://www.blockchain.com/explorer/charts/market-price",
                "sourceNote": "Average USD market price across major bitcoin exchanges. This is not the Bitcoin Liquid Index (BLX). The date 2010-07-18 is only the starting point for the day count.",
                "rows": [[r["date"], r["c"]] for r in btc_rows]
            },
            "QQQ": {
                "name": "Invesco QQQ",
                "shortName": "Nasdaq QQQ",
                "currency": "USD",
                "anchor": "1999-03-10",
                "source": "Nasdaq public chart API",
                "sourceUrl": "https://api.nasdaq.com/api/quote/QQQ/chart",
                "sourceNote": "Daily close from the Nasdaq public chart API. Early history (1999) may have missing open, high and low prices, so the bands use the close only.",
                "rows": [[r["date"], r["c"]] for r in qqq_rows]
            }
        }
    }
    return doc


def atomic_write(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8", newline="")
    tmp.replace(path)


def main(argv=None):
    p = argparse.ArgumentParser(description="Build data/bands.json from history CSVs.")
    p.add_argument("--root", metavar="DIR", default=ROOT, help="repo root holding data/ (default: parent of scripts/)")
    p.add_argument("--generated-at", metavar="ISO", help="override generatedAt timestamp")
    args = p.parse_args(argv)

    generated_at = args.generated_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    root = Path(args.root)
    try:
        doc = build_bands(root, generated_at)
    except (OSError, ValueError) as e:
        print("ERROR: %s" % e, file=sys.stderr)
        return 2

    text = json.dumps(doc, separators=(",", ":")) + "\n"
    path = root / "data" / "bands.json"
    atomic_write(path, text)
    print("bands.json written: %s (%d BTC, %d QQQ rows)" % (path, len(doc["assets"]["BTC-USD"]["rows"]), len(doc["assets"]["QQQ"]["rows"])))
    return 0


if __name__ == "__main__":
    sys.exit(main())
