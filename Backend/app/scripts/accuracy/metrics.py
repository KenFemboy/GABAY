"""Small, dependency-free scoring helpers shared by the accuracy benchmarks."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field

PAGE_LABEL = re.compile(r"^\s*page\s+\d+\s+of\s+\d+\s*$", re.IGNORECASE)
TOKEN = re.compile(r"[\w'-]+", re.UNICODE)


def normalize(text: str) -> str:
    """Lower-case, drop "Page n of m" labels and blank lines, collapse whitespace."""
    lines = [ln for ln in text.lower().splitlines() if ln.strip() and not PAGE_LABEL.match(ln)]
    return " ".join(" ".join(lines).split())


def levenshtein(a: Sequence, b: Sequence) -> int:
    """Edit distance (insert, delete, substitute = 1). O(len(a) * len(b)) time, O(len(b)) memory."""
    if len(a) < len(b):
        a, b = b, a
    previous = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        current = [i]
        for j, y in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (x != y)))
        previous = current
    return previous[-1]


def cer(reference: str, hypothesis: str) -> float:
    """Character error rate of normalized texts."""
    ref, hyp = normalize(reference), normalize(hypothesis)
    return levenshtein(ref, hyp) / max(len(ref), 1)


def wer(reference: str, hypothesis: str) -> float:
    """Word error rate of normalized texts."""
    ref, hyp = normalize(reference).split(), normalize(hypothesis).split()
    return levenshtein(ref, hyp) / max(len(ref), 1)


def tokens(text: str) -> list[str]:
    return TOKEN.findall(text.lower())


def overlap(a: str, b: str) -> float:
    """Shared tokens (multiset) divided by the longer token list: 1.0 = same words."""
    ta, tb = Counter(tokens(a)), Counter(tokens(b))
    longest = max(sum(ta.values()), sum(tb.values()), 1)
    return sum((ta & tb).values()) / longest


@dataclass
class PRF:
    tp: int = 0
    fp: int = 0
    fn: int = 0
    domain_right: int = 0
    domain_scored: int = 0
    misses: list[str] = field(default_factory=list)
    extras: list[str] = field(default_factory=list)

    @property
    def precision(self) -> float:
        return self.tp / (self.tp + self.fp) if self.tp + self.fp else 1.0

    @property
    def recall(self) -> float:
        return self.tp / (self.tp + self.fn) if self.tp + self.fn else 1.0

    @property
    def f1(self) -> float:
        p, r = self.precision, self.recall
        return 2 * p * r / (p + r) if p + r else 0.0

    @property
    def domain_accuracy(self) -> float | None:
        return self.domain_right / self.domain_scored if self.domain_scored else None

    def add(self, other: PRF) -> None:
        self.tp += other.tp
        self.fp += other.fp
        self.fn += other.fn
        self.domain_right += other.domain_right
        self.domain_scored += other.domain_scored
        self.misses += other.misses
        self.extras += other.extras


def pct(x: float | None, digits: int = 1) -> str:
    return "—" if x is None else f"{100 * x:.{digits}f}%"


@dataclass
class Check:
    """One measured value against its target."""

    name: str
    value: str
    target: str
    passed: bool | None  # None = not measured

    @property
    def verdict(self) -> str:
        if self.passed is None and self.target == "report only":
            return "info"
        return {True: "PASS", False: "FAIL", None: "not measured"}[self.passed]


@dataclass
class Section:
    title: str
    checks: list[Check] = field(default_factory=list)
    body: list[str] = field(default_factory=list)  # markdown lines (tables, notes)
