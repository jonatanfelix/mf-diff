// makefun-diff 1.0.0's house driver: read every case from /input/cases.json, answer each with run()
// from solve.js, write /output/answers.json (a JSON array, the cases' order). MAKEFUN_INPUT_DIR and
// MAKEFUN_OUTPUT_DIR stand in for /input and /output outside the grader.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

// V8's incremental marking off, as the house baseline sets it, before solve.js is imported.
setFlagsFromString('--no-incremental-marking');

const { run } = await import(new URL('./solve.js', import.meta.url).href);

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// A small diff of a text made here, thrown away: it only warms the engine's tiers over solve.js's hot
// paths before the cases run, so the cases do not pay their first-call compile. No case is touched.
const warmOld = [];
const warmNew = [];
for (let i = 0; i < 1200; i++) {
  const line = `line ${i % 23} of the warm-up text with some words`;
  warmOld.push(line);
  warmNew.push(i % 5 === 0 ? `changed ${i}` : line);
}
const warm = { old: `${warmOld.join('\n')}\n`, new: `${warmNew.join('\n')}\n` };
run(warm);
run(warm);

const cases = JSON.parse(readFileSync(join(INPUT_DIR, 'cases.json'), 'utf8'));
const answers = [];
for (const c of cases) answers.push(run(c.input));
mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, 'answers.json'), JSON.stringify(answers));
