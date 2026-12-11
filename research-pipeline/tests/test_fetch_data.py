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
                              "--now", "2026-12-04T23:00:00Z",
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


# --------------------------------------------------------------------------- calendar, Yahoo, fallbacks, freshness

import market_calendar as mcal  # noqa: E402

UTC = timezone.utc


def utc(y, m, d, hh=0, mm=0):
    return datetime(y, m, d, hh, mm, tzinfo=UTC)


class TestMarketCalendar(unittest.TestCase):
    def test_holidays_are_weekdays_and_known_days_are_closed(self):
        for h in mcal.NYSE_HOLIDAYS:
            self.assertLess(h.weekday(), 5, h)
        for d in (date(2026, 11, 26), date(2026, 12, 25), date(2027, 1, 18), date(2027, 3, 26), date(2028, 7, 4)):
            self.assertFalse(mcal.is_trading_day(d), d)
        for d in (date(2026, 12, 9), date(2026, 11, 27), date(2026, 12, 24)):
            self.assertTrue(mcal.is_trading_day(d), d)
        self.assertFalse(mcal.is_trading_day(date(2026, 12, 5)))     # Saturday

    def test_expected_last_session_turns_over_at_2215_utc(self):
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 9, 22, 14)), date(2026, 12, 8))
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 9, 22, 15)), date(2026, 12, 9))
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 10, 0, 5)), date(2026, 12, 9))

    def test_expected_last_session_skips_weekends_and_holidays(self):
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 5, 12)), date(2026, 12, 4))    # Saturday
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 6, 23)), date(2026, 12, 4))    # Sunday night
        self.assertEqual(mcal.expected_last_session(utc(2026, 12, 25, 23)), date(2026, 12, 24))  # Christmas Day
        self.assertEqual(mcal.expected_last_session(utc(2026, 11, 26, 23)), date(2026, 11, 25))  # Thanksgiving

    def test_sessions_behind(self):
        self.assertEqual(mcal.sessions_behind(date(2026, 12, 4), date(2026, 12, 9)), 3)
        self.assertEqual(mcal.sessions_behind(date(2026, 12, 9), date(2026, 12, 9)), 0)
        self.assertEqual(mcal.sessions_behind(date(2026, 12, 10), date(2026, 12, 9)), 0)
        self.assertEqual(mcal.sessions_behind(date(2026, 11, 25), date(2026, 11, 27)), 1)       # Thursday is a holiday
        self.assertEqual(mcal.sessions_behind(date(2026, 12, 4), date(2026, 12, 4)), 0)


YAHOO_SAMPLE = json.dumps({"chart": {"result": [{
    "meta": {"gmtoffset": -18000},
    "timestamp": [1796567400, 1796653800, 1796740200, 1796826600],      # 14:30 UTC on 12-06.. style stamps
    "indicators": {"quote": [{
        "open": [100.0, None, 102.0, 103.0], "high": [101.0, None, 103.0, 104.5],
        "low": [99.0, None, 101.0, 102.5], "close": [100.5, None, 102.5, 104.0]}]}}], "error": None}})


class TestYahooParser(unittest.TestCase):
    def test_parses_daily_bars_skips_missing_closes_and_uses_local_dates(self):
        rows = fd.parse_yahoo_chart(YAHOO_SAMPLE)
        self.assertEqual([r["c"] for r in rows], [100.5, 102.5, 104.0])
        self.assertEqual(rows[0]["date"], datetime.fromtimestamp(1796567400 - 18000, UTC).date().isoformat())
        self.assertEqual(rows[2]["h"], 104.5)

    def test_missing_open_high_low_fall_back_to_the_close(self):
        j = json.loads(YAHOO_SAMPLE)
        q = j["chart"]["result"][0]["indicators"]["quote"][0]
        q["open"][0] = q["high"][0] = q["low"][0] = None
        r = fd.parse_yahoo_chart(json.dumps(j))[0]
        self.assertEqual((r["o"], r["h"], r["l"]), (100.5, 100.5, 100.5))

    def test_errors_and_empty_payloads_raise(self):
        err = json.dumps({"chart": {"result": None, "error": {"code": "Not Found", "description": "No data found"}}})
        for bad in (err, "{}", "not json", json.dumps({"chart": {"result": [{"timestamp": [], "indicators": {"quote": [{}]}}]}})):
            with self.assertRaises(fd.ProviderError):
                fd.parse_yahoo_chart(bad)


