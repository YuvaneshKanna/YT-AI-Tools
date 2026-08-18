# Claude Code Best Practice (vendored reference)

Reference material on working with Claude Code, vendored from
[shanraisshan/claude-code-best-practice](https://github.com/shanraisshan/claude-code-best-practice)
for the team to read locally. It documents general Claude Code patterns
(skills, subagents, commands, hooks, settings, memory) — it is **not**
specific to this project. For YT-AI-Tools' own conventions, see
[`AGENTS.md`](../../AGENTS.md) and [`.claude/`](../../.claude) at the repo
root.

This is a point-in-time snapshot, not a live sync. Re-pull individual files
from the source repo if you need something newer.

What's here (source repo's `presentation/`, `videos/`, `tutorial/`,
`agent-teams/`, `changelog/`, and personal hook/sound assets were left out
as not relevant to this codebase):

## `best-practice/`
Frontmatter and config references: [commands](best-practice/claude-commands.md),
[skills](best-practice/claude-skills.md), [subagents](best-practice/claude-subagents.md),
[settings](best-practice/claude-settings.md), [MCP](best-practice/claude-mcp.md),
[memory](best-practice/claude-memory.md), [CLI startup flags](best-practice/claude-cli-startup-flags.md),
[power-ups](best-practice/claude-power-ups.md).

## `implementation/`
Worked examples: [subagents](implementation/claude-subagents-implementation.md),
[commands](implementation/claude-commands-implementation.md),
[skills](implementation/claude-skills-implementation.md),
[agent teams](implementation/claude-agent-teams-implementation.md),
[scheduled tasks](implementation/claude-scheduled-tasks-implementation.md),
[`/goal`](implementation/claude-goal-implementation.md).

## `reports/`
Deeper dives: [agent memory](reports/claude-agent-memory.md),
[global vs. project settings](reports/claude-global-vs-project-settings.md),
[advanced tool use](reports/claude-advanced-tool-use.md),
[agent/command/skill boundaries](reports/claude-agent-command-skill.md),
[SDK vs. CLI system prompts](reports/claude-agent-sdk-vs-cli-system-prompts.md),
[Claude in Chrome vs. Chrome DevTools MCP](reports/claude-in-chrome-v-chrome-devtools-mcp.md),
[skills for large monorepos](reports/claude-skills-for-larger-mono-repos.md),
[spinner verbs and tips](reports/claude-spinner-verbs-and-tips.md),
[usage and rate limits](reports/claude-usage-and-rate-limits.md),
[why the harness matters](reports/why-harness-is-important.md),
[LLM day-to-day degradation](reports/llm-day-to-day-degradation.md),
[weather-reporter redesign learning journey](reports/learning-journey-weather-reporter-redesign.md).

## `tips/`
Tactical tips from Boris Cherny and Thariq, newest first: see the
[`tips/`](tips/) directory for the full set of dated threads.

## `development-workflows/`
Methodologies: [Research → Plan → Implement (RPI)](development-workflows/rpi/rpi-workflow.md),
[cross-model workflow](development-workflows/cross-model-workflow/cross-model-workflow.md).

## `orchestration-workflow/`
The [Command → Agent → Skill pattern](orchestration-workflow/orchestration-workflow.md),
worked through with a small example.

---

Screenshots and illustrative images from the source repo were dropped to
keep this vendored copy lightweight — the prose stands on its own. A couple
of small diagrams (e.g. `orchestration-workflow.svg`) were kept where a doc
depends on them.
