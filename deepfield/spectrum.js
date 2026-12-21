/**
 * Synthetic transmission-spectroscopy experiment. The generator knows
 * the input amplitudes. All fits see only calibrated columns, readings
 * and per-channel uncertainty. The units of depth are ppm of stellar flux.
 */
export function spectrumEngine() {
  // Broad pedagogical bands, not line lists. Each triple is a center
  // and Gaussian width in micrometers, followed by relative height.
  const molecules = [
    {
      key: "H2O",
      formula: "H₂O",
      name: "Water vapor",
      color: "#6ddadd",
      bands: [
        [0.94, 0.035, 0.26],
        [1.13, 0.042, 0.33],
        [1.4, 0.066, 0.84],
        [1.9, 0.075, 0.71],
        [2.7, 0.1, 1],
      ],
    },
    {
      key: "CO2",
      formula: "CO₂",
      name: "Carbon dioxide",
      color: "#ffb669",
      bands: [
        [2.01, 0.053, 0.22],
        [2.7, 0.069, 0.42],
        [4.3, 0.097, 1],
      ],
    },
    {
      key: "CH4",
      formula: "CH₄",
      name: "Methane",
      color: "#b39aff",
      bands: [
        [1.15, 0.046, 0.18],
        [1.4, 0.05, 0.22],
        [1.7, 0.062, 0.43],
        [2.3, 0.074, 0.57],
        [3.3, 0.098, 1],
      ],
    },
    {
      key: "O2",
      formula: "O₂",
      name: "Oxygen",
      color: "#90b9ff",
      bands: [
        [0.69, 0.021, 0.32],
        [0.76, 0.028, 1],
        [1.27, 0.046, 0.61],
      ],
    },
    {
      key: "NH3",
      formula: "NH₃",
      name: "Ammonia",
      color: "#eca6c7",
      bands: [
        [1.5, 0.061, 0.37],
        [2, 0.055, 0.5],
        [2.3, 0.064, 0.47],
        [3, 0.082, 1],
      ],
    },
    {
      key: "CO",
      formula: "CO",
      name: "Carbon monoxide",
      color: "#c3e686",
      bands: [[4.64, 0.085, 1]],
    },
  ];
  const channels = 221;
  const wave = Array.from({ length: channels }, (_, i) => (60 + 2 * i) / 100);
  const keys = molecules.map((g) => g.key);
  const templates = molecules.map((g) =>
    wave.map((x) =>
      g.bands.reduce(
        (y, [mu, width, height]) => y + height * Math.exp(-0.5 * ((x - mu) / width) ** 2),
        0,
      ),
    ),
  );
  const columns = [wave.map(() => 1), wave.map((x) => x - 2.8), ...templates];

  function source(seed, index, depth) {
    if (
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff ||
      ![0, 1].includes(index) ||
      !Number.isFinite(depth) ||
      depth <= 0 ||
      depth >= 1
    )
      throw new Error("Invalid planet");
    let state = (seed ^ (index ? 0x593e00c1 : 0xce47d4a9)) >>> 0;
    const rand = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let z = Math.imul(state ^ (state >>> 15), 1 | state);
      z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
      return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
    const normal = () =>
      Math.sqrt(-2 * Math.log(rand() || 2 ** -33)) * Math.cos(2 * Math.PI * rand());
    const ids = keys.map((_, i) => i);
    for (let i = ids.length - 1; i >= 2; i--) {
      const j = 1 + Math.floor(rand() * i);
      const swap = ids[i];
      ids[i] = ids[j];
      ids[j] = swap;
    }
    const amplitudes = keys.map(() => 0);
    // Link apparent spectral size to the white-light transit fit.
    const scale = Math.sqrt(depth / 0.01);
    amplitudes[0] = scale * (95 + 62 * rand());
    amplitudes[ids[1]] = scale * (110 + 62 * rand());
    amplitudes[ids[2]] = scale * (52 + 29 * rand());
    amplitudes[ids[3]] = scale * (17 + 22 * rand());
    const baseline = depth * 1e6,
      slope = (rand() - 0.5) * 19;
    const truth = wave.map(
      (_, i) =>
        baseline +
        slope * columns[1][i] +
        amplitudes.reduce((s, a, k) => s + a * templates[k][i], 0),
    );
    const readNoise = wave.map((x) => 119 + 18 * (x - 2.5) ** 2 + 16 * rand());
    // Independent one-minute draws are nested, so adding another minute
    // retains the first N measurements. A fixed calibration offset per
    // wavelength sets a floor and is shared across the entire stack.
    const floor = 9;
    const calibration = wave.map(() => floor * normal());
    const sums = [wave.map(() => 0)];
    for (let t = 1; t <= 60; t++) sums.push(sums[t - 1].map((x) => x + normal()));
    return { seed, index, baseline, truth, amplitudes, slope, readNoise, floor, calibration, sums };
  }

  function observe(src, target, exposure) {
    const k = keys.indexOf(target);
    if (
      k === -1 ||
      !Number.isInteger(exposure) ||
      exposure < 60 ||
      exposure > 3600 ||
      exposure % 60
    )
      throw new Error("Select a molecular template and 1 to 60 whole minutes.");
    const minutes = exposure / 60;
    const mean = templates[k].reduce((a, b) => a + b, 0) / channels;
    const share = templates[k].map((v) => 0.75 + (0.25 * v) / mean);
    const sigma = share.map((s, i) =>
      Math.hypot(src.floor, src.readNoise[i] / Math.sqrt(minutes * s)),
    );
    const depth = src.truth.map(
      (v, i) =>
        v +
        src.calibration[i] +
        (src.readNoise[i] * src.sums[minutes][i]) / (minutes * Math.sqrt(share[i])),
    );
    return { depth, sigma, share };
  }

  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  // Whiten by measured standard deviations. Modified Gram–Schmidt with
  // reorthogonalization gives X/sigma = QR. Solve triangular systems for
  // coefficients and rows of R^-1, whose norms are their standard errors.
  function fit(depth, sigma, omit = -1, parity = -1) {
    if (
      depth.length !== channels ||
      sigma.length !== channels ||
      depth.some((x) => !Number.isFinite(x)) ||
      sigma.some((x) => !Number.isFinite(x) || x <= 0)
    )
      throw new Error("Invalid channel data.");
    const rows = wave.map((_, i) => i).filter((i) => parity < 0 || i % 2 === parity);
    const use = columns.filter((_, j) => omit < 0 || j !== omit + 2);
    const n = use.length,
      q = [],
      r = use.map(() => Array(n).fill(0));
    const y = rows.map((i) => depth[i] / sigma[i]);
    for (let j = 0; j < n; j++) {
      const v = rows.map((i) => use[j][i] / sigma[i]);
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 0; k < j; k++) {
          const a = dot(v, q[k]);
          r[k][j] += a;
          for (let t = 0; t < v.length; t++) v[t] -= a * q[k][t];
        }
      }
      r[j][j] = Math.sqrt(dot(v, v));
      if (!(r[j][j] > 0)) throw new Error("Degenerate template fit");
      q.push(v.map((x) => x / r[j][j]));
    }
    function solve(b) {
      const x = b.slice();
      for (let j = n - 1; j >= 0; j--) {
        for (let k = j + 1; k < n; k++) x[j] -= r[j][k] * x[k];
        x[j] /= r[j][j];
      }
      return x;
    }
    const beta = solve(q.map((v) => dot(v, y)));
    const inverse = use.map((_, i) => solve(use.map((_, j) => Number(i === j))));
    const se = use.map((_, j) => Math.sqrt(inverse.reduce((sum, col) => sum + col[j] ** 2, 0)));
    const curve = wave.map((_, i) => use.reduce((s, c, j) => s + beta[j] * c[i], 0));
    const chi2 = rows.reduce((s, i) => s + ((depth[i] - curve[i]) / sigma[i]) ** 2, 0);
    return { beta, se, curve, chi2, dof: rows.length - n };
  }

  function analyze({ depth, sigma }, target) {
    const k = keys.indexOf(target);
    if (k < 0) throw new Error("Unknown molecule");
    const full = fit(depth, sigma);
    const without = fit(depth, sigma, k);
    const halves = [fit(depth, sigma, -1, 0), fit(depth, sigma, -1, 1)];
    const stats = molecules.map((gas, i) => {
      const j = i + 2,
        amplitude = full.beta[j],
        se = full.se[j];
      const z = halves.map((m) => m.beta[j] / m.se[j]);
      // Conservative screen: use the weaker signed split, a Gaussian
      // exponential tail bound, and six opportunities per fixed scan.
      const weakest = Math.max(0, Math.min(...z));
      const confidence = Math.max(0, 1 - 6 * Math.exp(-0.5 * weakest ** 2));
      return { ...gas, amplitude, se, z, confidence, detected: confidence >= 0.95 };
    });
    const selected = stats[k];
    return {
      full,
      without,
      stats,
      selected,
      gases: stats.filter((g) => g.detected).map((g) => g.key),
      deltaChi2: Math.max(0, without.chi2 - full.chi2),
    };
  }
  function run(src, target, exposure) {
    const data = observe(src, target, exposure);
    const fit = analyze(data, target);
    const record = { target, exposure, gases: fit.gases, confidence: fit.selected.confidence };
    return {
      wave,
      baseline: src.baseline,
      template: templates[keys.indexOf(target)],
      ...data,
      ...fit,
      record,
    };
  }
  function csv(result) {
    const rows = [
      "wavelength_um,transit_depth_ppm,sigma_ppm,full_fit_ppm,without_" +
        result.record.target +
        "_ppm,target_template,relative_weight",
    ];
    wave.forEach((x, i) =>
      rows.push(
        [
          x,
          result.depth[i],
          result.sigma[i],
          result.full.curve[i],
          result.without.curve[i],
          result.template[i],
          result.share[i],
        ].join(","),
      ),
    );
    return rows.join("\r\n") + "\r\n";
  }
  return { molecules, keys, wave, templates, source, observe, analyze, run, csv };
}
