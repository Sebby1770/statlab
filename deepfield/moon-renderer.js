// The atmospheric bands, craters and background are rendered once for
// each target. Playback only changes projected positions and occlusion.
export function moonRenderer(engine, randomSequence) {
  const tau = 2 * Math.PI;
  const warm = "#ffb571",
    ice = "#83ebe2",
    muted = "#acbdd2";
  const mono = " ui-monospace,Menlo,monospace";
  const clamp = (x) => Math.max(0, Math.min(1, x));
  function layer(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  }
  function screen(canvas) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const c = canvas.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, w, h };
  }
  function line(c, x, y, a, b, color, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function circle(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
  function halo(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function lattice(rand) {
    const values = Float32Array.from({ length: 65536 }, rand);
    return (x, y) => {
      const i = Math.floor(x),
        j = Math.floor(y);
      const a = (j & 255) << 8,
        b = ((j + 1) & 255) << 8,
        u = i & 255,
        v = (i + 1) & 255;
      const t = x - i,
        q = y - j;
      return (
        (values[a + u] * (1 - t) + values[a + v] * t) * (1 - q) +
        (values[b + u] * (1 - t) + values[b + v] * t) * q
      );
    };
  }
  function globe(seed, rock, cool) {
    const size = rock ? 244 : 632,
      rad = size / 2;
    const [canvas, c] = layer(size, size);
    const rand = randomSequence(seed),
      noise = lattice(rand);
    const frame = c.createImageData(size, size),
      p = frame.data;
    const height = rock ? new Float32Array(size * size) : null;
    if (rock) {
      for (let i = 0; i < height.length; i++) {
        const x = i % size,
          y = Math.floor(i / size);
        height[i] =
          noise(x * 0.072, y * 0.072) * 0.91 + noise(x * 0.21, y * 0.21) * 0.34 + rand() * 0.25;
      }
      // Bowl and raised rim. The lighting below uses the local height gradient.
      for (let k = 0; k < 334; k++) {
        const x = rand() * size,
          y = rand() * size,
          r = 1 + rand() ** 6 * 17;
        for (let j = Math.max(0, Math.floor(y - r * 1.4)); j < Math.min(size, y + r * 1.4); j++) {
          for (let i = Math.max(0, Math.floor(x - r * 1.4)); i < Math.min(size, x + r * 1.4); i++) {
            const d = Math.hypot(i - x, j - y) / r;
            height[i + j * size] +=
              (0.6 * Math.exp(-(((d - 1) / 0.14) ** 2)) - Math.max(0, 1 - d * d)) * 0.21 * r;
          }
        }
      }
    }
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5 - rad) / rad,
          y = (j + 0.5 - rad) / rad,
          s = 1 - x * x - y * y;
        if (s <= 0) continue;
        const z = Math.sqrt(s),
          k = i + j * size;
        const rim = (1 - z) ** 4;
        let light = -0.79 * x - 0.47 * y + 0.39 * z,
          r,
          g,
          b;
        if (rock) {
          const relief =
            (height[k + 1] || 0) -
            (height[k - 1] || 0) +
            0.65 * ((height[k + size] || 0) - (height[k - size] || 0));
          const v = 0.86 + noise(i * 0.04, j * 0.04) * 0.22;
          const d = Math.sqrt(clamp(light + relief * 0.55)) * v * (0.55 + 0.45 * clamp(light * 4));
          r = 9 + 205 * d + 32 * rim;
          g = 14 + 222 * d + 48 * rim;
          b = 23 + 231 * d + 66 * rim;
        } else {
          const lat = Math.asin(y * 0.97 + x * 0.18 + 0.11 * z);
          const lon = Math.atan2(x - 0.15 * y, z);
          // A rotating eddy in the mid-latitude jet.
          const a = lon + 0.43,
            belt = lat - 0.18;
          const twist = 4.3 * Math.exp(-10 * a * a - 113 * belt * belt);
          const u = (a * Math.cos(twist) - 2.7 * belt * Math.sin(twist)) * 3;
          const v = (belt * Math.cos(twist) + (a / 2.7) * Math.sin(twist)) * 13;
          const warp =
            (noise(u * 0.8, v * 0.4) - 0.5) * 0.62 +
            (noise(u * 3, v * 2) - 0.5) * 0.18 +
            noise(u * 7, v * 8) * 0.08;
          const f = v + warp;
          const cloud =
            noise(u, f) * 0.4 +
            noise(u * 2, f * 3) * 0.24 +
            noise(u * 8, f * 9) * 0.2 +
            noise(u * 16, f * 27) * 0.16;
          const band = clamp(
            0.47 +
              0.22 * Math.sin(3 * f) +
              0.09 * Math.sin(11 * f) +
              0.12 * Math.sin(f) +
              1.1 * (cloud - 0.5) +
              0.06 * (rand() - 0.5),
          );
          const l = Math.sqrt(clamp(light + 0.03));
          const reflected = 0.06 + 0.14 * clamp(x * y * 2);
          const atmo = rim * (0.23 + 1.3 * l);
          if (cool) {
            r = 6 + (l + reflected) * (27 + 181 * band ** 2) + 112 * atmo;
            g = 11 + (l + reflected) * (56 + 157 * band) + 204 * atmo;
            b = 18 + (l + reflected) * (104 + 147 * band) + 245 * atmo;
          } else {
            r = 7 + (l + reflected) * (118 + 156 * band) + 232 * atmo;
            g = 11 + (l + reflected) * (44 + 173 * band) + 169 * atmo;
            b = 22 + (l + reflected) * (20 + 177 * band ** 1.5) + 143 * atmo;
          }
        }
        p[k * 4] = r;
        p[k * 4 + 1] = g;
        p[k * 4 + 2] = b;
        p[k * 4 + 3] = 255 * clamp(s * rad * 0.62);
      }
    c.putImageData(frame, 0, 0);
    return canvas;
  }
  function space(seed) {
    const [canvas, c] = layer(1280, 656);
    const rand = randomSequence(seed ^ 0x78c92101),
      noise = lattice(rand);
    const frame = c.createImageData(canvas.width, canvas.height),
      p = frame.data;
    for (let i = 0; i < 1280 * 656; i++) {
      const x = (i % 1280) / 1280,
        y = Math.floor(i / 1280) / 656;
      const v = y + x * 0.72 - 0.85;
      const warp = v + 0.29 * noise(x * 7, y * 4);
      const a =
        noise(x * 13, warp * 8) * 0.53 +
        noise(x * 26, warp * 19) * 0.21 +
        noise(x * 47, warp * 44) * 0.13 +
        noise(x * 109, warp * 116) * 0.09 +
        rand() * 0.04;
      const fog = clamp(1 - Math.abs(v) * 2.1) * a ** 2;
      p[i * 4] = 3 + fog * (55 + 38 * x);
      p[i * 4 + 1] = 7 + fog * (86 - 33 * x);
      p[i * 4 + 2] = 16 + fog * 132;
      p[i * 4 + 3] = 255;
    }
    c.putImageData(frame, 0, 0);
    c.globalCompositeOperation = "screen";
    for (let i = 0; i < 2150; i++) {
      const x = rand() * 1280,
        y = rand() * 656,
        sz = 0.23 + rand() ** 6 * 1.44;
      const tint = rand() < 0.16 ? "#ffdab0" : "#d0e9ff";
      c.globalAlpha = 0.22 + 0.77 * rand();
      if (sz > 1.2) halo(c, x, y, sz * 4, tint + "66");
      if (i % 156 === 0) {
        halo(c, x, y, 14, tint + "6f");
        line(c, x - 11, y, x + 11, y, tint + "aa", 0.7);
        line(c, x, y - 8, x, y + 8, tint + "aa", 0.7);
      }
      circle(c, x, y, sz, tint);
    }
    return canvas;
  }
  let assets;
  function getAssets(state) {
    const key = state.seed + ":" + state.index;
    if (assets?.key === key) return assets;
    const seed = state.seed ^ Math.imul(state.index + 3, 449351);
    assets = {
      key,
      bg: space(seed),
      planet: globe(seed, false, state.index === 1),
      moon: globe(seed + 55, true),
    };
    return assets;
  }
  function geometry(w, h) {
    const cx = w * 0.49,
      cy = h * 0.52,
      r = Math.min(w * 0.183, h * 0.367),
      axis = Math.min(w * 0.374, 2.25 * r);
    const tilt = -0.17,
      cos = Math.cos(tilt),
      sin = Math.sin(tilt);
    const pos = (a) => {
      const x = axis * Math.sin(a),
        y = 0.31 * axis * Math.cos(a);
      return [cx + x * cos - y * sin, cy + x * sin + y * cos];
    };
    function phase(x, y) {
      const u = x - cx,
        v = y - cy;
      const a = (u * cos + v * sin) / axis,
        b = (-u * sin + v * cos) / (0.31 * axis);
      return { phase: engine.wrap(Math.atan2(a, b) / tau), distance: Math.hypot(a, b) };
    }
    return { cx, cy, r, axis, pos, phase };
  }
  function system(c, w, h, state, orbit, time, annotation) {
    const { bg, planet, moon } = getAssets(state),
      small = w < 530;
    c.drawImage(bg, 0, 0, w, h);
    const { cx, cy, r, axis, pos } = geometry(w, h);
    const angle = tau * (orbit.phase + time / orbit.hours);
    const [x, y] = pos(angle),
      front = Math.cos(angle) > 0,
      rm = r * orbit.radius;
    const glow = state.index ? "#5dd7ff" : "#ff9955";
    halo(c, cx - r * 0.45, cy - r * 0.32, r * 1.77, glow + "75");
    function path(start, color) {
      c.beginPath();
      for (let j = 0; j <= 160; j++) c.lineTo(...pos(start + (Math.PI * j) / 160));
      c.lineWidth = 1;
      c.strokeStyle = color;
      c.stroke();
      for (let i = 0; i < 24; i++) {
        const a = start + (Math.PI * i) / 24;
        const [u, v] = pos(a),
          f = (i % 6 ? 3 : 7) / axis;
        line(c, u, v, u + (u - cx) * f, v + (v - cy) * f, color);
      }
    }
    function rock() {
      halo(c, x, y, rm * 1.75, "#89ddf550");
      c.drawImage(moon, x - rm, y - rm, 2 * rm, 2 * rm);
    }
    path(Math.PI / 2, "#b3d8f652");
    if (!front) rock();
    const atmo = c.createRadialGradient(cx, cy, r * 0.98, cx, cy, r * 1.15);
    atmo.addColorStop(0, glow + "94");
    atmo.addColorStop(0.18, glow + "46");
    atmo.addColorStop(1, glow + "00");
    circle(c, cx, cy, r * 1.16, atmo);
    c.drawImage(planet, cx - r, cy - r, r * 2, r * 2);
    path(-Math.PI / 2, "#c3e4f2a1");
    const [nearX, nearY] = pos(0);
    circle(c, nearX, nearY, 4, "#091425");
    circle(c, nearX, nearY, 2, ice);
    if (front) rock();
    if (!annotation) return;
    if (front || Math.hypot(x - cx, y - cy) > r + rm * 0.33) {
      c.beginPath();
      c.arc(x, y, rm + 5, 0, tau);
      c.strokeStyle = "#c5fcff8c";
      c.lineWidth = 0.8;
      c.stroke();
      const dir = x > cx ? -1 : 1;
      const above = y > h * 0.51 ? -1 : 1;
      const yy = y + above * (rm + 14);
      line(c, x + dir * rm * 0.76, y + above * rm * 0.76, x + dir * (rm + 11), yy, "#c5fcffb3");
      line(c, x + dir * (rm + 11), yy, x + dir * (rm + 23), yy, "#c5fcffb3");
      c.fillStyle = ice;
      c.font = (small ? 10 : 12) + "px" + mono;
      c.textAlign = dir === 1 ? "left" : "right";
      c.fillText(small ? "M1" : annotation.toUpperCase(), x + dir * (rm + 28), yy + 4);
    }
  }
  function scene(canvas, state, orbit, time, name) {
    const { c, w, h } = screen(canvas);
    if (w > 40 && h > 30) system(c, w, h, state, orbit, time, name);
  }

  const bounds = (w) => (w < 470 ? [29, w - 12] : [43, w - 17]);
  function chart(c, w, h, data, scan, orbit, view) {
    const small = w < 470,
      [l, r] = bounds(w),
      top = 22,
      bottom = h - 25;
    const isSearch = view === "scan",
      fold = view === "fold";
    const start = isSearch ? engine.min : fold ? 0 : -72,
      end = isSearch ? engine.max : fold ? 1 : 0;
    const xx = (u) => l + ((r - l) * (u - start)) / (end - start);
    const yy = (v) => bottom - (bottom - top) * (isSearch ? v : (v + 2.5) / 5);
    const point = (t) => (fold ? engine.wrap(t / orbit.hours + orbit.phase) : t);
    c.font = (small ? 10 : 11) + "px" + mono;
    c.textAlign = "left";
    c.fillStyle = muted;
    c.fillText(isSearch ? "Variance explained" : "Delay · s", 2, 12);
    c.textAlign = "right";
    c.fillText(isSearch ? "Trial period · h" : fold ? "Orbital phase" : "Hours before now", r, 12);
    if (view === "time") {
      c.fillStyle = "#ffab620d";
      c.fillRect(xx(-18), top, r - xx(-18), bottom - top);
      line(c, xx(-18), top, xx(-18), bottom, "#ffab6252");
    }
    for (const y of isSearch ? [0, 0.5, 1] : [-2, -1, 0, 1, 2]) {
      line(c, l, yy(y), r, yy(y), y === 0 ? "#364457" : "#223044");
      c.fillStyle = muted;
      c.textAlign = "right";
      c.fillText(isSearch ? y * 100 + "%" : y, l - 6, yy(y) + 3);
    }
    const ticks = isSearch
      ? [6, 8, 10, 12, 14, 16]
      : fold
        ? [0, 0.25, 0.5, 0.75, 1]
        : small
          ? [-72, -54, -36, -18, 0]
          : [-72, -60, -48, -36, -24, -12, 0];
    for (const t of ticks) {
      c.textAlign = "center";
      c.fillStyle = muted;
      c.fillText(Math.abs(t), xx(t), h - 6);
    }
    c.save();
    c.beginPath();
    c.rect(l - 3, top - 3, r - l + 6, bottom - top + 6);
    c.clip();
    if (isSearch) {
      c.beginPath();
      for (const p of scan.grid) c.lineTo(xx(p.hours), yy(p.power));
      c.strokeStyle = ice;
      c.lineWidth = 2;
      c.stroke();
      c.lineTo(r, bottom);
      c.lineTo(l, bottom);
      c.closePath();
      c.fillStyle = ice + "1d";
      c.fill();
      const x = xx(orbit.hours);
      line(c, x, top, x, bottom, warm);
      circle(c, x, yy(scan.grid[Math.round((orbit.hours - engine.min) * 100)].power), 4, warm);
    } else {
      const path = (from, to, color) => {
        c.beginPath();
        for (let i = 0; i <= 410; i++) {
          const t = from + ((to - from) * i) / 410;
          const value = engine.delay(orbit, fold ? (t - orbit.phase) * orbit.hours : t);
          c.lineTo(xx(t), yy(value));
        }
        c.strokeStyle = color;
        c.lineWidth = 2;
        c.shadowBlur = 6;
        c.shadowColor = color;
        c.stroke();
        c.shadowBlur = 0;
      };
      path(start, fold ? 1 : -18, ice);
      if (!fold) path(-18, 0, warm);
      for (const rows of [data.search, data.holdout])
        for (const { t, value } of rows) {
          const x = xx(point(t)),
            y = yy(value),
            color = rows === data.search ? "#d9e6f5" : warm;
          line(c, x, yy(value - data.sigma), x, yy(value + data.sigma), color + "8c");
          circle(c, x, y, small ? 1.9 : 2.5, color);
        }
    }
    c.restore();
  }
  function readings(canvas, data, scan, orbit, view) {
    const { c, w, h } = screen(canvas);
    c.clearRect(0, 0, w, h);
    if (w > 80 && h > 60) chart(c, w, h, data, scan, orbit, view);
  }
  function pick(canvas, x) {
    const [l, r] = bounds(canvas.clientWidth);
    return Math.round(clamp((x - canvas.getBoundingClientRect().left - l) / (r - l)) * 1000);
  }
  function plate(state, data, scan, orbit, record) {
    return (c, w, h) => {
      c.fillStyle = "#09111c";
      c.fillRect(0, 0, w, h);
      c.save();
      c.beginPath();
      c.rect(0, 0, 420, h);
      c.clip();
      system(c, 420, h, state, orbit, 0, false);
      c.restore();
      c.fillStyle = ice;
      c.textAlign = "left";
      c.font = "bold 17px sans-serif";
      c.fillText(
        "Moonfall   /   " + record.name + "   ·   " + orbit.hours.toFixed(2) + " h",
        20,
        29,
      );
      c.fillStyle = "#e4eefb";
      c.font = "14px sans-serif";
      c.fillText(
        "Radius " +
          orbit.radius.toFixed(3) +
          " Rₚ   ·   Approach +" +
          record.window.toFixed(2) +
          " h",
        20,
        h - 18,
      );
      c.translate(440, 0);
      c.fillStyle = "#eef3f7";
      c.font = "bold 17px sans-serif";
      c.fillText("Simulated echo timing", 0, 29);
      c.fillStyle = ice;
      c.textAlign = "right";
      c.font = "14px sans-serif";
      c.fillText(
        "Match " + (100 * orbit.confidence).toFixed(1) + "%   /   18 held-out echoes in gold",
        w - 466,
        29,
      );
      c.translate(0, 36);
      chart(c, w - 466, h - 50, data, scan, orbit, "time");
    };
  }
  return { scene, readings, pick, plate, geometry };
}