def _rows(dates, base=100.0, step=0.5):
    return [bar(d, base + step * i) for i, d in enumerate(dates)]


SESSIONS = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09"]


class TestCrossCheck(unittest.TestCase):
    def test_agreement_disagreement_and_too_few_shared_dates(self):
        ref = _rows(SESSIONS)
        self.assertTrue(fd.cross_check(ref, _rows(SESSIONS))[0])
        off = _rows(SESSIONS)
        off[2]["c"] *= 1.01
        ok, msg = fd.cross_check(ref, off)
        self.assertFalse(ok)
        self.assertIn("disagree", msg)
        ok, msg = fd.cross_check(ref, _rows(SESSIONS[:2]))
        self.assertFalse(ok)
        self.assertIn("cannot be checked", msg)
        self.assertTrue(fd.cross_check(ref, [dict(r, c=r["c"] * 1.002) for r in ref])[0])     # inside the 0.3% tolerance


class ChainCase(unittest.TestCase):
    """fetch_verified with fake adapters, so no network and no fixtures are involved."""

    def setUp(self):
        self.cfg = {"symbol": "SPY", "provider": "nasdaq", "ticker": "SPY", "usSession": True,
                    "fallbacks": [{"provider": "yahoo", "ticker": "SPY"}]}
        self.existing = _rows(SESSIONS[:6])                      # through 2026-12-08
        self.calls = []

    def ctx(self, now):
        return fd.Ctx(now.date(), {}, None, None, None, now)

    def patch(self, nasdaq, yahoo):
        def wrap(name, f):
            def run(cfg, since, ctx):
                self.calls.append(name)
                if isinstance(f, Exception):
                    raise f
                return [dict(r) for r in f]
            return run
        return mock.patch.dict(fd.PROVIDERS, {"nasdaq": wrap("nasdaq", nasdaq), "yahoo": wrap("yahoo", yahoo)})


