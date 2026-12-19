/** Descriptive standardization for counts of converted visitors.
 * A single function keeps the same calculations in the interactive export.
 * Rates are fractions. Differences are B minus A. */
export function mixEngine() {
  function compare(a, n, b, m) {
    const cross = BigInt(b) * BigInt(n) - BigInt(a) * BigInt(m);
    return cross > 0n ? 1 : cross < 0n ? -1 : 0;
  }

  function normalize(weights) {
    if (!weights.length || !weights.every((v) => Number.isFinite(v) && v >= 0))
      throw new Error("Every audience weight must be a finite, nonnegative number.");
    const scale = weights.reduce((a, b) => Math.max(a, b), 0);
    if (!scale) throw new Error("At least one segment needs a positive weight.");
    const sum = weights.reduce((a, b) => a + b / scale, 0);
    return weights.map((v) => v / scale / sum);
  }

  function reallocate(weights, index, value) {
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1 ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= weights.length
    )
      throw new Error("Invalid segment or share.");
    if (weights.length === 1) return [1];
    const other = weights.reduce((sum, w, i) => (i === index ? sum : sum + w), 0);
    return weights.map((w, i) =>
      i === index ? value : (1 - value) * (other ? w / other : 1 / (weights.length - 1)),
    );
  }

  function study(rows) {
    if (!rows.length) throw new Error("Add a row for each segment.");
    const seen = new Set();
    let totalA = 0,
      totalB = 0,
      convertedA = 0,
      convertedB = 0;
    const groups = rows.map(({ segment, aTotal, aConversions, bTotal, bConversions }, i) => {
      const name = String(segment ?? "").trim();
      if (!name || seen.has(name))
        throw new Error("Use a unique, nonempty label for segment " + (i + 1) + ".");
      seen.add(name);
      for (const [variant, n, k] of [
        ["A", aTotal, aConversions],
        ["B", bTotal, bConversions],
      ]) {
        if (!Number.isSafeInteger(n) || n <= 0 || !Number.isSafeInteger(k) || k < 0 || k > n)
          throw new Error(
            name +
              " · " +
              variant +
              " needs a positive visitor count and a whole number of conversions between zero and that count.",
          );
      }
      totalA += aTotal;
      totalB += bTotal;
      convertedA += aConversions;
      convertedB += bConversions;
      const rateA = aConversions / aTotal,
        rateB = bConversions / bTotal;
      return {
        segment: name,
        aTotal,
        aConversions,
        bTotal,
        bConversions,
        rateA,
        rateB,
        direction: compare(aConversions, aTotal, bConversions, bTotal),
        gap: rateB - rateA,
      };
    });
    if (!Number.isSafeInteger(totalA) || !Number.isSafeInteger(totalB))
      throw new Error("The visitor total exceeds the safe integer limit.");
    const observedA = convertedA / totalA,
      observedB = convertedB / totalB;
    const direction = compare(convertedA, totalA, convertedB, totalB);
    const unanimous = groups.every((g) => g.direction === groups[0].direction)
      ? groups[0].direction
      : 0;
    const reversal = groups.length >= 2 && unanimous * direction === -1;
    const weights = {
      pooled: normalize(groups.map((g) => g.aTotal + g.bTotal)),
      equal: groups.map(() => 1 / groups.length),
      a: groups.map((g) => g.aTotal / totalA),
      b: groups.map((g) => g.bTotal / totalB),
    };
    return {
      groups,
      totalA,
      totalB,
      convertedA,
      convertedB,
      observedA,
      observedB,
      observedGap: observedB - observedA,
      direction,
      unanimous,
      reversal,
      weights,
    };
  }

  function adjust(study, weights = study.weights.pooled, progress = 1) {
    if (
      weights.length !== study.groups.length ||
      !Number.isFinite(progress) ||
      progress < 0 ||
      progress > 1
    )
      throw new Error("Use one weight per segment and an alignment between zero and one.");
    const target = normalize(weights);
    let adjustedA = 0,
      adjustedB = 0;
    const groups = study.groups.map((g, i) => {
      const weight = target[i],
        shareA = study.weights.a[i],
        shareB = study.weights.b[i];
      adjustedA += g.rateA * weight;
      adjustedB += g.rateB * weight;
      return {
        ...g,
        shareA,
        shareB,
        weight,
        contribution: g.gap * weight,
        audienceEffect: g.rateB * (shareB - weight) - g.rateA * (shareA - weight),
      };
    });
    const adjustedGap = adjustedB - adjustedA;
    const { observedGap, observedA, observedB } = study;
    const effect = observedGap - adjustedGap;
    // Only report an interior crossing. A tie at either endpoint is not a switch.
    const crossing =
      observedGap * adjustedGap < 0 && Math.abs(adjustedGap) > 1e-14 ? observedGap / effect : null;
    const currentA = observedA + progress * (adjustedA - observedA);
    const currentB = observedB + progress * (adjustedB - observedB);
    return {
      ...study,
      groups,
      target,
      adjustedA,
      adjustedB,
      adjustedGap,
      audienceEffect: effect,
      crossing,
      progress,
      currentA,
      currentB,
      currentGap: currentB - currentA,
    };
  }
  return { study, adjust, normalize, reallocate };
}
