# Daily idea slate → Discord, via n8n relay

## The constraint

Claude's execution environment sits behind a policy-enforcing egress proxy. As of
2026-08-01 the following hosts are **denied** by the organisation's network policy:

```
discord.com          403 CONNECT rejected
discordapp.com       403 CONNECT rejected
n8n.cloud            403 CONNECT rejected
app.n8n.cloud        403 CONNECT rejected
hooks.n8n.cloud      403 CONNECT rejected
www.youtube.com      403 CONNECT rejected
```

GitHub is reachable in both directions (`api.github.com` 200,
`raw.githubusercontent.com` 301). The scheduled routine runs in this same
environment, so it hits the same wall — Claude cannot POST to Discord or to an
n8n cloud webhook directly, and routing around an egress denial is not an option.

## The architecture

GitHub is the only mutually reachable surface, so it becomes the handoff point.
n8n runs on your infrastructure, where both GitHub and Discord are reachable.

```
Claude routine  ──push──▶  GitHub  ──poll──▶  n8n (your infra)  ──POST──▶  Discord
  (daily 02:00 UTC)      slate/latest.json      (daily 03:00 UTC)         #finance
```

Claude writes a **ready-to-POST Discord payload**. n8n performs no transformation
at all — it fetches the JSON and forwards it verbatim. That keeps the formatting
logic in version control, next to the analysis that produced it, and keeps the
n8n workflow to three nodes that never need to change.

## Stable URL

```
https://raw.githubusercontent.com/YuvaneshKanna/YT-AI-Tools/content/idea-slates/slate/latest.json
```

Dated snapshots live alongside it at `slate/YYYY-MM-DD.json`, so the branch
doubles as an archive of every idea proposed and how it was scored.

> **Read the privacy note below before pointing this at a real slate.**

## n8n workflow

Import `docs/n8n-discord-relay.json`, then set the Discord webhook URL in the
final node. Three nodes:

| # | Node | Configuration |
|---|---|---|
| 1 | **Schedule Trigger** | Cron `0 3 * * *` — one hour after Claude's 02:00 UTC run |
| 2 | **HTTP Request — fetch slate** | `GET` the raw URL above · Response format `JSON` |
| 3 | **IF — is today's slate** | Continue only when the payload is fresh (guard below) |
| 4 | **HTTP Request — post to Discord** | `POST` your webhook · Body type `JSON` · Body `={{ $json }}` |

### The freshness guard matters

If Claude's routine fails or produces nothing, `latest.json` still holds
yesterday's slate. Without the IF node, n8n cheerfully reposts it every morning
and you start acting on stale windows — which is precisely the failure mode that
cost Crayon Capital a 24x view gap. The guard compares the date embedded in
`content` against today and stops if they differ.

## Privacy warning

**`YuvaneshKanna/YT-AI-Tools` is a public repository.** A daily slate published
there is readable by anyone, including the seven channels being tracked. The
entire strategy in `docs/finance-channel-ideation.md` rests on being first into a
timing window; publishing the slate hands that away.

Before real slates start flowing, do one of:

1. **Make this repository private.** n8n then fetches via the GitHub node with a
   personal access token instead of the raw URL. Simplest if nothing else here
   needs to stay public.
2. **Use a separate private repository** for slates only, and point the routine
   and n8n at that. Keeps the analysis public and the tactics private.
3. **Have Claude email the slate instead** via the Gmail connector, dropping
   GitHub from the path. Loses the archive and the n8n formatting.

Option 2 is the cleanest separation. Whichever you pick, the routine's push
target and the n8n fetch URL both need updating to match.

## If the egress policy changes

Should `discord.com` be allowlisted for this environment — an admin can adjust
the network policy, see
<https://code.claude.com/docs/en/claude-code-on-the-web> — the relay becomes
unnecessary. Set `DISCORD_WEBHOOK_URL` in the environment and the routine posts
directly:

```bash
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/... \
    python3 scripts/discord-notify.py slate.json
```

The same script handles both paths; only the flag changes.

## Verifying the relay by hand

```bash
# Render a slate without posting or writing anything
python3 scripts/discord-notify.py slate.json --dry-run

# Produce the payload the relay will forward
python3 scripts/discord-notify.py slate.json --emit slate/latest.json

# Forward it yourself from a machine that can reach Discord
curl -X POST -H 'Content-Type: application/json' \
     -d @slate/latest.json "$DISCORD_WEBHOOK_URL"
```
