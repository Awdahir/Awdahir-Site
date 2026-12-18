#!/usr/bin/env python3
"""Bitcoin P2V model: an independent implementation of the formula published by Plan C (@TheRealPlanC on X).

    V = [ m * ln(P / A) + ln(P / ATH) ] / sigma
    percentile = share of hourly readings, since July 2011, whose V ranked lower

  P      hourly close (Bitstamp; the label of an hour is the time it ENDS, in UTC)
  A      long-run average: EMA of ln(price), updated once per 144 blocks (a "step"); the EMA length is half the
         chain's age in steps (span form, alpha = 2 / (L + 1), L = 0.5 * (k - 1) for step k)
  m      breakout maturity: weighted share of steps priced above the all-time high as it stood 365 steps
         earlier, 365-step half-life
  ATH    highest hourly close so far
  sigma  volatility of daily log returns between 00:00 UTC closes, exponentially weighted with a 730-day
         half-life, annualised with sqrt(365); the recursion starts from the variance of the first 365 returns

A step happens at the median time past (the block's "mediantime") of block 144 * k. The price used for a step is
the last hourly close at or before that time.

This module needs numpy only. It is the single source of truth for the numbers on the site: the page's script
(assets/tools/p2v-engine.js) carries the model forward in the browser, and
research-pipeline/p2v/tests/engine-parity.test.js checks that both give the same answer.

Known limits: hours before 2012 are built from daily closes (Coin Metrics) because hourly exchange data starts
in 2012, and step times after block 942,357 (26 March 2026) come from the mempool.space API instead of the public
block-time list. Readings can therefore differ slightly from the original chart.
"""
import base64
import numpy as np

HOUR, DAY = 3600, 86400

PARAMS = dict(
    step_blocks=144,      # one step = 144 blocks, about one day
    age_frac=0.5,         # EMA length = half the chain's age (in steps) ...
    age_off=-1.0,         # ... counted as (k - 1)
    m_lag=365,            # steps
    m_half_life=365,      # steps
    vol_half_life=730,    # days
    vol_seed=365,         # daily returns used to start the volatility recursion
    annual=365.0,
)

V_SCALE = 8000           # stored V = round(V * V_SCALE) as int16: range +-4.09, resolution 0.000125 (V has stayed inside +-1.9)
V_MISSING = -32768


def compute(T, P, step_times, params=None):
    """Run the model on hourly closes.

    T: hour-ending labels (unix seconds, consecutive hours, each a multiple of 3600); P: closes;
    step_times[i]: unix time of step i + 1 (block 144 * (i + 1)), strictly increasing.
    Returns arrays per hour (A, M, SIG, ATH, V, good) plus the internals needed to continue the run.
    """
    p = dict(PARAMS, **(params or {}))
    T = np.asarray(T, dtype="int64")
    P = np.asarray(P, dtype=float)
    tk = np.asarray(step_times, dtype="int64")
    if T[0] % DAY != 0:
        raise ValueError("the first hourly label must be a 00:00 UTC label")
    if not (np.diff(T) == HOUR).all():
        raise ValueError("hourly labels must be consecutive")
    K = len(tk)
    ks = np.arange(1, K + 1)
    n = len(T)
    k0 = int(np.searchsorted(tk, T[0], "left"))          # first step inside the data
    idx = np.clip(np.searchsorted(T, tk, "right") - 1, 0, n - 1)   # hour of the last close at or before each step
    last = int(np.searchsorted(tk, T[-1], "right"))      # steps that have happened by the last hour
    Pk = P[idx]
    lnP = np.log(Pk)
    ATH = np.maximum.accumulate(P)
    ath_step = ATH[idx]                                  # all-time high at each step's price hour

    # A: EMA of ln price, one update per step
    lnA = np.full(K, np.nan)
    for i in range(k0, last):
        if i == k0:
            lnA[i] = lnP[i]
            continue
        L = p["age_frac"] * (ks[i] + p["age_off"])
        lnA[i] = lnA[i - 1] + 2.0 / (L + 1.0) * (lnP[i] - lnA[i - 1])

    # m: weighted share of steps priced above the all-time high as it stood m_lag steps earlier
    beta = 0.5 ** (1.0 / p["m_half_life"])
    m = np.full(K, np.nan)
    num = den = 0.0
    for i in range(k0 + p["m_lag"], last):
        ind = 1.0 if Pk[i] > ath_step[i - p["m_lag"]] else 0.0
        num = beta * num + ind
        den = beta * den + 1.0
        m[i] = num / den

    # sigma: EWMA of squared daily log returns between 00:00 UTC closes
    daily = (T % DAY) == 0
    Td, Pd = T[daily], P[daily]
    r = np.diff(np.log(Pd))
    Tr = Td[1:]
    lam = 0.5 ** (1.0 / p["vol_half_life"])
    sig = np.full(len(r), np.nan)
    var = float(np.var(r[: p["vol_seed"]], ddof=1))
    sig[p["vol_seed"] - 1] = np.sqrt(var)
    for i in range(p["vol_seed"], len(r)):
        var = lam * var + (1.0 - lam) * r[i] ** 2
        sig[i] = np.sqrt(var)
    sig = sig * np.sqrt(p["annual"])

    # step and daily quantities to hours
    ik = np.clip(np.searchsorted(tk, T, "right") - 1, 0, K - 1)
    A = np.exp(lnA[ik])
    M = m[ik]
    ir = np.searchsorted(Tr, T, "right") - 1
    SIG = sig[np.clip(ir, 0, len(r) - 1)]
    SIG[ir < 0] = np.nan
    with np.errstate(invalid="ignore", divide="ignore"):
        V = (M * np.log(P / A) + np.log(P / ATH)) / SIG
    return dict(T=T, P=P, A=A, M=M, SIG=SIG, ATH=ATH, V=V, good=np.isfinite(V), tk=tk, last=last,
                lnA=lnA, num=num, den=den, ath_step=ath_step, var=var, Td=Td, Pd=Pd, params=p)


