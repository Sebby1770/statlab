// A short-time spectrum of the same PCM that is played and saved. Average
// channel powers, since opposite phase can cancel an audible stereo note.
export function spectrogram(channels) {
  const n = 256, hop = 72, bins = 72;
  const frames = Math.ceil(channels[0].length / hop);
  const window = Float64Array.from({ length: n }, (_, i) =>
    0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  const coefficients = Float64Array.from({ length: bins }, (_, k) =>
    2 * Math.cos((2 * Math.PI * k) / n));
  const data = new Float32Array(frames * bins);
  const block = new Float64Array(n);
  for (let j = 0; j < frames; j++) {
    for (const samples of channels) {
      for (let i = 0; i < n; i++) block[i] = (samples[j * hop + i - n / 2] || 0) * window[i];
      for (let k = 0; k < bins; k++) {
        let a = 0, b = 0;
        const f = coefficients[k];
        for (let i = 0; i < n; i++) {
          const value = block[i] + f * a - b;
          b = a; a = value;
        }
        data[k * frames + j] += Math.max(0, a * a + b * b - f * a * b) / channels.length;
      }
    }
  }
  return { frames, bins, data, windowSize: n, hop };
}

export function drawSpectrum(canvas, plot) {
  const c = canvas.getContext("2d");
  const n = canvas.width = plot.frames;
  const h = canvas.height = 112;
  const image = c.createImageData(n, h);
  const ramp = [
    [3, 18, 31], [9, 39, 58], [14, 97, 112], [22, 185, 173],
    [126, 250, 202], [251, 204, 101], [255, 246, 210],
  ];
  for (let y = 0; y < h; y++) {
    // Compress the high frequencies to show both the notes and the clicks.
    const k = 1 + (plot.bins - 2) * ((h - 1 - y) / (h - 1)) ** 1.85;
    const lo = Math.floor(k), hi = Math.ceil(k), frac = k - lo;
    for (let x = 0; x < n; x++) {
      const power = (1 - frac) * plot.data[lo * n + x] + frac * plot.data[hi * n + x];
      const value = Math.max(0, Math.min(5.9999, (Math.log10(power + 1e-9) + 2.35) * 1.48));
      const index = Math.floor(value);
      const p = 4 * (y * n + x);
      for (let channel = 0; channel < 3; channel++) {
        const a = ramp[index][channel], b = ramp[index + 1][channel];
        image.data[p + channel] = a + (b - a) * (value - index);
      }
      image.data[p + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
}

export function drawTraces(canvas, engine, channels, analysis) {
  const c = canvas.getContext("2d");
  const width = canvas.width = 1320, height = canvas.height = 416;
  const left = 54, w = width - left;
  c.fillStyle = "#041322";
  c.fillRect(0, 0, width, height);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = c.strokeStyle = ["#f0ffff", "#50f3df", "#ffb45f", "#cdacff"][i];
    const y = (i + 0.5) * height / 4;
    c.font = "bold 28px monospace"; c.fillText(engine.receivers[i].id, 15, y + 9);
    c.beginPath();
    const samples = channels[i];
    for (let x = 0; x < w; x++) {
      const lo = Math.floor(x * samples.length / w);
      const hi = Math.floor((x + 1) * samples.length / w);
      const chunk = samples.subarray(lo, hi);
      c.moveTo(left + x, y + 100 * Math.min(...chunk));
      c.lineTo(left + x, y + 100 * Math.max(...chunk));
    }
    c.lineWidth = 1.2; c.stroke();
    for (const [j, event] of analysis.events.entries()) {
      const x = left + w * event.arrivals[i] / engine.seconds;
      c.fillStyle = j === 4 ? "#ffca75" : "#eeffffa0";
      c.fillRect(x, y - 44, 2, 88);
    }
  }
}
