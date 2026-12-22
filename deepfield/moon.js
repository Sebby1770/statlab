// Synthetic follow-up. All times are in hours relative to the end of
// observing. Delays are seconds relative to the primary's round trip.
// Only the compact mission record converts the orbital period to days.
export function moonEngine() {
  const tau = 2 * Math.PI;
  const names = ["Selene", "Rime", "Cinder", "Tide", "Vesper", "Flint", "Opal", "Lumen"];
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const wrap = (x) => x - Math.floor(x);
  const round = (x, digits) => Number(x.toFixed(digits));
  const min = 6,
    max = 16;
  function observe(seed, index, planetDepth) {
    if (
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff ||
      ![0, 1].includes(index) ||
      !Number.isFinite(planetDepth) ||
      planetDepth <= 0 ||
      planetDepth >= 1
    )
      throw Error("Invalid planet");
    let state = (seed ^ Math.imul(349 + index, 0x9e3779b9)) >>> 0;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state + 0.5) / 4294967296;
    };
    const normal = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(tau * rand());
    const hours = 7.25 + 6.75 * rand(),
      phase = 0.09 + 0.82 * rand(),
      radius = 0.19 + 0.165 * rand();
    const baseline = 0.19 * (rand() - 0.5),
      amplitude = 1.37 * (hours / 10) ** (2 / 3);
    const sigma = 0.135;
    const delays = Array.from({ length: 72 }, (_, i) => {
      const t = round(i - 72 + 0.04 + 0.92 * rand(), 5);
      return {
        t,
        value: round(
          baseline - amplitude * Math.cos(tau * (t / hours + phase)) + sigma * normal(),
          6,
        ),
      };
    });
    // Separate, isolated full-disk silhouettes under uniform illumination.
    const depths = Array.from(
      { length: 10 },
      () => planetDepth * radius ** 2 * (1 + 0.11 * normal()),
    );
    return {
      name: names[(seed + 3 * index) % names.length],
      planetDepth,
      sigma,
      search: delays.slice(0, 54),
      holdout: delays.slice(54),
      depths,
    };
  }
  function measurements(data) {
    const { search, holdout, sigma, planetDepth, depths } = data;
    const valid = (a) =>
      Array.isArray(a) &&
      a.length >= 4 &&
      a.every(({ t, value }) => Number.isFinite(t) && Number.isFinite(value));
    if (
      !valid(search) ||
      !valid(holdout) ||
      !Number.isFinite(sigma) ||
      sigma <= 0 ||
      !Number.isFinite(planetDepth) ||
      planetDepth <= 0 ||
      !Array.isArray(depths) ||
      depths.length < 2 ||
      !depths.every((x) => Number.isFinite(x) && x > 0)
    )
      throw Error("Invalid follow-up readings");
  }
  // Floating-mean least squares. Eliminate the offset by centering both
  // columns before solving the two remaining normal equations.
  function trial(search, hours) {
    let cc = 0,
      ss = 0,
      cs = 0,
      c = 0,
      s = 0,
      y = 0,
      cy = 0,
      sy = 0,
      yy = 0;
    const n = search.length;
    for (const { t, value } of search) {
      const u = Math.cos((tau * t) / hours),
        v = Math.sin((tau * t) / hours);
      c += u;
      s += v;
      y += value;
      cc += u * u;
      ss += v * v;
      cs += u * v;
      cy += u * value;
      sy += v * value;
      yy += value * value;
    }
    cc -= (c * c) / n;
    ss -= (s * s) / n;
    cs -= (c * s) / n;
    cy -= (c * y) / n;
    sy -= (s * y) / n;
    yy -= (y * y) / n;
    const det = cc * ss - cs * cs;
    if (det < 1e-10 || yy < 1e-10) return { hours, phase: 0, power: 0 };
    const a = (ss * cy - cs * sy) / det,
      b = (cc * sy - cs * cy) / det;
    return {
      hours,
      phase: wrap(Math.atan2(b, -a) / tau),
      power: Math.min(1, Math.max(0, (a * cy + b * sy) / yy)),
    };
  }
  function scan(data) {
    measurements(data);
    const grid = Array.from({ length: 1 + (max - min) * 100 }, (_, i) =>
      trial(data.search, (min * 100 + i) / 100),
    );
    const best = grid.reduce((a, b) => (b.power > a.power ? b : a));
    return { grid, hours: best.hours, phase: (Math.round(best.phase * 360) % 360) / 360 };
  }
  const delay = (orbit, t) =>
    orbit.offset - orbit.amplitude * Math.cos(tau * (orbit.phase + t / orbit.hours));
  function error(rows, predict) {
    return rows.reduce((sum, { t, value }) => sum + (value - predict(t)) ** 2, 0);
  }
  // Local timing uncertainty. Orthonormalize the derivatives with respect
  // to offset, amplitude, phase (cycles) and frequency (cycles per hour).
  // Given X=QR, Var(g'beta) = sigma² ||R^-T g||². Here the gradient g is
  // for the future time (k - phase) / frequency at integer k.
  function forecast(data, orbit) {
    const { hours, phase, amplitude } = orbit;
    const { search, sigma } = data;
    const angles = search.map((r) => tau * (phase + r.t / hours));
    const dp = angles.map((x) => tau * amplitude * Math.sin(x));
    const columns = [
      angles.map(() => 1),
      angles.map((x) => -Math.cos(x)),
      dp,
      dp.map((x, i) => x * search[i].t),
    ];
    const r = columns.map(() => Array(4).fill(0));
    const dot = (u, v) => u.reduce((s, x, j) => s + x * v[j], 0);
    for (let j = 0; j < 4; j++) {
      const v = columns[j];
      for (let k = 0; k < j; k++) {
        r[k][j] = dot(v, columns[k]);
        for (let i = 0; i < v.length; i++) v[i] -= r[k][j] * columns[k][i];
      }
      r[j][j] = Math.sqrt(dot(v, v));
      if (r[j][j] < 1e-8) return [];
      for (let i = 0; i < v.length; i++) v[i] /= r[j][j];
    }
    return [1, 2, 3].map((k) => {
      const time = (k - phase) * hours;
      const a = -hours / r[2][2],
        b = (-time * hours - r[2][3] * a) / r[3][3];
      return { time, se: sigma * Math.hypot(a, b) };
    });
  }
  function evaluate(data, hours, phase) {
    measurements(data);
    if (
      !Number.isFinite(hours) ||
      hours < min ||
      hours > max ||
      !Number.isFinite(phase) ||
      phase < 0 ||
      phase >= 1
    )
      throw Error("Invalid orbital controls");
    const { search, holdout, depths, planetDepth } = data;
    const y = mean(search.map((r) => r.value));
    const x = search.map((r) => -Math.cos(tau * (phase + r.t / hours)));
    const mu = mean(x);
    const numerator = x.reduce((s, v, i) => s + (v - mu) * (search[i].value - y), 0);
    const denominator = x.reduce((s, v) => s + (v - mu) ** 2, 0);
    const amplitude = denominator < 1e-9 ? 0 : Math.max(0, numerator / denominator);
    const orbit = { hours, phase, offset: y - mu * amplitude, amplitude };
    const residual = (r) => error(r, (t) => delay(orbit, t));
    const gain = (r) => {
      const reference = error(r, () => y);
      return reference < 1e-10 ? 0 : 1 - residual(r) / reference;
    };
    const train = gain(search),
      test = gain(holdout),
      confidence = Math.max(0, Math.min(train, test));
    const depth = mean(depths),
      radius = Math.sqrt(depth / planetDepth);
    const depthSE = Math.sqrt(
      depths.reduce((s, v) => s + (v - depth) ** 2, 0) / (depths.length * (depths.length - 1)),
    );
    const windows = forecast(data, orbit);
    const locked = confidence >= 0.8 && windows.length === 3 && radius >= 0.01 && radius <= 0.7;
    return {
      ...orbit,
      radius,
      radiusSE: (radius * depthSE) / (2 * depth),
      train,
      test,
      rms: Math.sqrt(residual(holdout) / holdout.length),
      confidence,
      windows,
      locked,
    };
  }
  function record(data, fit, index = 0) {
    if (!fit.locked || !Number.isInteger(index) || index < 0 || index >= 3) return null;
    return {
      name: data.name,
      period: fit.hours / 24,
      phase: fit.phase,
      radius: round(fit.radius, 6),
      confidence: round(fit.confidence, 6),
      window: round(fit.windows[index].time, 6),
    };
  }
  function solve(seed, index, planetDepth, windowIndex = 0) {
    const d = observe(seed, index, planetDepth),
      s = scan(d);
    return record(d, evaluate(d, s.hours, s.phase), windowIndex);
  }
  function csv(data, orbit) {
    const result = ["split,hours_from_epoch,measured_s,prediction_s,residual_s,sigma_s"];
    for (const split of ["search", "holdout"]) {
      for (const { t, value } of data[split]) {
        const p = delay(orbit, t);
        result.push([split, t, value, p, value - p, data.sigma].join(","));
      }
    }
    return result.join("\r\n") + "\r\n";
  }
  return { min, max, observe, scan, trial, evaluate, delay, record, solve, csv, wrap };
}
