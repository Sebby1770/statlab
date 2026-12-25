// A seeded depth field shared by chart shading, contour tracing and the
// reported seafloor depth. Coordinates run east and south from the NW corner.
export function seabed(engine, seed) {
  const { randomSequence, limit } = engine;
  const random = randomSequence(seed ^ 0xb47f);
  const table = Float32Array.from({ length: 256 * 256 }, () => random() - 0.5);
  const phase = random() * Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const u = x - ix, v = y - iy;
    const tx = u * u * (3 - 2 * u);
    const a = ix & 255, b = (ix + 1) & 255;
    const c = (iy & 255) << 8, d = ((iy + 1) & 255) << 8;
    return mix(mix(table[c + a], table[c + b], tx), mix(table[d + a], table[d + b], tx),
      v * v * (3 - 2 * v));
  }
  function depth(x, y) {
    const q = x + 0.21 * noise(6 * x, 6 * y) + 0.027 * noise(37 * x, 27 * y);
    const r = y + 0.18 * noise(6 * x + 17, 5 * y) + 0.029 * noise(31 * x, 22 * y);
    const trench = 0.49 + 0.40 * (q - 0.5) + 0.14 * Math.sin(7.1 * q + phase);
    const distance = r - trench;
    const banks = Math.abs(distance + 0.62 * noise(q * 4.4, r * 3.3));
    const shelves = 0.51 * Math.exp(-7 * distance * distance) - 0.57 * banks;
    const rock = 0.19 * noise(q * 14, r * 11) + 0.12 * noise(q * 29, r * 20)
      + 0.044 * noise(q * 71, r * 42) + 0.018 * noise(q * 164, r * 120);
    const ridges = -0.115 * Math.abs(Math.sin(31 * (r + 0.17 * q) + 3 * q + 2 * noise(8 * x, 8 * y)));
    return 150 + 1650 * limit(0.48 + shelves + rock + ridges);
  }
  // Depth ramp from the ice shelf to the trench floor.
  const palette = [
    [176, 226, 196], [80, 174, 158], [23, 119, 123], [11, 77, 95], [8, 53, 73],
    [6, 38, 63], [6, 24, 46], [4, 15, 32],
  ];
  function raster(w, h) {
    const levels = new Float32Array((w + 1) * (h + 1));
    for (let i = 0; i <= h; i++)
      for (let j = 0; j <= w; j++)
        levels[i * (w + 1) + j] = depth(j / w, i / h);
    const pixels = new Uint8ClampedArray(w * h * 4);
    const grain = randomSequence(seed);
    for (let i = 0; i < h; i++) {
      for (let j = 0; j < w; j++) {
        const p = i * (w + 1) + j, z = levels[p];
        const dx = levels[p + 1] - z, dy = levels[p + w + 1] - z;
        const normal = (dx * 0.44 + dy * 0.65) / Math.sqrt(42 + dx * dx + dy * dy);
        const color = (z - 150) / 1650 * (palette.length - 1);
        const a = Math.min(palette.length - 2, Math.floor(color));
        const step = Math.round(z / 100);
        const contour = limit(0.9 - Math.abs(z - 100 * step) / (1 + Math.hypot(dx, dy))) *
          (step % 5 === 0 ? 41 : 17);
        const fleck = (grain() - 0.5) * 7;
        const p4 = 4 * (i * w + j);
        for (let c = 0; c < 3; c++) {
          const level = mix(palette[a][c], palette[a + 1][c], color - a);
          pixels[p4 + c] = level * (1 + 0.73 * normal) + fleck + contour;
        }
        pixels[p4 + 3] = 255;
      }
    }
    return pixels;
  }
  return { raster, depth, palette };
}

// Trace the zero set of travel-time difference minus measured delay.
// March along rows AND columns so near-vertical and turning branches survive.
export function isochron(engine, station, lag) {
  const a = engine.receivers[0], b = engine.receivers[station];
  const range = (x, y, r) => Math.hypot((x - r.x) * engine.width, (y - r.y) * engine.height);
  const diff = (x, y) => range(x, y, b) - range(x, y, a) - lag * engine.speed;
  const w = 108, h = 81;
  const grid = Array.from({ length: h + 1 }, (_, i) =>
    Array.from({ length: w + 1 }, (_, j) => diff(j / w, i / h)));
  const segments = [];
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      const edge = [];
      const points = [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]];
      for (let k = 0; k < 4; k++) {
        const [x0, y0] = points[k], [x1, y1] = points[(k + 1) % 4];
        const z0 = grid[y0][x0], z1 = grid[y1][x1];
        if ((z0 > 0) === (z1 > 0)) continue;
        const t = z0 / (z0 - z1);
        edge.push([(x0 + t * (x1 - x0)) / w, (y0 + t * (y1 - y0)) / h]);
      }
      if (edge.length === 2) segments.push(edge);
    }
  }
  return segments;
}
