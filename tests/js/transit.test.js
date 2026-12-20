import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { transitEngine } from "../../web/transit-engine.js";
import { seriesCsv, foldedCsv, readSeries, standaloneTransit } from "../../web/transit-mode.js";

const e = transitEngine(),
  data = e.simulate(),
  first = e.prepare(data),
  scan = e.search(first);
const best = e.analyze(first, scan.best);
const close = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);

test("simulation regenerates the exact samples used by the native CLI fixture", () => {
  const file = readFileSync(new URL("../../examples/transit.csv", import.meta.url), "utf8");
  assert.deepEqual(readSeries(file, "fixture", 1, 8).rows, data.rows);
  assert.equal(data.rows.length, 3586);
  assert.equal(data.rows.at(-1)[0] - data.rows[0][0], 42);
  assert.deepEqual(readSeries(seriesCsv(data), "export", 1, 8).rows, data.rows);
});

test("the search ranks trial boxes and reserves a chronological holdout", () => {
  assert.equal(scan.grid.length, 3137);
  assert.equal(scan.grid[0].period, 1);
  assert.equal(scan.grid.at(-1).period, 8);
  close(best.fit.period, 3.2);
  close(best.duration, 0.16);
  close(best.epoch, 0.8);
  close(best.fit.power, 0.4096135155);
  close(best.train.depth, 0.0131451503);
  close(best.test.depth, 0.0128855176);
  close(best.test.se, 0.0005205755);
  assert.equal(best.train.inside, 129);
  assert.equal(best.test.inside, 43);
  assert.equal(best.boundary, 31.5);
  assert.equal(best.events.filter((v) => !v.test).length, 9);
  assert.ok(e.periodFit(first)(1.6).power < best.fit.power);
});

test("changing only validation flux cannot change the fitted period or depth", () => {
  const alt = { ...data, rows: data.rows.map(([t, y]) => [t, t > best.boundary ? 7 : y]) };
  const d = e.prepare(alt),
    f = e.search(d).best,
    m = e.analyze(d, f);
  assert.deepEqual(f, best.fit);
  assert.deepEqual(m.train, best.train);
  close(m.test.depth, 0);
  close(m.test.se, 0);
});

test("masking the first signal reveals a second, while keeping timestamps and split", () => {
  const masked = e.prepare(data, [best.fit]);
  const fit = e.search(masked).best;
  const m = e.analyze(masked, fit);
  close(fit.period, 5.5912636505);
  close(m.fit.power, 0.081598256);
  close(m.test.depth, 0.0039944891);
  assert.equal(m.events.length, 8);
  assert.equal(m.boundary, best.boundary);
  assert.equal(m.points.filter((p) => p.masked === 0).length, 172);
  assert.equal(m.points.length, data.rows.length);
  assert.equal(foldedCsv({ selected: m }).trim().split("\n").length, data.rows.length + 1);
  assert.ok(m.points.every((p, i) => best.points[i].inside === (p.masked === 0)));
});

test("a noise-only campaign produces a peak whose holdout reverses direction", () => {
  const d = e.prepare(e.simulate("null"));
  const m = e.analyze(d, e.search(d).best);
  assert.ok(m.train.depth > 0);
  assert.ok(m.test.depth < 0);
});

test("wrapped phases, exact half-open endpoints, and fixed-window uncertainty", () => {
  const rows = Array.from({ length: 3201 }, (_, i) => [
    i / 40 + 150,
    i % 160 < 4 || i % 160 >= 156 ? (i <= 2400 ? 8 : 9) : 10,
  ]);
  const d = e.prepare({ rows, min: 4, max: 6 }),
    fit = e.search(d).best;
  const m = e.analyze(d, fit);
  close(m.epoch, 150);
  close(m.duration, 0.2);
  close(m.fit.power, 1);
  close(m.train.depth, 2);
  close(m.test.depth, 1);
  close(m.test.se, 0);
  assert.equal(e.contains(0.1, fit), false);
  assert.equal(e.contains(3.9, fit), true);
  assert.equal(e.contains(4, fit), true);
});

test("strict importer guards chronology, range and missing samples", () => {
  for (const csv of [
    "time,flux\n1,\n",
    "time,value\n1,2,3\n",
    "a,b\n1,2\n",
    "time,value\n0,1\n1,3",
  ])
    assert.throws(() => readSeries(csv, "bad", 1, 8));
  const input = data.rows.slice();
  input[2] = input[1];
  assert.throws(() => e.prepare({ ...data, rows: input }), /increasing/);
  for (const [min, max] of [
    [1, 1],
    [2, 1],
    [0, 8],
    [0.001, 8],
    [1, 16],
    [NaN, 7],
    [1, Infinity],
  ])
    assert.throws(() => e.prepare({ ...data, min, max }));
  assert.throws(() => e.prepare({ ...data, rows: data.rows.map(([t]) => [t, 1]) }), /constant/);
  assert.throws(() => e.analyze(first, { width: 0 }));
});

test("portable experiment isolates text from executable code", () => {
  const text = "</script><script>alert('segment')</script>";
  const html = standaloneTransit({ campaign: { name: text } }, "", false);
  assert.ok(!html.includes(text));
  assert.ok(html.includes("\\u003c/script>"));
  assert.ok(html.includes("function transitPlots"));
  assert.ok(!html.includes("script src="));
});

test("shuffled baselines rerun the full search deterministically without changing the original", () => {
  const original = first.y.slice();
  const a = e.shuffledSearches(first),
    b = e.shuffledSearches(first);
  const peak = a();
  close(peak, b());
  assert.ok(peak > 0 && peak < best.fit.power);
  assert.notEqual(a(), peak);
  assert.deepEqual(first.y, original);
  close(e.search(first, true), best.fit.power);
});
