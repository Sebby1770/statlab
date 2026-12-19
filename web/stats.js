/**
 * StatLab statistics module — ES port of the C17 core (descriptive,
 * bivariate, bootstrap, Mann–Whitney, KDE, normal Q–Q, ECDF, ACF,
 * two-sample KS, paired t, normal pdf).
 * Algorithms follow the published definitions documented in stats_core.h.
 */

const PI = Math.PI;
const INV_SQRT_2PI = 1 / Math.sqrt(2 * PI);
const MAD_SCALE = 1.482602218505602;

/** Portable erf. Taylor series for |x| < 2 (matches libm to ~1e-15 there);
    complementary tail approximation beyond that. */
function erf(x) {
  if (!Number.isFinite(x)) {
    return x;
  }
  const ax = Math.abs(x);
  let y;
  if (ax < 2) {
    let term = x;
    let sum = x;
    const x2 = x * x;
    for (let n = 1; n < 60; n++) {
      term *= -x2 / n;
      sum += term / (2 * n + 1);
      if (Math.abs(term) < 1e-18) {
        break;
      }
    }
    y = (2 / Math.sqrt(PI)) * sum;
  } else {
    y = 1 - erfcTail(ax);
    if (x < 0) {
      y = -y;
    }
  }
  if (y > 1) y = 1;
  if (y < -1) y = -1;
  return y;
}

// Keep small two-sided probabilities representable without subtracting from 1.
function erfcTail(z) {
  const t = 1 / (1 + 0.5 * z);
  return (
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  );
}

function requireArray(values, name = "values") {
  if (!Array.isArray(values)) {
    throw new TypeError(`${name} must be an array`);
  }
}

function numberOrNaN(v) {
  return typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN;
}

function finiteNumbers(values) {
  requireArray(values);
  const out = [];
  for (const v of values) {
    const n = numberOrNaN(v);
    if (Number.isFinite(n)) {
      out.push(n);
    }
  }
  return out;
}

function sortedCopy(values) {
  return values.slice().sort((a, b) => a - b);
}

/** Linear-interpolation percentile; p in [0, 1]; values already sorted. */
export function quantileSorted(sorted, p) {
  const n = sorted.length;
  if (n === 0) {
    return NaN;
  }
  if (n === 1) {
    return sorted[0];
  }
  const position = p * (n - 1);
  const lower = Math.floor(position);
  const upper = lower + 1;
  if (upper >= n) {
    return sorted[n - 1];
  }
  const weight = position - lower;
  return sorted[lower] + (sorted[upper] - sorted[lower]) * weight;
}

export function mean(values) {
  const xs = finiteNumbers(values);
  if (xs.length === 0) {
    return NaN;
  }
  let s = 0;
  for (const x of xs) {
    s += x;
  }
  return s / xs.length;
}

export function median(values) {
  const xs = sortedCopy(finiteNumbers(values));
  if (xs.length === 0) {
    return NaN;
  }
  return quantileSorted(xs, 0.5);
}

export function stddev(values, sample = false) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0) {
    return NaN;
  }
  if (n === 1) {
    return 0;
  }
  const m = mean(xs);
  let m2 = 0;
  for (const x of xs) {
    const d = x - m;
    m2 += d * d;
  }
  return Math.sqrt(m2 / (sample ? n - 1 : n));
}

