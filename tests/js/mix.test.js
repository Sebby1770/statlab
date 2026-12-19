import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mixEngine } from "../../web/mix-engine.js";
import { readExperiment, countsCsv } from "../../web/mix-data.js";
import { standaloneMix } from "../../web/mix-mode.js";

const { study, normalize, adjust, reallocate } = mixEngine();
const example = (name) =>
  readExperiment(readFileSync(new URL("../../web/" + name + ".csv", import.meta.url), "utf8")).data;
const demo = example("checkout");
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, a + " vs " + b);

test("checkout reverses direction exactly once on the way to a pooled audience", () => {
  const model = adjust(demo);
  assert.ok(model.reversal);
  assert.equal(model.unanimous, 1);
  close(model.observedGap, -0.096);
  close(model.adjustedA, 0.1575);
  close(model.adjustedB, 0.184);
  close(model.adjustedGap, 0.0265);
  close(model.audienceEffect, -0.1225);
  close(model.crossing, 0.096 / 0.1225);
  const tied = adjust(demo, model.target, model.crossing);
  close(tied.currentGap, 0);
  close(tied.currentA, tied.currentB);
  close(adjust(demo, model.target, 0).currentGap, model.observedGap);
});

test("both contributions reconcile for every preset and a custom target", () => {
  for (const target of [...Object.values(demo.weights), [0, 1e308, 1e308]]) {
    const m = adjust(demo, target);
    close(
      m.groups.reduce((s, g) => s + g.contribution, 0),
      m.adjustedGap,
    );
    close(
      m.groups.reduce((s, g) => s + g.audienceEffect, 0),
      m.audienceEffect,
    );
    close(m.adjustedGap + m.audienceEffect, m.observedGap);
  }
  close(adjust(demo, demo.weights.a).adjustedA, demo.observedA);
  close(adjust(demo, demo.weights.b).adjustedB, demo.observedB);
});

test("a crossing with mixed winners is not a strict reversal", () => {
  const device = adjust(example("device"));
  assert.equal(device.reversal, false);
  assert.equal(device.unanimous, 0);
  close(device.adjustedGap, 0.0011764705882353);
  assert.ok(device.crossing > 0 && device.crossing < 1);
  const tied = study([
    { segment: "Same", aTotal: 2, aConversions: 1, bTotal: 4, bConversions: 2 },
    demo.groups[1],
  ]);
  assert.equal(tied.unanimous, 0);
  assert.equal(adjust(tied, [1, 0]).crossing, null);
});

test("exact integer comparisons survive identical rounded rates and swapped arms", () => {
  const n = Number.MAX_SAFE_INTEGER;
  const large = {
    segment: "Huge",
    aTotal: n,
    aConversions: n - 1,
    bTotal: n - 1,
    bConversions: n - 2,
  };
  assert.equal(study([large]).unanimous, -1);
  assert.throws(() => study([large, demo.groups[0]]));
  const swapped = study(
    demo.groups.map((g) => ({
      segment: g.segment,
      aTotal: g.bTotal,
      aConversions: g.bConversions,
      bTotal: g.aTotal,
      bConversions: g.aConversions,
    })),
  );
  assert.ok(swapped.reversal);
  assert.equal(swapped.unanimous, -1);
  close(adjust(swapped).adjustedGap, -0.0265);
});

test("sliders respect relative shares and can recover from a 100% allocation", () => {
  const moved = reallocate([0.2, 0.6, 0.2], 0, 0.4);
  close(moved[1], 0.45);
  close(moved[2], 0.15);
  assert.deepEqual(reallocate([1, 0, 0], 0, 0.5), [0.5, 0.25, 0.25]);
  assert.deepEqual(reallocate([1], 0, 0.2), [1]);
  assert.throws(() => reallocate([1], 1, 0.2));
  for (const invalid of [[], [0, 0], [-1, 2], [NaN], [Infinity]])
    assert.throws(() => normalize(invalid));
  assert.throws(() => adjust(demo, [1, 2]));
  assert.throws(() => adjust(demo, [1, 2, 3], 1.1));
});

test("visitor inputs preserve text IDs, aggregate outcomes and round-trip through counts", () => {
  const { data } = readExperiment(
    'segment,variant,converted\n001,A,0\n001,A,1\n001,B,1\n1,A,1\n1,b,0\n"City, East",A,1\n"City, East",B,1',
  );
  assert.deepEqual(
    data.groups.map((g) => g.segment),
    ["001", "1", "City, East"],
  );
  close(data.groups[0].rateA, 0.5);
  const csv = countsCsv(adjust(data, [1, 2, 3]));
  const roundTrip = readExperiment(csv);
  assert.deepEqual(roundTrip.data.groups, data.groups);
  close(roundTrip.weights[0], 1 / 6);
});

test("reject incomplete arms, impossible counts, missing outcomes and duplicates", () => {
  for (const line of ["X,0,0,1,0", "X,3,4,1,0", "X,3,,1,0", "X,1,1,2.5,0", "Y,1,0,2,0\nY,1,1,3,0"])
    assert.throws(
      () => readExperiment("segment,a_total,a_conversions,b_total,b_conversions\n" + line),
      line,
    );
  for (const line of ["X,A,0", "X,A,1\nX,B,", "X,A,1\nX,C,1", "X,A,1\nX,B,2"])
    assert.throws(() => readExperiment("segment,variant,converted\n" + line));
});

test("replay embeds data safely and CSV guards formula-like segment labels", () => {
  const label = "=x</script><script>alert(1)</script>";
  const groups = [{ ...demo.groups[0], segment: label }];
  const html = standaloneMix({ rows: groups }, "");
  assert.equal(html.includes(label), false);
  assert.ok(html.includes("\\u003c/script>"));
  assert.ok(html.includes("function mountMix"));
  assert.equal(
    readExperiment(countsCsv(adjust(study(groups)), false)).data.groups[0].segment,
    label,
  );
  assert.ok(countsCsv(adjust(study(groups))).includes("\"'=x"));
});

test("reject unexpected trailing fields instead of shifting counts", () => {
  assert.throws(() =>
    readExperiment("segment,a_total,a_conversions,b_total,b_conversions\nNew, York,22,10,20,4"),
  );
});
