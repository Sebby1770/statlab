export function spectrumPlot() {
  function screen(canvas, willReadFrequently = false) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const c = canvas.getContext("2d", { willReadFrequently });
    c.scale(ratio, ratio);
    return { c, w, h };
  }

  // A textured, backlit limb. This illustration deliberately has no role in the fit.
  let cached;
  function horizon(canvas, state) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const key = [w, h, state.index, state.seed, devicePixelRatio].join("/");
    if (cached === key || w < 10 || h < 10) return;
    cached = key;
    const { c } = screen(canvas, true);
    let seed = state.seed ^ state.index;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sky = c.createLinearGradient(0, 0, w, h * 0.1);
    sky.addColorStop(0, "#040710");
    sky.addColorStop(0.55, "#142438");
    sky.addColorStop(1, "#0c1526");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const glow = (x, y, r, colors) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      colors.forEach(([k, v]) => g.addColorStop(k, v));
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    };
    for (let i = 0; i < (w * h) / 320; i++) {
      c.fillStyle = "rgba(221,240,255," + (0.18 + rand() * 0.77) + ")";
      c.beginPath();
      c.arc(w * rand(), h * rand(), 0.24 + rand() ** 5 * 1.05, 0, Math.PI * 2);
      c.fill();
    }
    const r = w * 0.94,
      xc = w * 0.408,
      yc = r + h * 0.34;
    const rim = (x) => yc - Math.sqrt(r * r - (x - xc) ** 2);
    const sx = w * 0.704,
      sy = rim(sx) - 0.01 * h;
    glow(sx, sy, w * 0.55, [
      [0, "#fff6df"],
      [0.07, "#ffb275ef"],
      [0.15, "#ff72407f"],
      [0.34, "#e75b312d"],
      [1, "#c7591800"],
    ]);
    c.save();
    c.translate(sx, sy);
    c.scale(1, 0.014);
    glow(0, 0, w * 0.58, [
      [0, "white"],
      [0.08, "#fff0cfba"],
      [1, "#ffc09500"],
    ]);
    c.restore();

    const halo = c.createRadialGradient(xc, yc, r * 0.98, xc, yc, r * 1.17);
    const tint = state.index ? "#c797ff" : "#4dcfe6";
    for (const [k, color] of [
      [0, "#fff"],
      [0.105, "#efffff"],
      [0.113, tint],
      [0.17, tint + "87"],
      [0.37, tint + "2c"],
      [1, tint + "00"],
    ])
      halo.addColorStop(k, color);
    c.globalCompositeOperation = "screen";
    c.fillStyle = halo;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "source-over";

    // Project cloud filaments onto a sphere using a seeded 2D noise lattice.
    const noise = Float32Array.from({ length: 65536 }, () => rand());
    const sample = (x, y) => {
      const a = Math.floor(x),
        b = Math.floor(y);
      const dx = x - a,
        dy = y - b;
      const row = (v) =>
        noise[((v & 255) << 8) + (a & 255)] * (1 - dx) +
        noise[((v & 255) << 8) + ((a + 1) & 255)] * dx;
      return row(b) * (1 - dy) + row(b + 1) * dy;
    };
    const W = canvas.width,
      H = canvas.height,
      pixels = c.getImageData(0, 0, W, H);
    const data = pixels.data,
      scale = w / W;
    for (let i = 0; i < W; i++) {
      const x = i * scale;
      const light = Math.exp(-(((x - sx) / (0.21 * w)) ** 2));
      const side = Math.max(0, x / w - 0.14);
      for (let j = Math.max(0, Math.floor(rim(x) / scale)); j < H; j++) {
        const y = j * scale;
        const distance = r - Math.sqrt((x - xc) ** 2 + (y - yc) ** 2);
        if (distance < 0) continue;
        const u = (x - xc) / r,
          v = Math.sqrt(distance / r);
        const a = u * 19,
          b = 33 * v + u * 3;
        const drift = sample(a * 0.56, b * 0.28) * 4 + sample(a, b) * 0.96;
        const clouds =
          sample(a, b + drift) * 0.47 +
          sample(a * 2.6, (b + drift) * 3) * 0.24 +
          sample(a * 6, b * 8 + drift * 6) * 0.16 +
          sample(a * 15, 16 * b) * 0.1 +
          rand() * 0.03;
        const trail = Math.exp(-v * 7.4);
        const glow = trail * (0.22 + 0.76 * light + 0.33 * side);
        const mist = clouds ** 2 * (0.36 + trail) * (0.1 + light + 0.72 * side);
        const boundary = Math.max(0, 1 - distance / (0.003 * w));
        const k = (j * W + i) * 4;
        data[k] = 5 + (state.index ? 149 : 38) * glow + 153 * mist + 142 * boundary;
        data[k + 1] = 10 + (state.index ? 80 : 124) * glow + 175 * mist + 153 * boundary;
        data[k + 2] = 19 + 183 * glow + 181 * mist + 176 * boundary;
      }
    }
    c.putImageData(pixels, 0, 0);
    c.globalCompositeOperation = "screen";
    glow(sx, sy, 0.132 * w, [
      [0, "#fff"],
      [0.16, "#fff3cd"],
      [0.36, "#ff9754a6"],
      [1, "#ff7d3900"],
    ]);
    for (let i = 0; i < 64; i++) {
      const t = rand() * Math.PI * 2,
        l = w * (0.01 + rand() ** 3 * 0.16);
      c.strokeStyle = "#fff9df28";
      c.lineWidth = rand() * 1.1;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + Math.cos(t) * l, sy + Math.sin(t) * l);
      c.stroke();
    }
    c.globalCompositeOperation = "source-over";
    const shadow = c.createLinearGradient(0, 0, 0, h);
    shadow.addColorStop(0, "#03091538");
    shadow.addColorStop(0.42, "#03091500");
    shadow.addColorStop(1, "#060b14be");
    c.fillStyle = shadow;
    c.fillRect(0, 0, w, h);
  }

  const bounds = (w) => (w < 500 ? [31, w - 9] : [48, w - 16]);
  function plot(c, w, h, scan, probe = null, showOmission = true) {
    const { wave, depth, baseline, sigma, template, full, without, selected } = scan;
    const small = w < 500;
    const [left, right] = bounds(w);
    const top = 24,
      bottom = h - 39;
    const limits = depth.map((v, i) => v - baseline);
    const high = Math.max(...limits.map((v, i) => v + sigma[i]));
    const low = Math.min(...limits.map((v, i) => v - sigma[i]));
    const gap =
      [25, 50, 100, 200, 300, 500, 1000, 2000].find(
        (n) => n >= (high - low) / Math.max(4, (bottom - top) / 42),
      ) || 3000;
    const lo = Math.floor(low / gap) * gap,
      hi = Math.ceil(high / gap) * gap;
    const x = (i) => left + ((right - left) * i) / 220;
    const y = (v) => bottom - ((v - lo) * (bottom - top)) / (hi - lo);
    const line = (x1, y1, x2, y2, color, width = 1) => {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    };
    const label = (t, x, y, align = "left", color = "#a6b6c9") => {
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(t, x, y);
    };
    c.font = (small ? 9 : 11) + "px ui-monospace,monospace";
    label("Excess depth · ppm", 0, 13);
    label("Wavelength · μm", right, 13, "right");
    for (let n = lo; n <= hi; n += gap) {
      label(n, left - 6, y(n) + 3, "right");
      line(left, y(n), right, y(n), n === 0 ? "#3f5269" : "#1d2a39");
    }
    const dx = x(1) - left;
    for (let i = 0; i < wave.length; i++) {
      c.fillStyle = selected.color;
      c.globalAlpha = 0.19 * template[i];
      c.fillRect(x(i) - dx / 2, top, dx + 0.4, bottom - top);
      c.globalAlpha = 1;
      c.fillStyle = "hsl(" + (265 - (265 * i) / 220) + ",84%,65%)";
      c.fillRect(x(i) - dx / 2, bottom + 6, dx + 0.6, 9);
      const attenuation = (full.curve[i] - full.beta[0] - full.beta[1] * (wave[i] - 2.8)) / 155;
      c.fillStyle = "rgba(6,9,15," + Math.max(0.03, Math.min(0.98, attenuation)) + ")";
      c.fillRect(x(i) - dx / 2, bottom + 6, dx + 0.6, 9);
      line(
        x(i),
        y(limits[i] - sigma[i]),
        x(i),
        y(limits[i] + sigma[i]),
        "#abc3de64",
        small ? 0.8 : 1,
      );
    }
    wave.forEach((n, i) => {
      if ((i - 20) % (small ? 50 : 25) === 0 || (!small && i === 0)) {
        label(n.toFixed(1), x(i), h - 7, "center");
      }
      c.fillStyle = "#d6e8f3ac";
      c.beginPath();
      c.arc(x(i), y(limits[i]), small ? 1.3 : 2, 0, Math.PI * 2);
      c.fill();
    });
    const curve = (model, color, width) => {
      c.beginPath();
      model.curve.forEach((v, i) => c.lineTo(x(i), y(v - baseline)));
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    };
    if (showOmission) {
      c.setLineDash([5, 4]);
      curve(without, "#ffe2b8", 1.6);
      c.setLineDash([]);
    }
    c.shadowColor = selected.color;
    c.shadowBlur = 7;
    curve(full, selected.color, small ? 1.8 : 2.5);
    c.shadowBlur = 0;
    if (probe !== null) {
      const px = x(probe),
        py = y(limits[probe]);
      line(px, top, px, bottom + 17, "#effaff87");
      c.beginPath();
      c.arc(px, py, 4.3, 0, 2 * Math.PI);
      c.fillStyle = "#101926";
      c.fill();
      c.strokeStyle = "#fff";
      c.lineWidth = 1.8;
      c.stroke();
    }
  }
  function redraw(canvas, scan, probe, showOmission) {
    const { c, w, h } = screen(canvas);
    if (w > 100 && h > 70) plot(c, w, h, scan, probe, showOmission);
  }
  function index(canvas, clientX) {
    const [left, right] = bounds(canvas.clientWidth);
    const dx = clientX - canvas.getBoundingClientRect().left - left;
    return Math.max(0, Math.min(220, Math.round((220 * dx) / (right - left))));
  }
  function plate(scan) {
    return (c, w, h) => {
      c.fillStyle = "#0a101a";
      c.fillRect(0, 0, w, h);
      c.fillStyle = scan.selected.color;
      c.textAlign = "left";
      c.font = "bold 17px sans-serif";
      c.fillText(
        "Transmission spectrum   /   " +
          scan.selected.formula +
          "   ·   " +
          scan.record.exposure / 60 +
          " min",
        34,
        28,
      );
      c.font = "14px sans-serif";
      c.textAlign = "right";
      c.fillStyle = "#dde5ef";
      c.fillText(
        "● Data ± 1σ      ━ Full fit      ┅ Without " +
          scan.selected.formula +
          "      /      Detected  " +
          (scan.gases.join(" · ") || "none"),
        w - 35,
        28,
      );
      c.translate(34, 38);
      plot(c, w - 68, h - 53, scan);
    };
  }
  return { horizon, redraw, index, plate };
}
