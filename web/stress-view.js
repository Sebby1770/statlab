import { influence, challenge, sensitivityScan } from "./influence.js";
import { comparison, fmt } from "./charts.js";

const $ = (id) => document.getElementById(id);
const sign = (n) => (n > 0 ? "+" : "") + fmt(n, 2);
const perPage = 10;

export function createStress(data, demo) {
  const analysis = influence(data.pairedX, data.pairedY, data.ids);
  if (!analysis) return null;
  const selected = analysis.ranked[0];
  const at = demo ? 11 : +(analysis.min + (analysis.max - analysis.min) / 2).toPrecision(6);
  const target = demo ? 60 : +analysis.baseline.predict(at).toPrecision(5);
  return { analysis, selected, demo, at, target, page: 0, flipsOnly: false };
}

function rowsTable(state, choose) {
  const { analysis, selected, test, flipsOnly } = state;
  const outcomes = new Map(analysis.rows.map((r, i) => [r.id, test?.outcomes[i]]));
  const all = flipsOnly
    ? analysis.ranked.filter((r) => outcomes.get(r.id)?.flipped)
    : analysis.ranked;
  const body = $("influence-table").tBodies[0];
  const max = analysis.ranked[0].cooks;
  body.replaceChildren();
  const start = state.page * perPage;
  for (const r of all.slice(start, start + perPage)) {
    const tr = body.insertRow();
    const btn = document.createElement("button");
    btn.textContent = "Row " + r.id;
    btn.setAttribute("aria-pressed", String(selected === r));
    if (selected === r) tr.className = "selected";
    btn.onclick = () => {
      choose(r, false);
      const buttons = body.querySelectorAll("button");
      for (const button of buttons)
        if (button.textContent === btn.textContent) button.focus({ preventScroll: true });
    };
    tr.insertCell().append(btn);
    const cook = tr.insertCell();
    cook.textContent = fmt(r.cooks);
    cook.style.setProperty("--weight", (max > 0 ? (r.cooks / max) * 100 : 0) + "%");
    const o = outcomes.get(r.id);
    for (const n of [r.leverage, r.residual, r.slope, o?.value])
      tr.insertCell().textContent = fmt(n);
    const result = tr.insertCell();
    if (o?.flipped) result.className = "outcome-flip";
    result.textContent = !o
      ? "—"
      : (o.value >= test.target ? "Met" : "Missed") + (o.flipped ? " · changed" : "");
  }
  $("influence-page").textContent = all.length
    ? start + 1 + "–" + Math.min(start + perPage, all.length) + " of " + all.length
    : "No changes";
  $("influence-prev").disabled = !state.page;
  $("influence-next").disabled = start + perPage >= all.length;
}

function sweep(state, setX) {
  const { test, analysis } = state;
  $("sweep").hidden = !test;
  if (!test) {
    state.scan = null;
    return;
  }
  if (state.scan?.target !== test.target) state.scan = sensitivityScan(analysis, test.target);
  const { points, peak, valid } = state.scan;
  const chart = $("profile");
  // Positions are always generated from numeric grid coordinates.
  const height = (v) => 2 + (40 * v) / Math.max(1, peak.flips);
  const x = (at) => ((at - analysis.min) / (analysis.max - analysis.min)) * 300;
  chart.replaceChildren();
  function rect(left, h, width, ink) {
    const bar = document.createElementNS(chart.namespaceURI, "rect");
    bar.setAttribute("x", left);
    bar.setAttribute("y", 46 - h);
    bar.setAttribute("width", width);
    bar.setAttribute("height", h);
    bar.setAttribute("fill", "var(--" + ink + ")");
    chart.append(bar);
  }
  for (const [i, p] of points.entries())
    rect(3 * i, height(p.flips), 2.5, p.flips ? "hot" : "rule");
  if (test.at >= analysis.min && test.at <= analysis.max) rect(x(test.at), 46, 2.5, "ink");
  $("peak").textContent = peak.flips
    ? "Peak of " + peak.flips + " / " + valid + " changes at X = " + fmt(peak.at, 4)
    : "No changes across 101 tested X values";
  $("jump").disabled = !peak.flips;
  $("jump").onclick = () => setX(peak.at, true);
  chart.onclick = (e) => {
    const point = Math.round(
      (100 * (e.clientX - chart.getBoundingClientRect().left)) / chart.clientWidth,
    );
    setX(points[Math.max(0, Math.min(100, point))].at, true);
  };
}

