#!/usr/bin/env python3
"""Tests for the feed normaliser.

Run: python3 scripts/test_normalize_feed.py

The window classification is the part that decides what gets made, so it gets
the most coverage — including the boundaries between windows, which is exactly
where a mistake would send a video into the dead zone.
"""

from __future__ import annotations

import unittest
from datetime import date

from normalize_feed import (
    FeedError,
    WINDOW_BREAKING,
    WINDOW_COOLING,
    WINDOW_DEAD_ZONE,
    WINDOW_FRONT_RUN,
    WINDOW_POST_MORTEM,
    WINDOW_STALE,
    classify_window,
    find_peak,
    is_still_rising,
    normalize,
    parse_day,
)

TODAY = date(2026, 8, 2)


def timeline(pairs):
    return [{"date": d, "value": v} for d, v in pairs]


class TestParseDay(unittest.TestCase):
    def test_accepts_gdelt_compact_form(self):
        self.assertEqual(parse_day("20260721T120000Z"), date(2026, 7, 21))

    def test_accepts_iso(self):
        self.assertEqual(parse_day("2026-07-21"), date(2026, 7, 21))

    def test_accepts_iso_datetime_with_zulu(self):
        self.assertEqual(parse_day("2026-07-21T08:00:00Z"), date(2026, 7, 21))

    def test_rejects_garbage(self):
        with self.assertRaises(FeedError):
            parse_day("not a date")

    def test_rejects_empty(self):
        with self.assertRaises(FeedError):
            parse_day("   ")


class TestFindPeak(unittest.TestCase):
    def test_returns_highest_value_day(self):
        tl = timeline([("2026-07-20", 0.1), ("2026-07-22", 0.9), ("2026-07-24", 0.3)])
        self.assertEqual(find_peak(tl), (date(2026, 7, 22), 0.9))

    def test_empty_timeline_returns_none(self):
        self.assertIsNone(find_peak([]))

    def test_skips_malformed_points_without_crashing(self):
        tl = [{"date": "bogus", "value": 9.0}, {"date": "2026-07-22", "value": 0.5}, {"nope": 1}]
        self.assertEqual(find_peak(tl), (date(2026, 7, 22), 0.5))


class TestIsStillRising(unittest.TestCase):
    def test_detects_a_climbing_story(self):
        tl = timeline([("2026-07-30", 0.1), ("2026-07-31", 0.2), ("2026-08-01", 0.4), ("2026-08-02", 0.7)])
        self.assertTrue(is_still_rising(tl, TODAY))

    def test_declining_story_is_not_rising(self):
        tl = timeline([("2026-07-30", 0.9), ("2026-07-31", 0.6), ("2026-08-01", 0.3), ("2026-08-02", 0.1)])
        self.assertFalse(is_still_rising(tl, TODAY))

    def test_ignores_points_in_the_future(self):
        tl = timeline([("2026-08-01", 0.1), ("2026-08-10", 9.9), ("2026-08-11", 9.9)])
        self.assertFalse(is_still_rising(tl, TODAY))

    def test_too_few_points_is_not_rising(self):
        self.assertFalse(is_still_rising(timeline([("2026-08-01", 0.5)]), TODAY))


class TestClassifyWindow(unittest.TestCase):
    def test_scheduled_events_are_always_front_run(self):
        self.assertEqual(classify_window(None, False, scheduled=True), WINDOW_FRONT_RUN)

    def test_rising_story_is_breaking_not_classifiable(self):
        self.assertEqual(classify_window(1, True, False), WINDOW_BREAKING)

    def test_day_zero_to_two_is_breaking(self):
        for d in (0, 1, 2):
            self.assertEqual(classify_window(d, False, False), WINDOW_BREAKING, f"day {d}")

    def test_dead_zone_boundaries(self):
        self.assertEqual(classify_window(3, False, False), WINDOW_DEAD_ZONE)
        self.assertEqual(classify_window(6, False, False), WINDOW_DEAD_ZONE)

    def test_post_mortem_boundaries(self):
        self.assertEqual(classify_window(7, False, False), WINDOW_POST_MORTEM)
        self.assertEqual(classify_window(14, False, False), WINDOW_POST_MORTEM)
        self.assertEqual(classify_window(21, False, False), WINDOW_POST_MORTEM)

    def test_day_22_has_left_the_post_mortem_window(self):
        self.assertEqual(classify_window(22, False, False), WINDOW_COOLING)

    def test_stale_after_sixty_days(self):
        self.assertEqual(classify_window(60, False, False), WINDOW_COOLING)
        self.assertEqual(classify_window(61, False, False), WINDOW_STALE)

    def test_the_epstein_case(self):
        """Crayon published at T+172 and took 0.06x. That must read as stale."""
        self.assertEqual(classify_window(172, False, False), WINDOW_STALE)

    def test_the_monkeyexplains_case(self):
        """MonkeyExplains published at T+14 and took 4.3x. That must read eligible."""
        self.assertEqual(classify_window(14, False, False), WINDOW_POST_MORTEM)