def hindsight_percentile(V, good):
    """Percentile (0-100) of every hour's V among all hours: the line the chart draws."""
    idx = np.where(good)[0]
    order = np.argsort(V[idx], kind="stable")
    rank = np.empty(len(idx))
    rank[order] = np.arange(len(idx))
    out = np.full(len(V), np.nan)
    out[idx] = 100.0 * rank / (len(idx) - 1)
    return out


def reading(o, i, price=None):
    """Reading at hour i: share of EARLIER hours with a lower V (optionally for another price)."""
    first = int(np.where(o["good"])[0][0])
    price = o["P"][i] if price is None else price
    ath = max(o["ATH"][i], price)
    V = (o["M"][i] * np.log(price / o["A"][i]) + np.log(price / ath)) / o["SIG"][i]
    prev = o["V"][first:i]
    prev = prev[np.isfinite(prev)]
    return 100.0 * float((prev < V).sum()) / (len(prev) + 1), float(V)


def export_state(o, spacing_steps=7):
    """What a browser needs to carry on from the last hour: the running values of A, m, sigma and the ATH."""
    p, last, lag = o["params"], o["last"], o["params"]["m_lag"]
    tk = o["tk"]
    if last < lag + 2:
        raise ValueError("not enough steps to export a state")
    spacing = float(tk[last - 1] - tk[last - 1 - spacing_steps]) / spacing_steps
    i = len(o["T"]) - 1
    return dict(
        t=int(o["T"][i]), price=float(o["P"][i]), ath=float(o["ATH"][i]),
        lnA=float(o["lnA"][last - 1]), nextK=int(last + 1), stepT=int(tk[last - 1]), spacing=round(spacing, 1),
        knownSteps=[int(x) for x in tk[last:]],
        mNum=float(o["num"]), mDen=float(o["den"]),
        athSteps=[float(x) for x in o["ath_step"][last - lag:last]],       # oldest first: steps last-365 .. last-1
        sigVar=float(o["var"]), dayT=int(o["Td"][-1]), dayP=float(o["Pd"][-1]),
    )


def _b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode("ascii")


def export_site(o, generated):
    """The JSON document the page reads (data/p2v/p2v.json)."""
    T, V, good = o["T"], o["V"], o["good"]
    g0 = int(np.where(good)[0][0])
    if not good[g0:].all():
        raise ValueError("readings must be continuous after the first one")
    q = np.rint(V[g0:] * V_SCALE)
    if np.abs(q).max() >= 32767:
        raise ValueError("V outside the int16 range")
    series = q.astype("<i2")
    # daily closes (00:00 UTC labels) from the first reading, for the chart's tooltip and table
    d0 = int(np.where((T >= T[g0]) & (T % DAY == 0))[0][0])
    dmask = (T % DAY == 0) & (np.arange(len(T)) >= d0)
    daily = o["P"][dmask].astype("<f4")
    state = export_state(o)
    pct, Vnow = reading(o, len(T) - 1)
    return dict(
        version=1, generated=generated, params=o["params"],
        first=int(T[g0]), n=int(len(series)), vScale=V_SCALE, v=_b64(series),
        dailyFirst=int(T[d0]), daily=_b64(daily),
        state=state,
        check=dict(percentile=round(pct, 4), V=round(Vnow, 6), A=round(float(o["A"][-1]), 4), m=round(float(o["M"][-1]), 6),
                   sigma=round(float(o["SIG"][-1]), 6), hours=int(good.sum())),
    )
