// The inverse problem only receives four synchronous sample buffers. In particular,
// the analysis never sees the random seed, emission time, melody or source location.
export function acousticEngine() {
  const rate = 8000, seconds = 3.8, speed = 1500, width = 1200, height = 900;
  const hz = [220, 247, 262, 294, 330, 392, 440, 494];
  const receivers = [
    { id: "A", x: 0.17, y: 0.24 },
    { id: "B", x: 0.84, y: 0.21 },
    { id: "C", x: 0.8, y: 0.77 },
    { id: "D", x: 0.16, y: 0.74 },
  ];
  const tau = 2 * Math.PI;
  const limit = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const round = (v, places = 3) => +v.toFixed(places);
  const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const rms = (values) => Math.sqrt(mean(values.map((v) => v * v)));
  const lags = (values) => values.slice(1).map((v) => v - values[0]);
  const times = ({ x, y }) => receivers.map((r) =>
    Math.hypot(width * (x - r.x), height * (y - r.y)) / speed);
  function randomSequence(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state + 0.5) / 4294967296;
    };
  }

  // The call starts each note with a brief rising click. Match it by sliding this
  // reference across the recording. It occupies a different band from the vowels.
  const click = Float32Array.from({ length: 208 }, (_, i) => {
    const t = i / rate;
    return Math.sin(tau * (1270 + 28000 * t) * t) * Math.sin(Math.PI * i / 208) ** 2;
  });
  function voice(note) {
    return Float32Array.from({ length: rate * 0.49 }, (_, i) => {
      const t = i / rate, delay = Math.max(0, t - 0.018);
      const envelope = (1 - Math.exp(-36 * delay)) * Math.cos(Math.PI * delay) ** 2;
      const angle = tau * hz[note] * (delay - 0.0021 * (1 - Math.exp(-21 * delay))) +
        0.37 * Math.sin(tau * delay * 5);
      return 0.22 * (click[i] || 0) + envelope *
        (0.46 * Math.sin(angle) + 0.13 * Math.sin(2 * angle + t) + 0.04 * Math.sin(3 * angle));
    });
  }
  function simulate(seed, motif = null) {
    const random = randomSequence((seed ^ 0x5eabed) >>> 0);
    const point = { x: 0.27 + random() * 0.46, y: 0.3 + random() * 0.4 };
    const start = 0.125 + random() * 0.09;
    const pattern = Array.from({ length: 5 }, () => Math.floor(random() * hz.length));
    const notes = Array.isArray(motif) && motif.length === 5 &&
      motif.every((v) => Number.isInteger(v) && v >= 0 && v < hz.length)
      ? [...motif] : pattern;
    const tones = notes.map(voice);
    const emitted = notes.map((_, i) => start + i * 0.548 + random() * 0.018);
    const channels = times(point).map((transit) => {
      const samples = new Float32Array(seconds * rate);
      let ice = 0;
      const low = 35 + random() * 15;
      for (let j = 0; j < samples.length; j++) {
        ice = 0.945 * ice + 0.022 * (random() - 0.5);
        samples[j] = ice + 0.018 * Math.sin(tau * low * j / rate) + 0.052 * (random() - 0.5);
      }
      const gain = 0.91 - transit * 0.64;
      const echo = Math.round((0.042 + random() * 0.13) * rate);
      for (let i = 0; i < tones.length; i++) {
        const arrive = Math.round(rate * (emitted[i] + transit + (random() - 0.5) * 0.0035));
        for (let k = 0; k < tones[i].length; k++) {
          const j = arrive + k;
          const v = gain * tones[i][k];
          samples[j] += v;
          if (j + echo < samples.length) samples[j + echo] += 0.19 * v;
        }
      }
      return samples;
    });
    return { channels, truth: { ...point, notes, emitted } };
  }

  function detect(samples) {
    const response = new Float32Array(samples.length - click.length + 1);
    for (let j = 0; j < response.length; j++) {
      let dot = 0;
      for (let k = 0; k < click.length; k++) dot += click[k] * samples[j + k];
      response[j] = dot;
    }
    const hits = [];
    // Suppress nearby copies of the same attack, including the quieter reflection.
    for (let i = 0; i < 5; i++) {
      let peak = 0;
      for (let j = 1; j < response.length; j++) if (response[j] > response[peak]) peak = j;
      if (response[peak] < 3 || peak + rate * 0.32 >= samples.length)
        throw new Error("Could not resolve five clicks.");
      hits.push(peak);
      response.fill(0, Math.max(0, peak - rate * 0.32), peak + rate * 0.32);
    }
    return hits.sort((a, b) => a - b);
  }
  function energy(samples, start, f) {
    // Complex projection of a Hann-windowed quarter second of the vowel.
    let sin = 0, cos = 0;
    const n = rate / 4;
    for (let k = 0; k < n; k++) {
      const value = samples[start + k] * (0.5 - 0.5 * Math.cos(tau * k / n));
      sin += value * Math.sin(tau * f * k / rate);
      cos += value * Math.cos(tau * f * k / rate);
    }
    return sin * sin + cos * cos;
  }
  function observe(channels) {
    if (channels.length !== receivers.length || channels.some(
      (c) => c.length !== seconds * rate || !c.every(Number.isFinite)))
      throw new Error("Expected four synchronous recordings.");
    const onsets = channels.map(detect);
    const events = onsets[0].map((_, i) => {
      const arrivals = onsets.map((row) => row[i] / rate);
      const energyByPitch = hz.map((f) => mean(channels.map(
        (c, j) => energy(c, onsets[j][i] + 0.06 * rate, f))));
      const note = energyByPitch.indexOf(Math.max(...energyByPitch));
      return { arrivals, differences: lags(arrivals), note };
    });
    // Keep the final attack completely separate until we have a position.
    const train = events.slice(0, 4);
    const observed = events[0].differences.map((_, i) =>
      mean(train.map((event) => event.differences[i])));
    return { events, observed, notes: events.map((e) => e.note) };
  }

  function score(observed, point) {
    const predicted = lags(times(point));
    const residuals = predicted.map((t, i) => t - observed[i]);
    // Subtracting the mean is equivalent to fitting an unknown common emission
    // time. It removes the arbitrary choice of A as the chart's reference.
    const all = [0, ...residuals];
    const offset = mean(all);
    const error = rms(all.map((v) => v - offset));
    return { predicted, residuals, error };
  }
  function solve({ observed, events }) {
    let best = null;
    // Survey a 20 m grid, refining fivefold around its minimum at every step.
    for (let step = 20; step >= 0.03; step /= 5) {
      const x0 = best ? Math.round((best.x * width) / step) - 6 : 0;
      const y0 = best ? Math.round((best.y * height) / step) - 6 : 0;
      const x1 = best ? x0 + 12 : width / step;
      const y1 = best ? y0 + 12 : height / step;
      for (let i = x0; i <= x1; i++) {
        for (let j = y0; j <= y1; j++) {
          const p = { x: i * step / width, y: j * step / height };
          if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) continue;
          const { error } = score(observed, p);
          if (!best || error < best.error) best = { ...p, error };
        }
      }
    }
    const point = { x: round(best.x, 6), y: round(best.y, 6) };
    const holdout = score(events[4].differences, point);
    // A consistency score, not a probability or a confidence interval.
    const confidence = round(1 / (1 + (holdout.error / 0.008) ** 2), 6);
    return { ...point, ...score(observed, point), holdout, confidence };
  }

  // Delay-and-sum beamforming. Align on a proposed pin, without using the fitted
  // arrivals. A wrong pin deliberately smears the chords across the stereo field.
  function mix(channels, point, mode) {
    const selected = receivers.findIndex((r) => r.id === mode);
    if (selected >= 0) return [channels[selected]];
    const travel = times(point);
    const first = Math.min(...travel);
    const shift = travel.map((t) => mode === "focus" ? Math.round((t - first) * rate) : 0);
    const gains = [[0.44, 0.12, 0.12, 0.44], [0.12, 0.44, 0.44, 0.12]];
    return gains.map((weights) => {
      const data = new Float32Array(channels[0].length);
      for (const [i, channel] of channels.entries()) {
        for (let k = 0; k < data.length - shift[i]; k++)
          data[k] += channel[k + shift[i]] * weights[i];
      }
      return data;
    });
  }
  function wav(channels) {
    const count = channels.length, size = 2 * count * channels[0].length;
    const bytes = new Uint8Array(44 + size);
    const out = new DataView(bytes.buffer);
    const tag = (offset, text) => [...text].forEach((c, i) => out.setUint8(offset + i, c.charCodeAt(0)));
    tag(0, "RIFF");
    out.setUint32(4, 36 + size, true);
    tag(8, "WAVEfmt ");
    out.setUint32(16, 16, true);
    out.setUint16(20, 1, true);
    out.setUint16(22, count, true);
    out.setUint32(24, rate, true);
    out.setUint32(28, rate * count * 2, true);
    out.setUint16(32, count * 2, true);
    out.setUint16(34, 16, true);
    tag(36, "data");
    out.setUint32(40, size, true);
    for (let i = 0; i < channels[0].length; i++) {
      for (let c = 0; c < count; c++)
        out.setInt16(44 + 2 * (count * i + c), Math.round(32767 * limit(channels[c][i], -1, 1)), true);
    }
    return bytes;
  }
  function csv(channels) {
    const rows = ["sample,time_s,A,B,C,D"];
    for (let i = 0; i < channels[0].length; i++)
      rows.push([i, (i / rate).toFixed(6), ...channels.map((c) => c[i].toPrecision(9))].join(","));
    return rows.join("\n") + "\n";
  }
  return { simulate, observe, score, solve, times, mix, wav, csv, randomSequence, limit,
    hz, receivers, rate, seconds, speed, width, height };
}