export function summary(values) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0) {
    throw new Error("empty input");
  }
  const sorted = sortedCopy(xs);
  let sum = 0;
  let min = xs[0];
  let max = xs[0];
  for (const x of xs) {
    sum += x;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const m = sum / n;
  let m2 = 0;
  for (const x of xs) {
    const d = x - m;
    m2 += d * d;
  }
  const variance = m2 / n;
  const sampleVariance = n > 1 ? m2 / (n - 1) : 0;
  const q1 = quantileSorted(sorted, 0.25);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  const fenceLow = q1 - 1.5 * iqr;
  const fenceHigh = q3 + 1.5 * iqr;
  let outlierCount = 0;
  for (const x of xs) {
    if (x < fenceLow || x > fenceHigh) {
      outlierCount += 1;
    }
  }
  const absDev = sorted.map((x) => Math.abs(x - quantileSorted(sorted, 0.5)));
  absDev.sort((a, b) => a - b);
  return {
    count: n,
    sum,
    min,
    max,
    range: max - min,
    mean: m,
    median: quantileSorted(sorted, 0.5),
    q1,
    q3,
    iqr,
    mad: quantileSorted(absDev, 0.5),
    p10: quantileSorted(sorted, 0.1),
    p90: quantileSorted(sorted, 0.9),
    variance,
    stddev: Math.sqrt(variance),
    sampleVariance,
    sampleStddev: Math.sqrt(sampleVariance),
    fenceLow,
    fenceHigh,
    outlierCount,
    cv: m === 0 ? NaN : Math.sqrt(variance) / m,
  };
}

/** Keep original row indices aligned, even when only one value is missing. */
function finitePairs(x, y) {
  requireArray(x);
  requireArray(y);
  const xs = [],
    ys = [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const a = numberOrNaN(x[i]),
      b = numberOrNaN(y[i]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      xs.push(a);
      ys.push(b);
    }
  }
  return [xs, ys];
}

function pairedMoments(x, y) {
  const n = Math.min(x.length, y.length);

  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += x[i];
    my += y[i];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  return { n, mx, my, sxx, syy, sxy };
}

export function pearson(x, y) {
  const [xs, ys] = finitePairs(x, y);
  const { n, sxx, syy, sxy } = pairedMoments(xs, ys);
  if (n < 2 || sxx <= 0 || syy <= 0) {
    return NaN;
  }
  return sxy / (Math.sqrt(sxx) * Math.sqrt(syy));
}

export function linreg(x, y) {
  const [xs, ys] = finitePairs(x, y);
  const { n, mx, my, sxx, syy, sxy } = pairedMoments(xs, ys);
  if (n < 2 || sxx <= 0) {
    return { slope: NaN, intercept: NaN, r2: NaN, n };
  }
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy <= 0 ? 1 : (sxy / (Math.sqrt(sxx) * Math.sqrt(syy))) ** 2;
  return { slope, intercept, r2, n };
}

/** Fit once and evaluate pointwise mean and prediction intervals in O(1).
 * Mirrors stats_predict. Two points suffice for a line, three for intervals.
 * Centering improves precision for large offsets and near-perfect fits.
 */
export function regressionModel(x, y, confidence = 0.95) {
  const [xs, ys] = finitePairs(x, y);
  const { n, mx, my, sxx, syy, sxy } = pairedMoments(xs, ys);
  if (
    !(confidence > 0 && confidence < 1) ||
    n < 2 ||
    !(sxx > 0) ||
    ![sxx, syy, sxy].every(Number.isFinite)
  )
    return null;

  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const r2 = syy > 0 ? (sxy / (Math.sqrt(sxx) * Math.sqrt(syy))) ** 2 : 1;
  if (![slope, intercept, r2].every(Number.isFinite)) return null;

  let sse = 0,
    min = xs[0],
    max = xs[0];
  for (let i = 0; i < n; i++) {
    const e = ys[i] - my - slope * (xs[i] - mx);
    sse += e * e;
    min = Math.min(min, xs[i]);
    max = Math.max(max, xs[i]);
  }
  const residualStddev = n > 2 ? Math.sqrt(sse / (n - 2)) : NaN;
  const scale = tCritical(confidence, n - 2) * residualStddev;
  function predict(value) {
    if (!Number.isFinite(value)) return null;
    const estimate = my + slope * (value - mx);
    const leverage = 1 / n + ((value - mx) / Math.sqrt(sxx)) ** 2;
    const meanHalf = scale * Math.sqrt(leverage);
    const predHalf = scale * Math.sqrt(1 + leverage);
    if (!Number.isFinite(estimate) || (n > 2 && !Number.isFinite(Math.abs(estimate) + predHalf)))
      return null;
    return {
      x: value,
      estimate,
      extrapolated: value < min || value > max,
      meanLow: estimate - meanHalf,
      meanHigh: estimate + meanHalf,
      predictionLow: estimate - predHalf,
      predictionHigh: estimate + predHalf,
    };
  }
  return { n, slope, intercept, r2, residualStddev, min, max, confidence, predict };
}

