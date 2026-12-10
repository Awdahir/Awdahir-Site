"""US equity-market calendar for the freshness check (NYSE regular sessions).

Holiday dates were copied from the NYSE holiday schedule (https://www.nyse.com/markets/hours-calendars)
on 2026-12-09 and cover 2026 to 2028. Add the next years before 2029. Until then the check still runs,
treats the missing holidays as trading days, and says so in the run summary.
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta

NYSE_HOLIDAYS = frozenset(date.fromisoformat(s) for s in (
    "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03",
    "2026-09-07", "2026-11-26", "2026-12-25",
    "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05",
    "2027-09-06", "2027-11-25", "2027-12-24",
    "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04",
    "2028-11-23", "2028-12-25",
))
CALENDAR_LAST_YEAR = 2028

# A US session dated D counts as final once 22:15 UTC on D has passed. The close is at 21:00 UTC in winter
# and 20:00 UTC in summer, so this leaves at least an hour for the closing prices to settle in both seasons.
FINAL_AFTER_UTC = time(22, 15)


def calendar_covers(d: date) -> bool:
    return d.year <= CALENDAR_LAST_YEAR


def is_trading_day(d: date) -> bool:
    return d.weekday() < 5 and d not in NYSE_HOLIDAYS


def last_trading_day_on_or_before(d: date) -> date:
    while not is_trading_day(d):
        d -= timedelta(days=1)
    return d


def expected_last_session(now_utc: datetime) -> date:
    """The most recent US session whose closing prices should exist at now_utc (a timezone-aware UTC time)."""
    d = now_utc.date() if now_utc.time() >= FINAL_AFTER_UTC else now_utc.date() - timedelta(days=1)
    return last_trading_day_on_or_before(d)


def sessions_behind(last: date, expected: date) -> int:
    """How many US sessions after `last` up to and including `expected`; 0 when last is on or after expected."""
    n, d = 0, last
    while d < expected:
        d += timedelta(days=1)
        if is_trading_day(d):
            n += 1
    return n
