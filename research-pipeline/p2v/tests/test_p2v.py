"""Tests for the Bitcoin P2V model and its daily refresh (research-pipeline/p2v/).

Run from the repository root:   python -m unittest discover -s research-pipeline/p2v/tests -v

The network is never touched: update.fetch is replaced by a small fake exchange and a fake chain.
"""
import base64
import json
import os
import shutil
import sys
import tempfile
import unittest
from unittest import mock

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
P2V = os.path.dirname(HERE)
ROOT = os.path.abspath(os.path.join(P2V, "..", ".."))
sys.path.insert(0, P2V)

import p2v_model as M  # noqa: E402
import update as U  # noqa: E402

SEED = os.path.join(ROOT, "data", "p2v")
HOUR, DAY = 3600, 86400

_cache = {}


def seed():
    """Saved hours, steps and the model run over them (computed once)."""
    if "seed" not in _cache:
        T, P = U.read_hourly(os.path.join(SEED, "hourly.csv.gz"))
        steps = U.read_steps(os.path.join(SEED, "step-times.csv"))
        _cache["seed"] = (T, P, steps, M.compute(T, P, steps))
    return _cache["seed"]


def read_bytes(path):
    with open(path, "rb") as f:
        return f.read()


class ModelTests(unittest.TestCase):
    def test_saved_inputs_are_well_formed(self):
        T, P, steps, _ = seed()
        self.assertEqual(int(T[0]) % DAY, 0)
        self.assertTrue((np.diff(T) == HOUR).all())
        self.assertTrue(np.isfinite(P).all() and (P > 0).all())
        self.assertTrue((np.diff(steps) > 0).all())

    def test_saved_json_matches_saved_inputs(self):
        _, _, _, o = seed()
        doc = M.export_site(o, generated=0)
        with open(os.path.join(SEED, "p2v.json")) as f:
            saved = json.load(f)
        self.assertEqual(doc["first"], saved["first"])
        self.assertEqual(doc["n"], saved["n"])
        a = np.frombuffer(base64.b64decode(doc["v"]), "<i2").astype(int)
        b = np.frombuffer(base64.b64decode(saved["v"]), "<i2").astype(int)
        self.assertLessEqual(int(np.abs(a - b).max()), 1)
        self.assertEqual(doc["daily"], saved["daily"])
        for k in ("percentile", "V", "A", "m", "sigma"):
            self.assertAlmostEqual(doc["check"][k], saved["check"][k], places=3, msg=k)
        self.assertEqual(doc["state"]["t"], saved["state"]["t"])

    def test_readings_only_look_backwards(self):
        T, P, steps, full = seed()
        n = len(T) - 700
        part = M.compute(T[:n], P[:n], steps)
        self.assertTrue(np.allclose(full["V"][:n], part["V"], rtol=1e-12, atol=1e-12, equal_nan=True))

    def test_reading_is_the_share_of_earlier_hours_below(self):
        T, P, steps, o = seed()
        i = len(T) - 500
        first = int(np.where(o["good"])[0][0])
        prev = o["V"][first:i]
        pct, V = M.reading(o, i)
        self.assertAlmostEqual(V, o["V"][i], places=12)
        self.assertAlmostEqual(pct, 100.0 * (prev < V).sum() / (len(prev) + 1), places=9)

    def test_hindsight_percentile_spans_0_to_100(self):
        _, _, _, o = seed()
        h = M.hindsight_percentile(o["V"], o["good"])
        self.assertAlmostEqual(float(np.nanmin(h)), 0.0)
        self.assertAlmostEqual(float(np.nanmax(h)), 100.0)

    def test_latest_values_are_sane(self):
        _, _, _, o = seed()
        pct, V = M.reading(o, len(o["T"]) - 1)
        self.assertTrue(0 <= pct <= 100)
        self.assertLess(abs(V), 4.0)
        self.assertTrue(0 <= o["M"][-1] <= 1)
        self.assertTrue(0.2 < o["SIG"][-1] < 2.0)
        self.assertTrue(np.nanmax(np.abs(o["V"])) < 4.0)

    def test_matches_the_readings_plan_c_published(self):
        """Walk-forward readings on 17 Dec 2026 as shown on Plan C's chart: 0.07 at 07:00 and 0.22 at 20:00 UTC."""
        T, _, _, o = seed()
        for label, published in (("2026-12-17T07:00:00", 0.07), ("2026-12-17T20:00:00", 0.22)):
            t = int(np.datetime64(label, "s").astype("int64"))
            i = int(np.searchsorted(T, t))
            self.assertEqual(int(T[i]), t)
            pct, _ = M.reading(o, i)
            self.assertAlmostEqual(pct, published, delta=0.015, msg=label)

    def test_cycle_tops_read_high_and_bottoms_low(self):
        T, _, _, o = seed()
        h = M.hindsight_percentile(o["V"], o["good"])

        def window(a, b):
            ta, tb = (int(np.datetime64(x, "s").astype("int64")) for x in (a, b))
            m = (T >= ta) & (T < tb) & np.isfinite(h)
            return h[m]
        for a, b in (("2013-09-01", "2014-03-01"), ("2017-06-01", "2018-03-01"), ("2021-09-01", "2022-02-01")):
            self.assertGreater(float(window(a, b).max()), 99.0, a)
        for a, b in (("2014-06-01", "2015-12-01"), ("2018-06-01", "2019-06-01"), ("2020-01-01", "2020-06-01"), ("2022-06-01", "2023-03-01")):
            self.assertLess(float(window(a, b).min()), 2.0, a)


