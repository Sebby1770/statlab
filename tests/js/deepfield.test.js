import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { buildDeepfield } from "../../deepfield/build.mjs";
import { campaignModel } from "../../deepfield/campaign.js";
import { transitEngine } from "../../web/transit-engine.js";

const engine = transitEngine();
const model = campaignModel(engine);
const seed = model.seedFor("Lyra 47");
const campaign = model.simulate(seed);
const b = model.search(campaign);
const c = model.search(campaign, b);
const close = (x, y, tolerance = 1e-9) => assert.ok(Math.abs(x - y) <= tolerance, x + " vs " + y);

test("the handoff seed is stable across names, case, Unicode and surrounding spaces", () => {
  assert.equal(seed, 1569020492);
  assert.equal(model.seedFor("   LYRA 47 "), seed);
  assert.equal(model.seedFor("e\u0301"), model.seedFor("É"));
  assert.deepEqual(model.simulate(seed), campaign);
  assert.notDeepEqual(model.simulate(model.seedFor("Vela 5")).orbits, campaign.orbits);
});

test("an opaque disk has continuous partial crossings and a flat center", () => {
  close(model.blocked(0, 0.12), 0.0144);
  close(model.blocked(0.88, 0.12), 0.0144);
  close(model.blocked(1.12, 0.12), 0);
  let prev = 0.0144;
  for (let j = 1; j <= 23; j++) {
    const z = 0.88 + j * 0.01;
    const fraction = model.blocked(z, 0.12);
    assert.ok(fraction >= 0 && fraction < prev);
    prev = fraction;
  }
});

test("Lyra fits are blind to generator truth and reserve twelve days", () => {
  assert.equal(campaign.rows.length, 4261);
  assert.equal(b.grid.length, 3137);
  assert.equal(b.repeats, 11);
  assert.equal(c.repeats, 6);
  assert.ok(b.supports && c.supports);
  close(b.fit.period, 3.4829931972789114);
  close(c.fit.period, 5.837133550488598);
  assert.equal(c.masked, 323);
  assert.equal(c.exclusion.width, b.fit.width + 4);
  assert.deepEqual(model.search({ ...campaign, orbits: null, seed: 0 }).fit, b.fit);
  const altered = { ...campaign, rows: campaign.rows.map(([t, y]) => [t, t <= 36 ? y : 1]) };
  const result = model.search(altered, b);
  assert.deepEqual(result.fit, c.fit);
  assert.deepEqual(result.train, c.train);
  close(result.test.depth, 0);
  assert.equal(result.supports, false);
});

test("guard bins suppress residual ingress near the first fitted period", () => {
  for (const value of [0, 1628508901, 1193419793, 4294967295]) {
    const sim = model.simulate(value);
    const first = model.search(sim),
      second = model.search(sim, first);
    close(first.fit.period / sim.orbits[0].period, 1, 0.01);
    close(second.fit.period / sim.orbits[1].period, 1, 0.01);
    assert.ok(
      second.points.every((p) => engine.contains(p.time, second.exclusion) === p.masked >= 0),
    );
    assert.equal(second.points.length, sim.rows.length);
  }
});

test("the discovery payload uses days, hours, fractional depths and a compact image", () => {
  const image = "data:image/jpeg;base64,AA==";
  const value = model.record("Lyra 47", 1, c, image);
  assert.deepEqual(value, {
    name: "Lyra 47 c",
    index: 1,
    period: c.fit.period,
    depth: c.train.depth,
    duration: 24 * c.duration,
    holdout: c.test.depth,
    repeats: 6,
    image,
  });
  assert.ok(value.duration > 4 && value.duration < 5);
  assert.ok(value.depth > 0 && value.depth < 0.01);
  assert.equal(model.record("Lyra 47", 0, b, image).name, "Lyra 47 b");
});

test("the checked-in single-file desk exactly matches source and uses no external assets", () => {
  const html = readFileSync(
    new URL("../../web/deepfield.html", import.meta.url),
    "utf8",
  ).replaceAll("\r\n", "\n");
  assert.equal(buildDeepfield(), html);
  assert.ok(html.includes("<head>"));
  assert.ok(html.includes("window.deepfieldMission"));
  assert.ok(html.includes('"deepfield:complete"'));
  assert.doesNotMatch(
    html,
    /<(?:script|img|video)\s[^>]*src\s*=|<link[^>]*stylesheet|@import|\bfetch\(|\blocalStorage\b/i,
  );
  const script = html.split("<script>")[1].split("</script>")[0];
  assert.doesNotThrow(() => new Function(script));
});
