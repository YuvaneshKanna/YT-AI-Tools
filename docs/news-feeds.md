# News ingestion: EDGAR, GDELT and RSS

## Why three sources and not one

The channel strategy turns on a single question: **how many days is this story
from its attention peak?** That number decides the publishing window, and the
window predicts performance better than the topic does (see
`docs/finance-channel-ideation.md` §3–4).

No single feed answers that question. Each of these three answers a different
part of it:

| Source | Answers | Serves which window |
|---|---|---|
| **GDELT** | When did attention peak, and is it still climbing? | Post-mortem (T+7→T+21) |
| **RSS** | What is being said right now, and by whom? | Confirms the story is live and real |
| **EDGAR** | What is public but nobody has explained yet? | Front-run (T−30→T−0) |

Before this existed, the routine *estimated* peak dates from search snippets.
With GDELT it **measures** them, so window classification becomes arithmetic
instead of a judgement call. That is the single biggest reliability gain in the
whole pipeline.

---

## GDELT — the peak detector

**What it is.** The Global Database of Events, Language and Tone: a public
project that has monitored world news since 1979, currently across roughly 100
languages, and indexes every article it sees. It is not a headline API — it is a
research dataset with a query layer on top.

**Why it is here.** The DOC 2.0 API has a `timelinevol` mode that returns, for
any query, the **daily volume of matching coverage as a share of all news**.
That is a time series of attention. Feed it `"AI bubble"` and you get back a
curve; the argmax of that curve *is* the news peak date.

```
GET https://api.gdeltproject.org/api/v2/doc/doc
      ?query="AI bubble" OR "AI capex"
      &mode=timelinevol
      &format=json
      &timespan=3m
```

`scripts/normalize_feed.py` then does two things with that curve:

- `find_peak()` — the highest-volume day, giving `days_since_peak`
- `is_still_rising()` — whether the last few days trend upward

The second matters more than it looks. A story that is still climbing **has not
peaked yet**, so any "days since peak" figure computed from it is meaningless.
Those get marked `BREAKING` and held back rather than being pushed into a window
they do not belong in.

**Cost.** Free. No API key, no account, no quota to sign up for. Be polite with
request volume — one call per topic per day is nothing.

**Limitations.** GDELT counts articles; it does not judge them. A story can spike
because one wire service was syndicated 400 times. It also skews toward
English-language and online-first outlets. Treat the peak *date* as reliable and
the peak *magnitude* as indicative only — which is exactly how the normaliser
uses it (date drives classification, value only breaks ties in sort order).

---

## RSS — the ground truth check

**What it is.** The plain XML feeds publishers have offered for two decades.
`docs/n8n-feed-ingest.json` reads six by default: Reuters Business, CNBC Finance,
CNBC Economy, MarketWatch Top Stories, Federal Reserve press releases, and
Treasury press releases.

**Why it is here.** GDELT tells you a story spiked. RSS tells you *what the story
actually is*, in the publisher's own words, with a timestamp and a link you can
verify. Without it the digest would be a set of numbers with no headline attached
— unusable for writing a title.

The Fed and Treasury feeds earn their place for a different reason: they publish
**schedules and calendars**, not only news. That is front-run material. An FOMC
date announced months ahead is a publishing deadline you can plan a video around,
with no news API involved at all.

**Cost.** Free, unlimited, and no terms-of-service friction — publishers offer
these feeds precisely so they get read.

**Limitations.** Headlines and short summaries only, no full text. Feeds move or
die without warning, which is why the RSS node is set to `continueRegularOutput`:
one broken feed degrades coverage rather than killing the run, and the missing
source surfaces as an explicit warning.

---

## EDGAR — the front-run signal

**What it is.** The SEC's Electronic Data Gathering, Analysis and Retrieval
system: the mandatory public filing archive for every US-listed and
US-registering company. An S-1 is a registration statement for going public. An
8-K reports a material event a company is legally required to disclose promptly.

