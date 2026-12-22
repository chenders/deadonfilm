# Claude Opus 4.5 retirement: rollout checks

Anthropic lists January 22, 2027 for retirement on the Claude API. This change
uses Opus 5.5 rather than adopting the separate Opus 5.6 retention requirement.
It also moves the shared biography synthesizer's retired default to Sonnet 5.5.
Neither selection establishes this account's settings or provider eligibility.

- [Model retirement and replacement](https://platform.claude.com/docs/en/about-claude/model-deprecations#2026-11-23-claude-opus-45-model)
- [Opus 5.5 model ID and rates](https://platform.claude.com/docs/en/models/opus-5-5/overview)
- [Migration guidance, including assistant prefill](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide#prefill-returns-an-error)

Before production rollout:

1. Confirm the deployed worker revision, provider, account retention settings,
   configured biography model overrides, and scheduled jobs. Confirm the staging
   key can use both selected model IDs. Other integrations with independently
   pinned Claude models are outside this patch.
2. In staging, run one approved public or synthetic record through death cleanup
   and one through biography synthesis. Use a sandbox database or discard
   output. Inspect output against the source, and check model attribution,
   billed tokens (including thinking), cost and stop reason. Treat empty,
   refused, malformed or truncated responses as failures, not updates.
3. For batch processing, use one record and a disposable checkpoint and database.
   Confirm the request uses Opus 5.5, the result is accepted only once, and
   new actor/history metadata uses the returned model. A result from a previously
   submitted Opus 4.5 batch should keep its old source label. Track the old batch
   IDs before switching. Failure rows without a returned model do not get an
   inferred model label when manually replayed.
4. Check real costs before resuming bulk runs. Estimates use published rates and
   do not predict adaptive thinking or cache usage. If smoke tests fail, leave
   affected scheduled jobs paused while correcting the issue rather than falling
   back to a retired model.

The offline tests use mocked Claude responses. They do not prove quality,
availability, or billing for a live key. No bulk replay, deployment or data
migration is part of this change.
