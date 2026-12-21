import assert from "node:assert/strict";
import { test } from "node:test";
import { spectrumEngine } from "../../deepfield/spectrum.js";
import { campaignModel } from "../../deepfield/campaign.js";
import { transitEngine } from "../../web/transit-engine.js";

const engine = spectrumEngine();
const model = campaignModel(transitEngine());
const seed = model.seedFor("Lyra 47");
const campaign = model.simulate(seed);
const first = model.search(campaign);
const second = model.search(campaign, first);
const b = engine.source(seed, 0, first.train.depth);
const c = engine.source(seed, 1, second.train.depth);
const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b);

test("Spectra use the measured transit baseline and stable, independent per-planet noise", () => {
  assert.deepEqual(engine.keys, ["H2O", "CO2", "CH4", "O2", "NH3", "CO"]);
  assert.equal(engine.wave.length, 221);
  assert.equal(engine.wave.at(0), 0.6);
  assert.equal(engine.wave.at(-1), 5);
  close(b.baseline, first.train.depth * 1e6);
  assert.deepEqual(
    engine.observe(b, "O2", 900),
    engine.observe(engine.source(seed, 0, first.train.depth), "O2", 900),
  );
  assert.notDeepEqual(b.calibration, c.calibration);
  assert.notDeepEqual(b.amplitudes, engine.source(seed + 1, 0, first.train.depth).amplitudes);
});

test("Retargeting redistributes a fixed budget and added frames reduce noise to a finite floor", () => {
  const initial = engine.observe(b, "CO2", 60),
    stack = engine.observe(b, "CO2", 3600);
  const water = engine.observe(b, "H2O", 60);
  assert.deepEqual(initial.share, stack.share);
  assert.ok(initial.sigma[185] < water.sigma[185]);
  assert.ok(initial.sigma[40] > water.sigma[40]);
  close(stack.share.reduce((a, b) => a + b) / engine.wave.length, 1);
  stack.sigma.forEach((s, i) => {
    assert.ok(s < initial.sigma[i] && s > 9);
    close((initial.sigma[i] ** 2 - 81) / (s ** 2 - 81), 60);
    const fixed = b.truth[i] + b.calibration[i];
    close(
      (initial.depth[i] - fixed) * Math.sqrt(initial.share[i]),
      (water.depth[i] - fixed) * Math.sqrt(water.share[i]),
    );
    close(
      (stack.depth[i] - fixed) * Math.sqrt(stack.share[i]) * 60,
      b.readNoise[i] * b.sums[60][i],
    );
  });
});

test("Joint least squares recovers overlapping synthetic bands without access to their amplitudes", () => {
  const sigma = engine.wave.map((x) => x * 2);
  const truth = [56, 61, 92, 8, 66, 47];
  const depth = engine.wave.map(
    (x, i) => 7393 - 6 * (x - 2.8) + truth.reduce((v, a, j) => v + a * engine.templates[j][i], 0),
  );
  const result = engine.analyze({ depth, sigma }, "H2O");
  [7393, -6, ...truth].forEach((v, i) => close(result.full.beta[i], v));
  close(result.full.chi2, 0);
  assert.equal(result.full.dof, 213);
  assert.equal(result.without.dof, 214);
});

test("The change in weighted error equals the squared one-coefficient statistic under known noise", () => {
  for (const gas of engine.keys) {
    const r = engine.run(c, gas, 240);
    close(r.deltaChi2, (r.selected.amplitude / r.selected.se) ** 2);
    assert.ok(r.full.se.every((s) => s > 0));
    for (const g of r.stats) {
      assert.ok(g.confidence >= 0 && g.confidence <= 1);
      assert.equal(g.detected, Math.min(...g.z) >= Math.sqrt(2 * Math.log(120)));
    }
  }
});

test("A single-half artifact and a negative template cannot pass the two positive split checks", () => {
  const sigma = engine.wave.map(() => 2);
  for (const factor of [(i) => i % 2, () => -1]) {
    const depth = engine.templates[0].map((v, i) => 10421 + factor(i) * 180 * v);
    const r = engine.analyze({ depth, sigma }, "H2O");
    assert.ok(r.deltaChi2 > 500);
    assert.equal(r.selected.confidence, 0);
    assert.deepEqual(r.gases, []);
  }
});

test("Lyra 47 b and c produce different CO2 verdicts and compact mission records", () => {
  const short = engine.run(b, "CO2", 60);
  assert.deepEqual(short.gases, []);
  const ten = engine.run(b, "CO2", 600);
  assert.ok(ten.selected.detected);
  assert.deepEqual(ten.record, {
    target: "CO2",
    exposure: 600,
    gases: ["H2O", "CO2", "CH4"],
    confidence: ten.selected.confidence,
  });
  const other = engine.run(c, "CO2", 3600);
  assert.equal(other.selected.detected, false);
  assert.equal(other.record.confidence, 0);
  const csv = engine.csv(ten).trim().split("\r\n");
  assert.equal(csv.length, 222);
  assert.ok(csv[0].includes("without_CO2_ppm"));
  assert.deepEqual(csv[186].split(",").map(Number), [
    4.3,
    ten.depth[185],
    ten.sigma[185],
    ten.full.curve[185],
    ten.without.curve[185],
    ten.template[185],
    ten.share[185],
  ]);
});

test("Invalid inputs never produce mission evidence", () => {
  for (const seconds of [0, -60, 1, 65, 3601, Infinity, NaN])
    assert.throws(() => engine.run(b, "H2O", seconds));
  assert.throws(() => engine.source(-1, 1, 0.02));
  assert.throws(() => engine.source(0, 0, 0));
  assert.throws(() => engine.run(c, "XYZ", 60));
  assert.throws(() => engine.analyze({ depth: c.truth, sigma: c.truth.map(() => 0) }, "CH4"));
  assert.throws(() => engine.analyze({ depth: [NaN], sigma: [1] }, "CO"));
});
