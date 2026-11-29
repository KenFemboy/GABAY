"""Generate docs/METRICS.md from app/services/analytics_definitions.py.

    python -m app.scripts.write_metrics_doc
"""

from pathlib import Path

from app.services.analytics_definitions import BASE_POPULATION, METRICS

OUT = Path(__file__).resolve().parents[3] / "docs" / "METRICS.md"


def render() -> str:
    lines = [
        "# GABAY analytics - metric definitions",
        "",
        "Generated from `Backend/app/services/analytics_definitions.py` by "
        "`python -m app.scripts.write_metrics_doc`. Do not edit by hand.",
        "",
        "**Status: proposed by the developer; to be confirmed with the SNED Coordinator.**",
        "",
        "## Base population",
        "",
        BASE_POPULATION,
        "",
        "Hand-written SQL for each metric: `docs/analytics_sql_checks.sql` "
        "(compare with `python -m app.scripts.analytics_check --school-year YYYY-YYYY`).",
    ]
    group = None
    for key, m in METRICS.items():
        if m["group"] != group:
            group = m["group"]
            lines += ["", f"## {group}", "", "| Metric | Key | Definition | Formula |", "|---|---|---|---|"]
        lines.append(f"| {m['label']} | `{key}` | {m['definition']} | {m['formula']} |")
    return "\n".join(lines) + "\n"


def main() -> None:
    OUT.write_text(render(), encoding="utf-8")
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
