/*
 * Puzzle generator.
 *
 * Makes 5 single-digit multiplication questions (factors 2..9) and a +/- sign
 * for each answer, so that:
 *   + answer1 ± answer2 ± ... ± answer5 = padlock code
 * The running total never goes below 0 (and stays at 999 or less when possible).
 *
 * Five questions can make 405 at most (5 x 81), so higher codes have no puzzle.
 *
 * The result depends only on (code, seed), so every device gets the same puzzle.
 * Works in the browser (window.Puzzle) and in Node (require("./puzzle.js")).
 */
(function (root) {
  "use strict";

  const COUNT = 5;
  const MIN = 2;
  const MAX = 9;
  const CAP = 999;
  const MINUS_RANGE = [2, 2]; // preferred number of subtractions

  const PAIRS = [];
  for (let a = MIN; a <= MAX; a++) for (let b = a; b <= MAX; b++) PAIRS.push([a, b]);

  function hashSeed(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Draw COUNT pairs. alpha > 0 favours big products; maxUses limits repeats.
  function drawPairs(rng, alpha, maxUses) {
    const uses = new Array(PAIRS.length).fill(0);
    const out = [];
    for (let k = 0; k < COUNT; k++) {
      const w = PAIRS.map((p, i) => (uses[i] < maxUses ? Math.pow(p[0] * p[1], alpha) : 0));
      let r = rng() * w.reduce((s, x) => s + x, 0);
      let pick = -1;
      for (let i = 0; i < w.length; i++) {
        if (w[i] === 0) continue;
        pick = i;
        if (r < w[i]) break;
        r -= w[i];
      }
      uses[pick]++;
      out.push(PAIRS[pick]);
    }
    return out;
  }

  // All bit masks of "minus" items so that sum(plus) - sum(minus) = target.
  function findMasks(prods, target, buf) {
    const total = prods.reduce((s, x) => s + x, 0);
    const need = total - target;
    if (need < 0 || need % 2) return [];
    const half = need / 2;
    const found = half === 0 ? [0] : [];
    const n = 1 << prods.length;
    buf[0] = 0;
    for (let m = 1; m < n; m++) {
      const low = m & -m;
      buf[m] = buf[m ^ low] + prods[31 - Math.clz32(low)];
      if (buf[m] === half) found.push(m);
    }
    return found;
  }

  function popcount(m) {
    let c = 0;
    while (m) { m &= m - 1; c++; }
    return c;
  }

  function minusScore(k) {
    return k < MINUS_RANGE[0] ? MINUS_RANGE[0] - k : k > MINUS_RANGE[1] ? k - MINUS_RANGE[1] : 0;
  }

  // Put the items in an order where the running total stays in 0..CAP.
  // There is always a valid next item: a "+" item if one is left, otherwise
  // any "-" item (the total of the rest ends at target >= 0).
  function orderItems(items, rng) {
    const rest = items.slice();
    const seq = [];
    let run = 0;
    while (rest.length) {
      let ok = rest.filter((it) => { const n = run + it.sign * it.p; return n >= 0 && n <= CAP; });
      if (!ok.length) ok = rest.filter((it) => run + it.sign * it.p >= 0);
      const prev = seq[seq.length - 1];
      let pick = ok.filter((it) => !prev || it.key !== prev.key);
      if (!pick.length) pick = ok;
      const it = pick[Math.floor(rng() * pick.length)];
      rest.splice(rest.indexOf(it), 1);
      run += it.sign * it.p;
      seq.push(it);
    }
    return seq;
  }

  function generate(code, seed) {
    const target = Number(code);
    if (!Number.isInteger(target) || target < 0 || target > 999) {
      throw new Error("The code must be a number from 000 to 999, got: " + code);
    }
    seed = seed == null ? 1 : seed;
    const rng = mulberry32(hashSeed(seed + ":" + target));
    const buf = new Int32Array(1 << COUNT);

    // First try with all questions different; allow repeats only if the code needs it.
    for (const maxUses of [1, 2, 3, 5]) {
      let best = null;
      const maxAlpha = maxUses === 1 ? 5 : 10; // high codes need big products
      for (let t = 0; t < 3000; t++) {
        const alpha = ((t % 41) / 40) * maxAlpha;
        const pairs = drawPairs(rng, alpha, maxUses);
        const masks = findMasks(pairs.map((p) => p[0] * p[1]), target, buf);
        if (!masks.length) continue;
        let score = Infinity;
        let cands = [];
        for (const m of masks) {
          const s = minusScore(popcount(m));
          if (s < score) { score = s; cands = [m]; } else if (s === score) cands.push(m);
        }
        if (!best || score < best.score) {
          best = { score, pairs, mask: cands[Math.floor(rng() * cands.length)] };
        }
        if (score === 0) break;
      }
      if (best) return build(best, target, rng, maxUses);
    }
    throw new Error("No puzzle found for code " + code);
  }

  function build(best, target, rng, maxUses) {
    const items = best.pairs.map((p, i) => {
      const flip = rng() < 0.5;
      return {
        a: flip ? p[1] : p[0],
        b: flip ? p[0] : p[1],
        p: p[0] * p[1],
        sign: (best.mask >> i) & 1 ? -1 : 1,
        key: p[0] * 10 + p[1],
      };
    });
    const seq = orderItems(items, rng);

    const questions = seq.map(({ a, b, p, sign }) => ({ a, b, p, sign }));
    const steps = [];
    let run = questions[0].p;
    for (let i = 1; i < questions.length; i++) {
      const q = questions[i];
      const next = run + q.sign * q.p;
      steps.push({ x: run, sign: q.sign, y: q.p, r: next });
      run = next;
    }
    if (run !== target || questions[0].sign !== 1) throw new Error("Internal check failed");

    return {
      code: String(target).padStart(3, "0"),
      questions,
      steps,
      repeats: maxUses > 1,
      minusCount: questions.filter((q) => q.sign < 0).length,
    };
  }

  const api = { generate, COUNT };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Puzzle = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
