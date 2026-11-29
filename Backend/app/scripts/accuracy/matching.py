"""Matching accuracy: reuses app.scripts.benchmark_matching (synthetic needs -> starter goal bank)."""

from __future__ import annotations

from app.core.config import get_settings
from app.scripts import benchmark_matching
from app.scripts.accuracy.metrics import Check, Section, pct

TOP5_TARGET = 0.85  # docs/decisions/0001-embedding-model.md


def measure(embedder=None):
    settings = get_settings()
    _, results = benchmark_matching.run(settings.embedding_model, settings.embedding_cache_dir, embedder=embedder)
    return results


def section(results, model: str) -> Section:
    s = Section("Goal matching")
    on, off = results  # domain filter on (default), off
    s.checks += [
        Check("Top-5 accuracy, domain filter off", pct(off.acc(5)), f"≥ {pct(TOP5_TARGET, 0)}", off.acc(5) >= TOP5_TARGET),
        Check("Top-5 accuracy, domain filter on (default)", pct(on.acc(5)), f"≥ {pct(TOP5_TARGET, 0)}",
              on.acc(5) >= TOP5_TARGET),
        Check("Top-1 accuracy, domain filter on", pct(on.acc(1)), "report only", None),
    ]
    s.body += ["| Setting | Needs | Top-1 | Top-3 | Top-5 | MRR | Random top-5 |", "|---|---|---|---|---|---|---|"]
    for r in results:
        s.body.append(f"| {r.label} | {r.n} | {pct(r.acc(1))} | {pct(r.acc(3))} | {pct(r.acc(5))} | {r.mrr:.3f} | "
                      f"{pct(r.random_top5)} |")
    s.body += ["", f"Model `{model}`; benchmark `Backend/app/data/matching_benchmark.json` (synthetic needs, "
               "English and Filipino). Full breakdown by language and domain: "
               "`python -m app.scripts.benchmark_matching`."]
    return s
