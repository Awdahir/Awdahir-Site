"""Offline tests for fetch_data.py. Run from the project root with unittest discovery.
No network is used; live adapters are NOT exercised here (only their parsers, on sample payloads)."""
import contextlib
import io
import json
import shutil
import sys
import tempfile
import unittest
import urllib.error
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import fetch_data as fd  # noqa: E402

HERE = Path(__file__).resolve().parent
TODAY = date(2026, 12, 5)
T = TODAY.isoformat()


def bar(d, c, o=None, h=None, l=None):
    o = c if o is None else o
    return {"date": d, "o": o, "h": h if h is not None else max(o, c), "l": l if l is not None else min(o, c), "c": c}


def stooq_csv(n, end=date(2026, 12, 4), biz=True, start=100.0, close_only_extra=False):
    rows, d, p = [], end, start
    ds = []
    while len(ds) < n:
        if not biz or d.weekday() < 5:
            ds.append(d)
        d -= timedelta(days=1)
    lines = ["Date,Open,High,Low,Close,Volume"]
    for i, d in enumerate(reversed(ds)):
        c = start * (1 + 0.001 * i)
        lines.append("%s,%.2f,%.2f,%.2f,%.2f,1" % (d, c, c * 1.01, c * 0.99, c))
    return "\n".join(lines) + "\n"


def run_main(argv, env=None):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = fd.main(argv, env=env or {})
    return code, out.getvalue()