class TestNormalize(unittest.TestCase):
    def setUp(self):
        self.topics = [
            {"key": "ai-bubble", "label": "AI bubble", "keywords": ["ai bubble", "openai"]},
            {"key": "fed-policy", "label": "Fed", "keywords": ["federal reserve", "fomc"]},
        ]
        self.raw = {
            "generated_at": "2026-08-02T02:00:00Z",
            "gdelt": [
                {"key": "ai-bubble", "timeline": timeline([
                    ("2026-07-15", 0.2), ("2026-07-19", 0.8), ("2026-07-25", 0.4), ("2026-08-01", 0.1),
                ])},
            ],
            "rss": [
                {"title": "OpenAI capex questioned by analysts", "source": "Reuters", "published": "2026-07-30"},
                {"title": "The AI bubble debate widens", "source": "CNBC", "published": "2026-07-31"},
                {"title": "Unrelated sports story", "source": "ESPN", "published": "2026-08-01"},
            ],
            "edgar": [
                {"company": "OpenAI Holdings", "form": "S-1", "filed": "2026-07-31",
                 "accession": "0001", "excerpt": "artificial intelligence"},
                {"company": "Quiet Corp", "form": "S-1", "filed": "2026-07-30",
                 "accession": "0002", "excerpt": "logistics"},
            ],
        }

    def test_classifies_ai_bubble_as_post_mortem(self):
        digest = normalize(self.raw, self.topics, TODAY)
        story = next(s for s in digest["stories"] if s["key"] == "ai-bubble")
        self.assertEqual(story["peak_date"], "2026-07-19")
        self.assertEqual(story["days_since_peak"], 14)
        self.assertEqual(story["window"], WINDOW_POST_MORTEM)
        self.assertTrue(story["eligible"])

    def test_only_matching_headlines_attach_to_a_story(self):
        digest = normalize(self.raw, self.topics, TODAY)
        story = next(s for s in digest["stories"] if s["key"] == "ai-bubble")
        self.assertEqual(story["headline_count"], 2)
        titles = " ".join(h["title"] for h in story["sample_headlines"])
        self.assertNotIn("sports", titles.lower())

    def test_topics_with_no_signal_are_dropped(self):
        digest = normalize(self.raw, self.topics, TODAY)
        self.assertNotIn("fed-policy", [s["key"] for s in digest["stories"]])

    def test_unreported_filing_surfaces_as_front_run_signal(self):
        digest = normalize(self.raw, self.topics, TODAY)
        accessions = [f["accession"] for f in digest["unreported_filings"]]
        self.assertIn("0002", accessions, "Quiet Corp is unnamed by any headline")

    def test_filing_the_press_already_named_is_not_a_front_run_signal(self):
        digest = normalize(self.raw, self.topics, TODAY)
        accessions = [f["accession"] for f in digest["unreported_filings"]]
        self.assertNotIn("0001", accessions, "OpenAI is already in the headlines")

    def test_unreported_filings_carry_their_age(self):
        digest = normalize(self.raw, self.topics, TODAY)
        self.assertTrue(all("days_since_filed" in f for f in digest["unreported_filings"]))

    def test_filings_older_than_a_week_are_not_front_run_material(self):
        raw = dict(self.raw)
        raw["edgar"] = [{"company": "Ancient Corp", "form": "S-1", "filed": "2026-06-01", "accession": "old"}]
        digest = normalize(raw, self.topics, TODAY)
        self.assertEqual(digest["unreported_filings"], [])

    def test_missing_source_produces_a_warning_not_a_crash(self):
        digest = normalize({"rss": [], "gdelt": [], "edgar": []}, self.topics, TODAY)
        self.assertEqual(len(digest["warnings"]), 3)
        self.assertEqual(digest["stories"], [])

    def test_warning_wording_does_not_imply_there_was_no_news(self):
        digest = normalize({"rss": [], "gdelt": [], "edgar": []}, self.topics, TODAY)
        self.assertTrue(all("not as absence of news" in w for w in digest["warnings"]))

    def test_rejects_non_object_payload(self):
        with self.assertRaises(FeedError):
            normalize([], self.topics, TODAY)

    def test_eligible_stories_sort_first(self):
        raw = dict(self.raw)
        raw["gdelt"] = raw["gdelt"] + [
            {"key": "fed-policy", "timeline": timeline([("2026-01-01", 0.99)])},
        ]
        raw["rss"] = raw["rss"] + [{"title": "FOMC minutes", "source": "WSJ", "published": "2026-01-02"}]
        digest = normalize(raw, self.topics, TODAY)
        self.assertTrue(digest["stories"][0]["eligible"])
        self.assertEqual(digest["stories"][-1]["window"], WINDOW_STALE)


class TestScheduledEvents(unittest.TestCase):
    def test_upcoming_scheduled_event_is_front_run(self):
        topics = [{"key": "fomc", "label": "FOMC", "keywords": ["fomc"], "scheduled_date": "2026-08-20"}]
        raw = {"rss": [{"title": "FOMC preview", "source": "Reuters", "published": "2026-08-01"}]}
        digest = normalize(raw, topics, TODAY)
        story = digest["stories"][0]
        self.assertEqual(story["window"], WINDOW_FRONT_RUN)
        self.assertEqual(story["days_to_event"], 18)
        self.assertTrue(story["eligible"])

    def test_event_far_in_the_future_is_not_yet_actionable(self):
        topics = [{"key": "fomc", "label": "FOMC", "keywords": ["fomc"], "scheduled_date": "2026-12-15"}]
        raw = {"rss": [{"title": "FOMC preview", "source": "Reuters", "published": "2026-08-01"}]}
        digest = normalize(raw, topics, TODAY)
        self.assertFalse(digest["stories"][0]["eligible"])

    def test_passed_event_falls_back_to_offset_classification(self):
        topics = [{"key": "fomc", "label": "FOMC", "keywords": ["fomc"], "scheduled_date": "2026-07-19"}]
        raw = {"rss": [{"title": "FOMC reaction", "source": "Reuters", "published": "2026-07-20"}]}
        digest = normalize(raw, topics, TODAY)
        story = digest["stories"][0]
        self.assertEqual(story["window"], WINDOW_POST_MORTEM)
        self.assertTrue(story["eligible"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
