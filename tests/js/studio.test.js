import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readData, selectRows, workingCsv } from "../../web/dataset.js";
import {
  linreg,
  mannwhitney,
  parseCsv,
  pearson,
  regressionModel,
  spearman,
  tCritical,
  ttestRel,
} from "../../web/stats.js";

const fixture = readFileSync(new URL("../../examples/measurements.csv", import.meta.url), "utf8");
const src = readData(fixture);

function near(actual, expected, tol = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tol, actual + " ≠ " + expected);
}

test("CSV preserves quotes, multiline records, and row positions", () => {
  assert.equal(src.rows.length, 6);
  assert.deepEqual(src.numericColumns, ["x", "y"]);
  assert.equal(src.rows[0].label, "set, one");
  assert.equal(src.rows[2].label, 'set "two"');
  assert.equal(src.rows[3].label, "third\nset");
  const d = selectRows(src, "x", "y");
  assert.deepEqual(d.pairedX, [1, 2, 3, 4]);
  assert.deepEqual(d.pairedY, [3, 3, 5, 9]);
  assert.deepEqual(d.ids, [1, 3, 4, 6]);
  assert.equal(d.x.length, 5);
  assert.equal(d.y.length, 5);
  assert.equal(d.records[1].status, "Missing X");
  assert.equal(d.records[4].status, "Missing Y");
  assert.equal(workingCsv(d, "y"), "row,x,y\r\n1,1,3\r\n3,2,3\r\n4,3,5\r\n6,4,9\r\n");
  assert.ok(workingCsv(d, "").includes("5,100\r\n"));
});

test("CSV picks one delimiter and disambiguates blank and reserved headers", () => {
  const d = parseCsv("\uFEFF__proto__;x;x;;label\r\n2;3;5;6;blue,red");
  assert.deepEqual(d.headers, ["__proto__", "x", "x (2)", "column_4", "label"]);
  assert.equal(d.rows[0].__proto__, 2);
  assert.equal(d.rows[0]["x (2)"], 5);
  assert.equal(d.rows[0].label, "blue,red");
  assert.deepEqual(parseCsv("\t3\n1\t4").columns.column_1, ["", 1]);
  assert.throws(() => readData('x,y\n"3,4'), /quoted/);
  assert.throws(() => readData("one\ntwo"), /numeric/);
});

test("pastes handle plain number lists and headerless data", () => {
  assert.deepEqual(readData(" 1, 2  -3.5 4e2", true).columns.Value, [1, 2, -3.5, 400]);
  assert.deepEqual(readData("1 2\n3 4", true).columns.Value, [1, 2, 3, 4]);
  assert.deepEqual(readData("1,2\n3,4", true).columns.column_2, [2, 4]);
});

test("drop then log filters whole records, preserving the original data", () => {
  const source = readData("a,b\n-1,2\n0,3\n1,4\n2,5\n3,6\n99,7");
  const work = selectRows(source, "a", "b", true, true);
  assert.deepEqual(work.pairedX, [0, Math.log10(2), Math.log10(3)]);
  assert.deepEqual(work.pairedY, [4, 5, 6]);
  assert.equal(work.records.at(-1).status, "Outlier");
  assert.equal(work.records[0].status, "X ≤ 0");
  assert.deepEqual(selectRows(source, "a", "b").x, [-1, 0, 1, 2, 3, 99]);
});

test("public bivariate functions omit incomplete pairs as a unit", () => {
  const { x, y } = src.columns;
  const a = [1, 2, 3, 4],
    b = [3, 3, 5, 9];
  for (const fn of [linreg, pearson, spearman, ttestRel]) assert.deepEqual(fn(x, y), fn(a, b));
  assert.ok(Number.isNaN(pearson([0, 1, NaN], [null, "", 5])));
});

test("OLS intervals agree with the hand-derived C fixture", () => {
  const m = regressionModel(src.columns.x, src.columns.y);
  near(m.residualStddev, Math.SQRT2);
  near(m.r2, 5 / 6);
  near(m.slope, 2);
  near(m.intercept, 0);
  const p = m.predict(2.5);
  near(p.estimate, 5);
  near(p.meanLow, 1.95756508);
  near(p.meanHigh, 8.04243492);
  near(p.predictionLow, -1.8030913);
  near(p.predictionHigh, 11.8030913);
  assert.equal(p.extrapolated, false);
  assert.equal(m.predict(5).extrapolated, true);
  assert.equal(m.predict(NaN), null);
  const lower = regressionModel(src.columns.x, src.columns.y, 0.9).predict(2.5);
  assert.ok(lower.predictionHigh < p.predictionHigh);
});

test("OLS handles degenerate, short, and exactly linear inputs explicitly", () => {
  assert.equal(regressionModel([1, 1], [3, 4]), null);
  assert.equal(regressionModel([1, 2], [3, 4], 1), null);
  const pair = regressionModel([1, 2], [3, 4]).predict(3);
  assert.equal(pair.estimate, 5);
  assert.ok(Number.isNaN(pair.predictionLow));
  const exact = regressionModel([1, 2, 3], [4, 4, 4]).predict(3);
  assert.equal(exact.meanLow, 4);
  assert.equal(exact.predictionHigh, 4);
});

test("small probability tails stay nonzero and critical values bracket heavy tails", () => {
  const { p } = mannwhitney(Array(100).fill(1), Array(100).fill(2));
  assert.ok(p > 0 && p < 1e-40);
  assert.ok(tCritical(0.99999, 1) > 60000);
  near(tCritical(0.9, 1e7), 1.644853627);
});