class FakeNet:
    """A stand-in for Bitstamp, mempool.space and Blockstream."""

    def __init__(self, candles, blocks, tip):
        self.candles = dict(candles)      # open time -> close (text, like the real feed)
        self.blocks = dict(blocks)        # height -> median time
        self.tip = tip
        self.mempool_down = False
        self.calls = []

    def _chain(self, tail, count):
        if tail == "/blocks/tip/height":
            return str(self.tip).encode()
        h = int(tail.rsplit("/", 1)[1])
        rows = [{"height": x, "timestamp": self.blocks[x] + 3000, "mediantime": self.blocks[x]}
                for x in range(h, h - count, -1) if x in self.blocks]
        return json.dumps(rows).encode()

    def __call__(self, url, timeout=30, tries=3):
        self.calls.append(url)
        if url.startswith(U.BITSTAMP):
            q = dict(kv.split("=") for kv in url.split("?", 1)[1].split("&"))
            opens = sorted(o for o in self.candles if o >= int(q["start"]))[: int(q["limit"])]
            rows = [{"timestamp": str(o), "open": self.candles[o], "high": self.candles[o], "low": self.candles[o],
                     "close": self.candles[o], "volume": "1"} for o in opens]
            return json.dumps({"data": {"pair": "BTC/USD", "ohlc": rows}}).encode()
        if url.startswith(U.MEMPOOL):
            if self.mempool_down:
                raise U.UpdateError("mempool.space is down")
            tail = url[len(U.MEMPOOL):]
            return self._chain(tail.replace("/v1", ""), 15)
        if url.startswith(U.BLOCKSTREAM):
            return self._chain(url[len(U.BLOCKSTREAM):], 10)
        raise AssertionError("unexpected request " + url)


