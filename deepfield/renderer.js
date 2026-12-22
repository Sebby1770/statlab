/**
 * All geometry is derived from the fitted box. The stellar surface is a
 * seeded illustration. Export paints a fresh, fixed-resolution evidence
 * plate from the same measurements, independent of screen and scroll size.
 */
export function observationRenderer(model) {
  const tau = Math.PI * 2,
    ivory = "#f5f3e9",
    warm = "#ffab62",
    cool = "#79e3d8",
    muted = "#9ba9bb";
  let texture, cacheKey, staticLayer, live, marker;
  const canvas = document.getElementById("sky");

  function layer(w, h, dpr) {
    const c = document.createElement("canvas");
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    return [c, ctx];
  }
  function circle(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function glow(ctx, x, y, r, colors) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const [offset, color] of colors) gradient.addColorStop(offset, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function line(ctx, x, y, x2, y2, stroke, w = 1, dash = []) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function text(
    ctx,
    value,
    x,
    y,
    size = 12,
    color = muted,
    align = "left",
    bold = 500,
    mono = false,
  ) {
    ctx.font =
      bold +
      " " +
      size +
      "px " +
      (mono
        ? "ui-monospace,Menlo,monospace"
        : "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif");
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  // Multiscale turbulence on the projected photosphere. Squash the texture
  // toward the limb, then add darker active regions and a filamentary corona.
  function stellarDisk(radius, seed) {
    const key = radius + ":" + seed;
    if (cacheKey === key) return texture;
    const rng = model.randomSequence(seed ^ 0x9280123);
    const [image, ctx] = layer(radius * 2, radius * 2, 1);
    const map = Float32Array.from({ length: 65536 }, () => rng());
    const sample = (x, y) => map[(x & 255) + ((y & 255) << 8)];
    const noise = (x, y) => {
      const a = Math.floor(x),
        b = Math.floor(y);
      let u = x - a,
        v = y - b;
      u *= u * (3 - 2 * u);
      v *= v * (3 - 2 * v);
      return (
        ((1 - u) * sample(a, b) + u * sample(a + 1, b)) * (1 - v) +
        ((1 - u) * sample(a, b + 1) + u * sample(a + 1, b + 1)) * v
      );
    };
    const pixels = ctx.createImageData(2 * radius, 2 * radius);
    const data = pixels.data;
    const hue = (seed % 13) - 6;
    for (let py = 0; py < 2 * radius; py++) {
      const y = (py + 0.5) / radius - 1;
      for (let px = 0; px < 2 * radius; px++) {
        const x = (px + 0.5) / radius - 1,
          d = x * x + y * y;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d),
          s = 1.6 / (1 + 0.65 * z);
        const u = s * x,
          v = s * y;
        const p = u + noise(u * 6, v * 6) * 0.105,
          q = v + noise(9 + v * 6, 14 + u * 6) * 0.105;
        const m = p + 0.028 * noise(p * 14, q * 14);
        const cloud =
          0.33 * noise(p * 3, q * 3) +
          0.28 * noise(m * 14, q * 14) +
          0.22 * noise(m * 42, q * 42) +
          0.105 * noise(m * 86, q * 86) +
          0.065 * noise(u * 161, v * 161);
        const granules = (rng() - 0.5) * 0.135;
        const arcs = Math.abs(noise(m * 25, v * 19) - 0.5);
        const spot = Math.max(0, (0.286 - cloud) * 2.45);
        const heat =
          0.53 * z + 1.12 * cloud + granules + 0.11 * Math.max(0, 1 - 13 * arcs) - spot - 0.26;
        const i = 4 * (py * 2 * radius + px);
        data[i] = 193 + 112 * heat - 70 * spot;
        data[i + 1] = 52 + hue + 153 * heat - 44 * spot;
        data[i + 2] = 12 + hue + 101 * heat * heat;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    texture = image;
    cacheKey = key;
    return image;
  }

  function drawField(ctx, g, seed) {
    const { w, h, x, y, r, dpr, top } = g;
    const rand = model.randomSequence(seed);
    const backdrop = ctx.createLinearGradient(0, 0, w, h);
    backdrop.addColorStop(0, "#0a101b");
    backdrop.addColorStop(0.6, "#090e18");
    backdrop.addColorStop(1, "#0c131e");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, top);
    ctx.clip();
    glow(ctx, x, y, r * 3.8, [
      [0, "#a24822"],
      [0.29, "#6f301e"],
      [0.54, "#61283950"],
      [1, "#29142700"],
    ]);
    for (let i = 0; i < (w * top) / 295; i++) {
      const px = rand() * w,
        py = rand() * top,
        a = Math.pow(rand(), 5);
      if (a > 0.975)
        glow(ctx, px, py, 7, [
          [0, "#c2ddffad"],
          [0.25, "#8bbafa50"],
          [1, "#41689a00"],
        ]);
      circle(ctx, px, py, 0.22 + a * 0.78, "rgba(209,222,248," + (0.22 + 0.62 * a) + ")");
    }
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "lighter";
    // Fine rays and magnetic loops have seeded azimuths. They never enter
    // the light-curve integrator or affect the apparent screen coordinates.
    for (let i = 0; i < 1500; i++) {
      const a = rand() * tau,
        ray = r * (1 + Math.pow(rand(), 5) * 0.42);
      ctx.beginPath();
      ctx.moveTo(r * 0.94 * Math.cos(a), r * 0.94 * Math.sin(a));
      ctx.quadraticCurveTo(
        r * 1.08 * Math.cos(a),
        r * 1.08 * Math.sin(a),
        ray * Math.cos(a + 0.036),
        ray * Math.sin(a + 0.036),
      );
      ctx.strokeStyle = "rgba(255,114,38," + rand() * 0.055 + ")";
      ctx.lineWidth = 0.35 + rand() * 1.5;
      ctx.stroke();
    }
    glow(ctx, 0, 0, r * 1.8, [
      [0, "#ffeb9c"],
      [0.52, "#ff7539b0"],
      [0.57, "#ff7a31aa"],
      [0.64, "#ec671b29"],
      [0.76, "#aa450713"],
      [1, "#fd3f0000"],
    ]);
    for (let i = 0; i < 38; i++) {
      ctx.rotate(rand() * tau);
      const size = (i % 8 === 0 ? 0.12 : 0.031) * (0.6 + rand());
      const p = r * size;
      for (let j = 0; j < 14; j++) {
        ctx.beginPath();
        ctx.moveTo(r * 0.975, -p);
        ctx.bezierCurveTo(
          r + p * rand(),
          -p * 1.45,
          r + p * (1.4 + rand() * 0.3),
          p * 0.4,
          r * 0.993,
          p * 0.8,
        );
        ctx.strokeStyle = "rgba(255,100,28," + (0.04 + 0.13 * rand()) + ")";
        ctx.lineWidth = 0.35 + rand() * 0.3;
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.drawImage(
      stellarDisk(Math.max(220, Math.min(520, Math.round(r * dpr * 1.5))), seed),
      x - r,
      y - r,
      r * 2,
      r * 2,
    );
    const fade = ctx.createLinearGradient(0, top - 50, 0, top);
    fade.addColorStop(0, "#0c121b00");
    fade.addColorStop(1, "#0c121b");
    ctx.fillStyle = fade;
    ctx.fillRect(0, top - 50, w, 50);
    ctx.fillStyle = "#0c121b";
    ctx.fillRect(0, top, w, h - top);
  }

  function arrange(w, h, dpr, index, signal, plate) {
    const small = w < 540;
    const top = Math.round(h * (plate ? 0.64 : small ? 0.57 : 0.61));
    const chartTop = top + (small ? 29 : 36),
      bottom = h - (small ? 23 : 30);
    const left = small ? 42 : 65,
      right = w - (small ? 22 : 38);
    const r = Math.min((top - 54) * 0.435, w * 0.237),
      y = top * 0.535;
    const x = (left + right) / 2,
      impact = index ? 0.29 : -0.24;
    const chord = Math.sqrt(1 - impact * impact) * r;
    const axis = Math.sqrt(
      (1 - impact * impact) / Math.sin((Math.PI * signal.duration) / signal.fit.period) ** 2 +
        impact * impact,
    );
    const half = Math.min(
      0.21 * signal.fit.period,
      ((right - left) * signal.duration) / (4 * chord),
    );
    const xx = (dt) => x + (dt / half) * (right - left) * 0.5;
    const position = (dt) => {
      const a = (tau * dt) / signal.fit.period;
      return [x + r * axis * Math.sin(a), y + r * impact * Math.cos(a)];
    };
    return {
      w,
      h,
      r,
      x,
      y,
      top,
      left,
      right,
      dpr,
      bottom,
      small,
      half,
      chartTop,
      signal,
      impact,
      xx,
      position,
      plate,
    };
  }

  function trace(ctx, g) {
    const { w, top, chartTop, bottom, left, right, half, signal, small, xx } = g;
    const { train, points, duration } = signal;
    const shown = points.filter((p) => p.masked < 0 && Math.abs(p.dt) <= half);
    let lo = 1,
      hi = 1;
    for (const p of shown) {
      lo = Math.min(p.y, lo);
      hi = Math.max(p.y, hi);
    }
    lo -= 0.001;
    hi += 0.001;
    const yy = (v) => bottom - ((bottom - chartTop) * (v - lo)) / (hi - lo);
    g.yy = yy;
    text(
      ctx,
      small ? "Phase fold" : "Folded light curve",
      small ? 15 : 24,
      top + 11,
      small ? 12 : 14,
      ivory,
      "left",
      570,
    );
    for (const [label, c, dx] of [
      ["Search", cool, small ? 137 : 180],
      ["Holdout", warm, small ? 69 : 90],
    ]) {
      circle(ctx, w - dx, top + 11, 3, c);
      text(ctx, label, w - dx + 9, top + 11, small ? 10 : 12, "#c6cfdb");
    }
    const x1 = xx(-duration / 2),
      x2 = xx(duration / 2);
    ctx.fillStyle = "#ffad6410";
    ctx.fillRect(x1, chartTop, x2 - x1, bottom - chartTop);
    for (let i = 0; i <= 3; i++) {
      const y = lo + ((hi - lo) * i) / 3;
      line(ctx, left, yy(y), right, yy(y), "#8498ad32");
      text(ctx, (100 * y).toFixed(1) + "%", left - 6, yy(y), small ? 9 : 11, muted, "right");
    }
    for (let i = -2; i <= 2; i++) {
      const dt = i * half * 0.45;
      text(
        ctx,
        i === 0 ? "0 h" : Number((dt * 24).toFixed(1)) + " h",
        xx(dt),
        bottom + (small ? 13 : 16),
        small ? 9 : 11,
        muted,
        "center",
      );
    }
    for (const p of shown) {
      ctx.globalAlpha = p.test ? 0.88 : 0.53;
      circle(ctx, xx(p.dt), yy(p.y), small ? 1.6 : 2.05, p.test ? warm : cool);
    }
    ctx.globalAlpha = 1;
    const outY = yy(train.baseline),
      inY = yy(train.low);
    ctx.beginPath();
    ctx.moveTo(left, outY);
    ctx.lineTo(x1, outY);
    ctx.lineTo(x1, inY);
    ctx.lineTo(x2, inY);
    ctx.lineTo(x2, outY);
    ctx.lineTo(right, outY);
    ctx.strokeStyle = "#fdf6eddf";
    ctx.lineWidth = 1.65;
    ctx.stroke();
    for (const edge of [x1, x2])
      line(ctx, edge, g.y + g.impact * g.r, edge, bottom, "#f6cca852", 1, [2, 5]);
  }

  function body(ctx, g, p) {
    const { r, signal, half, xx, yy, bottom, position } = g;
    const dt = p * half,
      [x, y] = position(dt);
    const radius = r * Math.sqrt(signal.train.depth / signal.train.baseline);
    const inDip = Math.abs(dt) < signal.duration / 2;
    const sx = xx(dt),
      sy = yy(inDip ? signal.train.low : signal.train.baseline);
    line(ctx, x, y, sx, bottom, "#f1ede89f", 1, [3, 4]);
    circle(ctx, sx, sy, 4, ivory);
    circle(ctx, sx, sy, 2, "#0c121b");
    const grad = ctx.createRadialGradient(x + radius * 0.3, y - radius * 0.3, 0, x, y, radius);
    grad.addColorStop(0, "#192336");
    grad.addColorStop(0.87, "#03060c");
    grad.addColorStop(1, "#0b1422");
    circle(ctx, x, y, radius + 1, "#ffdcadb0");
    circle(ctx, x, y, radius, grad);
    return { hours: dt * 24, inDip };
  }

  function paint(ctx, g, state) {
    const { w, h, r, x, y, top, small, plate, position, half } = g;
    drawField(ctx, g, state.seed);
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = "#ebece864";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -80; i <= 80; i++) {
      const [u, v] = position((half * i) / 80);
      ctx.lineTo(u, v);
    }
    ctx.stroke();
    ctx.restore();
    if (!small) {
      const track = y + r * g.impact;
      text(ctx, "TRANSIT PATH", 30, track - 16, 10, "#b4beca", "left", 500, true);
      text(
        ctx,
        (100 * g.signal.train.depth).toFixed(2) + "% dip",
        w - 30,
        track + 19,
        12,
        "#e1e6e7",
        "right",
        500,
      );
      for (const k of [-1, 1]) {
        const x0 = x + k * (r + 14);
        line(ctx, x0, y - 6, x0, y + 6, "#d2b1a177");
        line(ctx, x0 - 6, y, x0 + 6, y, "#d2b1a177");
      }
    }
    if (plate) {
      text(ctx, "DEEPFIELD    /    SIMULATED TRANSIT", 27, 27, 12, cool, "left", 550, true);
      const name = state.name + (state.index ? " c" : " b");
      ctx.font = "580 26px -apple-system,BlinkMacSystemFont,Arial,sans-serif";
      const titleSize = Math.min(26, (26 * 348) / ctx.measureText(name).width);
      text(ctx, name, 26, 60, titleSize, ivory, "left", 580);
      text(ctx, "STATLAB    /    48 DAYS", w - 27, 27, 12, muted, "right", 500, true);
      text(
        ctx,
        g.signal.fit.period.toFixed(3) + " day period",
        w - 27,
        59,
        19,
        ivory,
        "right",
        500,
      );
      text(
        ctx,
        "Holdout depth   " +
          (g.signal.test.depth === null ? "n/a" : (100 * g.signal.test.depth).toFixed(3) + "%"),
        w - 27,
        85,
        14,
        muted,
        "right",
      );
    }
    trace(ctx, g);
  }
  function redraw(state) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w < 20 || h < 30) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const [bg, ctx] = layer(w, h, dpr);
    live = arrange(w, h, dpr, state.index, state.signal, false);
    paint(ctx, live, state);
    staticLayer = bg;
    marker = canvas.getContext("2d");
    marker.scale(dpr, dpr);
    return move(state.cursor);
  }
  function move(cursor) {
    if (!live) return;
    marker.drawImage(staticLayer, 0, 0, live.w, live.h);
    return body(marker, live, cursor);
  }
  function plate(state, drawSpectrum, drawMoon) {
    const panels = [drawMoon, drawSpectrum].filter(Boolean);
    const [c, ctx] = layer(1080, 648 + 312 * panels.length, 1);
    const g = arrange(1080, 648, 1, state.index, state.signal, true);
    paint(ctx, g, state);
    body(ctx, g, 0.12);
    for (const [i, render] of panels.entries()) {
      ctx.save();
      ctx.translate(0, 648 + 312 * i);
      render(ctx, 1080, 312);
      ctx.restore();
    }
    return c.toDataURL("image/jpeg", 0.9);
  }
  function cursorAt(clientX) {
    const x = clientX - canvas.getBoundingClientRect().left;
    return Math.max(-1, Math.min(1, ((x - live.x) * 2) / (live.right - live.left)));
  }
  return { redraw, move, plate, cursorAt };
}
