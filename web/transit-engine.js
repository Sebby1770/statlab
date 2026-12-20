/**
 * Equal-weight, binned box least squares. The C library uses the same
 * frequency grid, half-open phase bins and chronological validation split.
 * The function is also bundled intact in the offline experiment.
 */
export function transitEngine() {
  const bins = 160,
    steps = 3136,
    widths = [3, 5, 8, 12, 16];
  const injections = [
    { period: 3.2, epoch: 0.8, duration: 0.16, depth: 0.0135 },
    { period: 5.6, epoch: 1.89, duration: 0.175, depth: 0.0058 },
  ];
  function simulate(mode = "quiet") {
    // The signal generator uses continuous, sloped ingress and egress.
    // The search has no access to injection parameters.
    let seed = 728014;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed + 0.5) / 4294967296;
    }
    const rows = [],
      noise = mode === "storm" ? 0.012 : 0.0032;
    for (let i = 0; i <= 4032; i++) {
      const t = i / 96;
      if (i && i < 4032 && ((t > 9.8 && t < 10.5) || (t > 25.3 && t < 26.1) || random() < 0.075))
        continue;
      const z = Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
      let value = 1 + noise * z;
      if (mode !== "null") {
        for (const { period, epoch, duration, depth } of injections) {
          const cycle = (t - epoch) / period;
          const distance = (Math.abs(cycle - Math.round(cycle)) * period) / duration;
          value -= depth * Math.max(0, Math.min(1, (0.56 - distance) / 0.12));
        }
      }
      rows.push([+t.toFixed(9), +value.toFixed(10)]);
    }
    return {
      rows,
      mode,
      name: "Lumen 42",
      min: 1,
      max: 8,
      noise,
      seed: 728014,
      injections: mode === "null" ? [] : injections,
    };
  }
  function validate(rows, min, max) {
    if (rows.length < 24 || rows.length > 25000)
      throw new Error("Use 24 to 25,000 distinct timestamps.");
    let last = -Infinity;
    for (const [t, y] of rows) {
      if (!Number.isFinite(t) || !Number.isFinite(y) || Math.abs(y) > 1e100)
        throw new Error("Time and value must be finite. Keep values within ±1e100.");
      if (t <= last) throw new Error("Timestamps must be unique and in increasing order.");
      last = t;
    }
    const span = last - rows[0][0];
    if (
      !Number.isFinite(span) ||
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      !(
        min > 0 &&
        max > min &&
        Number.isFinite(1 / min) &&
        1 / max > 0 &&
        span / min <= 5000 &&
        max <= span * 0.375
      )
    )
      throw new Error(
        "Set a positive period range from at least span / 5,000 to at most 37.5% of the time span.",
      );
    return span;
  }
  function bin(time, period) {
    return Math.floor((time / period) * bins + 1e-9) % bins;
  }
  function contains(time, fit) {
    return (bin(time, fit.period) - fit.start + bins) % bins < fit.width;
  }
  function prepare({ rows, min, max }, masks = []) {
    const span = validate(rows, min, max),
      origin = rows[0][0],
      boundary = 0.75 * span;
    const train = [],
      test = [];
    const samples = rows.map(([t, y], i) => {
      const time = t - origin;
      const masked = masks.findIndex((fit) => contains(time, fit));
      const item = { row: i + 1, t, y, time, masked, test: time > boundary };
      if (masked < 0) (item.test ? test : train).push(item);
      return item;
    });
    if (train.length < 16)
      throw new Error("Fewer than 16 unmasked points in the first 75% of the time span.");
    const offset = train[0].y;
    const avg = train.reduce((sum, p) => sum + (p.y - offset), 0) / train.length;
    const x = new Float64Array(train.length),
      y = new Float64Array(train.length);
    let scale = 0,
      sst = 0;
    for (let i = 0; i < train.length; i++) {
      x[i] = train[i].time;
      y[i] = train[i].y - offset - avg;
      scale = Math.max(scale, Math.abs(y[i]));
    }
    if (!scale) throw new Error("The search sample is constant. No repeating dip can be fitted.");
    for (let i = 0; i < y.length; i++) {
      y[i] /= scale;
      sst += y[i] * y[i];
    }
    return { samples, train, test, x, y, sst, origin, boundary, span, min, max };
  }
  // Sliding sums over the circular histogram avoid a sort at every period.
  function periodFit(dataset) {
    const { x, y, sst } = dataset,
      n = x.length;
    const counts = new Uint32Array(bins),
      sum = new Float64Array(bins);
    const first = new Float64Array(bins),
      last = new Float64Array(bins);
    return function fit(period) {
      counts.fill(0);
      sum.fill(0);
      for (let i = 0; i < n; i++) {
        const b = bin(x[i], period);
        if (!counts[b]++) first[b] = x[i];
        last[b] = x[i];
        sum[b] += y[i];
      }
      let power = 0,
        start = 0,
        width = 0;
      for (const w of widths) {
        let k = 0,
          s = 0;
        for (let j = 0; j < w; j++) {
          k += counts[j];
          s += sum[j];
        }
        for (let b = 0; b < bins; b++) {
          if (k >= 5 && n - k >= 10 && s < 0) {
            const r2 = (s * s * n) / (k * (n - k) * sst);
            if (r2 > power + 1e-13) {
              // A box containing only one event cannot establish a repeat.
              let lo = Infinity,
                hi = -Infinity;
              for (let a = 0; a < w; a++) {
                const z = (b + a) % bins;
                if (counts[z]) {
                  lo = Math.min(lo, first[z]);
                  hi = Math.max(hi, last[z]);
                }
              }
              if (hi - lo > period / 2) {
                power = Math.min(1, r2);
                start = b;
                width = w;
              }
            }
          }
          const next = (b + w) % bins;
          s += sum[next] - sum[b];
          k += counts[next] - counts[b];
        }
      }
      return { period, power, start, width };
    };
  }
  function search(dataset, maximumOnly = false) {
    const { min, max } = dataset;
    const fit = periodFit(dataset),
      grid = [];
    let best = null;
    for (let i = 0; i <= steps; i++) {
      const period =
        i === steps
          ? max
          : i === 0
            ? min
            : 1 / (1 / max + (1 / min - 1 / max) * ((steps - i) / steps));
      const f = fit(period);
      if (!maximumOnly) grid.push(f);
      if (f.width && (!best || f.power > best.power + 1e-13)) best = f;
    }
    if (maximumOnly) return best?.power ?? 0;
    if (!best)
      throw new Error("No usable repeating dip. Check the period range or supply more samples.");
    const peaks = [];
    for (const f of [...grid].sort((a, b) => b.power - a.power)) {
      if (
        f.width &&
        peaks.every((p) => Math.abs(1 / p.period - 1 / f.period) * dataset.boundary > 0.5)
      )
        peaks.push(f);
      if (peaks.length === 6) break;
    }
    return { best, grid, peaks };
  }
  // Fixed timestamp grid, exchangeable search values. Each null score is
  // the best over the *whole* period search, including all box widths.
  function shuffledSearches(dataset) {
    let seed = 7307;
    return () => {
      const y = dataset.y.slice();
      for (let i = y.length - 1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = Math.floor((i + 1) * (seed / 4294967296));
        const a = y[i];
        y[i] = y[j];
        y[j] = a;
      }
      return search({ ...dataset, y }, true);
    };
  }
  function estimate(points) {
    const inside = points.filter((p) => p.inside),
      outside = points.filter((p) => !p.inside);
    const avg = (rows) =>
      rows.length
        ? rows[0].y + rows.reduce((s, p) => s + (p.y - rows[0].y), 0) / rows.length
        : null;
    const base = avg(outside),
      low = avg(inside);
    const meanVariance = (rows, m) =>
      rows.reduce((s, p) => s + (p.y - m) ** 2, 0) / ((rows.length - 1) * rows.length);
    const se =
      inside.length >= 2 && outside.length >= 2
        ? Math.sqrt(meanVariance(inside, low) + meanVariance(outside, base))
        : null;
    return {
      inside: inside.length,
      outside: outside.length,
      baseline: base,
      low,
      depth: base === null || low === null ? null : base - low,
      se,
    };
  }
  function analyze(dataset, fit) {
    if (!fit?.width) throw new Error("No dip with enough repeats at this period.");
    const { samples, origin, boundary } = dataset;
    const duration = fit.period * (fit.width / bins);
    const offset = fit.period * (((fit.start + fit.width / 2) % bins) / bins);
    const points = samples.map((p) => {
      const cycle = Math.round((p.time - offset) / fit.period);
      const dt = p.time - offset - cycle * fit.period;
      return { ...p, cycle, dt, inside: contains(p.time, fit) };
    });
    const active = points.filter((p) => p.masked < 0);
    const train = estimate(active.filter((p) => !p.test)),
      test = estimate(active.filter((p) => p.test));
    const records = new Map();
    for (const p of active) {
      if (!p.inside) continue;
      const key = p.cycle + "-" + p.test;
      if (!records.has(key))
        records.set(key, {
          cycle: p.cycle,
          center: origin + offset + p.cycle * fit.period,
          test: p.test,
          count: 0,
          sum: 0,
        });
      const record = records.get(key);
      record.count++;
      record.sum += p.y;
    }
    const events = Array.from(records.values(), (r) => {
      const base = r.test ? test.baseline : train.baseline;
      return {
        cycle: r.cycle,
        center: r.center,
        test: r.test,
        count: r.count,
        depth: base === null ? null : base - r.sum / r.count,
      };
    });
    return {
      fit,
      duration,
      epoch: origin + offset,
      train,
      test,
      points,
      events,
      boundary: origin + boundary,
    };
  }
  return {
    shuffledSearches,
    simulate,
    validate,
    prepare,
    periodFit,
    search,
    analyze,
    contains,
    steps,
    bins,
    widths,
  };
}
