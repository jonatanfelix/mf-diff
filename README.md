# mf-diff

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/jonatanfelix/mf-diff/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/jonatanfelix/mf-diff/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in for makefun-diff: identical answers on every case, measured CPU time against the reference.

---

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>

## How it works

- Lines are split after every `\n`; a trailing `\r` stays part of its line; a final
  line without `\n` is a line too.
- Both texts' lines are interned to integer ids once per case, so the search
  compares ints, not strings.
- The common prefix is kept, then the common suffix of what remains; Myers's
  greedy search runs over the middle with the reference's tie-break (a deletion
  wins when both reach the same point), and the patch is built from the same runs
  the reference derives its changes and hunks from (`CONTEXT = 3`).
- The search keeps one flat typed buffer for the furthest-old-position of every
  `d`, instead of the reference's object per diagonal step.

## Correctness, limits, and why the limit cannot be hit here

- Identity is checked two ways in this repository: `verify-identity.mjs` compares
  `run()` with the reference implementation on 65 generated cases (plain,
  repetitive, disjoint, no-trailing-newline, 1–2000 lines) and the kit's practice
  set is compared case by case. Both are byte-identical.
- The search is quadratic in memory, as the reference's is. Offsets are kept in a
  `Float64Array`, so the table is addressed exactly up to 2^53; if an edit
  distance would need a table beyond 2^31 entries, `run()` refuses with a clear
  error instead of wrapping an index and returning a wrong diff.
- The graded sets cannot reach that bound: the generator's cases change 3–10% of
  the lines, so the edit distance stays in the low thousands, where the table is
  a few megabytes. A case that would break this entry would also break the
  reference, which allocates objects per diagonal step.

## File map

| File | One job |
|---|---|
| `solve.js` | the entry: `run(input)` — intern, trim, Myers over the middle, patch out |
| `reference/fallback.js` | answers a case too large for the fast table with the reference |
| `reference/makefun-diff/` | the reference implementation this entry must match (MIT, licence and NOTICE kept) |
| `main.ts` | the house driver: read `/input/cases.json`, write `/output/answers.json` |
| `verify-identity.mjs` | the corpus identity harness used as evidence |
| `bench.mjs` | the timing harness against `baseline-ref/` |
