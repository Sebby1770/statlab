import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { acousticEngine } from "../../deepfield/ocean/array.js";
import { seabed, isochron } from "../../deepfield/ocean/sea.js";
import { spectrogram } from "../../deepfield/ocean/spectrum.js";
import { buildOcean } from "../../deepfield/build.mjs";
import { campaignModel } from "../../deepfield/campaign.js";

const model = acousticEngine();
const seed = campaignModel().seedFor("Lyra 47");
const { channels, truth } = model.simulate(seed);
const analysis = model.observe(channels);
const fit = model.solve(analysis);
const distance = (a, b) => Math.hypot((a.x - b.x) * model.width, (a.y - b.y) * model.height);

test("simulated synchronous hydrophones are repeatable, noisy and unclipped", () => {
  assert.equal(channels.length, 4);
  const replay = model.simulate(seed);
  for (const [i, channel] of channels.entries()) {
    assert.equal(channel.length, 30400);
    assert.deepEqual(channel, replay.channels[i]);
    assert.ok(channel.every((v) => Math.abs(v) < 1));
  }
  assert.notDeepEqual(channels[0], channels[1]);
  assert.notDeepEqual(channels[0], model.simulate(seed + 1).channels[0]);
});

test("the first four arrivals locate the Lyra singer without access to the generator", () => {
  assert.deepEqual(analysis.notes, [1, 3, 3, 5, 1]);
  assert.deepEqual(analysis.notes, truth.notes);
  assert.ok(distance(fit, truth) < 2);
  assert.ok(fit.confidence > 0.95 && fit.confidence <= 1);
  assert.ok(fit.error < 0.001 && fit.holdout.error < 0.002);
  assert.ok(model.score(analysis.observed, { x: 1, y: 0 }).error > fit.error * 100);
  assert.equal(Math.round(seabed(model, seed).depth(fit.x, fit.y)), 1236);
});

test("unseen fifth click changes validation without moving the fitted point", () => {
  const altered = channels.map((c) => c.slice());
  const start = 18500;
  altered[0].copyWithin(start + 400, start);
  const changed = model.observe(altered);
  assert.deepEqual(changed.observed, analysis.observed);
  const next = model.solve(changed);
  assert.equal(next.x, fit.x);
  assert.equal(next.y, fit.y);
  assert.equal(next.error, fit.error);
  assert.ok(next.holdout.error > 0.02 && next.confidence < 0.2);
});

test("common recording start shifts leave observed delay differences invariant", () => {
  const shifted = channels.map((c) => {
    const buffer = new Float32Array(c.length);
    buffer.set(c.subarray(0, -173), 173);
    return buffer;
  });
  const next = model.solve(model.observe(shifted));
  assert.ok(distance(next, fit) < 0.01);
});

test("fitted call and location survive different seeds and imported radio motifs", () => {
  for (let i = 0; i < 18; i++) {
    const motif = Array.from({ length: 5 }, (_, j) => (i * (j + 1)) % 8);
    const recording = model.simulate(i ? (i * 0x010100f9) >>> 0 : 0xffffffff, motif);
    const found = model.observe(recording.channels);
    assert.deepEqual(found.notes, motif);
    const fix = model.solve(found);
    assert.ok(distance(fix, recording.truth) < 4);
    assert.ok(fix.confidence > 0.8);
  }
});

test("malformed and silent recordings fail before producing a misleading location", () => {
  assert.throws(() => model.observe(channels.slice(1)), /synchronous/);
  const broken = channels.map((c) => c.slice());
  broken[0][1337] = NaN;
  assert.throws(() => model.observe(broken), /synchronous/);
  broken[0].fill(0);
  assert.throws(() => model.observe(broken), /clicks/);
  assert.deepEqual(model.simulate(seed, [0, 2, 8, -1, 3]).truth.notes, truth.notes);
});

test("all plotted delay branches pass through the measured solution", () => {
  for (const [i, lag] of analysis.observed.entries()) {
    const segments = isochron(model, i + 1, lag);
    assert.ok(segments.length > 40);
    const points = segments.flat().map(([x, y]) => ({ x, y }));
    assert.ok(Math.min(...points.map((p) => distance(p, fit))) < 12);
    for (const point of points) {
      const times = model.times(point);
      assert.ok(Math.abs(times[i + 1] - times[0] - lag) < 0.0005);
    }
  }
});

