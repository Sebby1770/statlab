/**
 * Generate the observation schedule, not the search result. Only times,
 * normalized fluxes and scan bounds enter the StatLab search.
 */
export function campaignModel(engine) {
  const tau = 2 * Math.PI;
  function randomSequence(seed) {
    let x = seed >>> 0;
    return () => {
      x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
      return (x + 0.5) / 4294967296;
    };
  }
  // Area of intersection between circles of radii 1 and k, divided by π.
  function blocked(z, k) {
    if (z >= 1 + k) return 0;
    if (z <= 1 - k) return k * k;
    const angle = (x) => Math.acos(Math.max(-1, Math.min(1, x)));
    const a = angle((z * z + 1 - k * k) / (2 * z));
    const b = angle((z * z + k * k - 1) / (2 * z * k));
    return (a + k * k * b - z * Math.sin(a)) / Math.PI;
  }
  function simulate(seed) {
    const random = randomSequence(seed);
    // Separate chords keep the two silhouettes disjoint even when the two
    // transits occur simultaneously. Both lengths scale with period^(2/3).
    const inner = 2.76 + 0.77 * random(),
      outer = inner * (1.535 + 0.27 * random());
    const length = 6.7 + random() * 0.6;
    const orbits = [inner, outer].map((period, i) => ({
      period,
      epoch: period * (0.08 + 0.84 * random()),
      axis: length * Math.pow(period / 3, 2 / 3),
      radius: i ? 0.072 + 0.017 * random() : 0.111 + 0.024 * random(),
      impact: i ? 0.29 : -0.24,
    }));
    const rows = [];
    const sigma = 0.0017 + 0.0008 * random();
    for (let i = 0; i <= 4608; i++) {
      const t = i / 96;
      if (
        i > 0 &&
        i < 4608 &&
        ((t > 13.38 && t < 13.94) || (t > 33.1 && t < 33.47) || random() < 0.06)
      )
        continue;
      let y = 1 + sigma * Math.sqrt(-2 * Math.log(random())) * Math.cos(tau * random());
      for (const o of orbits) {
        const phase = (tau * (t - o.epoch)) / o.period;
        if (Math.cos(phase) <= 0) continue;
        const distance = Math.hypot(o.axis * Math.sin(phase), o.impact * Math.cos(phase));
        y -= blocked(distance, o.radius);
      }
      rows.push([+t.toFixed(9), +y.toFixed(10)]);
    }
    return { seed, rows, min: 1, max: 8, orbits, sigma };
  }
  function search(campaign, first = null) {
    // Pad both edges by two phase bins. A box fit can miss partial ingress
    // and egress, leaving a spurious residual at the first period.
    const exclusion = first
      ? {
          ...first.fit,
          start: (first.fit.start + engine.bins - 2) % engine.bins,
          width: first.fit.width + 4,
        }
      : null;
    const data = engine.prepare(campaign, exclusion ? [exclusion] : []);
    const scan = engine.search(data);
    const analysis = engine.analyze(data, scan.best);
    const { train, test, fit, points, events } = analysis;
    const repeats = events.filter((e) => !e.test).length;
    const held = events.filter((e) => e.test);
    const supports = test.depth !== null && test.se !== null && test.depth > 2 * test.se;
    return {
      ...analysis,
      exclusion,
      grid: scan.grid,
      peaks: scan.peaks,
      repeats,
      held,
      supports,
      masked: points.length - train.inside - train.outside - test.inside - test.outside,
      next:
        analysis.epoch + (Math.floor((data.span - analysis.epoch) / fit.period) + 1) * fit.period,
    };
  }
  function record(name, index, signal, image) {
    return {
      index,
      name: name + (index ? " c" : " b"),
      period: signal.fit.period,
      depth: signal.train.depth,
      duration: signal.duration * 24,
      holdout: signal.test.depth,
      repeats: signal.repeats,
      image,
    };
  }
  function seedFor(name) {
    let h = 2166136261;
    for (const c of name.trim().normalize("NFC").toLowerCase())
      h = Math.imul(h ^ c.codePointAt(0), 16777619);
    return h >>> 0;
  }
  return { seedFor, randomSequence, blocked, simulate, search, record };
}
