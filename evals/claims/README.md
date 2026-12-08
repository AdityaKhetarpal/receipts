# Claim-check test set

A public, re-runnable test of "Check a claim": real posts about Solana tokens, each with the
verdicts a person worked out by hand from CoinGecko data at the time of the post.

```bash
npm run eval:claims            # runs every evals/claims/cases/*.json against live CoinGecko data
```

It reports, per post and in total:

- **Claims found**: how many of the hand-labelled claims the extractor found (recall), and how many extra claims it found (false finds).
- **Verdicts**: how many verdicts match the hand label, with every mismatch listed.

## Adding a case

Copy `case.template.json` into `cases/` and fill it in from a **real** post. Rules:

1. `source` must be the post's real link. Never write or edit a post for the test set.
2. Work out each expected verdict yourself from CoinGecko data for the post's time (the `/c/...` page of a run shows the exact sources, but check them, don't copy the tool's answer).
3. Use `cant_check` wherever the data can't settle it.