class TmpCase(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = self.tmp / "repo"
        self.fix = self.tmp / "fix"
        self.fix.mkdir()
        self.sources = self.tmp / "sources.json"
        cfg = {"providers": {"stooq": {"name": "Stooq", "url": "u", "license": "l"},
                             "altme_fng": {"name": "alt", "url": "u2", "license": "l2"}},
               "symbols": {
                   "SPY": {"provider": "stooq", "ticker": "spy.us", "enabled": True, "ohlc": True, "attribution": "A"},
                   "BTC": {"provider": "stooq", "ticker": "btc.v", "enabled": True, "ohlc": True},
                   "HYG": {"provider": "stooq", "ticker": "hyg.us", "enabled": True}}}
        self.sources.write_text(json.dumps(cfg))

    def argv(self, *extra):
        return ["--offline-fixtures", str(self.fix), "--root", str(self.root), "--sources", str(self.sources),
                "--today", T, "--min-core-bars", "50", "--min-optional-bars", "50", *extra]

    def put(self, sym, text):
        (self.fix / ("stooq_%s.csv" % sym)).write_text(text)

    def hist(self, sym):
        return self.root / "data" / "history" / ("%s.csv" % sym)


class TestMerge(unittest.TestCase):
    def test_dedupe_sort_and_overwrite_window(self):
        cut = (TODAY - timedelta(days=7)).isoformat()  # 2026-11-28
        existing = [bar("2026-11-20", 10), bar("2026-11-27", 11), bar("2026-11-30", 12), bar("2026-12-03", 13)]
        incoming = [bar("2026-12-03", 14), bar("2026-11-30", 15), bar("2026-11-27", 99),
                    bar("2026-11-25", 16), bar("2026-12-04", 17)]
        out = fd.merge_rows(existing, incoming, cut)
        dates = [r["date"] for r in out]
        self.assertEqual(dates, sorted(set(dates)))
        got = {r["date"]: r["c"] for r in out}
        self.assertEqual(got["2026-12-03"], 14)   # inside window: overwritten
        self.assertEqual(got["2026-11-30"], 15)   # inside window: overwritten
        self.assertEqual(got["2026-11-27"], 11)   # older than window: NOT overwritten
        self.assertEqual(got["2026-11-25"], 16)   # older but missing: added
        self.assertEqual(got["2026-12-04"], 17)
        self.assertEqual(len(out), 6)

    def test_overwrite_all(self):
        out = fd.merge_rows([bar("2020-01-01", 1)], [bar("2020-01-01", 2)], "2026-01-01", overwrite_all=True)
        self.assertEqual(out[0]["c"], 2)


class TestValidation(unittest.TestCase):
    def chk(self, row, ohlc=True, sym="SPY"):
        return fd.check_row(row, ohlc, sym, T)

    def test_row_rejections(self):
        self.assertIsNone(self.chk(bar("2026-12-01", 100, h=101, l=99)))
        self.assertIn("high", self.chk(bar("2026-12-01", 100, o=100, h=95, l=94)))
        self.assertIn("low", self.chk(bar("2026-12-01", 100, o=100, h=101, l=105)))
        self.assertIn("close", self.chk({"date": "2026-12-01", "o": 1, "h": 1, "l": 1, "c": float("nan")}))
        self.assertIn("close", self.chk({"date": "2026-12-01", "o": 1, "h": 1, "l": 1, "c": "x"}))
        self.assertIn("open", self.chk({"date": "2026-12-01", "h": 1, "l": 1, "c": 1}))
        self.assertIn("non-positive", self.chk(bar("2026-12-01", -1)))
        self.assertIn("future", self.chk(bar("2026-12-09", 5)))
        self.assertIn("invalid date", self.chk(bar("2026-13-01", 5)))
        self.assertIn("invalid date", self.chk(bar("12/01/2026", 5)))
        self.assertIn("outside", self.chk({"date": "2026-12-01", "c": 120}, ohlc=False, sym="SENT"))
        self.assertIsNone(self.chk({"date": "2026-12-01", "c": 0}, ohlc=False, sym="SENT"))

    def test_hl_tolerance(self):
        self.assertIsNone(self.chk(bar("2026-12-01", 100, o=100, h=99.95, l=99)))  # 0.05% under: tolerated

    def test_sanitize_rejects_not_repairs(self):
        raw = [bar("2026-12-01", 100), bar("2026-12-02", 100, o=100, h=50, l=49), bar("2026-12-03", 101)]
        good, rej = fd.sanitize(raw, True, "SPY", T)
        self.assertEqual([r["date"] for r in good], ["2026-12-01", "2026-12-03"])
        self.assertEqual(len(rej), 1)
        self.assertEqual(rej[0]["row"], "2026-12-02")

    def test_duplicates_reported(self):
        good, rej = fd.sanitize([bar("2026-12-01", 100), bar("2026-12-01", 101)], True, "SPY", T)
        self.assertEqual(len(good), 1)
        self.assertEqual(good[0]["c"], 101)
        self.assertEqual(len(rej), 1)

    def test_series_order_and_duplicates(self):
        errs, _ = fd.validate_series("SPY", [bar("2026-12-02", 1), bar("2026-12-01", 1)], True, TODAY, 0.4)
        self.assertTrue(any("increasing" in e for e in errs))
        errs, _ = fd.validate_series("SPY", [bar("2026-12-01", 1), bar("2026-12-01", 1)], True, TODAY, 0.4)
        self.assertTrue(any("increasing" in e for e in errs))

    def test_jump_limits_and_override(self):
        rows = [bar("2026-12-01", 100), bar("2026-12-02", 150)]
        errs, _ = fd.validate_series("SPY", rows, True, TODAY, 0.40)
        self.assertEqual(len(errs), 1)
        errs, _ = fd.validate_series("SPY", rows, True, TODAY, 0.40, allow_dates=["2026-12-02"])
        self.assertEqual(errs, [])
        errs, _ = fd.validate_series("BTC", rows, True, TODAY, 0.60)   # +50% fine for BTC
        self.assertEqual(errs, [])
        errs, _ = fd.validate_series("BTC", [bar("2026-12-01", 100), bar("2026-12-02", 170)], True, TODAY, 0.60)
        self.assertEqual(len(errs), 1)
        errs, _ = fd.validate_series("VIX", [{"date": "2026-12-01", "c": 10}, {"date": "2026-12-02", "c": 30}], False, TODAY, None)
        self.assertEqual(errs, [])

    def test_stale_warning(self):
        _, warns = fd.validate_series("SPY", [bar("2026-11-20", 1)], True, TODAY, 0.4)
        self.assertEqual(len(warns), 1)
        _, warns = fd.validate_series("SPY", [bar("2026-12-03", 1)], True, TODAY, 0.4)
        self.assertEqual(warns, [])


class TestBootstrapCsv(TmpCase):
    def test_header_variants_and_order(self):
        cases = {
            "stooq descending": "Date,Open,High,Low,Close,Volume\n2026-12-03,11,12,10,11.5,5\n2026-12-02,10,11,9,10.5,5\n",
            "lowercase semicolon": "date;open;high;low;close\n2026-12-02;10;11;9;10.5\n2026-12-03;11;12;10;11.5\n",
            "bom + adj close ignored": "﻿Date,Open,High,Low,Close,Adj Close,Volume\n2026-12-02,10,11,9,10.5,99,5\n2026-12-03,11,12,10,11.5,99,5\n",
            "us dates, commas, $": 'Date,Open,High,Low,Close/Last\n"12/03/2026","$11","$12","$10","$11.50"\n"12/02/2026","$10","$11","$9","$10.50"\n',
            "tab + timestamps": "Timestamp\tO\tH\tL\tC\n2026-12-02T00:00:00Z\t10\t11\t9\t10.5\n2026-12-03 00:00:00\t11\t12\t10\t11.5\n",
        }
        for name, text in cases.items():
            with self.subTest(name):
                raw = fd.parse_price_csv(text)
                good, rej = fd.sanitize(raw, True, "SPY", T)
                self.assertEqual(rej, [])
                self.assertEqual([r["date"] for r in good], ["2026-12-02", "2026-12-03"])
                self.assertEqual([r["c"] for r in good], [10.5, 11.5])

    def test_close_only_variants(self):
        for text in ("Date,Close\n2026-12-03,5\n2026-12-02,4\n", "Date,Price,Change %\n2026-12-03,5,1%\n2026-12-02,4,0%\n",
                     "date,value\n2026-12-02,4\n2026-12-03,5\n"):
            good, rej = fd.sanitize(fd.parse_price_csv(text), False, "VIX", T)
            self.assertEqual([r["c"] for r in good], [4.0, 5.0])

    def test_unrecognised_header(self):
        with self.assertRaises(fd.ProviderError):
            fd.parse_price_csv("foo,bar\n1,2\n")

    def test_bootstrap_command(self):
        seed = self.tmp / "seed"
        seed.mkdir()
        text = stooq_csv(80).splitlines()
        desc = [text[0]] + text[:0:-1]
        (seed / "SPY.csv").write_text("\n".join(desc) + "\n")
        (seed / "spy_extra.csv").write_text("x")          # ignored: not a symbol
        (seed / "BTC.csv").write_text("Date,Close\n2026-12-01,5\n")   # OHLC symbol, close-only file
        code, out = run_main(self.argv("--bootstrap-dir", str(seed)))
        rows = fd.read_history(self.hist("SPY"), True)
        self.assertEqual(len(rows), 80)
        self.assertEqual([r["date"] for r in rows], sorted(r["date"] for r in rows))
        self.assertEqual(code, 1)   # BTC file unusable => reported as validation failure
        self.assertFalse(self.hist("BTC").exists())
        self.assertIn("BTC", out)


class TestBuilder(unittest.TestCase):
    def cfgs(self):
        return {"SPY": {"provider": "stooq", "enabled": True, "ohlc": True, "attribution": "A"},
                "BTC": {"provider": "stooq", "enabled": True, "ohlc": True, "attribution": "A"},
                "VIX": {"provider": "stooq", "enabled": True},
                "HYG": {"provider": "stooq", "enabled": False}}

    def hists(self, n=60):
        ds = [(date(2026, 12, 4) - timedelta(days=i)).isoformat() for i in range(n)][::-1]
        return {"SPY": [bar(d, 100 + i) for i, d in enumerate(ds)], "BTC": [bar(d, 10 + i) for i, d in enumerate(ds)],
                "VIX": [{"date": d, "c": 15.0} for d in ds[-30:]], "HYG": [{"date": d, "c": 1.0} for d in ds]}

    def test_build(self):
        doc, errs, warns = fd.build_market(self.hists(), self.cfgs(), {"stooq": {"name": "S", "url": "u", "license": "l"}},
                                           TODAY, "2026-12-05T00:00:00Z", 50, 50)
        self.assertEqual(errs, [])
        self.assertEqual(doc["schema"], 1)
        self.assertEqual(doc["asOf"], "2026-12-04")
        self.assertNotIn("HYG", doc["series"])          # disabled
        self.assertNotIn("VIX", doc["series"])          # 30 < 50 bars: omitted with a warning
        self.assertTrue(any("VIX" in w for w in warns))
        for s in doc["series"].values():
            n = len(s["dates"])
            self.assertTrue(all(len(s[k]) == n for k in s))
            self.assertEqual(s["dates"], sorted(set(s["dates"])))
        self.assertEqual(list(doc["series"]["SPY"]), ["dates", "o", "h", "l", "c"])
        self.assertEqual(doc["sources"][0]["id"], "stooq")
        self.assertEqual(doc["sources"][0]["attribution"], "A")
        self.assertEqual(set(doc["sources"][0]), {"id", "name", "url", "license", "attribution"})
        self.assertNotIn(" ", fd.dumps_market(doc).strip())  # compact separators

    def test_close_only_shape_and_core_failure(self):
        h = self.hists()
        h["VIX"] = h["SPY"][:60] and [{"date": r["date"], "c": 15.0} for r in h["SPY"]]
        doc, _, _ = fd.build_market(h, self.cfgs(), {}, TODAY, "x", 50, 50)
        self.assertEqual(list(doc["series"]["VIX"]), ["dates", "c"])
        doc, errs, _ = fd.build_market(self.hists(30), self.cfgs(), {}, TODAY, "x", 50, 50)
        self.assertIsNone(doc)
        self.assertTrue(errs)


class TestIsolationAndExit(TmpCase):
    def good_fixtures(self):
        self.put("SPY", stooq_csv(80))
        self.put("BTC", stooq_csv(80, biz=False, start=50000))
        self.put("HYG", stooq_csv(80, start=70))

    def test_happy_path_and_idempotent(self):
        self.good_fixtures()
        code, _ = run_main(self.argv())
        self.assertEqual(code, 0)
        mj = self.root / "data" / "market.json"
        j = json.loads(mj.read_text())
        self.assertEqual(j["asOf"], "2026-12-04")
        self.assertEqual(set(j["series"]), {"SPY", "BTC", "HYG"})
        status = json.loads((self.root / "data" / "status.json").read_text())
        self.assertTrue(status["ok"])
        before = mj.read_text()
        code, out = run_main(self.argv())
        self.assertEqual(code, 0)
        self.assertEqual(mj.read_text(), before)
        self.assertIn("market.json: unchanged", out)

    def test_optional_failure_exit_zero_and_history_kept(self):
        self.good_fixtures()
        run_main(self.argv())
        saved = self.hist("HYG").read_text()
        (self.fix / "stooq_HYG.csv").unlink()
        code, out = run_main(self.argv())
        self.assertEqual(code, 0)
        self.assertEqual(self.hist("HYG").read_text(), saved)
        status = json.loads((self.root / "data" / "status.json").read_text())
        self.assertEqual(status["symbols"]["HYG"]["status"], "failed")
        self.assertEqual(status["symbols"]["HYG"]["failureKind"], "fetch")
        self.assertEqual(status["symbols"]["SPY"]["status"], "ok")
        self.assertIn("HYG", json.loads((self.root / "data" / "market.json").read_text())["series"])

    def test_core_failure_nonzero_others_still_refreshed(self):
        self.good_fixtures()
        run_main(self.argv())
        (self.fix / "stooq_SPY.csv").unlink()
        self.put("HYG", stooq_csv(81, start=70))
        code, _ = run_main(self.argv())
        self.assertEqual(code, 1)
        self.assertEqual(len(fd.read_history(self.hist("HYG"), False)), 81)   # HYG still refreshed
        status = json.loads((self.root / "data" / "status.json").read_text())
        self.assertFalse(status["ok"])

    def test_provider_exception_isolated(self):
        self.good_fixtures()
        with mock.patch.dict(fd.PROVIDERS, {"stooq": mock.Mock(side_effect=RuntimeError("boom"))}):
            code, out = run_main(self.argv())
        self.assertEqual(code, 1)   # SPY/BTC could not be refreshed, run did not crash
        self.assertIn("unexpected RuntimeError", out)

    def test_validation_failure_blocks_market_json(self):
        self.good_fixtures()
        run_main(self.argv())
        mj = self.root / "data" / "market.json"
        good_text, good_hist = mj.read_text(), self.hist("SPY").read_text()
        lines = stooq_csv(80).splitlines()
        # crash the last close by 70%, keep high/low consistent so only the jump rule fires
        last = lines[-1].split(",")
        lines[-1] = ",".join([last[0], "30", "31", "29", "30", "1"])
        self.put("SPY", "\n".join(lines) + "\n")
        code, out = run_main(self.argv())
        self.assertEqual(code, 1)
        self.assertEqual(mj.read_text(), good_text)               # last good file not overwritten
        self.assertEqual(self.hist("SPY").read_text(), good_hist)  # history untouched
        self.assertIn("allowJumpDates", out)

    def test_jump_override_via_sources(self):
        self.good_fixtures()
        lines = stooq_csv(80).splitlines()
        last = lines[-1].split(",")
        lines[-1] = ",".join([last[0], "30", "31", "29", "30", "1"])
        self.put("SPY", "\n".join(lines) + "\n")
        cfg = json.loads(self.sources.read_text())
        cfg["symbols"]["SPY"]["allowJumpDates"] = [last[0]]
        self.sources.write_text(json.dumps(cfg))
        code, _ = run_main(self.argv())
        self.assertEqual(code, 0)

    def test_core_too_short_is_error_optional_is_warning(self):
        self.put("SPY", stooq_csv(80))
        self.put("BTC", stooq_csv(80, biz=False, start=5))
        self.put("HYG", stooq_csv(20, start=70))
        code, out = run_main(self.argv())
        self.assertEqual(code, 0)   # HYG short => warning only
        self.assertNotIn("HYG", json.loads((self.root / "data" / "market.json").read_text())["series"])
        code, _ = run_main(self.argv("--min-core-bars", "500"))
        self.assertEqual(code, 1)

    def test_dry_run_writes_nothing(self):
        self.good_fixtures()
        code, out = run_main(self.argv("--dry-run"))
        self.assertEqual(code, 0)
        self.assertFalse((self.root / "data").exists())
        self.assertIn("dry-run", out)

    def test_only_flag(self):
        self.good_fixtures()
        run_main(self.argv("--only", "HYG"))
        self.assertTrue(self.hist("HYG").exists())
        self.assertFalse(self.hist("SPY").exists())
        code, _ = run_main(self.argv("--only", "NOPE"))
        self.assertEqual(code, 2)

    def test_committed_fixtures_end_to_end(self):
        root = self.tmp / "e2e"
        code, out = run_main(["--offline-fixtures", str(HERE / "fixtures"), "--root", str(root), "--today", T,
                              "--min-core-bars", "300", "--min-optional-bars", "250"])
        self.assertEqual(code, 0, out)
        j = json.loads((root / "data" / "market.json").read_text())
        self.assertEqual(j["asOf"], "2026-12-04")
        self.assertEqual(set(j["series"]), {"SPY", "QQQ", "BTC", "VIX", "VIX3M", "HYG", "IEF", "RSP", "SENT"})
        # Build and validate bands.json public contract
        import build_bands as bb
        bb_code = bb.main(["--root", str(root), "--generated-at", "2026-12-05T12:00:00Z"])
        self.assertEqual(bb_code, 0)
        bands = json.loads((root / "data" / "bands.json").read_text())
        self.assertIn("generatedAt", bands["meta"])
        self.assertTrue(bands["meta"]["generatedAt"].endswith("Z"))
        for asset in bands["assets"]:
            rows = bands["assets"][asset]["rows"]
            self.assertTrue(rows, "%s rows empty" % asset)
            for r in rows:
                self.assertEqual(len(r), 2, "%s row %r must have exactly 2 entries" % (asset, r))
                self.assertTrue(isinstance(r[1], float) and r[1] > 0 and r[1] == r[1],
                                "%s close %r must be positive and finite" % (asset, r[1]))
        # Validate outputs script
        import validate_outputs as vo
        self.assertEqual(vo.main([str(root)]), 0)
        code, _ = run_main(["--offline-fixtures", str(HERE / "fixtures"), "--root", str(self.tmp / "e2e2"), "--today", T])
        self.assertEqual(code, 1)   # fixtures are intentionally shorter than the production minimums


class TestProviders(unittest.TestCase):
    def test_stooq_limit_body(self):
        for body in ("Exceeded the daily hits limit", "  exceeded the DAILY HITS LIMIT\n"):
            with self.assertRaises(fd.ProviderError) as cm:
                fd.parse_stooq(body)
            self.assertIn("limit", str(cm.exception))
        with self.assertRaises(fd.ProviderError):
            fd.parse_stooq("No data")
        with self.assertRaises(fd.ProviderError):
            fd.parse_stooq("<html><body>blocked</body></html>")
        self.assertEqual(len(fd.parse_stooq("Date,Open,High,Low,Close,Volume\n2026-12-01,1,2,1,2,3\n")), 1)

    def test_fng_reverse_chronological_to_ascending(self):
        def ts(d):
            return str(int(datetime(*d, tzinfo=timezone.utc).timestamp()))
        payload = {"data": [{"value": "30", "timestamp": ts((2026, 12, 3, 0, 0))},
                            {"value": "25", "timestamp": ts((2026, 12, 2, 0, 0))},
                            {"value": "55", "timestamp": ts((2026, 12, 1, 0, 0))}]}
        rows = fd.parse_fng(json.dumps(payload))
        self.assertEqual([r["date"] for r in rows], ["2026-12-01", "2026-12-02", "2026-12-03"])
        self.assertEqual([r["c"] for r in rows], [55.0, 25.0, 30.0])
        with self.assertRaises(fd.ProviderError):
            fd.parse_fng('{"data":"x","metadata":{"error":"bad"}}')

    def test_twelvedata_and_alphavantage(self):
        td = {"status": "ok", "values": [{"datetime": "2026-12-02", "open": "2", "high": "3", "low": "1", "close": "2.5"},
                                           {"datetime": "2026-12-01", "open": "1", "high": "2", "low": "1", "close": "1.5"}]}
        rows = fd.parse_twelvedata(json.dumps(td))
        self.assertEqual([r["date"] for r in rows], ["2026-12-01", "2026-12-02"])
        with self.assertRaises(fd.ProviderError):
            fd.parse_twelvedata('{"code":429,"message":"limit","status":"error"}')
        av = {"Time Series (Daily)": {"2026-12-02": {"1. open": "2", "2. high": "3", "3. low": "1", "4. close": "2.5"},
                                      "2026-12-01": {"1. open": "1", "2. high": "2", "3. low": "1", "4. close": "1.5"}}}
        rows = fd.parse_alphavantage(json.dumps(av))
        self.assertEqual(rows[0]["c"], 1.5)
        with self.assertRaises(fd.ProviderError) as cm:
            fd.parse_alphavantage('{"Information":"25 requests per day"}')
        self.assertIn("25 requests", str(cm.exception))

    def test_coingecko_aggregation(self):
        def ms(y, m, d, h):
            return int(datetime(y, m, d, h, tzinfo=timezone.utc).timestamp() * 1000)
        candles = []
        for d in (1, 2, 3, 4, 5):
            for k, h in enumerate(range(0, 24, 4)):
                candles.append([ms(2026, 12, d, h), 100 + d + k, 110 + d + k, 90 + d, 101 + d + k])
        rows = fd.parse_coingecko_ohlc(json.dumps(candles), "2026-12-05")
        self.assertEqual([r["date"] for r in rows], ["2026-12-02", "2026-12-03", "2026-12-04"])  # first + today dropped
        r = rows[0]
        self.assertEqual((r["o"], r["c"], r["l"], r["h"]), (102, 108, 92, 117))

    def test_coinmetrics_derivation_skips_missing(self):
        text = json.dumps({"data": [
            {"time": "2026-12-01T00:00:00.000000000Z", "CapMVRVCur": "2.0", "CapRealUSD": "4e11", "SplyCur": "2e7"},
            {"time": "2026-12-02T00:00:00.000000000Z"}]})
        recs, nxt = fd.parse_coinmetrics_page(text)
        self.assertIsNone(nxt)
        self.assertEqual(fd.derive_coinmetrics(recs, "mvrv"), [{"date": "2026-12-01", "c": 2.0}])
        self.assertEqual(fd.derive_coinmetrics(recs, "realized_price"), [{"date": "2026-12-01", "c": 20000.0}])

    def test_coinmetrics_disabled_by_default_and_fixture_works(self):
        _, cfgs = fd.load_sources(fd.DEFAULT_SOURCES)
        self.assertFalse(cfgs["MVRV"]["enabled"])
        self.assertFalse(cfgs["REALIZED"]["enabled"])
        ctx = fd.Ctx(TODAY, {}, offline_dir=HERE / "fixtures")
        rows = fd.p_coinmetrics(dict(cfgs["REALIZED"]), None, ctx)
        self.assertEqual(len(rows), 9)

    def test_nasdaq_parser(self):
        payload = {"data": {"symbol": "QQQ", "chart": [
            {"z": {"dateTime": "1/2/2024", "open": "405.84", "high": "406.09", "low": "400.24", "close": "402.59", "value": "402.59"}, "x": 1704153600000, "y": 402.59},
            {"z": {"dateTime": "1/3/2024", "open": "399.93", "high": "401", "low": "397.89", "close": "398.33", "value": "398.33"}, "x": 1704240000000, "y": 398.33}
        ]}, "status": {"rCode": 200}}
        rows = fd.parse_nasdaq(json.dumps(payload))
        self.assertEqual([r["date"] for r in rows], ["2024-01-02", "2024-01-03"])
        self.assertEqual(rows[0]["o"], 405.84)
        self.assertEqual(rows[0]["c"], 402.59)

    def test_nasdaq_skips_intraday_and_fills_zero_ohlc(self):
        payload = {"data": {"symbol": "QQQ", "chart": [
            {"z": {"dateTime": "4:00 AM ET", "value": "658.68"}, "x": 1796356800000, "y": 658.68},
            {"z": {"dateTime": "3/10/1999", "open": "0", "high": "0", "low": "0", "close": "51.0625", "value": "51.0625"}, "x": 921024000000, "y": 51.0625}
        ]}, "status": {"rCode": 200}}
        rows = fd.parse_nasdaq(json.dumps(payload))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["date"], "1999-03-10")
        self.assertEqual(rows[0]["o"], 51.0625)
        self.assertEqual(rows[0]["h"], 51.0625)
        self.assertEqual(rows[0]["l"], 51.0625)
        self.assertEqual(rows[0]["c"], 51.0625)

    def test_blockchain_parser(self):
        payload = {"status": "ok", "values": [
            {"x": 1704153600, "y": 59527.99},
            {"x": 1704240000, "y": 59616.63}
        ]}
        rows = fd.parse_blockchain(json.dumps(payload))
        self.assertEqual([r["date"] for r in rows], ["2024-01-02", "2024-01-03"])
        self.assertEqual([r["c"] for r in rows], [59527.99, 59616.63])

    def test_cboe_parser(self):
        text = "DATE,OPEN,HIGH,LOW,CLOSE\n01/02/2024,15,16,14,15.5\n01/03/2024,15.6,16.2,15.1,15.8\n"
        rows = fd.parse_price_csv(text)
        self.assertEqual([r["date"] for r in rows], ["2024-01-02", "2024-01-03"])
        self.assertEqual(rows[0]["c"], 15.5)

    def test_default_sources_load(self):
        providers, cfgs = fd.load_sources(fd.DEFAULT_SOURCES)
        for sym, c in cfgs.items():
            self.assertIn(c["provider"], providers)
        self.assertEqual(cfgs["SENT"]["provider"], "altme_fng")
        self.assertEqual(cfgs["BTC"]["provider"], "blockchain")
        self.assertEqual(cfgs["SPY"]["provider"], "nasdaq")
        self.assertFalse(cfgs["MVRV"]["enabled"])


