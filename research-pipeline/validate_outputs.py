#!/usr/bin/env python3
"""Validate that market.json, status.json, and bands.json are well-formed."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = ["data/market.json", "data/status.json", "data/bands.json"]


def main(argv=None):
    root = Path(argv[0]) if argv else ROOT
    ok = True
    for name in FILES:
        path = root / name
        try:
            with path.open() as f:
                json.load(f)
            print("%s OK" % name)
        except Exception as e:
            print("ERROR: %s %s" % (name, e))
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
