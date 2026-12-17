import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linreg } from "../../web/stats.js";
import { readData, selectRows } from "../../web/dataset.js";
import { influence, challenge, sensitivityScan, theilSen } from "../../web/influence.js";
import { diagnosticsCsv } from "../../web/stress-view.js";

const example = readData(readFileSync(new URL("../../web/cohorts.csv", import.meta.url), "utf8"));
const { pairedX: x, pairedY: y } = selectRows(example, ...example.numericColumns);
const analysis = influence(x, y);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9);

test("the cohort demo has one decision change and reverses the slope", () => {
  near(analysis.ranked[0].cooks, 14.991304782375622);
  assert.equal(analysis.ranked[0].id, 25);
  assert.equal(analysis.ranked[0].reverses, true);
  near(analysis.robust.slope, -1.3680926916221035);
  const test = challenge(analysis, 11, 60);
  near(test.estimate, 64.00244048488389);
  near(test.robust, 57.51782531194296);
  near(test.outcomes[24].value, 56.53622638618862);
  assert.equal(test.flips, 1);
  assert.equal(test.extrapolations, 0);
  assert.equal(challenge(analysis, 12, 60).extrapolations, 1);
  const csv = diagnosticsCsv({ analysis, selected: analysis.ranked[0], test });
  assert.match(csv, /25,21,92,1,/);
  assert.equal(csv.trim().split("\r\n").length, 26);
});

test("every fast leave-one-out estimate matches a complete independent refit", () => {
  const sum = analysis.rows.reduce((total, r) => total + r.leverage, 0);
  near(sum, 2);
  for (const [i, row] of analysis.rows.entries()) {
    const keep = (_, index) => index !== i;
    const fit = linreg(x.filter(keep), y.filter(keep));
    near(row.slope, fit.slope);
    near(row.intercept, fit.intercept);
    near(row.predict(9.5), fit.slope * 9.5 + fit.intercept);
  }
});

test("sensitivity profile equals brute-force decisions for all 101 grid positions", () => {
  for (const target of [0, 57, 60, 64, 90, analysis.baseline.predict(analysis.min)]) {
    const scan = sensitivityScan(analysis, target);
    assert.equal(scan.points.length, 101);
    for (const point of scan.points)
      assert.equal(challenge(analysis, point.at, target).flips, point.flips);
  }
  const scan = sensitivityScan(analysis, 60);
  near(scan.peak.at, 5.803);
  assert.equal(scan.peak.flips, 14);
});

test("singular deletion, tied X and perfect fits stay explicit", () => {
  const a = influence([1, 1, 1, 4], [3, 3, 5, 9], [2, 4, 5, 8]);
  assert.equal(a.rows[3].valid, false);
  assert.equal(a.rows[3].id, 8);
  assert.equal(challenge(a, 2, 4).valid, 3);
  assert.equal(a.robust.slopeCount, 3);
  assert.equal(theilSen([1, 1], [3, 4]), null);
  assert.equal(influence([1, 2], [3, 4]), null);
  const exact = influence([1, 2, 3], [2, 4, 6]);
  assert.ok(Number.isNaN(exact.rows[0].cooks));
  assert.equal(challenge(exact, 1, 2).clears, true);
  assert.equal(challenge(exact, 1, 2).flips, 0);
});

test("stratified Theil–Sen reference is deterministic under reordering", () => {
  const xs = Array.from({ length: 500 }, (_, i) => i);
  const ys = xs.map((i) => i * 3 + (i % 11));
  const fit = theilSen(xs, ys);
  assert.equal(fit.sampleSize, 384);
  assert.equal(fit.slopeCount, (384 * 383) / 2);
  assert.deepEqual(fit, theilSen(xs.reverse(), ys.reverse()));
});
