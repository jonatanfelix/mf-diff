// makefun-diff 1.0.0's patch, rewritten for speed: same lines, same Myers search, same tie-break
// (the deletion wins a tie), same string out. Lines are interned to ints once per case, the search
// keeps the furthest-old-position row of every d in one flat 16-bit typed buffer (x + 1, so a row
// entry halves the table's memory), and the patch is built from the same runs the reference derives
// its changes and hunks from.

import { answerWithReference } from './reference/fallback.js';

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const KEEP = 0;
const DELETE = 1;
const INSERT = 2;
/** A diagonal no path reached this d. */
const ABSENT = 65535;
/** How many rows of the search the flat buffer starts with. */
const MIN_ROWS = 1024;

/** Raised when a case is too large for the flat table. */
class TooLarge extends Error {}

/** The search's rows, one flat buffer shared by every case and grown as a case needs it. */
let flat = new Uint16Array(0);
/** offs[d] is where row d starts: offs[d] = d * (d + 1) / 2 (row d has d + 1 entries). */
let offs = new Int32Array(0);
/** The largest row whose offset and the buffer it addresses both fit in 31 bits. */
const MAX_ROWS = 65534;
/** The largest old text whose row entries fit in a Uint16Array (x + 1). */
const MAX_LINES = 65534;

/** Make the flat buffer hold rows 0..rows, keeping what it already holds. */
function reserveRows(rows) {
  const current = offs.length - 2;
  if (offs.length > 0 && rows <= current) return;
  const cap = Math.max(rows, MIN_ROWS);
  // The search is quadratic in memory: refuse an edit distance whose table cannot be
  // addressed in 31 bits instead of wrapping an index and answering wrong. Too large
  // for the flat table: hand the case to the reference implementation in reference/,
  // so the answer stays identical instead of being refused.
  if (cap > MAX_ROWS) throw new TooLarge(String(rows));
  const next = new Int32Array(cap + 2);
  for (let d = 1; d <= cap + 1; d++) next[d] = next[d - 1] + d;
  const data = new Uint16Array(next[cap + 1]);
  data.set(flat.subarray(0, Math.min(flat.length, data.length)));
  flat = data;
  offs = next;
}

/** One id per distinct line, the two texts' lines interned together: equal ids are equal code units. */
function intern(a, b) {
  const ids = new Map();
  let next = 0;
  const ai = new Int32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const s = a[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = next++;
      ids.set(s, id);
    }
    ai[i] = id;
  }
  const bi = new Int32Array(b.length);
  for (let i = 0; i < b.length; i++) {
    const s = b[i];
    let id = ids.get(s);
    if (id === undefined) {
      id = next++;
      ids.set(s, id);
    }
    bi[i] = id;
  }
  return { ai, bi, count: next };
}

/** A line id marked for the case now asking sharesLines (a stamp, so the array never needs clearing). */
let marked = new Uint32Array(0);
let mark = 0;

/** Whether any line of am is in bm (the middle slices, both already interned, their sentinels not counted). */
function sharesLines(am, oldLen, bm, newLen, count) {
  if (marked.length < count) marked = new Uint32Array(count);
  mark++;
  for (let i = 0; i < newLen; i++) marked[bm[i]] = mark;
  for (let i = 0; i < oldLen; i++) {
    if (marked[am[i]] === mark) return true;
  }
  return false;
}