class UpdateTests(unittest.TestCase):
    DROP_HOURS = 100       # hours the saved data is behind
    EXTRA_HOURS = 6        # hours the (fake) market has traded beyond the real seed

    @classmethod
    def setUpClass(cls):
        T, P, steps, _ = seed()
        n0 = len(T) - cls.DROP_HOURS
        cls.T0, cls.P0 = T[:n0], P[:n0]
        cls.steps0 = steps[steps <= cls.T0[-1]]
        o0 = M.compute(cls.T0, cls.P0, cls.steps0)
        cls.files0 = {
            "hourly.csv.gz": U.hourly_bytes(cls.T0, cls.P0),
            "step-times.csv": U.steps_bytes(cls.steps0),
            "p2v.json": json.dumps(M.export_site(o0, generated=int(cls.T0[-1])), separators=(",", ":")).encode(),
        }
        rng = np.random.default_rng(7)
        Tx = int(T[-1]) + HOUR * np.arange(1, cls.EXTRA_HOURS + 1)
        Px = np.round(float(P[-1]) * np.exp(np.cumsum(rng.normal(0, 0.003, cls.EXTRA_HOURS))), 2)
        cls.Tf, cls.Pf = np.concatenate([T, Tx]), np.concatenate([P, Px])
        # One more step block. Real step blocks come about 24 hours apart, but the fake one must pass the updater's
        # own checks whatever the time of the saved data: at least 3 hours after the step before, and not newer than
        # the fake clock. So it lands 24 hours on unless that is past the newest fake hour, and never under 3 hours on.
        # The clock is set after both the newest fake hour and the fake step, so the test does not depend on the day.
        step = max(min(int(steps[-1]) + DAY, int(Tx[-1])), int(steps[-1]) + 3 * HOUR)
        cls.stepsf = np.append(steps, step)
        cls.now = max(int(cls.Tf[-1]), step) + 600
        cls.expected = M.export_site(M.compute(cls.Tf, cls.Pf, cls.stepsf), generated=cls.now)

    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.tmp, True)
        d = os.path.join(self.tmp, "data", "p2v")
        os.makedirs(d)
        for name, data in self.files0.items():
            with open(os.path.join(d, name), "wb") as f:
                f.write(data)
        lo = int(self.T0[-1]) - 60 * HOUR
        candles = {int(t) - HOUR: f"{p:.2f}" for t, p in zip(self.Tf, self.Pf) if t > lo}
        blocks = {U.STEP_BLOCKS * (i + 1): int(self.stepsf[i]) for i in range(len(self.steps0) - 3, len(self.stepsf))}
        self.net = FakeNet(candles, blocks, tip=U.STEP_BLOCKS * len(self.stepsf) + 10)
        patch = mock.patch.object(U, "fetch", self.net)
        patch.start()
        self.addCleanup(patch.stop)
        self.log = []

    def path(self, name):
        return os.path.join(self.tmp, "data", "p2v", name)

    def snapshot(self):
        return {n: read_bytes(self.path(n)) for n in self.files0}

    def run_update(self, **kw):
        return U.run(self.tmp, now=kw.pop("now", self.now), log=self.log.append, **kw)

    def test_catches_up_and_matches_a_full_run(self):
        self.assertTrue(self.run_update())
        T, P = U.read_hourly(self.path("hourly.csv.gz"))
        self.assertTrue(np.array_equal(T, self.Tf))
        self.assertTrue(np.allclose(P, self.Pf, rtol=0, atol=1e-9))
        self.assertTrue(np.array_equal(U.read_steps(self.path("step-times.csv")), self.stepsf))
        with open(self.path("p2v.json")) as f:
            doc = json.load(f)
        self.assertEqual(doc["generated"], self.now)
        self.assertEqual(doc["v"], self.expected["v"])
        self.assertEqual(doc["daily"], self.expected["daily"])
        self.assertEqual(doc["check"], self.expected["check"])
        self.assertEqual(doc["state"]["t"], int(self.Tf[-1]))
        self.assertIn(f"+{self.DROP_HOURS + self.EXTRA_HOURS} hours", self.log[0])

    def test_a_second_run_changes_nothing(self):
        self.run_update()
        before = self.snapshot()
        self.assertFalse(self.run_update(now=self.now + 60))
        self.assertEqual(self.snapshot(), before)

    def test_an_hour_without_a_candle_repeats_the_previous_close(self):
        gap = int(self.Tf[-3])
        del self.net.candles[gap - HOUR]
        self.run_update()
        T, P = U.read_hourly(self.path("hourly.csv.gz"))
        i = int(np.searchsorted(T, gap))
        self.assertEqual(P[i], P[i - 1])
        self.assertEqual(len(T), len(self.Tf))

    def test_refuses_a_feed_that_disagrees_with_saved_history(self):
        before = self.snapshot()
        lo = int(self.T0[-1]) - 60 * HOUR
        for o in list(self.net.candles):
            if o >= lo:
                self.net.candles[o] = f"{float(self.net.candles[o]) * 1.1:.2f}"
        with self.assertRaises(U.UpdateError):
            self.run_update()
        self.assertEqual(self.snapshot(), before)

    def test_refuses_a_stale_feed(self):
        before = self.snapshot()
        for lab in self.Tf[-5:]:
            del self.net.candles[int(lab) - HOUR]
        with self.assertRaises(U.UpdateError):
            self.run_update()
        self.assertEqual(self.snapshot(), before)

    def test_refuses_when_old_readings_would_move(self):
        doc = json.loads(self.files0["p2v.json"])
        v = np.frombuffer(base64.b64decode(doc["v"]), "<i2").copy()
        v[:1000] += 50
        doc["v"] = base64.b64encode(v.tobytes()).decode("ascii")
        with open(self.path("p2v.json"), "w") as f:
            json.dump(doc, f, separators=(",", ":"))
        before = self.snapshot()
        with self.assertRaises(U.UpdateError):
            self.run_update()
        self.assertEqual(self.snapshot(), before)

    def test_skips_quietly_when_the_saved_data_is_fresh(self):
        now = int(self.T0[-1]) + 2 * HOUR + 300
        self.assertFalse(self.run_update(now=now, skip_if_fresh_hours=6))
        self.assertEqual(self.net.calls, [])
        self.assertEqual(self.snapshot(), self.files0)

    def test_dry_run_writes_nothing(self):
        self.assertTrue(self.run_update(dry_run=True))
        self.assertEqual(self.snapshot(), self.files0)

    def test_falls_back_to_blockstream_for_block_times(self):
        self.net.mempool_down = True
        self.run_update()
        self.assertTrue(any(c.startswith(U.BLOCKSTREAM) for c in self.net.calls))
        self.assertTrue(np.array_equal(U.read_steps(self.path("step-times.csv")), self.stepsf))

    def test_ignores_a_step_block_that_is_not_deep_enough(self):
        self.net.tip = U.STEP_BLOCKS * len(self.stepsf) + 3          # newest step block has only 3 blocks on top
        self.run_update()
        self.assertEqual(len(U.read_steps(self.path("step-times.csv"))), len(self.stepsf) - 1)

    def test_refuses_an_odd_block_time(self):
        before = self.snapshot()
        h = U.STEP_BLOCKS * (len(self.steps0) + 1)
        self.net.blocks[h] = int(self.steps0[-1]) + 100
        with self.assertRaises(U.UpdateError):
            self.run_update()
        self.assertEqual(self.snapshot(), before)

    def test_files_round_trip(self):
        T, P, steps, _ = seed()
        raw = U.hourly_bytes(T, P)
        d = os.path.join(self.tmp, "rt.csv.gz")
        with open(d, "wb") as f:
            f.write(raw)
        T2, P2 = U.read_hourly(d)
        self.assertTrue(np.array_equal(T, T2) and np.allclose(P, P2, rtol=0, atol=1e-9))
        self.assertEqual(U.steps_bytes(steps), read_bytes(os.path.join(SEED, "step-times.csv")))


if __name__ == "__main__":
    unittest.main()
