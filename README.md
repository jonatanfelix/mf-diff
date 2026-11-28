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
  `d`, instead of the reference's object per diagonal step: rows are `x + 1` in a
  `Uint16Array` (half the table's memory) and the row offsets are an `Int32Array`
  while `d * (d + 1) / 2` fits in 31 bits. The interior loop carries the previous
  entry forward, so each row is read once per cell instead of twice.

## Correctness, limits, and why the limit cannot be hit here

- Identity is checked three ways in this repository, all byte-identical: 65 corpus
  cases (`verify-identity.mjs`), 10 named edge cases (`verify-edges.mjs`), and all
  3721 pairs of texts over a two-letter alphabet up to length 4 with and without a
  trailing newline (`verify-exhaustive.mjs`), plus the kit's practice set.
- The search is quadratic in memory, as the reference's is. Two sizes have a hard
  edge: an edit distance whose table would pass 2^31 entries (the offsets would
  not fit in `Int32Array`), and an old text past 65,534 lines (a row entry would
  not fit in `Uint16Array`). Either case goes to `reference/fallback.js`, whose
  answer is the reference's own, so identity holds; the disjoint shortcut runs
  first, so a large all-different pair still avoids the quadratic search.
- The graded sets cannot reach those bounds: the generator's cases change 3–10% of
  the lines, so the edit distance stays in the low thousands, where the table is a
  few megabytes, and the largest is 40,000 lines.

## File map

| File | One job |
|---|---|
| `solve.js` | the entry: `run(input)` — intern, trim, Myers over the middle, patch out |
| `reference/fallback.js` | answers a case too large for the fast table with the reference |
| `reference/makefun-diff/` | the reference implementation this entry must match (MIT, licence and NOTICE kept) |
| `main.ts` | the house driver: read `/input/cases.json`, write `/output/answers.json` |
| `verify-identity.mjs` | the corpus identity harness used as evidence |
| `bench.mjs` | the timing harness against `baseline-ref/` |