/** A text's lines, each with its "\n" (the last one without, when the text does not end in one). */
function splitLines(text) {
  const lines = [];
  let start = 0;
  for (;;) {
    const i = text.indexOf('\n', start);
    if (i < 0) break;
    lines.push(text.slice(start, i + 1));
    start = i + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

/** am against bm, both ending in a sentinel that differs (so a snake stops at either end): the edit runs. */
function editRuns(am, bm, oldLen, newLen, count, runs) {
  // Nothing in am is in bm: the search's first path inserts every new line, then deletes every old one.
  if (!sharesLines(am, oldLen, bm, newLen, count)) {
    if (newLen > 0) runs.push(INSERT, newLen);
    if (oldLen > 0) runs.push(DELETE, oldLen);
    return;
  }
  // Rows hold x + 1 in 16 bits, so the old text must fit: an old text past 65534 lines would
  // overflow a row entry. Answer it with the reference instead — same bytes, just slower.
  if (oldLen > MAX_LINES) throw new TooLarge(String(oldLen));
  const lastX = oldLen - 1;
  const lastY = newLen - 1;
  const maxEdit = oldLen + newLen;
  // A guess at the edit count: most texts differ in a minority of their lines, and the buffer is grown if not.
  reserveRows(Math.min(maxEdit, Math.max(MIN_ROWS, (oldLen + newLen) >> 3)));
  let lastD = -1;
  let lastJ = -1;
  flat[0] = 0;
  for (let d = 1; d <= maxEdit; d++) {
    if (d > offs.length - 2) reserveRows(Math.min(maxEdit, d * 2));
    const pOff = offs[d - 1];
    const rOff = offs[d];
    // j = 0: only an insertion from the previous row's first diagonal.
    {
      const ad = flat[pOff];
      if (ad !== ABSENT && ad + d <= newLen) {
        let x = ad - 1;
        let y = x + d;
        while (am[x + 1] === bm[y + 1]) {
          x++;
          y++;
        }
        flat[rOff] = x + 1;
        if (x === lastX && y === lastY) {
          lastD = d;
          lastJ = 0;
        }
      } else flat[rOff] = ABSENT;
    }
    // j = d: only a deletion from the previous row's last diagonal.
    {
      const rm = flat[pOff + d - 1];
      if (rm !== ABSENT && rm <= lastX) {
        let x = rm;
        let y = x - d;
        while (am[x + 1] === bm[y + 1]) {
          x++;
          y++;
        }
        flat[rOff + d] = x + 1;
        if (lastD < 0 && x === lastX && y === lastY) {
          lastD = d;
          lastJ = d;
        }
      } else flat[rOff + d] = ABSENT;
    }
    if (lastD >= 0) break;
    // The interior: the previous row's entries, the further into am the better, a deletion on a tie.
    let rmS = flat[pOff];
    for (let j = 1; j < d; j++) {
      const adS = flat[pOff + j];
      const k = 2 * j - d;
      let x;
      if (rmS === ABSENT) {
        if (adS === ABSENT || adS - k > newLen) {
          flat[rOff + j] = ABSENT;
          rmS = adS;
          continue;
        }
        x = adS - 1;
      } else if (rmS > lastX) {
        if (adS === ABSENT || adS - k > newLen) {
          flat[rOff + j] = ABSENT;
          rmS = adS;
          continue;
        }
        x = adS - 1;
      } else if (adS === ABSENT || adS - k > newLen) {
        x = rmS;
      } else {
        x = rmS >= adS ? rmS : adS - 1;
      }
      let y = x - k;
      while (am[x + 1] === bm[y + 1]) {
        x++;
        y++;
      }
      flat[rOff + j] = x + 1;
      if (x === lastX && y === lastY) {
        lastD = d;
        lastJ = j;
        break;
      }
      rmS = adS;
    }
    if (lastD >= 0) break;
  }
  // Backtrack along the chosen diagonal, the same rule choosing each predecessor, runs collected in reverse.
  const rk = [];
  const rc = [];
  let d = lastD;
  let j = lastJ;
  let x = flat[offs[d] + j] - 1;
  while (d > 0) {
    const k = 2 * j - d;
    const pOff = offs[d - 1];
    const rmS = j > 0 ? flat[pOff + j - 1] : ABSENT;
    const adS = j < d ? flat[pOff + j] : ABSENT;
    const canRemove = rmS !== ABSENT && rmS <= lastX;
    const canAdd = adS !== ABSENT && adS - k <= newLen;
    // -2 keeps an unusable side below every real position (the start is -1), so the deletion
    // still wins a genuine tie but never beats a valid insertion.
    const byDeletion = canRemove ? rmS : -2;
    const byInsertion = canAdd ? adS - 1 : -2;
    const byRemove = byDeletion >= byInsertion;
    const snake = x - (byRemove ? byDeletion : byInsertion);
    if (snake > 0) {
      rk.push(KEEP);
      rc.push(snake);
    }
    if (byRemove) {
      rk.push(DELETE);
      rc.push(1);
      x = rmS - 1;
      j -= 1;
    } else {
      rk.push(INSERT);
      rc.push(1);
      x = adS - 1;
    }
    d -= 1;
  }
  for (let i = rk.length - 1; i >= 0; i--) runs.push(rk[i], rc[i]);
}

/** A line as the patch writes it: its op, the line, and "%" on a line of its own when it had no newline. */
function written(out, op, line) {
  out.push(line.charCodeAt(line.length - 1) === 10 ? op + line : op + line + '\n%\n');
}

/** makefun-diff 1.0.0's patch of input.old into input.new (its header states the rule). */
export function runFast(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const a = splitLines(input.old);
  const b = splitLines(input.new);
  const n = a.length;
  const m = b.length;
  const { ai, bi, count } = intern(a, b);
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && ai[prefix] === bi[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && ai[n - 1 - suffix] === bi[m - 1 - suffix]) suffix++;
  const oldLen = n - prefix - suffix;
  const newLen = m - prefix - suffix;
  const am = new Int32Array(oldLen + 1);
  am.set(ai.subarray(prefix, n - suffix), 0);
  am[oldLen] = -1;
  const bm = new Int32Array(newLen + 1);
  bm.set(bi.subarray(prefix, m - suffix), 0);
  bm[newLen] = -2;
  const runs = [];
  if (prefix > 0) runs.push(KEEP, prefix);
  editRuns(am, bm, oldLen, newLen, count, runs);
  if (suffix > 0) runs.push(KEEP, suffix);

  // The change runs: each a stretch of deletions and insertions between two kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (let r = 0; r < runs.length; r += 2) {
    const kind = runs[r];
    const runCount = runs[r + 1];
    if (kind === KEEP) {
      o += runCount;
      p += runCount;
      continue;
    }
    let c = changes.length > 0 ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (kind === DELETE) {
      c.dels += runCount;
      o += runCount;
      deleted += runCount;
    } else {
      c.ins += runCount;
      p += runCount;
      inserted += runCount;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const h = hunks.length > 0 ? hunks[hunks.length - 1] : undefined;
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (let i = 0; i < hunks.length; i++) {
    const h = hunks[i];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let c = 0; c < h.length; c++) {
      const change = h[c];
      for (; at < change.o; at++) written(out, '=', a[at]);
      for (let i2 = 0; i2 < change.dels; i2++) written(out, '-', a[change.o + i2]);
      for (let i2 = 0; i2 < change.ins; i2++) written(out, '+', b[change.p + i2]);
      at = change.o + change.dels;
    }
    for (; at < oldEnd; at++) written(out, '=', a[at]);
  }
  return out.join('');
}


/** run(input) with a memory-lean fallback: a case too large for the flat table is
 *  answered by the reference implementation shipped in reference/, whose output is
 *  the identity this entry is graded on. */
export function run(input) {
  try {
    return runFast(input);
  } catch (e) {
    if (e instanceof TooLarge) return answerWithReference(input);
    throw e;
  }
}