class TestFetchVerified(ChainCase):
    def test_current_primary_is_used_and_the_backup_is_not_called(self):
        with self.patch(_rows(SESSIONS), _rows(SESSIONS)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertEqual((used, topup, self.calls), ("nasdaq", None, ["nasdaq"]))
        self.assertEqual(rows[-1]["date"], "2026-12-09")

    def test_backup_adds_the_newest_finished_close_when_the_primary_lags(self):
        with self.patch(_rows(SESSIONS[:6]), _rows(SESSIONS)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertEqual(used, "nasdaq")
        self.assertEqual(topup, {"provider": "yahoo", "dates": ["2026-12-09"]})
        self.assertEqual(rows[-1]["date"], "2026-12-09")
        self.assertEqual(self.calls, ["nasdaq", "yahoo"])

    def test_backup_that_disagrees_is_ignored_and_the_primary_rows_stand(self):
        wrong = [dict(r, c=r["c"] * 1.05) for r in _rows(SESSIONS)]
        with self.patch(_rows(SESSIONS[:6]), wrong):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertIsNone(topup)
        self.assertEqual(rows[-1]["date"], "2026-12-08")
        self.assertTrue(any("disagree" in f for f in failures), failures)

    def test_no_top_up_when_the_session_is_not_final_yet(self):
        # 2026-12-09 15:00 UTC: Yahoo's bar dated today is still moving, so it is left out
        with self.patch(_rows(SESSIONS[:6]), _rows(SESSIONS)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 15)), self.existing, "2026-11-01")
        self.assertIsNone(topup)
        self.assertEqual(rows[-1]["date"], "2026-12-08")

    def test_backup_takes_over_when_the_primary_is_down(self):
        down = fd.ProviderError("request failed after 3 attempts (ReadTimeout) for https://api.nasdaq.com/x")
        with self.patch(down, _rows(SESSIONS)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertEqual(used, "yahoo")
        self.assertEqual(rows[-1]["date"], "2026-12-09")
        self.assertTrue(any("used yahoo because nasdaq did not deliver" in n for n in notes), notes)
        self.assertTrue(any("nasdaq: request failed" in f for f in failures), failures)

    def test_backup_with_other_prices_or_too_few_shared_dates_is_refused(self):
        down = fd.ProviderError("HTTP 403 from https://api.nasdaq.com/x")
        scaled = [dict(r, c=r["c"] / 3) for r in _rows(SESSIONS)]
        with self.patch(down, scaled):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertIsNone(rows)
        self.assertEqual(len(failures), 2)
        with self.patch(down, _rows(["2026-12-08", "2026-12-09"])):
            rows, *_ = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertIsNone(rows)

    def test_a_provider_that_keeps_failing_is_skipped_for_the_rest_of_the_run(self):
        down = fd.ProviderError("request failed after 3 attempts (ReadTimeout) for https://api.nasdaq.com/x")
        ctx = self.ctx(utc(2026, 12, 9, 23))
        with self.patch(down, _rows(SESSIONS)):
            for _ in range(4):
                fd.fetch_verified(self.cfg, ctx, self.existing, "2026-11-01")
        self.assertEqual(self.calls.count("nasdaq"), fd.NET_FAIL_LIMIT)
        self.assertEqual(self.calls.count("yahoo"), 4)

    def test_a_bar_dated_today_is_dropped_before_the_session_is_final(self):
        cfg = dict(self.cfg, fallbacks=[])
        rows, dropped = fd.drop_unfinished(_rows(SESSIONS), cfg, self.ctx(utc(2026, 12, 9, 15)))
        self.assertEqual((rows[-1]["date"], dropped), ("2026-12-08", 1))
        rows, dropped = fd.drop_unfinished(_rows(SESSIONS), cfg, self.ctx(utc(2026, 12, 9, 22, 20)))
        self.assertEqual((rows[-1]["date"], dropped), ("2026-12-09", 0))
        rows, dropped = fd.drop_unfinished(_rows(SESSIONS), {"usSession": False}, self.ctx(utc(2026, 12, 9, 15)))
        self.assertEqual(dropped, 0)


class TestWiderToleranceForOneBackup(ChainCase):
    """VIX: Yahoo's ^VIX differs from Cboe's official close by up to about 0.9%, so that one backup carries crossTol."""

    def setUp(self):
        super().setUp()
        self.cfg = {"symbol": "VIX", "provider": "nasdaq", "ticker": "VIX_History.csv", "usSession": True,
                    "fallbacks": [{"provider": "yahoo", "ticker": "^VIX", "crossTol": 0.015}]}

    def yahoo_off_by(self, pct):
        return [dict(r, c=r["c"] * (1 + pct)) for r in _rows(SESSIONS)]

    def test_a_one_percent_gap_passes_only_with_the_wider_tolerance(self):
        with self.patch(_rows(SESSIONS[:6]), self.yahoo_off_by(0.009)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertEqual(topup["dates"], ["2026-12-09"])
        strict = dict(self.cfg, fallbacks=[{"provider": "yahoo", "ticker": "^VIX"}])
        with self.patch(_rows(SESSIONS[:6]), self.yahoo_off_by(0.009)):
            rows, used, topup, notes, failures = fd.fetch_verified(strict, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertIsNone(topup)
        self.assertTrue(any("disagree" in f for f in failures), failures)

    def test_a_three_percent_gap_is_refused_even_with_the_wider_tolerance(self):
        with self.patch(_rows(SESSIONS[:6]), self.yahoo_off_by(0.03)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 9, 23)), self.existing, "2026-11-01")
        self.assertIsNone(topup)

    def test_the_tolerance_setting_is_validated(self):
        for bad in (0, -1, 0.5, "x"):
            cfg = {"providers": {}, "symbols": {"SPY": {"provider": "nasdaq", "ticker": "SPY",
                                                          "fallbacks": [{"provider": "yahoo", "ticker": "SPY", "crossTol": bad}]}}}
            path = Path(tempfile.mkdtemp()) / "s.json"
            path.write_text(json.dumps(cfg))
            with self.assertRaises(ValueError):
                fd.load_sources(path)


class TestFreshness(unittest.TestCase):
    CFGS = {"SPY": {"usSession": True}, "VIX": {"usSession": True}, "BTC": {}, "SENT": {}}

    def levels(self, newest, now):
        fr, _ = fd.compute_freshness(newest, self.CFGS, now)
        return {s: v["level"] for s, v in fr["series"].items()}, fr

    def test_us_series_by_sessions_behind(self):
        now = utc(2026, 12, 9, 23)                                   # expected close 2026-12-09
        for last, level in (("2026-12-09", "fresh"), ("2026-12-08", "lagging"), ("2026-12-07", "stale"), ("2026-12-04", "stale")):
            levels, fr = self.levels({"SPY": last}, now)
            self.assertEqual(levels["SPY"], level, last)
        self.assertEqual(fr["expectedLastClose"], "2026-12-09")
        self.assertEqual(fr["stale"], ["SPY"])

    def test_the_weekend_and_a_holiday_do_not_make_a_series_stale(self):
        levels, _ = self.levels({"SPY": "2026-12-04"}, utc(2026, 12, 6, 12))      # Sunday
        self.assertEqual(levels["SPY"], "fresh")
        levels, _ = self.levels({"SPY": "2026-11-25"}, utc(2026, 11, 27, 23))     # Thanksgiving Thursday between
        self.assertEqual(levels["SPY"], "lagging")
        levels, _ = self.levels({"SPY": "2026-12-24"}, utc(2026, 12, 25, 23))     # Christmas Day
        self.assertEqual(levels["SPY"], "fresh")

    def test_daily_crypto_and_sentiment_follow_the_utc_day(self):
        now = utc(2026, 12, 9, 6)
        levels, fr = self.levels({"BTC": "2026-12-09", "SENT": "2026-12-08"}, now)
        self.assertEqual(levels, {"BTC": "fresh", "SENT": "lagging"})
        levels, fr = self.levels({"BTC": "2026-12-07"}, now)
        self.assertEqual((levels["BTC"], fr["stale"]), ("stale", ["BTC"]))

    def test_calendar_end_is_reported(self):
        _, notes = fd.compute_freshness({"SPY": "2029-01-02"}, self.CFGS, utc(2029, 1, 3, 23))
        self.assertTrue(any("holidays only through" in n for n in notes), notes)


class TestStaleExit(TmpCase):
    def good(self):
        self.put("SPY", stooq_csv(80))
        self.put("BTC", stooq_csv(80, biz=False, start=50000))
        self.put("HYG", stooq_csv(80, start=70))

    def test_stale_series_exit_non_zero_but_the_data_is_still_written_and_labelled(self):
        self.good()
        code, out = run_main(self.argv("--now", "2026-12-09T23:00:00Z"))          # fixtures end 2026-12-04
        self.assertEqual(code, 1, out)
        st = json.loads((self.root / "data" / "status.json").read_text())
        self.assertFalse(st["ok"])
        self.assertIn("SPY", st["freshness"]["stale"])
        self.assertEqual(st["freshness"]["series"]["SPY"]["level"], "stale")
        self.assertEqual(st["freshness"]["expectedLastClose"], "2026-12-09")
        self.assertTrue((self.root / "data" / "market.json").exists())             # fresh data is never withheld
        self.assertIn("freshness:", out)

    def test_current_data_exits_zero_and_reports_fresh(self):
        self.good()
        code, out = run_main(self.argv("--now", "2026-12-04T23:00:00Z"))
        self.assertEqual(code, 0, out)
        st = json.loads((self.root / "data" / "status.json").read_text())
        self.assertEqual(st["freshness"]["stale"], [])
        self.assertEqual(st["freshness"]["series"]["SPY"]["level"], "fresh")

    def test_bad_now_value_is_a_usage_error(self):
        self.good()
        code, _ = run_main(self.argv("--now", "yesterday"))
        self.assertEqual(code, 2)


class TestRefreshWithBackup(TmpCase):
    """refresh_symbol through the real chain with fake adapters: history is only ever extended by verified data."""

    def setUp(self):
        super().setUp()
        cfg = {"providers": {"nasdaq": {"name": "Nasdaq", "url": "u", "license": "l"},
                             "yahoo": {"name": "Yahoo", "url": "u2", "license": "l2"}},
               "symbols": {"SPY": {"provider": "nasdaq", "ticker": "SPY", "enabled": True, "ohlc": True, "usSession": True,
                                   "attribution": "Price data: Nasdaq",
                                   "fallbacks": [{"provider": "yahoo", "ticker": "SPY", "attribution": "Price data: Yahoo"}]}}}
        self.sources.write_text(json.dumps(cfg))
        self.hist_dir = self.root / "data" / "history"
        self.hist_dir.mkdir(parents=True)
        self.cfg = fd.load_sources(self.sources)[1]["SPY"]
        self.hist_path = self.hist_dir / "SPY.csv"
        self.hist_path.write_text(fd.serialize_history(_rows(SESSIONS[:6]), True))

    def run_refresh(self, nasdaq, yahoo, now):
        def wrap(f):
            return lambda cfg, since, ctx: [dict(r) for r in f] if not isinstance(f, Exception) else (_ for _ in ()).throw(f)
        ctx = fd.Ctx(now.date(), {}, None, None, None, now)
        with mock.patch.dict(fd.PROVIDERS, {"nasdaq": wrap(nasdaq), "yahoo": wrap(yahoo)}):
            return fd.refresh_symbol("SPY", self.cfg, ctx, self.hist_dir, False)

    def test_top_up_extends_the_history_by_the_new_session_only(self):
        r = self.run_refresh(_rows(SESSIONS[:6]), _rows(SESSIONS), utc(2026, 12, 9, 23))
        self.assertEqual((r["status"], r["lastDate"], r["added"]), ("ok", "2026-12-09", 1))
        self.assertEqual(r["topUp"]["provider"], "yahoo")
        self.assertIn("2026-12-09", self.hist_path.read_text())

    def test_both_sources_down_leaves_the_history_untouched_and_reports_a_fetch_failure(self):
        before = self.hist_path.read_text()
        down = fd.ProviderError("request failed after 3 attempts (ReadTimeout) for https://x")
        r = self.run_refresh(down, down, utc(2026, 12, 9, 23))
        self.assertEqual((r["status"], r["failureKind"], r["lastDate"], r["bars"]), ("failed", "fetch", "2026-12-08", 6))
        self.assertEqual(self.hist_path.read_text(), before)
        self.assertEqual(len(r["errors"]), 2)

    def test_market_json_credits_the_backup_only_when_it_supplied_bars(self):
        providers, cfgs = fd.load_sources(self.sources)
        hist = {"SPY": _rows(SESSIONS)}
        doc, errs, _ = fd.build_market(hist, cfgs, providers, date(2026, 12, 10), "2026-12-10T00:00:00Z", 5, 5, {"SPY": ["nasdaq", "yahoo"]})
        self.assertEqual([s["id"] for s in doc["sources"]], ["nasdaq", "yahoo"])
        self.assertIn("Yahoo", doc["sources"][1]["attribution"])
        doc, errs, _ = fd.build_market(hist, cfgs, providers, date(2026, 12, 10), "2026-12-10T00:00:00Z", 5, 5, {"SPY": ["nasdaq"]})
        self.assertEqual([s["id"] for s in doc["sources"]], ["nasdaq"])


# Bitcoin: Blockchain.com's value for a date is the price at 00:00 UTC on that date; Yahoo's BTC-USD bar for a date
# closes at the end of that UTC day. So Yahoo's close for D-1 is Blockchain.com's value for D.
BTC_DAYS = [(date(2026, 11, 20) + timedelta(days=i)).isoformat() for i in range(22)]     # 2026-11-20 .. 2026-12-11


def btc_midnight(d):
    """A made-up price at 00:00 UTC that swings about 3% a day, so a one-day mislabel cannot pass a 1% check."""
    i = BTC_DAYS.index(d)
    return round(50000.0 * (1 + (0.03 if i % 2 else -0.03)) + 40 * i, 2)


def blockchain_rows(through):
    return [{"date": d, "c": btc_midnight(d)} for d in BTC_DAYS if d <= through]


def yahoo_btc_rows(through, partial_today=None, gap=0.003):
    """Yahoo bars labelled the way Yahoo labels them: the bar for D closes at the next 00:00 UTC."""
    rows = []
    for d in BTC_DAYS[:-1]:
        if d > through:
            break
        nxt = BTC_DAYS[BTC_DAYS.index(d) + 1]
        c = round(btc_midnight(nxt) * (1 + gap), 4)
        rows.append({"date": d, "o": btc_midnight(d), "h": max(c, btc_midnight(d)) * 1.01, "l": min(c, btc_midnight(d)) * 0.99, "c": c})
    if partial_today:
        rows.append({"date": partial_today, "o": 1.0, "h": 1.0, "l": 1.0, "c": 1.0})
    return rows


class TestBitcoinBackup(ChainCase):
    def setUp(self):
        super().setUp()
        self.cfg = {"symbol": "BTC", "provider": "blockchain", "ticker": "market-price", "ohlc": False, "calendar": "utc",
                    "fallbacks": [{"provider": "yahoo", "ticker": "BTC-USD", "shiftDays": 1, "crossTol": 0.01}]}
        self.existing = blockchain_rows("2026-12-09")

    def patch(self, blockchain, yahoo):
        def wrap(name, f):
            def run(cfg, since, ctx):
                self.calls.append(name)
                if isinstance(f, Exception):
                    raise f
                return [dict(r) for r in f]
            return run
        return mock.patch.dict(fd.PROVIDERS, {"blockchain": wrap("blockchain", blockchain), "yahoo": wrap("yahoo", yahoo)})

    def test_shift_relabels_bars_drops_the_bar_still_trading_and_keeps_only_the_close(self):
        rows = fd.shift_dates(yahoo_btc_rows("2026-12-09", partial_today="2026-12-10"), {"shiftDays": 1},
                              self.ctx(utc(2026, 12, 10, 18)))
        self.assertEqual(rows[-1]["date"], "2026-12-10")                 # Yahoo's Dec 9 close, labelled as Dec 10
        self.assertEqual(rows[-1]["c"], round(btc_midnight("2026-12-10") * 1.003, 4))
        self.assertEqual(set(rows[-1]), {"date", "c"})
        self.assertNotIn(1.0, [r["c"] for r in rows])                    # the partial bar dated today is gone
        self.assertEqual(fd.shift_dates([{"date": "2026-12-01", "c": 5}], {}, self.ctx(utc(2026, 12, 10))),
                         [{"date": "2026-12-01", "c": 5}])

    def test_backup_fills_the_days_blockchain_is_late_on(self):
        # 2026-12-11 07:04 UTC: Blockchain.com still ends at Dec 9, two days behind, so the run would end red.
        with self.patch(blockchain_rows("2026-12-09"), yahoo_btc_rows("2026-12-10", partial_today="2026-12-11")):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 11, 7, 4)), self.existing, "2026-11-20")
        self.assertEqual(used, "blockchain")
        self.assertEqual(topup, {"provider": "yahoo", "dates": ["2026-12-10", "2026-12-11"]})
        self.assertEqual(rows[-1], {"date": "2026-12-11", "c": round(btc_midnight("2026-12-11") * 1.003, 4)})
        self.assertEqual(failures, [])

    def test_backup_is_not_asked_while_blockchain_is_only_one_day_behind(self):
        with self.patch(blockchain_rows("2026-12-09"), yahoo_btc_rows("2026-12-09", partial_today="2026-12-10")):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 10, 18)), self.existing, "2026-11-20")
        self.assertIsNone(topup)
        self.assertEqual(self.calls, ["blockchain"])
        self.assertEqual(rows[-1]["date"], "2026-12-09")

    def test_backup_without_the_shift_is_refused(self):
        cfg = dict(self.cfg, fallbacks=[{"provider": "yahoo", "ticker": "BTC-USD", "crossTol": 0.01}])
        with self.patch(blockchain_rows("2026-12-09"), yahoo_btc_rows("2026-12-10")):
            rows, used, topup, notes, failures = fd.fetch_verified(cfg, self.ctx(utc(2026, 12, 11, 7)), self.existing, "2026-11-20")
        self.assertIsNone(topup)
        self.assertTrue(any("disagree" in f for f in failures), failures)

    def test_backup_more_than_one_percent_off_is_refused(self):
        with self.patch(blockchain_rows("2026-12-09"), yahoo_btc_rows("2026-12-10", gap=0.015)):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 11, 7)), self.existing, "2026-11-20")
        self.assertIsNone(topup)
        self.assertEqual(rows[-1]["date"], "2026-12-09")

    def test_backup_takes_over_when_blockchain_is_down(self):
        down = fd.ProviderError("request failed after 3 attempts (ReadTimeout) for https://api.blockchain.info/x")
        with self.patch(down, yahoo_btc_rows("2026-12-10", partial_today="2026-12-11")):
            rows, used, topup, notes, failures = fd.fetch_verified(self.cfg, self.ctx(utc(2026, 12, 11, 7)), self.existing, "2026-11-20")
        self.assertEqual(used, "yahoo")
        self.assertEqual(rows[-1]["date"], "2026-12-11")

    def test_the_shift_setting_is_validated_and_the_real_config_uses_it(self):
        for bad in (-1, 4, 1.5, True, "1"):
            cfg = {"providers": {}, "symbols": {"BTC": {"provider": "blockchain", "ticker": "market-price",
                                                          "fallbacks": [{"provider": "yahoo", "ticker": "BTC-USD", "shiftDays": bad}]}}}
            path = Path(tempfile.mkdtemp()) / "s.json"
            path.write_text(json.dumps(cfg))
            with self.assertRaises(ValueError):
                fd.load_sources(path)
        btc = fd.load_sources(fd.DEFAULT_SOURCES)[1]["BTC"]
        self.assertEqual([(f["provider"], f["ticker"], f["shiftDays"]) for f in btc["fallbacks"]], [("yahoo", "BTC-USD", 1)])