class TestBandsBuilder(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = self.tmp / "repo"
        hist = self.root / "data" / "history"
        hist.mkdir(parents=True)
        # Write BTC close-only history
        btc = ["date,c"] + ["2026-12-0%d,50000" % i for i in range(1, 4)]
        (hist / "BTC.csv").write_text("\n".join(btc) + "\n")
        # Write QQQ OHLC history
        qqq = ["date,o,h,l,c"] + ["2026-12-0%d,100,101,99,100.5" % i for i in range(1, 4)]
        (hist / "QQQ.csv").write_text("\n".join(qqq) + "\n")

    def test_build_bands_shape(self):
        import build_bands as bb
        doc = bb.build_bands(self.root, "2026-12-05T12:00:00Z")
        self.assertEqual(doc["meta"]["generatedAt"], "2026-12-05T12:00:00Z")
        self.assertEqual(doc["meta"]["retrieved"], "2026-12-05")
        self.assertIn("BTC-USD", doc["assets"])
        self.assertIn("QQQ", doc["assets"])
        btc = doc["assets"]["BTC-USD"]
        self.assertEqual(btc["anchor"], "2010-07-18")
        self.assertEqual(btc["rows"][-1], ["2026-12-03", 50000.0])
        qqq = doc["assets"]["QQQ"]
        self.assertEqual(qqq["anchor"], "1999-03-10")
        self.assertEqual(qqq["rows"][-1], ["2026-12-03", 100.5])

    def test_bands_rows_have_exactly_two_entries_and_positive_finite_close(self):
        import build_bands as bb
        doc = bb.build_bands(self.root, "2026-12-05T12:00:00Z")
        for asset, key in [("BTC-USD", "BTC"), ("QQQ", "QQQ")]:
            rows = doc["assets"][asset]["rows"]
            self.assertTrue(rows, "%s rows must not be empty" % key)
            for r in rows:
                self.assertEqual(len(r), 2, "%s row %r must have exactly 2 entries" % (key, r))
                self.assertTrue(isinstance(r[1], float) and r[1] > 0 and r[1] != float("inf") and r[1] == r[1],
                                "%s close %r must be positive and finite" % (key, r[1]))

    def test_build_bands_cli(self):
        import build_bands as bb
        code = bb.main(["--root", str(self.root), "--generated-at", "2026-12-05T12:00:00Z"])
        self.assertEqual(code, 0)
        path = self.root / "data" / "bands.json"
        self.assertTrue(path.exists())
        j = json.loads(path.read_text())
        self.assertIn("assets", j)
        self.assertIn("generatedAt", j["meta"])
        self.assertTrue(j["meta"]["generatedAt"].endswith("Z"))


class TestHttp(unittest.TestCase):
    def test_retry_then_success(self):
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.return_value = b"ok"
        uo = mock.Mock(side_effect=[urllib.error.URLError("down"), TimeoutError("slow"), resp])
        sleeps = []
        self.assertEqual(fd.http_get("https://x/?apikey=SECRET", urlopen=uo, sleep=sleeps.append), "ok")
        self.assertEqual(sleeps, [2.0, 4.0])
        self.assertEqual(uo.call_args[1]["timeout"], 30)
        self.assertIn("ie-suite", uo.call_args[0][0].get_header("User-agent"))

    def test_failure_is_clear_and_redacted(self):
        uo = mock.Mock(side_effect=urllib.error.URLError("down"))
        with self.assertRaises(fd.ProviderError) as cm:
            fd.http_get("https://x/?apikey=SECRET&a=1", urlopen=uo, sleep=lambda s: None)
        self.assertNotIn("SECRET", str(cm.exception))
        self.assertEqual(uo.call_count, 3)

    def test_no_retry_on_404(self):
        err = urllib.error.HTTPError("https://x", 404, "nf", {}, None)
        uo = mock.Mock(side_effect=err)
        with self.assertRaises(fd.ProviderError):
            fd.http_get("https://x", urlopen=uo, sleep=lambda s: None)
        self.assertEqual(uo.call_count, 1)

    def test_missing_key(self):
        ctx = fd.Ctx(TODAY, {})
        with self.assertRaises(fd.ProviderError):
            fd.p_twelvedata({"symbol": "SPY", "ticker": "SPY"}, None, ctx)


if __name__ == "__main__":
    unittest.main()