export function averageRanks(values) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  const order = xs.map((value, index) => ({ value, index }));
  order.sort((a, b) => (a.value === b.value ? a.index - b.index : a.value - b.value));
  const ranks = new Array(n);
  let i = 0;
  while (i < n) {
    let j = i + 1;
    while (j < n && order[j].value === order[i].value) {
      j += 1;
    }
    const avg = 0.5 * (i + 1 + j);
    for (let k = i; k < j; k++) {
      ranks[order[k].index] = avg;
    }
    i = j;
  }
  return ranks;
}

export function spearman(x, y) {
  const [xs, ys] = finitePairs(x, y);
  const n = Math.min(xs.length, ys.length);
  return pearson(averageRanks(xs.slice(0, n)), averageRanks(ys.slice(0, n)));
}

function xorshift64Next(state) {
  let x = BigInt.asUintN(64, state);
  x ^= BigInt.asUintN(64, x << 13n);
  x ^= BigInt.asUintN(64, x >> 7n);
  x ^= BigInt.asUintN(64, x << 17n);
  return BigInt.asUintN(64, x);
}

export function bootstrapMeans(values, nboot = 2000, seed = 1n) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0 || nboot < 1) {
    return [];
  }
  let state = BigInt.asUintN(64, typeof seed === "bigint" ? seed : BigInt(seed));
  if (state === 0n) {
    state = 1n;
  }
  const n64 = BigInt(n);
  const boot = new Array(nboot);
  for (let b = 0; b < nboot; b++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      state = xorshift64Next(state);
      const idx = Number(state % n64);
      s += xs[idx];
    }
    boot[b] = s / n;
  }
  return boot;
}

export function bootstrapMeanCi(values, nboot = 2000, seed = 1n, conf = 0.95) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0 || nboot < 1 || !(conf > 0 && conf < 1)) {
    return { mean: NaN, lo: NaN, hi: NaN };
  }
  const sampleMean = mean(xs);
  const boot = bootstrapMeans(xs, nboot, seed);
  boot.sort((a, b) => a - b);
  const alpha = 0.5 * (1 - conf);
  return {
    mean: sampleMean,
    lo: quantileSorted(boot, alpha),
    hi: quantileSorted(boot, 1 - alpha),
  };
}

export function mannwhitney(x, y) {
  const xs = finiteNumbers(x);
  const ys = finiteNumbers(y);
  const nx = xs.length;
  const ny = ys.length;
  if (nx === 0 || ny === 0) {
    return { u: NaN, p: NaN };
  }
  const pool = xs.concat(ys);
  const ranks = averageRanks(pool);
  let r1 = 0;
  for (let i = 0; i < nx; i++) {
    r1 += ranks[i];
  }
  const u = nx * ny + (nx * (nx + 1)) / 2 - r1;
  if (nx < 8 || ny < 8) {
    return { u, p: NaN };
  }
  const sorted = sortedCopy(pool);
  let tCorr = 0;
  let i = 0;
  const N = sorted.length;
  while (i < N) {
    let j = i + 1;
    while (j < N && sorted[j] === sorted[i]) {
      j += 1;
    }
    const t = j - i;
    tCorr += t * t * t - t;
    i = j;
  }
  let sigma2 = ((nx * ny) / 12) * (N + 1);
  if (N > 1) {
    sigma2 = ((nx * ny) / 12) * (N + 1 - tCorr / (N * (N - 1)));
  }
  if (!(sigma2 > 0)) {
    return { u, p: 1 };
  }
  const mu = (nx * ny) / 2;
  const z = (u - mu) / Math.sqrt(sigma2);
  const tail = Math.abs(z) / Math.sqrt(2);
  let p = tail >= 2 ? erfcTail(tail) : 1 - erf(tail);
  if (p > 1) p = 1;
  if (p < 0) p = 0;
  return { u, p };
}