**Why it is here.** Filings are public the instant they land, but the press takes
hours to days to read and write them up. That gap is the front-run window, and
it is not a metaphor — it is the exact mechanism behind the best-performing video
in the competitor set:

> Casual Finance published *"The SpaceX IPO… It's Worse Than You Think"* on
> 21 May 2026, one day after the filing news and 22 days before the listing.
> 1.7M views.

`normalize_feed.py` looks for filings from the last seven days whose filer is
**named by no headline in the RSS sweep**. Public document, zero press coverage —
that is a verifiable story nobody has told yet. `is_unreported()` implements the
check by pulling the distinctive word out of the company name (`"Meridian Toll
Partners"` → `meridian`) and testing it against every headline collected.

```
GET https://efts.sec.gov/LATEST/search-index
      ?q=""&forms=S-1&dateRange=custom&startdt=…&enddt=…
```

**Cost.** Free. No key, no account.

**The one gotcha that will bite you.** The SEC requires a descriptive
`User-Agent` header containing a real contact address. Requests without one are
rejected with 403. Set `SEC_UA` in the ingest workflow before the first run —
this is the most common reason EDGAR integrations appear broken.

**Limitations.** US registrants only. An S-1 tells you a company intends to list,
not that it will, or when. Filing volume is high and mostly uninteresting, which
is why the "no press coverage" filter carries the weight — raw filing counts are
noise.

---

## How it fits together

```
n8n (your infra)                    GitHub                Claude routine
─────────────────                   ──────                ──────────────
01:00 UTC
  RSS ×6 ─┐
  GDELT  ─┼─▶ feed/raw.json ───────▶ committed ──────────▶ 02:00 UTC
  EDGAR  ─┘                                                normalize_feed.py
                                                             ↓
                                                           digest: windows,
                                                           peaks, filings
                                                             ↓
                                                           scores ideas 1–10
                                                             ↓
  03:00 UTC ◀────────────────────── slate/latest.json ◀───── pushes slate
  n8n → Discord
```

Ingestion runs in n8n because Claude's environment is denied egress to every one
of these hosts — see `docs/discord-relay.md` for the blocked-host list. GitHub is
the only mutually reachable surface, so it carries traffic in both directions.

### Setup

1. Import `docs/n8n-feed-ingest.json`.
2. Set `SEC_UA` in the assemble node to a real contact address.
3. Add a GitHub credential with `contents:write` on the repository.
4. Run once manually. Confirm `feed/raw.json` appears on `content/idea-slates`.
5. Verify locally:

```bash
python3 scripts/normalize_feed.py feed/raw.json --today $(date -u +%F) --out feed/digest.json
python3 scripts/test_normalize_feed.py     # 35 tests
```

### When a source goes quiet

The normaliser emits a warning per empty source, worded deliberately:

> `gdelt returned nothing — treat its signal as unavailable, not as absence of news`

A silent feed and a quiet news day look identical in the data and are opposite in
meaning. The routine is instructed to fall back to WebSearch and say plainly that
the window classification is unverified, rather than present an estimate as a
measurement.

---

## What this does not include, and why

**Bloomberg.** $31,980/year per seat in 2026, and `blpapi` is a desktop API that
needs a running authenticated Terminal on the same machine — n8n cannot call it.
B-PIPE, the automatable product, adds roughly $2,000–3,000/month. Terminal data
also carries redistribution restrictions that make public YouTube content a
licensing question independent of cost. Wrong tool on all three axes.

**NewsAPI.org.** The free tier delays articles 24 hours and forbids commercial
use in its terms; production means the $449/month Business plan. A 24-hour delay
is fatal to a front-run strategy.

**Paid finance APIs** (mediastack ~$11/mo, Marketaux, Polygon). Worth revisiting
only if the free stack proves too thin on breadth. It should not — the three
sources above cover both windows, and the binding constraint on this channel is
production capacity at one video per 7–11 days, not idea supply.