export function renderStress(data) {
  const state = data.stress;
  const { analysis, demo } = state;
  $("goal").labels[0].textContent = demo ? "Retention target (%)" : "Target Y";
  const { baseline, robust, min, max, rows, ranked } = analysis;
  const input = $("forecast-x"),
    slider = $("forecast-slider"),
    goal = $("goal");
  slider.min = min;
  slider.max = max;
  input.value = state.at;
  goal.value = state.target;
  $("forecast-label").textContent = data.xLabel;
  $("robust-key").hidden = !robust;
  $("robust-key").textContent =
    robust?.sampleSize < rows.length ? "Theil–Sen (sample)" : "Theil–Sen";
  $("flips").checked = state.flipsOnly;

  function choose(r, follow = true) {
    state.selected = r === state.selected ? null : r;
    if (follow) {
      state.flipsOnly = false;
      $("flips").checked = false;
      state.page = Math.floor(ranked.indexOf(r) / perPage);
    }
    refresh();
  }
  function refresh() {
    const r = state.selected;
    const id = r ? "row " + r.id : "";
    const test = (state.test = challenge(analysis, state.at, state.target));
    const label = r ? "Without " + id : "No holdout";
    $("held-key").hidden = !r?.valid;
    $("held-key").textContent = label;
    $("restore").textContent = r ? "Restore " + id : "Hold out top row";
    $("restore").onclick = () => choose(r ?? ranked[0]);
    $("stress-title").textContent = !r
      ? "All observations included"
      : !r.valid
        ? "Removing this row breaks the fit"
        : r.reverses
          ? "The slope reverses"
          : Math.sign(r.slope) !== Math.sign(baseline.slope)
            ? "The slope changes"
            : "The slope keeps its direction";
    const context =
      demo && r?.id === 25 ? "The guided pilot has longer onboarding than every other cohort." : "";
    $("stress-caption").textContent = !r
      ? "Choose a point to compare the fitted line with and without that observation."
      : !r.valid
        ? "The remaining X values have too little variation to fit a line reliably."
        : "Slope " +
          sign(baseline.slope) +
          " → " +
          sign(r.slope) +
          " without " +
          id +
          ". " +
          (context || "Cook’s D " + fmt(r.cooks) + " · leverage " + fmt(r.leverage) + ".");
    slider.value = state.at;
    const current = r?.valid && test ? r.predict(test.at) : NaN;
    const forecasts = $("forecasts");
    forecasts.replaceChildren();
    for (const [title, value] of [
      ["All rows", test?.estimate],
      [label, current],
      ["Theil–Sen", test?.robust],
    ]) {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = title;
      const dd = document.createElement("dd");
      dd.textContent = fmt(value, 2) + (demo && Number.isFinite(value) ? "%" : "");
      row.append(dt, dd);
      forecasts.append(row);
    }
    const decision = $("verdict");
    const headline = document.createElement("strong"),
      note = document.createElement("p");
    const changed = Number.isFinite(current) && current >= test.target !== test.clears;
    decision.classList.toggle("flip", changed);
    if (!test) headline.textContent = "Enter a finite X and target.";
    else {
      const full = test.clears ? "Target met" : "Target missed";
      headline.textContent = full + (changed ? (test.clears ? " → missed" : " → met") : "");
      note.textContent =
        "Target changes in " + test.flips + " of " + test.valid + " single-row refits.";
    }
    decision.replaceChildren(headline, note);
    const limits = [];
    if (test?.extrapolations)
      limits.push(
        "Outside the X range of " +
          test.extrapolations +
          (test.extrapolations === 1 ? " refit." : " refits."),
      );
    if (test && test.valid < rows.length)
      limits.push("Unstable refits excluded · " + (rows.length - test.valid));
    $("limits").textContent = limits.join(" ");
    sweep(state, setX);
    comparison($("comparison"), data);
    rowsTable(state, choose);
  }
  input.oninput = goal.oninput = () => {
    state.at = input.valueAsNumber;
    state.target = goal.valueAsNumber;
    state.page = 0;
    refresh();
  };
  function setX(value, exact = false) {
    input.value = exact ? value : +Number(value).toPrecision(6);
    input.oninput();
  }
  slider.oninput = () => setX(slider.value);
  const canvas = $("comparison");
  canvas.onclick = (e) => {
    const point = canvas.nearest(e.offsetX, e.offsetY);
    if (point) choose(point);
    else setX(canvas.setPoint(e.offsetX));
  };
  $("flips").onchange = () => {
    state.flipsOnly = $("flips").checked;
    state.page = 0;
    rowsTable(state, choose);
  };
  $("influence-next").onclick = () => {
    state.page++;
    rowsTable(state, choose);
  };
  $("influence-prev").onclick = () => {
    state.page--;
    rowsTable(state, choose);
  };
  refresh();
}

export function diagnosticsCsv(state) {
  const { analysis, selected, test } = state;
  const result = [
    "row,x,y,held_out,leverage,residual,cooks_distance,deleted_slope,deleted_intercept,predict_at,target_y,full_prediction,deleted_prediction,robust_prediction,changes_target,extrapolated",
  ];
  analysis.rows.forEach((row, i) => {
    const o = test?.outcomes[i];
    result.push(
      [
        row.id,
        row.x,
        row.y,
        Number(row === selected),
        row.leverage,
        row.residual,
        row.cooks,
        row.slope,
        row.intercept,
        test?.at,
        test?.target,
        test?.estimate,
        o?.value,
        test?.robust,
        Number(o?.flipped),
        Number(o?.extrapolated),
      ]
        .map((value) => (Number.isFinite(value) ? value : ""))
        .join(","),
    );
  });
  return result.join("\r\n") + "\r\n";
}
