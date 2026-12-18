#!/usr/bin/env python3
"""Write tests/fixtures/parity.json: three stretches of history, each with the model state at the start and the numbers
the full Python run gives afterwards. tests/engine-parity.test.js replays each stretch through assets/tools/p2v-engine.js
and must land on the same numbers.  Run it again only when the model itself changes on purpose."""
import json
import os
import sys

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import p2v_model as M  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(ROOT, "data", "p2v")
CASES = [("2013 run-up", "2013-10-20 00:00", 480), ("2022 slide", "2022-10-25 00:00", 480), ("latest weeks", None, 480)]


def main():
    h = pd.read_csv(os.path.join(DATA, "hourly.csv.gz"))
    st = pd.read_csv(os.path.join(DATA, "step-times.csv"))
    T, P, tk = h.label.values, h.close.values, st.time.values
    full = M.compute(T, P, tk)
    cases = []
    for name, when, hours in CASES:
        i0 = len(T) - 1 - hours - 24 if when is None else int(np.searchsorted(T, int(pd.Timestamp(when, tz="UTC").timestamp())))
        part = M.compute(T[: i0 + 1], P[: i0 + 1], tk)
        state = M.export_state(part)
        sl = slice(i0 + 1, i0 + 1 + hours)
        cases.append(dict(
            name=name, state=state, params=part["params"],
            candles=[[int(t), float(p)] for t, p in zip(T[sl], P[sl])],
            exactSteps=[int(x) for x in tk[part["last"]:] if x <= T[sl][-1]],
            expected=dict(V=[round(float(x), 9) for x in full["V"][sl]], A=[round(float(x), 6) for x in full["A"][sl]],
                          M=[round(float(x), 9) for x in full["M"][sl]], SIG=[round(float(x), 9) for x in full["SIG"][sl]]),
        ))
        print(name, "start", pd.to_datetime(T[i0], unit="s"), "hours", hours, "state steps known", len(state["knownSteps"]))
    out = os.path.join(HERE, "tests", "fixtures", "parity.json")
    with open(out, "w") as f:
        json.dump(dict(version=1, cases=cases), f, separators=(",", ":"))
    print("wrote", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
