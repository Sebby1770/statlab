import { acfSeries, kdeGrid, linspace, normalPdf, normalQQ, summary } from "./stats.js";

export function fmt(x, digits = 3) {
  if (!Number.isFinite(x)) return "—";
  const abs = Math.abs(x);
  if (abs && (abs < 10 ** -digits || abs >= 1e5)) return x.toExponential(2);
  return String(+x.toFixed(digits));
}

function extent(values, pad = 0.06) {
  let lo = Infinity,
    hi = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  if (lo === Infinity) return [-1, 1];
  const margin = hi === lo ? Math.abs(hi) * 0.05 || 1 : (hi - lo) * pad;
  return [lo - margin, hi + margin];
}

function ticks([min, max], target) {
  const ideal = (max - min) / target;
  const unit = 10 ** Math.floor(Math.log10(ideal));
  const step = [1, 2, 2.5, 5, 10].find((k) => k * unit >= ideal) * unit;
  const start = Math.ceil(min / step);
  const values = [];
  for (let i = 0; i <= target + 1; i++) {
    const value = (start + i) * step;
    if (value > max) break;
    values.push(value);
  }
  return values;
}

function plot(canvas, xBounds, yBounds, xTitle = "", yTitle = "", box = false) {
  const ratio = Math.max(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth || 800,
    height = canvas.clientHeight || 330;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const style = getComputedStyle(document.documentElement);
  const color = (name) => style.getPropertyValue("--" + name);
  const narrow = width < 460;
  const fontSize = narrow ? 10 : 11;
  const xticks = ticks(xBounds, Math.max(3, Math.floor(width / 72)));
  const yticks = box ? [] : ticks(yBounds, Math.max(4, Math.floor(height / 40)));
  ctx.font = fontSize + "px Menlo, Consolas, monospace";
  const left =
    Math.max(10, ...yticks.map((v) => ctx.measureText(fmt(v)).width + 12)) + (yTitle ? 20 : 0);
  const top = 14,
    bottom = height - (xTitle ? 46 : 30),
    right = width - 18;
  const x = (v) => left + (right - left) * ((v - xBounds[0]) / (xBounds[1] - xBounds[0]));
  const y = (v) => bottom - (bottom - top) * ((v - yBounds[0]) / (yBounds[1] - yBounds[0]));
  ctx.fillStyle = color("paper");
  ctx.fillRect(0, 0, width, height);

  function path(points, ink, weight = 1, fill = false) {
    ctx.beginPath();
    for (const [a, b] of points) ctx.lineTo(a, b);
    if (fill) {
      ctx.fillStyle = color(ink);
      ctx.fill();
    } else {
      ctx.strokeStyle = color(ink);
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }
  function line(vertices, ink, weight = 1.8, fill = false) {
    path(
      vertices.map(([a, b]) => [x(a), y(b)]),
      ink,
      weight,
      fill,
    );
  }
  function dot(a, b, r = 3.8, ink = "point") {
    ctx.beginPath();
    ctx.arc(x(a), y(b), r, 0, Math.PI * 2);
    ctx.fillStyle = color(ink);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = color("muted");
  ctx.setLineDash([3, 3]);
  for (const v of xticks) {
    path(
      [
        [x(v), top],
        [x(v), bottom],
      ],
      "line",
    );
    ctx.fillText(fmt(v), x(v), bottom + 18, Math.max(34, (right - left) / xticks.length - 3));
  }
  ctx.textAlign = "right";
  for (const v of yticks) {
    path(
      [
        [left, y(v)],
        [right, y(v)],
      ],
      "line",
    );
    ctx.fillText(fmt(v), left - 9, y(v) + 4);
  }
  ctx.setLineDash([]);
  path(
    [
      [left, top],
      [left, bottom],
      [right, bottom],
    ],
    "rule",
  );
  ctx.font = "500 " + (narrow ? 11 : 12) + "px system-ui";
  ctx.fillStyle = color("muted");
  ctx.textAlign = "center";
  if (xTitle) ctx.fillText(xTitle, (left + right) / 2, height - 4, right - left);
  if (yTitle) {
    ctx.save();
    ctx.translate(11, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yTitle, 0, 0, bottom - top);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  const fromX = (px) => xBounds[0] + ((px - left) / (right - left)) * (xBounds[1] - xBounds[0]);
  const fromY = (py) => yBounds[0] + ((bottom - py) / (bottom - top)) * (yBounds[1] - yBounds[0]);
  const inside = (a, b) => a >= left && a <= right && b >= top && b <= bottom;
  canvas.read = (a, b) => (inside(a, b) ? "x " + fmt(fromX(a)) + " · y " + fmt(fromY(b)) : "");
  return { ctx, color, x, y, fromX, line, dot, inside, narrow };
}

function regression(canvas, data, residuals) {
  const { pairedX: xs, pairedY: ys, ids, model, xLabel, yName, prediction } = data;
  const values = residuals ? xs.map((v, i) => ys[i] - model.predict(v).estimate) : ys;
  const xx = extent(xs);
  const curve = linspace(model.min, model.max, 100).map(model.predict);
  const bounds = residuals
    ? [0]
    : curve.flatMap((p) => [p.predictionLow, p.predictionHigh, p.estimate]);
  const yy = extent(values.concat(bounds));
  const p = plot(canvas, xx, yy, residuals ? "" : xLabel, residuals ? "" : yName);
  const { ctx, x, y, line, dot } = p;
  if (residuals) {
    ctx.setLineDash([4, 4]);
    line(
      [
        [xx[0], 0],
        [xx[1], 0],
      ],
      "fit",
      1.5,
    );
    ctx.setLineDash([]);
  } else {
    if (model.n > 2) {
      line(
        curve
          .map((v) => [v.x, v.predictionHigh])
          .concat(
            curve
              .slice()
              .reverse()
              .map((v) => [v.x, v.predictionLow]),
          ),
        "band",
        0,
        true,
      );
    }
    line(
      curve.map((v) => [v.x, v.estimate]),
      "fit",
      2.5,
    );
    canvas.setPoint = (a) => Math.max(model.min, Math.min(model.max, p.fromX(a)));
  }
  ctx.globalAlpha = xs.length > 500 ? 0.45 : 0.83;
  xs.forEach((v, i) => dot(v, values[i], xs.length > 500 ? 2 : p.narrow || residuals ? 3.3 : 4.4));
  ctx.globalAlpha = 1;
  if (!residuals && prediction && !prediction.extrapolated) {
    const { x: a, estimate: b } = prediction;
    ctx.setLineDash([4, 4]);
    line(
      [
        [a, yy[0]],
        [a, b],
      ],
      "ink",
      1.3,
    );
    ctx.setLineDash([]);
    dot(a, b, 7.5, "paper");
    dot(a, b, 5.5, "ink");
  }
  canvas.read = (px, py) => {
    if (!p.inside(px, py)) return "";
    let best = 13 ** 2,
      nearest = -1;
    xs.forEach((v, i) => {
      const d = (x(v) - px) ** 2 + (y(values[i]) - py) ** 2;
      if (d <= best) {
        best = d;
        nearest = i;
      }
    });
    if (nearest >= 0)
      return "Row " + ids[nearest] + " · " + fmt(xs[nearest]) + ", " + fmt(values[nearest]);
    if (residuals) return "";
    const a = canvas.setPoint(px);
    return fmt(a) + " → " + fmt(model.predict(a).estimate);
  };
}

function histogram(canvas, values, overlay = [], title = "") {
  const [min, max] = extent(values.concat(overlay), 0);
  const bins = Math.min(32, Math.max(6, Math.ceil(Math.sqrt(values.length) * 1.5)));
  const dx = (max - min) / bins;
  const at = (v) => Math.max(0, Math.min(bins - 1, Math.floor((v - min) / dx)));
  const counts = (xs) => {
    const result = Array(bins).fill(0);
    for (const v of xs) result[at(v)]++;
    return result;
  };
  const a = counts(values),
    b = counts(overlay);
  const s = summary(values);
  const curve = title
    ? linspace(min, max, 150).map((v) => [v, normalPdf(v, s.mean, s.sampleStddev) * dx * s.count])
    : [];
  const peak = Math.max(...a, ...b, ...curve.map((v) => v[1]));
  const { ctx, x, y, fromX, line, color, inside } = plot(
    canvas,
    [min, max],
    [0, peak * 1.08],
    title,
    title && "Count",
  );
  function bars(series, ink) {
    ctx.fillStyle = color(ink);
    series.forEach((v, i) => {
      const width = x(min + dx) - x(min);
      ctx.fillRect(x(min + i * dx) + 1, y(v), width - 2, y(0) - y(v));
    });
  }
  ctx.globalAlpha = 0.85;
  bars(a, "point");
  ctx.globalAlpha = 0.52;
  bars(b, "fit");
  ctx.globalAlpha = 1;
  if (s.sampleStddev) line(curve, "fit", 2.5);
  canvas.read = (px, py) => {
    if (!inside(px, py)) return "";
    const i = at(fromX(px));
    return (
      fmt(min + i * dx, 2) +
      "–" +
      fmt(min + (i + 1) * dx, 2) +
      " · " +
      a[i] +
      (overlay.length ? " / " + b[i] : "")
    );
  };
}

export function draw(canvas, type, data) {
  const { x: xs, y: ys, stats: s } = data;
  if (type === "scatter" || type === "residual")
    return regression(canvas, data, type === "residual");
  if (type === "hist") return histogram(canvas, xs, data.overlay ? ys : [], data.xLabel);
  if (type === "boot") return histogram(canvas, data.boot);
  if (type === "density") {
    const xx = extent(xs, 0.15);
    const grid = linspace(...xx, 151),
      values = kdeGrid(xs, grid);
    const { line } = plot(canvas, xx, [0, Math.max(...values, 1e-12) * 1.1]);
    const curve = grid.map((v, i) => [v, values[i]]);
    line([[xx[0], 0], ...curve, [xx[1], 0]], "band", 0, true);
    line(curve, "point", 2.3);
  }
  if (type === "box") {
    let lo = s.q1,
      hi = s.q3;
    const { line, dot, fromX, inside } = plot(canvas, extent(xs), [0, 2], "", "", true);
    for (const v of xs) {
      if (v < s.fenceLow || v > s.fenceHigh) dot(v, 1, 4, "fit");
      else {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    line(
      [
        [lo, 1],
        [hi, 1],
      ],
      "point",
    );
    for (const v of [lo, hi])
      line(
        [
          [v, 0.8],
          [v, 1.2],
        ],
        "point",
      );
    const rect = [
      [s.q1, 0.6],
      [s.q3, 0.6],
      [s.q3, 1.4],
      [s.q1, 1.4],
      [s.q1, 0.6],
    ];
    line(rect, "band", 0, true);
    line(rect, "point");
    line(
      [
        [s.median, 0.6],
        [s.median, 1.4],
      ],
      "fit",
      3,
    );
    canvas.read = (px, py) => (inside(px, py) ? fmt(fromX(px)) : "");
  }
  if (type === "qq") {
    const { sample, theo } = normalQQ(xs);
    const xx = extent(theo);
    const { dot, line } = plot(canvas, xx, extent(sample));
    line(
      xx.map((v) => [v, s.mean + v * s.sampleStddev]),
      "fit",
    );
    sample.forEach((v, i) => dot(theo[i], v, 3));
  }
  if (type === "ecdf") {
    const sorted = xs.slice().sort((a, b) => a - b);
    const xx = extent(sorted);
    const { line } = plot(canvas, xx, [0, 1.05]);
    const steps = [[xx[0], 0]];
    sorted.forEach((v, i) => steps.push([v, i / s.count], [v, (i + 1) / s.count]));
    steps.push([xx[1], 1]);
    line(steps, "point", 2);
  }
  if (type === "acf") {
    const values = acfSeries(xs, Math.min(20, s.count - 1));
    const { dot, line } = plot(canvas, [-0.5, values.length - 0.5], [-1, 1.1]);
    line(
      [
        [-0.5, 0],
        [values.length - 0.5, 0],
      ],
      "rule",
    );
    values.forEach((v, i) => {
      if (!Number.isFinite(v)) return;
      line(
        [
          [i, 0],
          [i, v],
        ],
        "point",
      );
      dot(i, v, 3.5);
    });
  }
}

export function comparison(canvas, data) {
  const { analysis, selected, test, demo } = data.stress;
  const { rows, baseline, robust, min, max } = analysis;
  const xs = [min, max];
  const ys = data.pairedY.concat(xs.map(baseline.predict));
  if (robust) ys.push(...xs.map((x) => robust.intercept + robust.slope * x));
  if (selected?.valid) ys.push(...xs.map(selected.predict));
  const xx = extent(xs, 0.075),
    yy = extent(ys, 0.1);
  const { ctx, color, dot, x, y, line, fromX, inside, narrow } = plot(
    canvas,
    xx,
    yy,
    data.xLabel,
    data.yName,
  );
  if (test) {
    ctx.setLineDash([3, 4]);
    line(
      [
        [xx[0], test.target],
        [xx[1], test.target],
      ],
      "muted",
      1.2,
    );
    line(
      [
        [test.at, yy[0]],
        [test.at, yy[1]],
      ],
      "muted",
      1.2,
    );
    ctx.setLineDash([]);
  }
  line(
    xs.map((v) => [v, baseline.predict(v)]),
    "baseline",
    2.6,
  );
  if (selected?.valid) {
    line(
      xs.map((v) => [v, selected.predict(v)]),
      "point",
      2.6,
    );
  }
  if (robust) {
    ctx.setLineDash([7, 4]);
    line(
      xs.map((v) => [v, robust.intercept + robust.slope * v]),
      "robust",
      2.3,
    );
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = rows.length > 500 ? 0.38 : 0.83;
  for (const row of rows) {
    if (row !== selected) dot(row.x, row.y, rows.length > 500 ? 2 : narrow ? 3.2 : 4.6, "point");
  }
  ctx.globalAlpha = 1;
  if (test) {
    for (const [v, ink] of [
      [test.estimate, "baseline"],
      [selected?.predict(test.at), "point"],
    ]) {
      if (!Number.isFinite(v)) continue;
      dot(test.at, v, 6, "paper");
      dot(test.at, v, 4.5, ink);
    }
  }
  if (selected) {
    const { x: a, y: b, id } = selected;
    ctx.globalAlpha = 0.17;
    dot(a, b, 15, "hot");
    ctx.globalAlpha = 1;
    dot(a, b, 8, "hot");
    dot(a, b, 5, "paper");
    dot(a, b, 2, "hot");
    const label = (demo && id === 25 && !narrow ? "Guided pilot · " : "") + "Row " + id;
    ctx.font = "600 " + (narrow ? 10 : 12) + "px system-ui";
    const direction = x(a) > canvas.width / (ctx.getTransform().a * 2) ? -1 : 1;
    ctx.textAlign = direction < 0 ? "right" : "left";
    ctx.fillStyle = color("hot");
    ctx.strokeStyle = color("paper");
    ctx.lineWidth = 4;
    const left = x(a) + direction * 19;
    ctx.strokeText(label, left, y(b) + 4);
    ctx.fillText(label, left, y(b) + 4);
  }
  canvas.nearest = (px, py) => {
    let best = 16 * 16,
      found = null;
    for (const row of rows) {
      const d = (x(row.x) - px) ** 2 + (y(row.y) - py) ** 2;
      if (d < best) {
        best = d;
        found = row;
      }
    }
    return found;
  };
  canvas.read = (px, py) => {
    const r = canvas.nearest(px, py);
    if (r) return "Row " + r.id + " · " + fmt(r.x) + ", " + fmt(r.y);
    if (!inside(px, py)) return "";
    return "Predict at X = " + fmt(fromX(px), 2);
  };
  canvas.setPoint = (px) => Math.max(min, Math.min(max, fromX(px)));
}
