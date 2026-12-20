#!/usr/bin/env python3
"""Who is running what. Reads Kargo Stages and prints one line per stage:
the image tag it runs, whether verification passed, and what it is waiting on.

    python3 tools/freight_report.py                 # live, via kubectl
    python3 tools/freight_report.py stages.json     # from a saved `kubectl get stages -o json`
"""
import json
import subprocess
import sys


def stage_rows(stages_json):
    rows = []
    for st in stages_json.get("items", []):
        status = st.get("status", {})
        cur = status.get("lastPromotion", {})
        freight = (cur.get("freight") or {})
        images = freight.get("images") or []
        tag = images[0]["tag"] if images else "-"
        commits = freight.get("commits") or []
        commit = commits[0]["id"][:7] if commits else "-"
        phase = (status.get("freightSummary") or "none")
        ver = status.get("lastPromotion", {}).get("status", {}).get("phase", "-")
        conds = {c["type"]: c["status"] for c in status.get("conditions", [])}
        rows.append({
            "stage": st["metadata"]["name"],
            "image": tag,
            "commit": commit,
            "promotion": ver,
            "healthy": conds.get("Healthy", "-"),
            "verified": conds.get("Verified", "-"),
            "freight": phase,
        })
    order = {"dev": 0, "staging": 1, "prod": 2}
    return sorted(rows, key=lambda r: order.get(r["stage"], 9))


def render(rows):
    cols = ["stage", "image", "commit", "promotion", "healthy", "verified"]
    widths = {c: max(len(c), *(len(str(r[c])) for r in rows)) if rows else len(c) for c in cols}
    lines = ["  ".join(c.upper().ljust(widths[c]) for c in cols)]
    for r in rows:
        lines.append("  ".join(str(r[c]).ljust(widths[c]) for c in cols))
    return "\n".join(lines)


def main(argv):
    if len(argv) > 1:
        with open(argv[1]) as f:
            data = json.load(f)
    else:
        out = subprocess.run(
            ["kubectl", "get", "stages.kargo.akuity.io", "-n", "promo-api", "-o", "json"],
            check=True, capture_output=True, text=True,
        ).stdout
        data = json.loads(out)
    print(render(stage_rows(data)))


if __name__ == "__main__":
    main(sys.argv)
