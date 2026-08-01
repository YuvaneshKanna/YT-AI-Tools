#!/usr/bin/env python3
"""Post a daily finance-channel idea slate to a Discord text channel.

Reads a slate JSON document (see SCHEMA below) and renders it as Discord
embeds, one per idea, colour-coded by score.

The 1-10 score is anchored to a fixed benchmark: the mature (>=14 days old)
long-form output of the seven tracked competitor channels over a rolling
3-month window. Band thresholds live in BANDS and were computed from the
May-Aug 2026 corpus (n=31, median 206K views). Re-run tools/baseline to
refresh them when the corpus moves.

Three delivery modes:

    # 1. Emit a ready-to-POST Discord payload for a relay to forward verbatim.
    #    Used when this session's egress policy blocks discord.com.
    python3 scripts/discord-notify.py slate.json --emit slate/latest.json

    # 2. Post straight to Discord (requires discord.com to be reachable).
    DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/... \
        python3 scripts/discord-notify.py slate.json

    # 3. Print the payload and validate it without writing or posting.
    python3 scripts/discord-notify.py slate.json --dry-run

SCHEMA (slate.json):
    {
      "date": "2026-08-04",
      "headline": "one-line summary of today's read",
      "ideas": [
        {
          "score": 8,                       # 1-10, required
          "title": "The ... ",              # video title, required
          "angle": "one sentence",          # required
          "type": "news-reactive",          # or "evergreen"
          "window": "POST-MORTEM T+11",     # "-" for evergreen
          "publish_by": "2026-08-09",       # "-" for evergreen
          "competitor": "FRESH",            # or "CONTESTED - <who>, <when>"
          "benchmark": "vs SpaceX Crash 992K",
          "rationale": "why this score",
          "thumbnail": "thumbnail concept"
        }
      ],
      "watchlist": ["story building toward a peak in 2-4 weeks"]
    }
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

# Score bands, anchored to the 3-month competitor corpus (mature videos only).
# (min_score, label, views_floor)
BANDS = [
    (10, "generational", 8_900_000),
    (9, "top 10%", 992_561),
    (8, "top 25%", 521_299),
    (7, "upper-mid", 363_650),
    (6, "median", 206_000),
    (5, "lower-mid", 151_708),
    (4, "bottom 25%", 97_416),
    (3, "bottom 10%", 29_000),
    (2, "below p10 / contested-late", 0),
    (1, "stale or failed subject filter", 0),
]

# Discord embed colours: green >=8, amber 6-7, red <=5.
COLOR_STRONG = 0x1F6B5B
COLOR_MIXED = 0xC8892B
COLOR_WEAK = 0x9A4632

MAX_EMBEDS = 10
FIELD_LIMIT = 1024
DESC_LIMIT = 4096


class SlateError(ValueError):
    """The slate document is malformed."""


def band_label(score: int) -> str:
    for min_score, label, floor in BANDS:
        if score == min_score:
            return f"{label} (>= {floor:,} views)" if floor else label
    return "unscored"


def color_for(score: int) -> int:
    if score >= 8:
        return COLOR_STRONG
    if score >= 6:
        return COLOR_MIXED
    return COLOR_WEAK


def clip(text: str, limit: int) -> str:
    text = str(text).strip()
    return text if len(text) <= limit else text[: limit - 1] + "…"


def validate(slate: dict) -> list[dict]:
    if not isinstance(slate, dict):
        raise SlateError("slate must be a JSON object")
    ideas = slate.get("ideas")
    if not isinstance(ideas, list) or not ideas:
        raise SlateError("slate.ideas must be a non-empty list")
    for i, idea in enumerate(ideas):
        if not isinstance(idea, dict):
            raise SlateError(f"ideas[{i}] must be an object")
        for key in ("score", "title", "angle"):
            if key not in idea:
                raise SlateError(f"ideas[{i}] is missing required key {key!r}")
        score = idea["score"]
        if not isinstance(score, int) or not 1 <= score <= 10:
            raise SlateError(f"ideas[{i}].score must be an int 1-10, got {score!r}")
    return ideas


def build_payload(slate: dict) -> dict:
    ideas = validate(slate)
    ideas = sorted(ideas, key=lambda i: -i["score"])

    date = slate.get("date", "")
    headline = slate.get("headline", "")
    top = ideas[0]

    header = f"**Finance idea slate — {date}**" if date else "**Finance idea slate**"
    if headline:
        header += f"\n{clip(headline, 300)}"
    header += f"\n> Make next: **{clip(top['title'], 150)}** ({top['score']}/10)"

    embeds = []
    for idea in ideas[:MAX_EMBEDS]:
        score = idea["score"]
        kind = idea.get("type", "news-reactive")
        marker = "●" * min(score, 10)

        fields = []
        window = idea.get("window", "-")
        deadline = idea.get("publish_by", "-")
        if window and window != "-":
            value = window
            if deadline and deadline != "-":
                value += f"\npublish by **{deadline}**"
            fields.append({"name": "Window", "value": clip(value, FIELD_LIMIT), "inline": True})
        else:
            fields.append({"name": "Window", "value": "evergreen — no deadline", "inline": True})

        competitor = str(idea.get("competitor", "unknown"))
        flag = "✅ " if competitor.upper().startswith("FRESH") else "⚠️ "
        fields.append({"name": "Competitor", "value": clip(flag + competitor, FIELD_LIMIT), "inline": True})

        if idea.get("benchmark"):
            fields.append({"name": "3-month benchmark", "value": clip(idea["benchmark"], FIELD_LIMIT), "inline": False})
        if idea.get("rationale"):
            fields.append({"name": "Why this score", "value": clip(idea["rationale"], FIELD_LIMIT), "inline": False})
        if idea.get("thumbnail"):
            fields.append({"name": "Thumbnail", "value": clip(idea["thumbnail"], FIELD_LIMIT), "inline": False})

        embeds.append({
            "title": clip(f"{score}/10  {marker}  {idea['title']}", 256),
            "description": clip(idea["angle"], DESC_LIMIT),
            "color": color_for(score),
            "fields": fields,
            "footer": {"text": f"{kind} · {band_label(score)}"},
        })

    watchlist = slate.get("watchlist") or []
    if watchlist:
        embeds.append({
            "title": "Building — front-run candidates for the next 2-4 weeks",
            "description": clip("\n".join(f"• {w}" for w in watchlist), DESC_LIMIT),
            "color": COLOR_MIXED,
        })

    return {"content": header, "embeds": embeds[:MAX_EMBEDS], "allowed_mentions": {"parse": []}}


def post(payload: dict, url: str) -> None:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json", "User-Agent": "finance-slate/1.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        if resp.status not in (200, 204):
            raise RuntimeError(f"Discord returned HTTP {resp.status}")


def parse_args(argv: list[str]) -> tuple[list[str], bool, str | None]:
    """Split argv into positionals, the dry-run flag, and an --emit target."""
    positionals: list[str] = []
    dry_run = False
    emit: str | None = None
    i = 1
    while i < len(argv):
        arg = argv[i]
        if arg == "--dry-run":
            dry_run = True
        elif arg == "--emit":
            i += 1
            if i >= len(argv):
                raise SlateError("--emit requires a path")
            emit = argv[i]
        elif arg.startswith("--emit="):
            emit = arg.split("=", 1)[1]
        elif arg.startswith("--"):
            raise SlateError(f"unknown flag {arg!r}")
        else:
            positionals.append(arg)
        i += 1
    return positionals, dry_run, emit


def main(argv: list[str]) -> int:
    try:
        args, dry_run, emit = parse_args(argv)
    except SlateError as exc:
        print(f"{exc}", file=sys.stderr)
        return 2

    if not args:
        print("usage: discord-notify.py <slate.json> [--dry-run] [--emit PATH]", file=sys.stderr)
        return 2

    try:
        with open(args[0], encoding="utf-8") as fh:
            slate = json.load(fh)
    except (OSError, json.JSONDecodeError) as exc:
        print(f"could not read slate: {exc}", file=sys.stderr)
        return 1

    try:
        payload = build_payload(slate)
    except SlateError as exc:
        print(f"invalid slate: {exc}", file=sys.stderr)
        return 1

    size = len(json.dumps(payload))
    if size > 6000:
        print("[warn] payload exceeds Discord's 6000-char embed budget", file=sys.stderr)

    if dry_run:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        print(f"\n[dry run] {len(payload['embeds'])} embeds, {size} bytes", file=sys.stderr)
        return 0

    if emit:
        directory = os.path.dirname(emit)
        if directory:
            os.makedirs(directory, exist_ok=True)
        with open(emit, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        print(f"wrote {len(payload['embeds'])} embeds ({size} bytes) to {emit}")
        return 0

    url = os.environ.get("DISCORD_WEBHOOK_URL", "").strip()
    if not url:
        print("DISCORD_WEBHOOK_URL is not set", file=sys.stderr)
        return 1

    try:
        post(payload, url)
    except (urllib.error.URLError, RuntimeError) as exc:
        print(f"post failed: {exc}", file=sys.stderr)
        return 1

    print(f"posted {len(payload['embeds'])} embeds to Discord")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