function scottBandwidth(xs) {
  const n = xs.length;
  if (n < 2) {
    return { h: 0, degenerate: true, point: xs[0] ?? NaN };
  }
  const s = stddev(xs, true);
  if (!(s > 0)) {
    return { h: 0, degenerate: true, point: xs[0] };
  }
  return { h: n ** (-1 / 5) * s, degenerate: false, point: 0 };
}

export function kde(values, x) {
  const xs = finiteNumbers(values);
  if (xs.length === 0) {
    return NaN;
  }
  const { h, degenerate, point } = scottBandwidth(xs);
  if (degenerate) {
    return x === point ? 1 : 0;
  }
  let acc = 0;
  const invH = 1 / h;
  for (const v of xs) {
    const u = (x - v) * invH;
    acc += INV_SQRT_2PI * Math.exp(-0.5 * u * u);
  }
  return acc / (xs.length * h);
}

export function kdeGrid(values, grid) {
  return grid.map((x) => kde(values, x));
}

function erfinv(y) {
  if (!Number.isFinite(y) || y < -1 || y > 1) {
    return NaN;
  }
  if (y === -1) return -Infinity;
  if (y === 1) return Infinity;
  if (y === 0) return 0;
  const a = 0.147;
  const ln = Math.log(1 - y * y);
  const t = 2 / (PI * a) + 0.5 * ln;
  let x = Math.sign(y) * Math.sqrt(Math.sqrt(t * t - ln / a) - t);
  const twoOverSqrtPi = 2 / Math.sqrt(PI);
  for (let i = 0; i < 8; i++) {
    const err = erf(x) - y;
    const der = twoOverSqrtPi * Math.exp(-x * x);
    if (der === 0) break;
    x -= err / der;
  }
  return x;
}

export function normalQQ(values) {
  const sorted = sortedCopy(finiteNumbers(values));
  const n = sorted.length;
  const sample = sorted.slice();
  const theo = new Array(n);
  for (let i = 0; i < n; i++) {
    const p = (i + 1 - 0.375) / (n + 0.25);
    theo[i] = Math.sqrt(2) * erfinv(2 * p - 1);
  }
  return { sample, theo };
}

/** Empirical CDF: F_n(x) = (count of values <= x) / n. */
export function ecdf(values, x) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0) {
    return NaN;
  }
  let count = 0;
  for (const v of xs) {
    if (v <= x) {
      count += 1;
    }
  }
  return count / n;
}

/**
 * Pearson autocorrelation at integer lag, matching stats_acf:
 * sum_{t} (x_t-m)(x_{t+lag}-m) / sum (x_t-m)^2 with m = full-series mean.
 * lag 0 is 1 when variance > 0 (or when variance is 0).
 */
export function acf(values, lag) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0 || lag < 0 || lag >= n) {
    return NaN;
  }
  const m = mean(xs);
  let denom = 0;
  for (const v of xs) {
    const d = v - m;
    denom += d * d;
  }
  if (denom <= 0) {
    return lag === 0 ? 1 : NaN;
  }
  if (lag === 0) {
    return 1;
  }
  let numer = 0;
  for (let i = 0; i + lag < n; i++) {
    numer += (xs[i] - m) * (xs[i + lag] - m);
  }
  return numer / denom;
}

/**
 * Two-sample KS statistic: D = max_t |F_x(t) − F_y(t)| over pooled sample
 * values, with F(t) = (count of values <= t) / n. Requires both n >= 1.
 */