class TestBitcoinBackupHistory(TmpCase):
    """Through refresh_symbol: the backup only extends the history, and Blockchain.com's own figure replaces it later."""

    def setUp(self):
        super().setUp()
        self.hist_dir = self.root / "data" / "history"
        self.hist_dir.mkdir(parents=True)
        self.cfg = {"symbol": "BTC", "provider": "blockchain", "ticker": "market-price", "enabled": True, "ohlc": False,
                    "calendar": "utc", "fallbacks": [{"provider": "yahoo", "ticker": "BTC-USD", "shiftDays": 1, "crossTol": 0.01}]}
        self.hist_path = self.hist_dir / "BTC.csv"
        self.hist_path.write_text(fd.serialize_history(blockchain_rows("2026-12-09"), False))

    def run_refresh(self, blockchain, yahoo, now):
        ctx = fd.Ctx(now.date(), {}, None, None, None, now)
        with mock.patch.dict(fd.PROVIDERS, {"blockchain": lambda c, s, x: [dict(r) for r in blockchain],
                                            "yahoo": lambda c, s, x: [dict(r) for r in yahoo]}):
            return fd.refresh_symbol("BTC", self.cfg, ctx, self.hist_dir, False)

    def test_backup_days_are_added_then_replaced_by_blockchain(self):
        r = self.run_refresh(blockchain_rows("2026-12-09"), yahoo_btc_rows("2026-12-10", partial_today="2026-12-11"),
                             utc(2026, 12, 11, 7, 4))
        self.assertEqual((r["status"], r["lastDate"], r["added"], r["topUp"]["provider"]), ("ok", "2026-12-11", 2, "yahoo"))
        r = self.run_refresh(blockchain_rows("2026-12-11"), yahoo_btc_rows("2026-12-10"), utc(2026, 12, 11, 20))
        self.assertEqual((r["status"], r["lastDate"], r["updated"]), ("ok", "2026-12-11", 2))
        self.assertNotIn("topUp", r)
        last = self.hist_path.read_text().strip().splitlines()[-1].split(",")
        self.assertEqual((last[0], float(last[1])), ("2026-12-11", btc_midnight("2026-12-11")))


if __name__ == "__main__":
    unittest.main()