test("focusing on a pin aligns a synthetic impulse at all four receivers", () => {
  const times = model.times(fit);
  const inputs = times.map((t) => {
    const buffer = new Float32Array(6000);
    buffer[Math.round(t * model.rate)] = 0.5;
    return buffer;
  });
  const output = model.mix(inputs, fit, "focus");
  for (const c of output) {
    const nonzero = c.reduce((out, v, i) => v ? [...out, i] : out, []);
    assert.ok(nonzero.length > 0 && nonzero.at(-1) - nonzero[0] <= 1);
    assert.ok(Math.abs(c.reduce((s, v) => s + v, 0) - 0.56) < 1e-6);
  }
  assert.deepEqual(model.mix(channels, fit, "C"), [channels[2]]);
  assert.notDeepEqual(model.mix(channels, fit, "raw"), model.mix(channels, fit, "focus"));
});

test("WAV fields and interleaved samples reflect the selected mode", () => {
  for (const mode of ["raw", "focus", "A", "D"]) {
    const data = model.mix(channels, fit, mode);
    const wave = model.wav(data);
    const view = new DataView(wave.buffer);
    assert.equal(new TextDecoder().decode(wave.subarray(0, 4)), "RIFF");
    assert.equal(view.getUint32(4, true), wave.length - 8);
    assert.equal(view.getUint16(22, true), data.length);
    assert.equal(view.getUint32(24, true), model.rate);
    assert.equal(view.getUint16(34, true), 16);
    assert.equal(view.getUint32(40, true), data.length * data[0].length * 2);
    for (const i of [1, 1661, 8000, 21600, 30399]) {
      for (const [j, chunk] of data.entries()) {
        const encoded = view.getInt16(44 + 2 * (data.length * i + j), true);
        assert.equal(encoded, Math.round(chunk[i] * 32767));
      }
    }
  }
});

test("CSV retains all raw samples and their synchronized timestamps", () => {
  const csv = model.csv(channels).trimEnd().split("\n");
  assert.equal(csv.shift(), "sample,time_s,A,B,C,D");
  assert.equal(csv.length, channels[0].length);
  for (const i of [1, 2403, 16400, 30399]) {
    const [index, time, ...buffer] = csv[i].split(",").map(Number);
    assert.equal(index, i);
    assert.equal(time, i / model.rate);
    channels.forEach((c, j) => assert.equal(Math.fround(buffer[j]), c[i]));
  }
});

test("spectrogram preserves the dominant tone in opposite-phase stereo", () => {
  const tone = Float32Array.from({ length: 4096 }, (_, i) =>
    Math.sin(2 * Math.PI * 500 * i / model.rate));
  const { data, frames, bins, windowSize } = spectrogram([tone, tone.map((v) => -v)]);
  const middle = Array.from({ length: bins }, (_, i) => data[i * frames + (frames >> 1)]);
  assert.equal(middle.indexOf(Math.max(...middle)) * model.rate / windowSize, 500);
});

test("depth sampling and seafloor raster agree on a repeatable survey", () => {
  const sea = seabed(model, seed);
  const rgba = sea.raster(70, 55);
  assert.equal(rgba.length, 4 * 70 * 55);
  assert.deepEqual(rgba, sea.raster(70, 55));
  assert.notDeepEqual(rgba, seabed(model, seed + 1).raster(70, 55));
  for (let y = 0; y <= 1; y += 0.1) {
    for (let x = 0; x <= 1; x += 0.1) {
      const depth = sea.depth(x, y);
      assert.ok(depth >= 150 && depth <= 1800);
    }
  }
});

test("ocean desk is a complete, dependency-free snapshot of the source", () => {
  const page = readFileSync(new URL("../../web/ocean.html", import.meta.url), "utf8")
    .replaceAll("\r\n", "\n");
  assert.equal(page, buildOcean());
  const script = page.split("<script>")[1].split("</script>")[0];
  assert.doesNotThrow(() => new Function(script));
  assert.doesNotMatch(page, /<(?:script|img|video)\s[^>]*src\s*=|<link[^>]*stylesheet|@import|\bfetch\(|\blocalStorage\b/i);
  for (const key of ["<head>", "window.deepfieldMission", "deepfield:draft", "deepfield:complete"])
    assert.ok(page.includes(key));
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of script.matchAll(/(?:\bshow|\bput|\$)\("([^"]+)"/g))
    assert.ok(ids.includes(id), id);
});
