import { median, mean } from "./stats.js";

// Median pairwise slope and median residual intercept. Use exactly the same
// deterministic, X-rank-stratified approximation as stats_theil_sen in C.
export function theilSen(x, y) {
  if (
    x.length < 2 ||
    x.length !== y.length ||
    !x.every(Number.isFinite) ||
    !y.every(Number.isFinite)
  )
    return null;
  const n = x.length;
  const points = x.map((v, i) => [v, y[i]]);
  let sample = points;
  if (n > 384) {
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    sample = Array.from({ length: 384 }, (_, i) => points[Math.floor((i * (n - 1)) / 383)]);
  }
  const slopes = [];
  for (let i = 0; i < sample.length; i++) {
    for (let j = i + 1; j < sample.length; j++) {
      const dx = sample[j][0] - sample[i][0];
      if (dx === 0) continue;
      const slope = (sample[j][1] - sample[i][1]) / dx;
      if (!Number.isFinite(dx) || !Number.isFinite(slope)) return null;
      slopes.push(slope);
    }
  }
  if (!slopes.length) return null;
  const slope = median(slopes);
  const offsets = x.map((v, i) => y[i] - slope * v);
  if (!offsets.every(Number.isFinite)) return null;
  const intercept = median(offsets);
  return { slope, intercept, sampleSize: sample.length, slopeCount: slopes.length };
}

// All leave-one-out fits in one pass after centering. "ids" always refers
// to original source rows, even after missing-cell filtering or log10.
export function influence(x, y, ids = x.map((_, i) => i + 1)) {
  const n = x.length;
  if (
    n < 3 ||
    y.length !== n ||
    ids.length !== n ||
    !x.every(Number.isFinite) ||
    !y.every(Number.isFinite)
  )
    return null;
  const mx = mean(x),
    my = mean(y);
  let sxx = 0,
    sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    sxx += dx * dx;
    sxy += dx * (y[i] - my);
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  if (![sxx, slope, intercept].every(Number.isFinite) || !sxx) return null;
  const residuals = x.map((v, i) => y[i] - my - slope * (v - mx));
  const mse = residuals.reduce((sum, e) => sum + e * e, 0) / (n - 2);
  if (!Number.isFinite(mse)) return null;
  const sorted = x.slice().sort((a, b) => a - b);
  const rows = x.map((value, i) => {
    const dx = value - mx;
    const leverage = 1 / n + (dx * dx) / sxx;
    const residual = residuals[i];
    const press = 1 - leverage > 1e-12 ? residual / (1 - leverage) : NaN;
    const cooks = mse > 0 ? (leverage * press * press) / (2 * mse) : NaN;
    const deletedSlope = slope - (press * dx) / sxx;
    const deletedCenter = my - press / n;
    const deletedIntercept = deletedCenter - deletedSlope * mx;
    const valid = Number.isFinite(deletedSlope) && Number.isFinite(deletedIntercept);
    return {
      id: ids[i],
      x: value,
      y: y[i],
      residual,
      leverage,
      cooks,
      valid,
      slope: deletedSlope,
      intercept: deletedIntercept,
      min: value === sorted[0] ? sorted[1] : sorted[0],
      max: value === sorted[n - 1] ? sorted[n - 2] : sorted[n - 1],
      reverses: valid && Math.sign(deletedSlope) * Math.sign(slope) === -1,
      predict: (at) => deletedCenter + deletedSlope * (at - mx),
    };
  });
  // A singular deletion has no defined Cook's distance or prediction.
  const ranked = rows
    .slice()
    .sort((a, b) => Number(b.valid) - Number(a.valid) || b.cooks - a.cooks || a.id - b.id);
  const robust = theilSen(x, y);
  const baseline = { slope, intercept, predict: (at) => my + slope * (at - mx) };
  return { rows, ranked, robust, baseline, min: sorted[0], max: sorted[n - 1] };
}

export function challenge(analysis, at, target) {
  if (!analysis || ![at, target].every(Number.isFinite)) return null;
  const estimate = analysis.baseline.predict(at);
  if (!Number.isFinite(estimate)) return null;
  const clears = estimate >= target;
  const outcomes = analysis.rows.map((row) => {
    const value = row.predict(at);
    if (!row.valid || !Number.isFinite(value)) return null;
    return {
      value,
      flipped: value >= target !== clears,
      extrapolated: at < row.min || at > row.max,
    };
  });
  const valid = outcomes.filter(Boolean);
  const flips = valid.filter((o) => o.flipped).length;
  const extrapolations = valid.filter((o) => o.extrapolated).length;
  return {
    at,
    target,
    estimate,
    clears,
    outcomes,
    flips,
    valid: valid.length,
    extrapolations,
    robust: analysis.robust ? analysis.robust.intercept + analysis.robust.slope * at : null,
  };
}

// Scan a fixed grid over the observed X range. Each fitted line crosses a
// horizontal target at most once. Binary search that crossing, then add its
// interval of success to a difference array instead of refitting at every X.
export function sensitivityScan(analysis, target) {
  if (!analysis || !Number.isFinite(target)) return null;
  const steps = 100;
  const { min, max, rows, baseline } = analysis;
  const grid = Array.from({ length: steps + 1 }, (_, i) => min + (max - min) * (i / steps));
  const changes = new Float64Array(grid.length + 1);
  let valid = 0;
  for (const row of rows) {
    if (!row.valid) continue;
    valid++;
    const first = row.predict(min) >= target;
    if (first) changes[0]++;
    if (row.predict(max) >= target === first) continue;
    let lo = 0,
      hi = steps;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (row.predict(grid[mid]) >= target === first) lo = mid;
      else hi = mid;
    }
    changes[hi] += first ? -1 : 1;
  }
  let count = 0;
  const points = grid.map((at, i) => {
    count += changes[i];
    return { at, flips: baseline.predict(at) >= target ? valid - count : count };
  });
  const peak = points.reduce((a, b) => (b.flips > a.flips ? b : a));
  return { target, points, peak, valid };
}
