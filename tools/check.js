#!/usr/bin/env node
/*
 * node tools/check.js         -> print the puzzle and solution for config.js
 * node tools/check.js 315     -> same, for another code (config seed)
 * node tools/check.js --all   -> generate and verify every code 000..999
 */
"use strict";
const path = require("path");
const Puzzle = require(path.join(__dirname, "..", "puzzle.js"));
const CONFIG = require(path.join(__dirname, "..", "config.js"));

function verify(code, seed) {
  const pz = Puzzle.generate(code, seed);
  const q = pz.questions;
  const problems = [];
  if (q.length !== Puzzle.COUNT) problems.push("not " + Puzzle.COUNT + " questions");
  if (q[0].sign !== 1) problems.push("first sign is not +");
  let run = 0;
  for (const it of q) {
    if (it.a < 2 || it.a > 9 || it.b < 2 || it.b > 9) problems.push("factor not single digit");
    if (it.a * it.b !== it.p) problems.push("wrong product");
    run += it.sign * it.p;
    if (run < 0) problems.push("running total below 0");
  }
  if (run !== Number(code)) problems.push("sum " + run + " is not " + code);
  pz.steps.forEach((s) => { if (s.x + s.sign * s.y !== s.r) problems.push("wrong step"); });
  return { pz, problems, max: Math.max(...pz.steps.map((s) => Math.max(s.x, s.r))) };
}

const arg = process.argv[2];

if (arg === "--all") {
  const t0 = Date.now();
  const none = [];
  let bad = 0, repeats = 0, over = 0, slowest = 0, slowCode = "";
  const minus = {};
  for (let c = 0; c <= 999; c++) {
    const code = String(c).padStart(3, "0");
    const t = Date.now();
    let result = null;
    try { result = verify(code, CONFIG.seed); } catch (e) {
      if (!/^No puzzle found/.test(e.message)) throw e;
    }
    const dt = Date.now() - t;
    if (dt > slowest) { slowest = dt; slowCode = code; }
    if (!result) { none.push(code); continue; }
    const { pz, problems, max } = result;
    if (problems.length) { bad++; console.log(code, problems.join(", ")); }
    if (pz.repeats) repeats++;
    if (max > 999) over++;
    minus[pz.minusCount] = (minus[pz.minusCount] || 0) + 1;
  }
  console.log("Codes checked: 1000, failed: " + bad);
  console.log("Codes with no puzzle: " + none.length + (none.length ? " (lowest " + none[0] + ")" : ""));
  console.log("Codes that need a repeated question: " + repeats);
  console.log("Codes with a running total above 999: " + over);
  console.log("Number of subtractions -> codes:", minus);
  console.log("Slowest code: " + slowCode + " (" + slowest + " ms), total " + (Date.now() - t0) + " ms");
  process.exit(bad ? 1 : 0);
}

const code = arg || CONFIG.code;
const { pz, problems } = verify(code, CONFIG.seed);
console.log("Padlock code: " + pz.code + "   (seed " + CONFIG.seed + ")\n");
console.log(" #  Question   Answer   Running total");
let run = 0;
pz.questions.forEach((q, i) => {
  run += q.sign * q.p;
  const sign = i === 0 ? " " : q.sign > 0 ? "+" : "-";
  console.log(
    String(i + 1).padStart(2) + "  " + (q.a + " x " + q.b).padEnd(9) +
    "  " + sign + String(q.p).padStart(3) + "     " + String(run).padStart(4)
  );
});
console.log("\nFormula: " + pz.questions.map((q, i) => (i ? (q.sign > 0 ? " + " : " - ") : "") + q.p).join("") + " = " + run);
if (pz.repeats) console.log("Note: this code needs some repeated questions (high codes do).");
if (problems.length) { console.log("PROBLEMS: " + problems.join(", ")); process.exit(1); }
console.log("Check: OK");
