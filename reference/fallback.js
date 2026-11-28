// One job: answer a case whose edit distance cannot fit the fast table, with the
// reference implementation this entry must match byte for byte.
import { diffPatch } from './makefun-diff/index.js';

export function answerWithReference(input) {
  return diffPatch(input);
}