export function ks2samp(x, y) {
  const xs = finiteNumbers(x)
    .slice()
    .sort((a, b) => a - b);
  const ys = finiteNumbers(y)
    .slice()
    .sort((a, b) => a - b);
  const nx = xs.length;
  const ny = ys.length;
  if (nx < 1 || ny < 1) {
    return NaN;
  }
  let i = 0;
  let j = 0;
  let best = 0;
  while (i < nx || j < ny) {
    const t = i < nx && (j >= ny || xs[i] <= ys[j]) ? xs[i] : ys[j];
    while (i < nx && xs[i] <= t) {
      i += 1;
    }
    while (j < ny && ys[j] <= t) {
      j += 1;
    }
    const diff = Math.abs(i / nx - j / ny);
    if (diff > best) {
      best = diff;
    }
  }
  return best;
}

/**
 * Paired t-test: d_i = x_i − y_i, t = mean(d) / (s_d / sqrt(n)), df = n-1.
 * s_d is the sample standard deviation of d. Requires n >= 2.
 */
export function ttestRel(x, y) {
  const [xs, ys] = finitePairs(x, y);
  const n = Math.min(xs.length, ys.length);
  if (n < 2) {
    return { t: NaN, df: NaN };
  }
  const d = new Array(n);
  for (let i = 0; i < n; i++) {
    d[i] = xs[i] - ys[i];
  }
  const m = mean(d);
  const s = stddev(d, true);
  const df = n - 1;
  if (!(s > 0)) {
    return { t: m === 0 ? 0 : NaN, df };
  }
  return { t: m / (s / Math.sqrt(n)), df };
}

/** Normal density at x for N(mean, sd²). Returns 0 if sd <= 0. */
export function normalPdf(x, mean, sd) {
  if (!(sd > 0)) {
    return 0;
  }
  const z = (x - mean) / sd;
  return (INV_SQRT_2PI / sd) * Math.exp(-0.5 * z * z);
}

/** ACF for lags 0..maxLag inclusive. Requires maxLag < n. */
export function acfSeries(values, maxLag) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0 || maxLag < 0 || maxLag >= n) {
    return [];
  }
  const out = new Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    out[lag] = acf(xs, lag);
  }
  return out;
}

export function histogram(values, bins = 10) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n === 0 || bins < 1) {
    return { counts: [], min: NaN, max: NaN };
  }
  let min = xs[0];
  let max = xs[0];
  for (const x of xs) {
    if (x < min) min = x;
    if (x > max) max = x;
  }
  const counts = new Array(bins).fill(0);
  if (min === max) {
    counts[0] = n;
  } else {
    const width = (max - min) / bins;
    for (const x of xs) {
      let bin = Math.floor((x - min) / width);
      if (bin >= bins) bin = bins - 1;
      counts[bin] += 1;
    }
  }
  return { counts, min, max };
}

export function linspace(lo, hi, n) {
  if (n <= 1) {
    return [lo];
  }
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = lo + ((hi - lo) * i) / (n - 1);
  }
  return out;
}

