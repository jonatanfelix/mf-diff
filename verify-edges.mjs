// Named edge tests: the cases the identity harness alone does not name.
import { diffPatch } from './reference/makefun-diff/index.js';
import { run } from './solve.js';

const cases = {
  'tie-deletion-wins': { old: 'a\n', new: 'b\n' },
  'tie-single-char': { old: 'x', new: 'y' },
  'same-text': { old: 'same\nlines\n', new: 'same\nlines\n' },
  'empty-old': { old: '', new: 'a\nb\n' },
  'empty-new': { old: 'a\nb\n', new: '' },
  'no-trailing-newline': { old: 'a\nb', new: 'a\nc' },
  'crlf-line': { old: 'a\r\nb\n', new: 'a\r\nc\n' },
  'long-single-line': { old: 'x'.repeat(100000), new: 'x'.repeat(99999) + 'y' },
  'repeated-lines': { old: 'a\na\na\na\n', new: 'a\na\n' },
  'context-window': { old: Array.from({ length: 20 }, (_, i) => `l${i}`).join('\n') + '\n', new: Array.from({ length: 20 }, (_, i) => (i === 10 ? 'CHANGED' : `l${i}`)).join('\n') + '\n' },
};

let pass = 0;
for (const [name, input] of Object.entries(cases)) {
  const mine = String(run(input));
  const ref = String(diffPatch(input));
  const ok = mine === ref;
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${input.old.length}→${input.new.length} bytes, answer ${mine.length} bytes)`);
}
console.log(`\n${pass}/${Object.keys(cases).length} edge cases identical`);
console.log('\nexample answer:', String(run({ old: 'keep\ndrop me\nkeep too\n', new: 'keep\nadded\nkeep too\n' })));
process.exit(pass === Object.keys(cases).length ? 0 : 1);
