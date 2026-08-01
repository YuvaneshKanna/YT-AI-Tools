#!/usr/bin/env python3
"""Turn raw EDGAR / GDELT / RSS payloads into a timing-classified story digest.

The ideation routine needs one thing above all else: for each live story, how
many days have passed since its news volume peaked. That number decides which
publishing window the story sits in, and the window is what predicts
performance (see docs/finance-channel-ideation.md).

Before this existed the routine *estimated* peak dates from search snippets.
GDELT lets it *measure* them, so window classification becomes arithmetic
rather than guesswork.

Each source answers a different question:

    GDELT  -> when did attention peak, and is it still rising?
    RSS    -> what is being said right now, and by whom
    EDGAR  -> what has been filed but not yet reported on (front-run signal)

Usage:
    python3 scripts/normalize_feed.py feed/raw.json --today 2026-08-02 \
        --out feed/digest.json

Pure by convention: every function takes today's date as an argument rather
than reading the clock, so the classification logic stays testable. Only main()
touches the filesystem or the clock.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime, timedelta
from typing import Any, Iterable

# Window boundaries, in days since the measured volume peak. Derived from the
# competitor teardown: front-running and post-mortems both pay, the gap between
# them does not, and nothing survives past ~60 days.
FRONT_RUN_LEAD = 30      # T-30 .. T-0, only reachable for scheduled//filed events
DEAD_ZONE_START = 3      # T+3 .. T+7, mainstream owns the search results
POST_MORTEM_START = 7    # T+7 .. T+21, least contested, highest multiples
POST_MORTEM_END = 21
STALE_AFTER = 60

WINDOW_FRONT_RUN = "FRONT-RUN"
WINDOW_BREAKING = "BREAKING"
WINDOW_DEAD_ZONE = "DEAD ZONE"
WINDOW_POST_MORTEM = "POST-MORTEM"
WINDOW_COOLING = "COOLING"
WINDOW_STALE = "STALE"

ELIGIBLE_WINDOWS = {WINDOW_FRONT_RUN, WINDOW_POST_MORTEM}


class FeedError(ValueError):
    """The raw feed document is malformed."""


# --------------------------------------------------------------------------
# pure helpers
# --------------------------------------------------------------------------


def parse_day(value: str) -> date:
    """Accept the several date shapes GDELT and RSS hand back."""
    text = str(value).strip()
    if not text:
        raise FeedError("empty date")
    # GDELT timelinevol uses YYYYMMDDTHHMMSSZ; also tolerate plain YYYYMMDD.
    compact = text.replace("-", "").replace("/", "")
    if "T" in compact:
        compact = compact.split("T", 1)[0]
    if len(compact) >= 8 and compact[:8].isdigit():
        return date(int(compact[:4]), int(compact[4:6]), int(compact[6:8]))
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
    except ValueError as exc:
        raise FeedError(f"unrecognised date {value!r}") from exc


def find_peak(timeline: list[dict[str, Any]]) -> tuple[date, float] | None:
    """Return (date, value) of the highest-volume day, or None if empty."""
    best: tuple[date, float] | None = None
    for point in timeline:
        raw_date = point.get("date")
        raw_value = point.get("value")
        if raw_date is None or raw_value is None:
            continue
        try:
            day = parse_day(raw_date)
            value = float(raw_value)
        except (FeedError, TypeError, ValueError):
            continue
        if best is None or value > best[1]:
            best = (day, value)
    return best


def is_still_rising(timeline: list[dict[str, Any]], today: date, lookback: int = 3) -> bool:
    """True when the most recent days are trending up.

    A story whose volume is still climbing has not peaked yet, so its peak date
    is not yet knowable and any 'days since peak' figure would be misleading.
    """
    points: list[tuple[date, float]] = []
    for point in timeline:
        try:
            points.append((parse_day(point["date"]), float(point["value"])))
        except (KeyError, FeedError, TypeError, ValueError):
            continue
    points = [p for p in points if p[0] <= today]
    if len(points) < lookback + 1:
        return False
    points.sort(key=lambda p: p[0])
    tail = points[-(lookback + 1):]
    rises = sum(1 for a, b in zip(tail, tail[1:]) if b[1] > a[1])
    return rises >= lookback - 1 and tail[-1][1] > tail[0][1]


def classify_window(days_since_peak: int | None, rising: bool, scheduled: bool) -> str:
    """Map an offset from the volume peak onto a publishing window."""
    if scheduled:
        return WINDOW_FRONT_RUN
    if rising or days_since_peak is None:
        return WINDOW_BREAKING
    if days_since_peak < 0:
        return WINDOW_FRONT_RUN
    if days_since_peak < DEAD_ZONE_START:
        return WINDOW_BREAKING
    if days_since_peak < POST_MORTEM_START:
        return WINDOW_DEAD_ZONE
    if days_since_peak <= POST_MORTEM_END:
        return WINDOW_POST_MORTEM
    if days_since_peak <= STALE_AFTER:
        return WINDOW_COOLING
    return WINDOW_STALE


def matches_topic(text: str, keywords: Iterable[str]) -> bool:
    lowered = text.lower()
    return any(k.lower() in lowered for k in keywords)


# Corporate suffixes carry no identifying signal, so they are skipped when
# working out whether the press has actually named a filer.
COMPANY_SUFFIXES = {
    "inc", "inc.", "corp", "corp.", "corporation", "co", "co.", "llc", "lp",
    "ltd", "ltd.", "plc", "pbc", "sa", "nv", "ag", "holdings", "holding",
    "group", "partners", "technologies", "technology", "capital", "company",
    "the", "and", "&",
}


def company_token(company: str) -> str | None:
    """The distinctive word in a company name, used to spot press coverage.

    "Meridian Toll Partners" -> "meridian". Returns None when a name is all
    suffix, in which case we cannot tell coverage apart and stay silent.
    """
    for word in str(company).split():
        cleaned = word.strip(",.()").lower()
        if len(cleaned) >= 4 and cleaned not in COMPANY_SUFFIXES:
            return cleaned
    return None


def is_unreported(filing: dict[str, Any], rss_items: list[dict[str, Any]]) -> bool:
    """True when a filing exists but no headline names the filer.

    This is the purest front-run signal available: the document is public, so
    the story is verifiable, but nobody has explained it yet. Casual Finance
    published SpaceX one day after its filing and took 1.7M views doing exactly
    this.
    """
    token = company_token(filing.get("company", ""))
    if token is None:
        return False
    haystack = " ".join(
        f"{item.get('title', '')} {item.get('summary', '')}" for item in rss_items
    ).lower()
    return token not in haystack


def build_story(
    topic: dict[str, Any],
    gdelt: dict[str, Any] | None,
    headlines: list[dict[str, Any]],
    filings: list[dict[str, Any]],
    today: date,
) -> dict[str, Any]:
    """Assemble one classified story from the three source types."""
    timeline = (gdelt or {}).get("timeline") or []
    peak = find_peak(timeline)
    rising = is_still_rising(timeline, today)

    peak_date: str | None = None
    peak_value: float | None = None
    days_since: int | None = None
    if peak is not None:
        peak_date = peak[0].isoformat()
        peak_value = round(peak[1], 4)
        days_since = (today - peak[0]).days

    scheduled = bool(topic.get("scheduled_date"))
    if scheduled:
        event_day = parse_day(topic["scheduled_date"])
        days_to_event = (event_day - today).days
        window = WINDOW_FRONT_RUN if 0 <= days_to_event <= FRONT_RUN_LEAD else WINDOW_STALE
        if days_to_event < 0:
            days_since = -days_to_event
            window = classify_window(days_since, False, False)
    else:
        window = classify_window(days_since, rising, False)

    story = {
        "key": topic["key"],
        "label": topic.get("label", topic["key"]),
        "window": window,
        "eligible": window in ELIGIBLE_WINDOWS,
        "peak_date": peak_date,
        "peak_value": peak_value,
        "days_since_peak": days_since,
        "still_rising": rising,
        "headline_count": len(headlines),
        "filing_count": len(filings),
        "sources": [],
        "sample_headlines": [
            {"title": h.get("title", ""), "source": h.get("source", ""), "published": h.get("published", "")}
            for h in headlines[:4]
        ],
        "filings": filings[:5],
    }
    if timeline:
        story["sources"].append("gdelt")
    if headlines:
        story["sources"].append("rss")
    if filings:
        story["sources"].append("edgar")

    if scheduled:
        story["scheduled_date"] = topic["scheduled_date"]
        story["days_to_event"] = (parse_day(topic["scheduled_date"]) - today).days

    return story


def normalize(raw: dict[str, Any], topics: list[dict[str, Any]], today: date) -> dict[str, Any]:
    """Fold raw source payloads into a ranked, window-classified digest."""
    if not isinstance(raw, dict):
        raise FeedError("raw feed must be a JSON object")

    gdelt_by_key = {}
    for entry in raw.get("gdelt") or []:
        key = entry.get("key") or entry.get("query")
        if key:
            gdelt_by_key[key] = entry

    rss_items = raw.get("rss") or []
    edgar_items = raw.get("edgar") or []

    warnings: list[str] = []
    for name, items in (("gdelt", gdelt_by_key), ("rss", rss_items), ("edgar", edgar_items)):
        if not items:
            warnings.append(f"{name} returned nothing — treat its signal as unavailable, not as absence of news")

    stories = []
    for topic in topics:
        keywords = topic.get("keywords") or [topic.get("label", topic["key"])]
        headlines = [
            item for item in rss_items
            if matches_topic(f"{item.get('title', '')} {item.get('summary', '')}", keywords)
        ]
        filings = [
            f for f in edgar_items
            if matches_topic(f"{f.get('company', '')} {f.get('form', '')} {f.get('excerpt', '')}", keywords)
        ]
        gdelt = gdelt_by_key.get(topic["key"]) or gdelt_by_key.get(topic.get("query", ""))
        if not (headlines or filings or gdelt):
            continue
        stories.append(build_story(topic, gdelt, headlines, filings, today))

    # Eligible first, then by how much attention the story actually drew.
    stories.sort(key=lambda s: (not s["eligible"], -(s["peak_value"] or 0), -s["headline_count"]))

    # Recent filings the press has not named yet: public, verifiable, unexplained.
    unreported = []
    for filing in edgar_items:
        filed = filing.get("filed")
        if not filed:
            continue
        try:
            age = (today - parse_day(filed)).days
        except FeedError:
            continue
        if 0 <= age <= 7 and is_unreported(filing, rss_items):
            unreported.append({**filing, "days_since_filed": age})
    unreported.sort(key=lambda f: f["days_since_filed"])

    return {
        "generated_at": raw.get("generated_at"),
        "today": today.isoformat(),
        "counts": {
            "topics_tracked": len(topics),
            "stories_matched": len(stories),
            "eligible": sum(1 for s in stories if s["eligible"]),
            "rss_items": len(rss_items),
            "edgar_filings": len(edgar_items),
        },
        "stories": stories,
        "unreported_filings": unreported[:10],
        "warnings": warnings,
    }


# --------------------------------------------------------------------------
# I/O boundary
# --------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("raw", help="path to the raw feed JSON written by n8n")
    parser.add_argument("--topics", default="feed/topics.json", help="topic config")
    parser.add_argument("--today", help="ISO date to classify against (default: system date)")
    parser.add_argument("--out", help="write the digest here instead of stdout")
    args = parser.parse_args(argv)

    try:
        with open(args.raw, encoding="utf-8") as fh:
            raw = json.load(fh)
        with open(args.topics, encoding="utf-8") as fh:
            topics = json.load(fh)["topics"]
    except (OSError, json.JSONDecodeError, KeyError) as exc:
        print(f"could not read input: {exc}", file=sys.stderr)
        return 1

    today = parse_day(args.today) if args.today else date.today()

    try:
        digest = normalize(raw, topics, today)
    except FeedError as exc:
        print(f"invalid feed: {exc}", file=sys.stderr)
        return 1

    text = json.dumps(digest, indent=2, ensure_ascii=False)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as fh:
            fh.write(text + "\n")
        eligible = digest["counts"]["eligible"]
        print(f"wrote {digest['counts']['stories_matched']} stories ({eligible} eligible) to {args.out}")
        for warning in digest["warnings"]:
            print(f"  warning: {warning}", file=sys.stderr)
    else:
        print(text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