/* Lanczos approximation for ln Γ(z), g = 7. */
function lgamma(z) {
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(PI / Math.sin(PI * z)) - lgamma(1 - z);
  }
  z -= 1;
  let x = p[0];
  for (let i = 1; i < p.length; i++) {
    x += p[i] / (z + i);
  }
  const t = z + 7.5;
  return 0.5 * Math.log(2 * PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a, b, x) {
  const maxIter = 300;
  const eps = 3e-14;
  const fpmin = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpmin) d = fpmin;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    h *= d * c;
    aa = -((a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function betai(a, b, x) {
  if (!(x > 0)) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x));
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

export function tCdf(t, df) {
  if (!(df > 0) || !Number.isFinite(df) || !Number.isFinite(t)) {
    return NaN;
  }
  const x = df / (df + t * t);
  const tail = 0.5 * betai(0.5 * df, 0.5, x);
  return t >= 0 ? 1 - tail : tail;
}

export function tCritical(conf, df) {
  if (!(conf > 0) || !(conf < 1) || !(df > 0) || !Number.isFinite(df)) {
    return NaN;
  }
  if (df > 1e6) return Math.SQRT2 * erfinv(conf);
  const target = 0.5 * (1 - conf);
  let low = 0,
    high = 1;
  while (tCdf(-high, df) > target) {
    high *= 2;
    if (!Number.isFinite(high * high)) return NaN;
  }
  for (let i = 0; i < 100; i++) {
    const mid = 0.5 * (low + high);
    if (mid === low || mid === high) break;
    if (tCdf(-mid, df) > target) low = mid;
    else high = mid;
  }
  return 0.5 * (low + high);
}

export function meanCi(values, confidence = 0.95) {
  const xs = finiteNumbers(values);
  const n = xs.length;
  if (n < 2) {
    return { mean: mean(xs), lo: NaN, hi: NaN };
  }
  const m = mean(xs);
  const s = stddev(xs, true);
  const tcrit = tCritical(confidence, n - 1);
  const half = (tcrit * s) / Math.sqrt(n);
  return { mean: m, lo: m - half, hi: m + half };
}

export function robustZ(values) {
  const xs = finiteNumbers(values);
  const s = summary(xs);
  const scale = MAD_SCALE * s.mad;
  if (scale === 0) {
    return xs.map(() => 0);
  }
  return xs.map((v) => (v - s.median) / scale);
}

/** Delimiter detection ignores quoted punctuation. Empty and duplicate
 * headers get unique names, even for keys like "__proto__". */
export function parseCsv(text, { preserveText = false, strictWidth = false } = {}) {
  const records = [];
  const raw = String(text).replace(/^\uFEFF/, "");
  let fields = [],
    field = "",
    quoted = false,
    delimiter = "";
  const finish = () => {
    fields.push(field.trim());
    field = "";
  };
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"' && (quoted || !field)) {
      if (quoted && raw[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (quoted) {
      field += c;
    } else if (c === "\n" || c === "\r") {
      if (fields.length || field.trim()) {
        finish();
        records.push(fields);
        fields = [];
      }
      field = "";
    } else if (c === delimiter || (!delimiter && ",;\t".includes(c))) {
      delimiter = c;
      finish();
    } else field += c;
  }
  if (quoted) throw new Error("The file ends inside a quoted field.");
  if (fields.length || field.trim()) {
    finish();
    records.push(fields);
  }

  const first = records[0] ?? [];
  if (strictWidth) {
    const bad = records.findIndex((row) => row.length !== first.length);
    if (bad !== -1) throw new Error("Check the number of fields in data row " + bad + ".");
  }
  const numeric = (s) => s !== "" && Number.isFinite(Number(s));
  const header = !first.some(numeric) && first.some(Boolean);
  const width = records.reduce((max, row) => Math.max(max, row.length), 0);
  const columns = Object.create(null);
  const counts = new Map();
  const headers = Array.from({ length: width }, (_, i) => {
    const base = (header && first[i]) || "column_" + (i + 1);
    let key = base,
      n = counts.get(base) ?? 2;
    while (key in columns) key = base + " (" + n++ + ")";
    counts.set(base, n);
    columns[key] = [];
    return key;
  });
  const rows = records.slice(Number(header)).map((fields) => {
    const row = Object.create(null);
    headers.forEach((key, i) => {
      const rawValue = fields[i] ?? "";
      row[key] = !preserveText && numeric(rawValue) ? Number(rawValue) : rawValue;
      columns[key].push(row[key]);
    });
    return row;
  });
  const numericColumns = headers.filter((h) => columns[h].some(Number.isFinite));
  return { headers, rows, columns, numericColumns };
}

export function numericColumn(columns, name) {
  return (columns[name] ?? []).filter(Number.isFinite);
}
