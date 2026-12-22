import assert from "node:assert/strict";
import { test } from "node:test";
import { moonEngine } from "../../deepfield/moon.js";
import { moonRenderer } from "../../deepfield/moon-renderer.js";
import { campaignModel } from "../../deepfield/campaign.js";
import { transitEngine } from "../../web/transit-engine.js";

const engine = moonEngine();
const campaign = campaignModel(transitEngine());
const seed = campaign.seedFor("Lyra 47");
const rows = campaign.simulate(seed);
const b = campaign.search(rows),
  c = campaign.search(rows, b);
const data = engine.observe(seed, 0, b.train.depth);
const scan = engine.scan(data);
const best = engine.evaluate(data, scan.hours, scan.phase);
const near = (x, y, tolerance = 1e-8) => assert.ok(Math.abs(x - y) < tolerance, x + " vs " + y);

test("Moonfall reproduces the starter flight and keeps planet b and c separate", () => {
  assert.deepEqual(data, engine.observe(seed, 0, b.train.depth));
  assert.equal(data.search.length, 54);
  assert.equal(data.holdout.length, 18);
  assert.ok(data.search.at(-1).t < data.holdout[0].t);
  assert.equal(data.depths.length, 10);
  assert.equal(scan.grid.length, 1001);
  assert.deepEqual(engine.solve(seed, 0, b.train.depth), {
    name: "Vesper",
    period: 0.57875,
    phase: 58 / 360,
    radius: 0.251409,
    confidence: 0.989159,
    window: 11.652167,
  });
  assert.deepEqual(engine.solve(seed, 1, c.train.depth, 1), {
    name: "Lumen",
    period: 7.57 / 24,
    phase: 1 / 6,
    radius: 0.320816,
    confidence: 0.959544,
    window: 13.878333,
  });
});

test("An exact off-center sinusoid recovers period and phase even across the cycle boundary", () => {
  for (const degree of [0, 41, 89, 120, 215, 359]) {
    const truth = { hours: 9.17, phase: degree / 360, amplitude: 1.17, offset: 0.32 };
    const fake = (rows) => rows.map(({ t }) => ({ t, value: engine.delay(truth, t) }));
    const d = {
      ...data,
      search: fake(data.search),
      holdout: fake(data.holdout),
      depths: Array(10).fill(0.09 * data.planetDepth),
    };
    const s = engine.scan(d);
    near(s.hours, truth.hours);
    near(s.phase, truth.phase);
    const f = engine.evaluate(d, s.hours, s.phase);
    near(f.amplitude, truth.amplitude);
    near(f.offset, truth.offset);
    near(f.confidence, 1);
    near(f.radius, 0.3);
    near(f.radiusSE, 0);
    near(f.windows[0].time, (1 - degree / 360) * s.hours);
  }
});

test("Withheld echoes never select the period and can veto a spurious fit", () => {
  const altered = { ...data, holdout: data.holdout.map(({ t, value }) => ({ t, value: -value })) };
  const s = engine.scan(altered);
  assert.deepEqual(s, scan);
  const f = engine.evaluate(altered, s.hours, s.phase);
  near(f.offset, best.offset);
  near(f.amplitude, best.amplitude);
  assert.ok(f.train > 0.95 && f.test < 0);
  assert.equal(f.confidence, 0);
  assert.equal(f.locked, false);
  assert.equal(engine.record(altered, f), null);
});

test("Wrong phase, a flat series and unresolved samples cannot yield a launch", () => {
  const reversed = engine.evaluate(data, best.hours, engine.wrap(best.phase + 0.5));
  assert.equal(reversed.amplitude, 0);
  assert.equal(engine.record(data, reversed), null);
  const constant = { ...data, search: data.search.map(({ t }) => ({ t, value: 2 })) };
  assert.equal(engine.evaluate(constant, 10, 0).locked, false);
  assert.equal(engine.record(data, best, 3), null);
  assert.equal(engine.record(data, best, -1), null);
  assert.throws(() => engine.observe(-1, 0, 0.01));
  assert.throws(() => engine.observe(0, 1, 0));
  assert.throws(() => engine.evaluate(data, 1, 0));
  assert.throws(() => engine.evaluate(data, 10, 1));
  assert.throws(() => engine.scan({ ...data, search: [] }));
  assert.throws(() => engine.scan({ ...data, depths: [1, NaN] }));
});

