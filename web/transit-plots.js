/* This plotting code also runs inside the self-contained export. */
export function transitPlots(root) {
  const get = (id) => root.querySelector("#tr-" + id);
  const amber = "#ffb878",
    cyan = "#5ddfde",
    white = "#f8fbff",
    pale = "#b9c7e3";
  let background = null,
    position,
    mapPeriod,
    mapTime,
    mapPhase;
  const colors = (name) =>
    getComputedStyle(root)
      .getPropertyValue("--" + name)
      .trim();
  function surface(canvas) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const text = (str, x, y, color = pale, align = "center", size = 11, bold = 450) => {
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.font = bold + " " + size + "px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif";
      ctx.fillText(str, x, y);
    };
    const line = (x, y, xx, yy, color, thick = 1, dash = []) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(xx, yy);
      ctx.strokeStyle = color;
      ctx.lineWidth = thick;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const circle = (x, y, r, c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fill();
    };
    const area = (x, y, ww, hh, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, ww, hh);
    };
    return { ctx, w, h, dpr, text, line, circle, area };
  }
  function fixedSky(w, h, dpr, r, cx, cy) {
    const key = [w, h, dpr, r].join("/");
    if (background?.key === key) return background.layer;
    const layer = document.createElement("canvas");
    layer.width = w * dpr;
    layer.height = h * dpr;
    const ctx = layer.getContext("2d");
    ctx.scale(dpr, dpr);
    let seed = 181;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    function glow(x, y, radius, colors) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      colors.forEach(([t, c]) => grad.addColorStop(t, c));
      ctx.fillStyle = grad;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    glow(cx, cy, r * 3.7, [
      [0, "#7c3723"],
      [0.37, "#472333"],
      [0.65, "#2e203b77"],
      [1, "#18214000"],
    ]);
    glow(cx, cy, r * 1.9, [
      [0, "#ffc069"],
      [0.45, "#ff8c45"],
      [0.53, "#ff722caa"],
      [0.66, "#f55e222d"],
      [1, "#db5e2500"],
    ]);
    for (let i = 0; i < (w * h) / 610; i++) {
      const x = rand() * w,
        y = rand() * h,
        b = rand();
      ctx.fillStyle = "rgba(206,217,255," + (0.14 + b * b * 0.58) + ")";
      ctx.beginPath();
      ctx.arc(x, y, 0.25 + b * b * 0.72, 0, Math.PI * 2);
      ctx.fill();
      if (b > 0.986)
        glow(x, y, 5, [
          [0, "#d1edff77"],
          [1, "#97a8ff00"],
        ]);
    }
    // A deterministic multiscale texture gives the diagram a granulated disk
    // and limb shading. Its color and texture are purely illustrative.
    const table = Float32Array.from({ length: 65536 }, () => rand());
    const at = (x, y) => table[(x & 255) + ((y & 255) << 8)];
    const noise = (x, y) => {
      const ix = Math.floor(x),
        iy = Math.floor(y);
      let dx = x - ix,
        dy = y - iy;
      dx *= dx * (3 - 2 * dx);
      dy *= dy * (3 - 2 * dy);
      return (
        (at(ix, iy) * (1 - dx) + at(ix + 1, iy) * dx) * (1 - dy) +
        (at(ix, iy + 1) * (1 - dx) + at(ix + 1, iy + 1) * dx) * dy
      );
    };
    const radius = Math.ceil(r * dpr * 1.28);
    const x0 = Math.round(cx * dpr) - radius,
      y0 = Math.round(cy * dpr) - radius;
    const image = ctx.getImageData(x0, y0, radius * 2, radius * 2),
      data = image.data;
    const mix = (a, b, p) => a + (b - a) * p;
    for (let j = -radius; j < radius; j++) {
      for (let i = -radius; i < radius; i++) {
        const x = i / (r * dpr),
          y = j / (r * dpr),
          d = Math.sqrt(x * x + y * y);
        if (d > 1.25) continue;
        const ix = 4 * ((j + radius) * 2 * radius + i + radius);
        const warp = noise(9 * x, 9 * y) * 0.14;
        const t = x + warp,
          u = y + warp;
        if (d > 1) {
          const flare = noise(18 * t, 18 * u) * noise(7 * x, 7 * y);
          const alpha = Math.min(0.9, Math.exp(-(d - 1) * 23) * (flare * 2 + rand() * 0.25));
          data[ix] = mix(data[ix], 255, alpha);
          data[ix + 1] = mix(data[ix + 1], 106, alpha);
          data[ix + 2] = mix(data[ix + 2], 30, alpha);
          data[ix + 3] = mix(data[ix + 3], 255, alpha);
          continue;
        }
        const limb = Math.sqrt(1 - d * d);
        const cloud =
          noise(5 * t, 5 * u) * 0.3 +
          noise(19 * t, 19 * u) * 0.32 +
          noise(46 * t, 46 * u) * 0.2 +
          noise(107 * x, 107 * y) * 0.12 +
          rand() * 0.06;
        const temp = limb * 0.54 + cloud * 1.1 - 0.18;
        data[ix] = 220 + 65 * temp;
        data[ix + 1] = 55 + 153 * temp;
        data[ix + 2] = 12 + 75 * temp * temp + 24 * cloud;
        data[ix + 3] = 255;
      }
    }
    ctx.putImageData(image, x0, y0);
    background = { key, layer };
    return layer;
  }
  const short = (v) => Number(v.toPrecision(4)).toString();
  function range(points) {
    let lo = Infinity,
      hi = -Infinity;
    for (const p of points) {
      lo = Math.min(lo, p.y);
      hi = Math.max(hi, p.y);
    }
    const pad = (hi - lo) * 0.075 || 0.001;
    return [lo - pad, hi + pad];
  }
  function folded(result, flux, highlight) {
    const { train, points, duration, fit } = result;
    const c = get("stage"),
      overlay = get("cursor"),
      s = surface(c),
      o = surface(overlay);
    const { w, h, text, line, area, ctx, circle } = s;
    if (w < 5 || h < 5) return;
    const small = w < 500;
    const left = small ? 46 : 62,
      right = w - (small ? 16 : 30),
      cx = (left + right) / 2;
    const cy = flux ? (small ? 102 : 126) : 0;
    const r = Math.min(cy - 19, (right - left) * 0.19);
    const top = flux ? cy + r + 44 : 62,
      bottom = h - 34;
    const half = flux
      ? ((right - left) * duration) / (4 * r)
      : Math.min(fit.period / 2, duration * 3.5);
    const active = points.filter((p) => p.masked < 0 && Math.abs(p.dt) <= half);
    const [lo, hi] = range(active);
    const xx = (dt) => cx + ((right - left) * dt) / (2 * half);
    const yy = (y) => bottom - ((bottom - top) * (y - lo)) / (hi - lo);
    mapPhase = (x) => Math.max(-1, Math.min(1, (2 * (x - cx)) / (right - left)));
    const ratio =
      flux && train.baseline > 0
        ? Math.min(0.9, Math.sqrt(Math.max(0, train.depth / train.baseline)))
        : 0;
    const rp = Math.max(3, r * ratio);
    const x1 = xx(-duration / 2),
      x2 = xx(duration / 2);
    if (flux) {
      ctx.drawImage(fixedSky(w, cy + r + 44, s.dpr, r, cx, cy), 0, 0, w, cy + r + 44);
      line(left, cy, cx - r, cy, "#ffffff63", 1, [4, 5]);
      line(cx + r, cy, right, cy, "#ffffff63", 1, [4, 5]);
      line(cx - r, cy, cx + r, cy, "#7532174f", 1, [4, 5]);
      for (const x of [x1, x2]) line(x, cy + 3, x, bottom, "#fab68461", 1, [3, 4]);
      if (!small) {
        text("MODEL", left, cy - 27, pale, "left", 10, 650);
        text("Transit path", left, cy - 12, white, "left", 13, 550);
        text("ILLUSTRATION", right, cy + 17, pale, "right", 10, 600);
      }
    }
    const labelY = top - 22;
    text(
      flux ? "Folded brightness" : "Folded values",
      small ? 15 : left,
      labelY,
      white,
      "left",
      small ? 12 : 14,
      600,
    );
    const spread = small ? 72 : 86;
    for (const [x, color, label] of [
      [right - spread * 2, cyan, "Search"],
      [right - spread, amber, "Holdout"],
    ]) {
      circle(x, labelY, 3, color);
      text(label, x + 8, labelY, pale, "left", small ? 10 : 12);
    }
    area(x1, top, x2 - x1, bottom - top, "#e6a36c12");
    for (let j = 0; j <= 3; j++) {
      const y = lo + (hi - lo) * (j / 3);
      line(left, yy(y), right, yy(y), "#cfdef51f");
      text(
        flux ? (100 * y).toFixed(1) + "%" : short(y),
        left - 7,
        yy(y),
        pale,
        "right",
        small ? 9 : 11,
      );
    }
    for (const j of [-2, -1, 0, 1, 2]) {
      const dx = j * half * 0.44,
        x = xx(dx);
      const lab = short(+(dx * (flux ? 24 : 1)).toPrecision(2)) + (flux ? " h" : "");
      text(lab, x, bottom + 17, pale, "center", small ? 10 : 11);
      if (j) line(x, top, x, bottom, "#cfdef50e");
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    for (const p of active) {
      const pick = highlight !== null && p.cycle === highlight;
      ctx.globalAlpha = pick ? 1 : highlight !== null ? 0.21 : p.test ? 0.92 : 0.6;
      circle(
        xx(p.dt),
        yy(p.y),
        pick ? 3.7 : small ? 1.65 : 2.2,
        pick ? "#ffffff" : p.test ? amber : cyan,
      );
    }
    ctx.globalAlpha = 1;
    const baseY = yy(train.baseline),
      lowY = yy(train.low);
    ctx.strokeStyle = "#f7f8ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, baseY);
    ctx.lineTo(x1, baseY);
    ctx.lineTo(x1, lowY);
    ctx.lineTo(x2, lowY);
    ctx.lineTo(x2, baseY);
    ctx.lineTo(right, baseY);
    ctx.stroke();
    ctx.restore();
    position = (fraction) => {
      const dt = fraction * half,
        x = xx(dt),
        inside = dt >= -duration / 2 && dt < duration / 2;
      const fy = inside ? lowY : baseY;
      o.ctx.clearRect(0, 0, w, h);
      o.line(x, flux ? cy : top, x, bottom, "#ffffffa6", 1.25, [4, 4]);
      if (flux) {
        const grad = o.ctx.createRadialGradient(x - rp * 0.4, cy - rp * 0.4, 0, x, cy, rp);
        grad.addColorStop(0, "#152032");
        grad.addColorStop(0.82, "#080c17");
        grad.addColorStop(1, "#080a15");
        o.circle(x, cy, rp + 1.2, "#ffd7a5aa");
        o.circle(x, cy, rp, grad);
      }
      if (fy >= top && fy <= bottom) {
        o.circle(x, fy, 5, white);
        o.circle(x, fy, 3, "#232842");
      }
      get("offset").textContent =
        (dt > 0 ? "+" : "") +
        Number((dt * (flux ? 24 : 1)).toPrecision(3)) +
        (flux ? " h" : "") +
        " · " +
        (inside ? "In dip" : "Baseline");
    };
  }
  function periodogram(scan, dataset, current) {
    const { ctx, w, h, text, line, circle } = surface(get("spectrum"));
    if (!w) return;
    const left = 16,
      right = w - 16,
      base = h - 28,
      top = 12;
    const { min, max } = dataset;
    const xx = (p) => left + ((p - min) / (max - min)) * (right - left);
    const yy = (power) => base - (power / Math.max(scan.best.power, current.power)) * (base - top);
    const muted = colors("muted"),
      lineColor = colors("line"),
      primary = colors("primary");
    for (let k = 0; k <= 3; k++)
      line(left, base - ((base - top) * k) / 3, right, base - ((base - top) * k) / 3, lineColor);
    const ticks = w < 470 ? 4 : 7;
    for (let k = 0; k <= ticks; k++) {
      const p = min + (k * (max - min)) / ticks;
      text(short(p), xx(p), base + 16, muted, k === 0 ? "left" : k === ticks ? "right" : "center");
    }
    const grad = ctx.createLinearGradient(0, top, 0, base);
    grad.addColorStop(0, colors("point") + "ab");
    grad.addColorStop(1, colors("point") + "1a");
    ctx.beginPath();
    ctx.moveTo(left, base);
    for (const p of scan.grid) ctx.lineTo(xx(p.period), yy(p.power));
    ctx.lineTo(right, base);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const x = xx(current.period),
      y = yy(current.power);
    line(x, top, x, base, colors("fit"), 1.3, [4, 4]);
    circle(x, y, 6, colors("paper"));
    circle(x, y, 4, colors("fit"));
    text(
      short(current.period),
      x + (x > w * 0.72 ? -10 : 10),
      Math.max(14, y - 7),
      colors("ink"),
      x > w * 0.72 ? "right" : "left",
      12,
      650,
    );
    mapPeriod = (px) => {
      let best = null;
      for (const p of scan.grid) {
        if (
          Math.abs(xx(p.period) - px) <= Math.max(8, w * 0.012) &&
          p.width &&
          (!best || p.power > best.power)
        )
          best = p;
      }
      return best;
    };
  }
  function campaign(result, dataset, highlight) {
    const { ctx, w, h, text, line, circle, area } = surface(get("campaign"));
    if (!w) return;
    const left = 15,
      right = w - 15,
      top = 21,
      bottom = h - 28;
    const { span, boundary } = dataset;
    const [lo, hi] = range(result.points);
    const x = (t) => left + (t / span) * (right - left);
    const y = (v) => bottom - ((bottom - top) * (v - lo)) / (hi - lo);
    const muted = colors("muted"),
      primary = colors("primary"),
      fit = colors("fit");
    area(x(boundary), top, right - x(boundary), bottom - top, fit + "18");
    line(x(boundary), top, x(boundary), bottom, fit, 1, [4, 4]);
    text("Search", left, 9, muted, "left");
    text("Holdout", right, 9, muted, "right");
    const ticks = w < 450 ? 4 : 6;
    for (let k = 0; k <= ticks; k++) {
      const t = (span * k) / ticks;
      text(short(t), x(t), bottom + 16, muted, k === 0 ? "left" : k === ticks ? "right" : "center");
    }
    for (const p of result.points) {
      const pick = p.cycle === highlight && p.inside;
      ctx.globalAlpha = p.masked >= 0 ? 0.18 : pick || p.inside ? 0.95 : 0.34;
      circle(
        x(p.time),
        y(p.y),
        pick ? 3.5 : p.inside ? 2 : 1.25,
        p.masked >= 0 ? muted : p.test ? fit : primary,
      );
    }
    ctx.globalAlpha = 1;
    mapTime = (mx, my) => {
      let best = null,
        d2 = Infinity;
      for (const p of result.points) {
        const d = (mx - x(p.time)) ** 2 + (my - y(p.y)) ** 2;
        if (d < d2) {
          best = p;
          d2 = d;
        }
      }
      return best;
    };
  }
  return {
    folded,
    campaign,
    periodogram,
    move: (p) => position?.(p),
    peak: (x) => mapPeriod?.(x),
    sample: (x, y) => mapTime?.(x, y),
    phase: (x) => mapPhase?.(x),
  };
}
