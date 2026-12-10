"""The browser calendar (assets/market-calendar.js) and the pipeline calendar (market_calendar.py) must agree.

Both decide whether a price is current, one for the page labels and one for the failed-run check, so a holiday
added to only one of them would make the page and the job disagree. Skipped when Node is not installed."""
import json
import shutil
import subprocess
import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import market_calendar as mcal  # noqa: E402

JS = Path(__file__).resolve().parents[2] / "assets" / "market-calendar.js"

NODE_DRIVER = r"""
const fs = require('fs');
global.window = {};
eval(fs.readFileSync(process.argv[process.argv.length - 1], 'utf8'));
const q = JSON.parse(fs.readFileSync(0, 'utf8'));
const C = window.IECal;
const day = (s) => new Date(s + 'T00:00:00Z');
process.stdout.write(JSON.stringify({
  trading: q.days.map((d) => C.isTradingDay(day(d))),
  expected: q.times.map((t) => { const e = C.expectedLastSession(new Date(t)); return e.toISOString().slice(0, 10); }),
  behind: q.pairs.map(([last, t]) => C.sessionsBehind(last, new Date(t))),
  covers: [C.lastYear],
}));
"""


@unittest.skipUnless(shutil.which("node"), "node is not installed")
class TestCalendarParity(unittest.TestCase):
    def test_python_and_browser_calendars_agree(self):
        days = [date(2026, 1, 1) + timedelta(days=i) for i in range((date(2028, 12, 31) - date(2026, 1, 1)).days + 1)]
        tricky = sorted(set(d + timedelta(days=k) for d in mcal.NYSE_HOLIDAYS for k in (-3, -1, 0, 1, 3)))
        times = []
        for d in tricky:
            for hh, mm in ((0, 0), (13, 0), (22, 14), (22, 15), (23, 59)):
                times.append(datetime(d.year, d.month, d.day, hh, mm, tzinfo=timezone.utc))
        pairs = []
        for d in tricky[::7]:
            for lag in (0, 1, 2, 5, 9):
                last = (d - timedelta(days=lag)).isoformat()
                pairs.append((last, datetime(d.year, d.month, d.day, 23, 0, tzinfo=timezone.utc)))
        payload = {"days": [d.isoformat() for d in days],
                   "times": [t.isoformat().replace("+00:00", "Z") for t in times],
                   "pairs": [[last, t.isoformat().replace("+00:00", "Z")] for last, t in pairs]}
        run = subprocess.run(["node", "-e", NODE_DRIVER, str(JS)], input=json.dumps(payload), capture_output=True,
                             text=True, timeout=60)
        self.assertEqual(run.returncode, 0, run.stderr)
        out = json.loads(run.stdout)
        self.assertEqual(out["trading"], [mcal.is_trading_day(d) for d in days])
        self.assertEqual(out["expected"], [mcal.expected_last_session(t).isoformat() for t in times])
        self.assertEqual(out["behind"], [mcal.sessions_behind(date.fromisoformat(last), mcal.expected_last_session(t))
                                         for last, t in pairs])
        self.assertEqual(out["covers"], [mcal.CALENDAR_LAST_YEAR])


if __name__ == "__main__":
    unittest.main()