test("Approach times coincide with minimum delay and projected uncertainty scales with noise", () => {
  const twice = engine.evaluate({ ...data, sigma: 2 * data.sigma }, best.hours, best.phase);
  let last = 0;
  for (const [index, w] of best.windows.entries()) {
    near(engine.delay(best, w.time), best.offset - best.amplitude);
    if (index) near(w.time - best.windows[index - 1].time, best.hours);
    assert.ok(w.se > last);
    near(twice.windows[index].se, 2 * w.se);
    const record = engine.record(data, best, index);
    near(record.window, w.time, 1e-6);
    near(record.period * 24, best.hours);
    last = w.se;
  }
});

test("Timing uncertainty agrees with independent finite differences of the nonlinear predictions", () => {
  // For a small perturbation to each reading, estimate its contribution to the
  // change of fitted launch time by locally optimizing period as well as phase.
  function optimized(rows) {
    let left = best.hours - 0.2,
      right = best.hours + 0.2;
    for (let i = 0; i < 38; i++) {
      const d = (right - left) / 3;
      if (engine.trial(rows, left + d).power > engine.trial(rows, right - d).power) right -= d;
      else left += d;
    }
    const { hours, phase } = engine.trial(rows, (left + right) / 2);
    return (1 - phase) * hours;
  }
  const perfect = data.search.map(({ t }) => ({ t, value: engine.delay(best, t) }));
  const predicted = engine.evaluate({ ...data, search: perfect }, best.hours, best.phase);
  let squared = 0;
  const step = 0.001;
  for (const r of perfect) {
    const v = r.value;
    r.value = v + step;
    const up = optimized(perfect);
    r.value = v - step;
    const down = optimized(perfect);
    r.value = v;
    squared += ((up - down) / (2 * step)) ** 2;
  }
  near(Math.sqrt(squared) * data.sigma, predicted.windows[0].se, 0.0008);
});

test("Echo CSV exports absolute timestamps relative to the epoch, both sets and signed residuals", () => {
  const rows = engine.csv(data, best).trim().split("\r\n");
  assert.equal(rows.length, 73);
  assert.equal(rows[54].split(",")[0], "search");
  assert.equal(rows[55].split(",")[0], "holdout");
  const [, t, value, pred, residual, sigma] = rows[55].split(",");
  near(Number(t), data.holdout[0].t);
  near(Number(pred), engine.delay(best, Number(t)));
  near(Number(value) - Number(pred), Number(residual));
  near(Number(sigma), 0.135);
});

test("Picking any point in the projected ellipse inverts the orbit on large and small canvases", () => {
  const plot = moonRenderer(engine, campaign.randomSequence);
  for (const [width, height] of [
    [320, 206],
    [864, 420],
  ]) {
    const g = plot.geometry(width, height);
    for (let angle = 0; angle < 360; angle++) {
      const p = g.phase(...g.pos((angle * Math.PI) / 180));
      const diff = p.phase - angle / 360;
      near(diff, Math.round(diff));
      near(p.distance, 1);
    }
  }
});

test("The first six expeditions and edge seeds yield recoverable blind solutions on both worlds", () => {
  const seeds = ["Lyra 47", "Vela 76", "Nix 12", "Corvus 9", "Mira 301", "Atria 88"].map(
    campaign.seedFor,
  );
  for (const seed of [...seeds, 0, 0xffffffff])
    for (const index of [0, 1]) {
      const result = engine.solve(seed, index, 0.012, 2);
      assert.ok(result.confidence > 0.8 && result.confidence <= 1);
      assert.ok(result.period >= 0.25 && result.period <= 16 / 24);
      assert.ok(result.window > 0 && result.window <= 48);
    }
});
