import {
  ks2samp,
  mannwhitney,
  meanCi,
  numericColumn,
  pearson,
  quantileSorted,
  regressionModel,
  spearman,
  summary,
  tCdf,
  ttestRel,
} from "./stats.js";
import { setupTransit } from "./transit-mode.js";
import { setupMix } from "./mix-mode.js";
import { readData, selectRows, workingCsv } from "./dataset.js";
import { comparison, draw, fmt } from "./charts.js";
import { createStress, diagnosticsCsv, renderStress } from "./stress-view.js";

const $ = (id) => document.getElementById(id);
const paths = {
  transit: "M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M1 12h22M14 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4",
  mix: "M3 5h3c5 0 7 14 12 14h3M3 19h3c5 0 7-14 12-14h3M17 2l4 3-4 3M17 16l4 3-4 3",
  stress: "M2 12h5l3-8 4 16 3-8h5",
  pointer: "M4 3l5 17 3-7 7-3zM13 13l7 7",
  regression: "M3 3v18h18M7 16 20 5M7 10h.2M14 15h.2M13 6h.2M19 11h.2",
  distribution: "M3 20h18M5 16v-5M10 16V4M15 16V7M20 16v-4",
  data: "M3 4h18v16H3zM3 9h18M3 14h18M9 9v11M15 9v11",
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M19 5l-1 1M5 19l1-1M19 19l-1-1",
  import: "M4 15v5h16v-5M12 16V3M7 8l5-5 5 5",
  download: "M4 15v5h16v-5M12 3v13M7 11l5 5 5-5",
  file: "M5 2h9l5 5v15H5ZM14 2v6h5M9 12h6M9 16h6",
  expand: "m7 9 5-5 5 5M7 15l5 5 5-5",
  swap: "M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  close: "M6 6l12 12M6 18 18 6",
  code: "m7 6-5 6 5 6M17 6l5 6-5 6M14 3l-4 18",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
};
function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document.querySelectorAll("[data-icon]").forEach((node) => {
  node.outerHTML = icon(node.dataset.icon);
});

let source,
  sourceName,
  data,
  worker,
  loadId = 0,
  page = 0;
let view = "stress";
let cohortDemo = false;
const names = {
  stress: "Regression stress test",
  regression: "Linear regression",
  distribution: "Distribution",
  data: "Data explorer",
};
const titles = {
  scatter: "Linear regression",
  residual: "Residuals",
  hist: "Histogram",
  box: "Box plot",
  density: "Density",
  qq: "Normal Q–Q",
  ecdf: "Empirical CDF",
  acf: "Autocorrelation",
  boot: "Bootstrap means",
};
const savedText = "statlab-last-csv",
  savedName = "statlab-last-name";
let toast;
function status(message) {
  $("status").textContent = message;
  clearTimeout(toast);
  toast = setTimeout(() => {
    $("status").textContent = "";
  }, 4500);
}
function element(tag, text, parent) {
  const child = document.createElement(tag);
  child.textContent = text;
  parent?.append(child);
  return child;
}
function metrics(id, entries) {
  const list = $(id);
  list.replaceChildren();
  for (const [key, value] of entries) {
    const row = element("div", "", list);
    element("dt", key, row);
    element("dd", value, row);
  }
}
function interval(lo, hi) {
  return Number.isFinite(lo) ? fmt(lo) + " to " + fmt(hi) : "—";
}
function theme(dark) {
  document.documentElement.dataset.theme = dark ? "night" : "day";
  $("theme").setAttribute("aria-pressed", String(dark));
  $("theme").innerHTML = icon(dark ? "sun" : "moon");
  try {
    localStorage.setItem("statlab-theme", dark ? "night" : "daylight");
  } catch {}
  redraw();
  if (transit.active()) transit.draw();
}
function clearSaved() {
  try {
    localStorage.removeItem(savedText);
    localStorage.removeItem(savedName);
    localStorage.removeItem("statlab-paste");
    $("forget").hidden = true;
    $("remember").checked = false;
  } catch {
    status("Storage is unavailable.");
  }
}
function showView(next) {
  if (mix.active() || transit.active()) return;
  view = next;
  document.querySelectorAll("[data-view]").forEach((button) => {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  render();
}
function load(text, name, paste, remember, sample = false) {
  const parsed = readData(text, paste);
  const columns = parsed.numericColumns;
  source = parsed;
  sourceName = name;
  $("filename").textContent = name;
  $("filename").title = name;
  $("size").textContent =
    parsed.rows.length.toLocaleString() + " rows · " + parsed.headers.length + " columns";
  for (const select of [$("col-a"), $("col-b")]) {
    select.replaceChildren(...columns.map((key) => new Option(key, key)));
  }
  $("col-b").prepend(new Option("None", ""));
  $("col-a").value = columns[sample && columns.length === 3 ? 1 : 0];
  $("col-b").value = columns[sample && columns.length === 3 ? 2 : 1] || "";
  for (const id of ["drop", "log", "excluded", "overlay"]) $(id).checked = false;
  $("load").close();
  $("paste").value = "";
  if (remember !== undefined) {
    clearSaved();
    if (remember) {
      try {
        localStorage.setItem(savedName, name);
        localStorage.setItem(savedText, text);
        localStorage.setItem("statlab-paste", String(paste));
        $("remember").checked = true;
        $("forget").hidden = false;
      } catch {
        clearSaved();
        status("Data loaded, but browser storage is unavailable or full.");
      }
    }
  }
  cohortDemo = sample === "cohorts";
  view = cohortDemo ? "stress" : columns.length > 1 ? "regression" : "distribution";
  compute();
}
async function importData(input, name, paste = false, sample = false, preview = false) {
  const id = ++loadId;
  const remember = preview ? undefined : !sample && $("remember").checked;
  try {
    const text = await input();
    if (id === loadId) load(text, name, paste, remember, sample);
  } catch (err) {
    if (id !== loadId) return;
    $("error").textContent = err.message;
    if (!$("load").open) $("load").showModal();
  }
}
function example(kind = "solar", preview = false) {
  const bench = kind === "bench";
  const cohorts = kind === "cohorts";
  importData(
    async () => {
      const result = await fetch(
        cohorts ? "./cohorts.csv" : bench ? "./sample.csv" : "./solar.csv",
      );
      if (!result.ok) throw new Error("Example unavailable. Choose another file or paste data.");
      return result.text();
    },
    cohorts ? "Launch cohorts" : bench ? "Phosphor test" : "Solar output",
    false,
    kind,
    preview,
  );
}

function compute(resetValue = true) {
  if (!source) return;
  const xName = $("col-a").value,
    yName = $("col-b").value;
  const log = $("log").checked,
    drop = $("drop").checked;
  const level = $("confidence").value;
  const confidence = parseInt(level) / 100;
  const selected = selectRows(source, xName, yName, drop, log);
  const { x, y, pairedX, pairedY } = selected;
  const stats = x.length ? summary(x) : null;
  const model = regressionModel(pairedX, pairedY, confidence);
  const test = ttestRel(pairedX, pairedY);
  const bivariate = yName
    ? {
        n: pairedX.length,
        pearson: pearson(pairedX, pairedY),
        spearman: spearman(pairedX, pairedY),
        linreg: model,
        paired: { ...test, p: 2 * tCdf(-Math.abs(test.t), test.df) },
        mannwhitney: mannwhitney(x, y),
        ks: ks2samp(x, y),
      }
    : null;

  const sameX =
    data &&
    source === data.source &&
    data.xName === xName &&
    data.log === log &&
    data.drop === drop;
  if (!sameX && worker) {
    worker.terminate();
    worker = null;
  }
  data = {
    source,
    ...selected,
    xName,
    yName,
    log,
    drop,
    level,
    confidence,
    stats,
    model,
    xLabel: log ? "log₁₀(" + xName + ")" : xName,
    bivariate,
    ci: meanCi(x, confidence),
    boot: sameX ? data.boot : null,
    overlay: $("overlay").checked && y.length > 0,
  };
  // Keep resampling off the main thread. Never reuse draws for a different X.
  if (!sameX && x.length) {
    try {
      const job = new Worker("./bootstrap-worker.js", { type: "module" });
      worker = job;
      const finish = (boot) => {
        if (worker !== job) return;
        job.terminate();
        worker = null;
        data.boot = boot;
        renderBoot();
      };
      job.onmessage = (event) => finish(event.data);
      job.onerror = () => finish([]);
      job.postMessage(x);
    } catch {
      data.boot = [];
    }
  }
  if (model) {
    $("slider").min = model.min;
    $("slider").max = model.max;
    $("min").textContent = fmt(model.min);
    $("max").textContent = fmt(model.max);
    if (resetValue) $("value").value = Number(((model.min + model.max) / 2).toPrecision(5));
  }
  $("swap").disabled = !yName;
  $("overlay").disabled = !yName;
  $("working-note").style.display =
    x.length !== source.rows.length || (yName && pairedX.length !== x.length) ? "block" : "";
  $("working-note").textContent =
    x.length +
    " of " +
    source.rows.length +
    " X values retained" +
    (yName ? " · " + pairedX.length + " complete pairs" : "") +
    ".";
  $("excluded").checked = false;
  page = 0;
  showView(view);
}

function prediction() {
  if (!data?.model) return;
  const result = data.model.predict($("value").valueAsNumber);
  data.prediction = result;
  const box = $("estimate");
  box.replaceChildren();
  element("span", "Predicted " + data.yName, box);
  element("strong", fmt(result?.estimate), box);
  if (!result) element("small", "Enter a finite X value.", box);
  else {
    $("slider").value = result.x;
    if (result.extrapolated) element("small", "Outside observed range", box);
    else if (data.model.n === 2) element("small", "Intervals need ≥ 3 pairs", box);
  }
  metrics("ranges", [
    [data.level + " mean CI", interval(result?.meanLow, result?.meanHigh)],
    [data.level + " prediction", interval(result?.predictionLow, result?.predictionHigh)],
  ]);
  draw($("scatter"), "scatter", data);
}
function renderRegression() {
  const { model, bivariate: b, pairedX, level } = data;
  const { n, r2, slope, intercept, residualStddev } = model;
  metrics("fit", [
    ["R² score", fmt(r2, 4)],
    ["Pearson r", fmt(b.pearson, 4)],
    ["Slope", fmt(slope, 4)],
    ["Intercept", fmt(intercept, 4)],
  ]);
  $("band-label").hidden = n < 3;
  $("band-label").textContent = level + " prediction interval";
  $("value-label").textContent = "Predict at X";
  $("value").title = data.xLabel;
  metrics("pairs", [
    ["Complete pairs", pairedX.length],
    ["Spearman ρ", fmt(b.spearman, 4)],
    ["Residual std. error", fmt(residualStddev, 4)],
    ["Paired t (X − Y)", fmt(b.paired.t, 4)],
    ["Degrees of freedom", fmt(b.paired.df)],
    ["Two-sided p", fmt(b.paired.p, 4)],
  ]);
  prediction();
  draw($("residual"), "residual", data);
}
function renderBoot() {
  if (!data?.stats) return;
  const { boot, confidence, level } = data;
  const alpha = (1 - confidence) / 2;
  data.bootstrap = boot?.length
    ? {
        lo: quantileSorted(boot, alpha),
        hi: quantileSorted(boot, 1 - alpha),
        mean: data.stats.mean,
        nboot: boot.length,
        seed: 1,
      }
    : null;
  $("boot").hidden = !data.bootstrap;
  syncExports();
  $("boot-note").textContent = data.bootstrap
    ? level + " percentile CI for the mean · " + interval(data.bootstrap.lo, data.bootstrap.hi)
    : boot
      ? "Bootstrap unavailable."
      : "Resampling…";
  if (data.bootstrap && view === "distribution") draw($("boot"), "boot", data);
}
function renderDistribution() {
  const { stats: s, ci, level, bivariate: b } = data;
  metrics("summary", [
    ["Observations", s.count],
    ["Mean", fmt(s.mean)],
    ["Median", fmt(s.median)],
    ["Std. deviation", fmt(s.sampleStddev)],
  ]);
  metrics("details", [
    [level + " mean CI", interval(ci.lo, ci.hi)],
    ["Minimum", fmt(s.min)],
    ["First quartile", fmt(s.q1)],
    ["Third quartile", fmt(s.q3)],
    ["Maximum", fmt(s.max)],
    ["IQR", fmt(s.iqr)],
    ["Median abs. deviation", fmt(s.mad)],
  ]);
  metrics(
    "independent",
    b
      ? [
          ["X / Y counts", data.x.length + " / " + data.y.length],
          ["Y mean", fmt(summary(data.y).mean)],
          ["KS distance", fmt(b.ks, 4)],
          ["Mann–Whitney U", fmt(b.mannwhitney.u)],
          ["Two-sided p", fmt(b.mannwhitney.p, 4)],
        ]
      : [["Select Y to compare samples.", ""]],
  );
  const outliers = data.records.filter((r) => r.x < s.fenceLow || r.x > s.fenceHigh);
  $("outliers").textContent =
    s.outlierCount +
    " outside " +
    interval(s.fenceLow, s.fenceHigh) +
    (outliers.length
      ? " · " +
        outliers
          .slice(0, 20)
          .map((r) => "row " + r.id + " (" + fmt(r.x) + ")")
          .join(", ")
      : "") +
    (outliers.length > 20 ? " …" : "");
  $("hist-label").textContent = data.xLabel;
  $("normal-label").hidden = !s.sampleStddev;
  $("overlay-label").textContent = data.yName;
  $("overlay-label").hidden = !data.overlay;
  redraw();
}

function renderData() {
  const body = $("columns").tBodies[0];
  body.replaceChildren();
  for (const name of source.numericColumns) {
    const s = summary(numericColumn(source.columns, name));
    const row = body.insertRow();
    if (name === data.xName) row.className = "selected";
    const button = element("button", name, row.insertCell());
    button.className = "link";
    button.onclick = () => {
      $("col-a").value = name;
      changeX();
    };
    for (const v of [
      s.count,
      source.rows.length - s.count,
      fmt(s.mean),
      fmt(s.median),
      fmt(s.sampleStddev),
      s.outlierCount,
    ]) {
      row.insertCell().textContent = v;
    }
  }
  const head = $("rows").tHead;
  head.replaceChildren();
  const row = head.insertRow();
  for (const name of ["Row", "Pair status", "Working X", ...source.headers])
    element("th", name, row);
  renderRows();
}
function renderRows() {
  const records = $("excluded").checked
    ? data.records.filter((r) => r.status !== "Included")
    : data.records;
  const start = page * 25;
  const body = $("rows").tBodies[0];
  body.replaceChildren();
  for (const record of records.slice(start, start + 25)) {
    const tr = body.insertRow();
    for (const value of [
      record.id,
      record.status,
      fmt(record.x, 6),
      ...source.headers.map((h) => record.row[h]),
    ]) {
      tr.insertCell().textContent = value === "" ? "—" : value;
    }
  }
  $("prev").disabled = page === 0;
  $("next").disabled = start + 25 >= records.length;
  $("page").textContent = records.length
    ? start + 1 + "–" + Math.min(start + 25, records.length) + " of " + records.length
    : "No rows";
}

function render() {
  if (!source || mix.active() || transit.active()) return;
  $("title").textContent = names[view];
  $("level").hidden = view === "data" || view === "stress";
  const demo =
    cohortDemo &&
    data.xName === source.headers[0] &&
    data.yName === source.headers[1] &&
    !data.log &&
    !data.drop;
  $("demo-tag").hidden = view !== "stress" || !demo;
  $("launch-demo").hidden = view !== "stress" || demo;
  if (view === "stress" && !data.stress && data.model) data.stress = createStress(data, demo);
  const error = !data.stats
    ? "No X values remain. Turn off a transformation or select another column."
    : view === "stress" && !data.stress
      ? "Select two columns with at least three complete pairs and varying X to run the stress test."
      : view === "regression" && !data.model
        ? "Select X and Y with at least two complete rows and varying X, or use Distribution to explore one column."
        : "";
  $("empty").hidden = !error || view === "data";
  $("empty").textContent = error;
  for (const name of Object.keys(names)) $(name).hidden = name !== view || !$("empty").hidden;
  $("export").disabled = !data.stats;
  syncExports();
  if (!$("empty").hidden) {
    renderBoot();
    return;
  }
  if (view === "stress") renderStress(data);
  else if (view === "data") renderData();
  else if (view === "regression") renderRegression();
  else renderDistribution();
  renderBoot();
}

function redraw() {
  if (!data?.stats || mix.active() || transit.active()) return;
  for (const canvas of document.querySelectorAll(".view:not([hidden]) canvas:not([hidden])")) {
    if (canvas.id === "comparison") comparison(canvas, data);
    else if (canvas.id !== "boot" || data.boot?.length) draw(canvas, canvas.id, data);
  }
}

function download(blob, filename) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "statlab-" + filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function results() {
  const { xName, yName, stats, ci, level, bootstrap, bivariate, model, drop, log } = data;
  return {
    source: sourceName,
    rows: source.rows.length,
    column: xName,
    column2: yName || null,
    transformations: { removeOutliers: drop, log10: log },
    confidence: level,
    summary: stats,
    meanCi: ci,
    bootstrap,
    bivariate,
    prediction: model?.predict($("value").valueAsNumber) ?? null,
    stress: data.stress && {
      selectedRow: data.stress.selected?.id ?? null,
      robust: data.stress.analysis.robust,
      rows: data.stress.analysis.rows,
      challenge: data.stress.test,
      sensitivityScan: data.stress.scan,
    },
  };
}
function reportRows() {
  const { stats: s, level, ci, model: m, bivariate: b, bootstrap: boot } = data;
  const rows = [
    ["Count", s.count],
    ["Mean", fmt(s.mean, 5)],
    ["Median", fmt(s.median, 5)],
    ["Sample std. deviation", fmt(s.sampleStddev, 5)],
    ["IQR", fmt(s.iqr)],
    ["Outliers", s.outlierCount],
    ["Range", interval(s.min, s.max)],
    [level + " mean CI", interval(ci.lo, ci.hi)],
    [level + " bootstrap CI", interval(boot?.lo, boot?.hi)],
  ];
  if (b)
    rows.push(
      ["Complete pairs", b.n],
      ["Pearson r", fmt(b.pearson, 5)],
      ["Spearman ρ", fmt(b.spearman, 5)],
    );
  if (m) {
    const p = m.predict($("value").valueAsNumber);
    rows.push(["Slope", fmt(m.slope, 5)], ["Intercept", fmt(m.intercept, 5)], ["R²", fmt(m.r2, 5)]);
    if (p)
      rows.push(
        [
          "Estimate at X = " + fmt(p.x, 5) + (p.extrapolated ? " (extrapolated)" : ""),
          fmt(p.estimate, 5),
        ],
        [level + " fitted mean CI", interval(p.meanLow, p.meanHigh)],
        [level + " prediction interval", interval(p.predictionLow, p.predictionHigh)],
      );
  }
  if (data.stress) {
    const { selected, analysis, test } = data.stress;
    rows.push(
      ["Theil–Sen slope", fmt(analysis.robust?.slope, 5)],
      ["Robust slope sample size", analysis.robust?.sampleSize ?? "—"],
    );
    if (selected)
      rows.push(
        ["Held-out source row", selected.id],
        ["Cook’s distance", fmt(selected.cooks, 5)],
        ["Slope without row", fmt(selected.slope, 5)],
      );
    if (test)
      rows.push(
        ["Stress test X", fmt(test.at)],
        ["Target Y", fmt(test.target)],
        ["Full forecast", fmt(test.estimate)],
        ["Forecast without held-out row", fmt(selected?.predict(test.at))],
        ["Theil–Sen forecast", fmt(test.robust)],
        ["Target changes", test.flips + " of " + test.valid + " valid refits"],
      );
  }
  return rows;
}
function reportHtml() {
  const doc = document.implementation.createHTMLDocument("StatLab report");
  element(
    "style",
    "body{font:15px system-ui;margin:3em auto;max-width:800px;padding:0 1em;color:#202038}img,table{width:100%}td{border-bottom:1px solid #eee;padding:6px}figure{margin:2em 0;break-inside:avoid}h2{font-size:18px}",
    doc.head,
  );
  element("h1", sourceName, doc.body);
  element(
    "p",
    "X = " +
      data.xLabel +
      (data.drop ? " (outliers removed)" : "") +
      (data.yName ? " · Y = " + data.yName : ""),
    doc.body,
  );
  const table = element("table", "", doc.body);
  for (const [name, value] of reportRows()) {
    const tr = table.insertRow();
    tr.insertCell().textContent = name;
    tr.insertCell().textContent = value;
  }
  const canvas = document.createElement("canvas");
  if (data.stress) {
    comparison(canvas, data);
    const figure = element("figure", "", doc.body);
    element("h2", "Regression stress test", figure);
    const img = element("img", "", figure);
    img.alt = "Full line, single deletion and robust reference";
    img.src = canvas.toDataURL();
    element(
      "p",
      "Orange shows the full fit. Purple shows the fit without the selected row. Green shows the Theil–Sen reference.",
      figure,
    );
  }
  for (const [id, title] of Object.entries(titles)) {
    if (!data.model && ["scatter", "residual"].includes(id)) continue;
    if (!data.bootstrap && id === "boot") continue;
    draw(canvas, id, { ...data, prediction: results().prediction });
    const figure = element("figure", "", doc.body);
    element("h2", title, figure);
    const img = element("img", "", figure);
    img.alt = title;
    img.src = canvas.toDataURL();
  }
  return "<!doctype html>" + doc.documentElement.outerHTML;
}
function syncExports() {
  $("csv").disabled = view !== "distribution" && !!data.yName && !data.pairedX.length;
  $("json").disabled = $("html").disabled = $("markdown").disabled = !data.boot;
}
function exportData(type) {
  if (!data?.stats) return;
  if (type !== "csv" && !data.boot) {
    status("Still resampling. Export when the bootstrap finishes.");
    return;
  }
  if (type === "csv") {
    const pair = view !== "distribution" && data.yName;
    download(new Blob([workingCsv(data, pair)], { type: "text/csv" }), "working.csv");
  } else if (type === "json") {
    download(
      new Blob([JSON.stringify(results(), null, 2)], { type: "application/json" }),
      "export.json",
    );
  } else if (type === "html") {
    download(new Blob([reportHtml()], { type: "text/html" }), "report.html");
  } else if (type === "markdown") {
    const rows = reportRows().map(([key, value]) => "| " + key + " | " + value + " |");
    const text = ["| Metric | Value |", "| --- | ---: |", ...rows].join("\n");
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => status("Copied Markdown table."),
        () => status("Clipboard permission denied."),
      );
    } else status("Clipboard unavailable in this browser.");
  }
  $("save").close();
}

function changeX() {
  if ($("col-a").value === $("col-b").value) $("col-b").value = data.xName;
  $("log").checked = false;
  $("drop").checked = false;
  compute();
}
$("col-a").onchange = changeX;
$("col-b").onchange = () => {
  if ($("col-b").value === $("col-a").value) {
    if (!data.yName) {
      $("col-b").value = "";
      status("Choose a different column for Y.");
      return;
    }
    $("col-a").value = data.yName;
    changeX();
  } else {
    if (!$("col-b").value && view === "regression") view = "distribution";
    compute();
  }
};
$("swap").onclick = () => {
  $("col-a").value = data.yName;
  $("col-b").value = data.xName;
  changeX();
};
$("log").onchange = $("drop").onchange = () => compute();
$("confidence").onchange = () => compute(false);
$("overlay").onchange = () => {
  data.overlay = $("overlay").checked;
  $("overlay-label").hidden = !data.overlay;
  draw($("hist"), "hist", data);
};
$("excluded").onchange = () => {
  page = 0;
  renderRows();
};
$("prev").onclick = () => {
  page--;
  renderRows();
};
$("next").onclick = () => {
  page++;
  renderRows();
};
$("value").oninput = prediction;
$("slider").oninput = () => {
  $("value").value = +Number($("slider").value).toPrecision(6);
  prediction();
};
$("scatter").onclick = (event) => {
  $("value").value = +$("scatter").setPoint(event.offsetX).toPrecision(6);
  prediction();
};
$("download-influence").onclick = () => {
  if (data?.stress)
    download(new Blob([diagnosticsCsv(data.stress)], { type: "text/csv" }), "influence.csv");
};
$("save-plot").onclick = () => $("scatter").toBlob((blob) => download(blob, "regression.png"));
$("theme").onclick = () => theme(document.documentElement.dataset.theme !== "night");
const mix = setupMix({ download, status });
const transit = setupTransit({ download, status });
$("transit-open").onclick = () => {
  if (mix.active()) mix.deactivate();
  transit.activate();
};
$("mix-open").onclick = () => {
  if (transit.active()) transit.deactivate();
  mix.activate();
};
$("export").onclick = () => {
  if (transit.active()) return transit.export();
  if (mix.active()) return mix.export();
  if (!data) return;
  $("csv").textContent =
    view !== "distribution" && data.yName ? "Paired rows CSV" : "Working X values CSV";
  $("csv").insertAdjacentHTML("afterbegin", icon("data"));
  syncExports();
  $("save").showModal();
};
for (const id of ["html", "csv", "json", "markdown"]) $(id).onclick = () => exportData(id);
$("import").onclick = $("source").onclick = () => {
  if (transit.active()) return transit.openImport();
  if (mix.active()) return mix.openImport();
  $("error").textContent = "";
  $("load").showModal();
};
$("transit-regular").onclick = () => {
  $("transit-input").close();
  transit.deactivate();
  showView("regression");
  $("paste").value = $("transit-paste").value;
  $("import").click();
};
$("mix-regular").onclick = () => {
  $("mix-import").close();
  mix.deactivate();
  showView("regression");
  $("paste").value = $("mix-paste").value;
  $("import").click();
};
$("browse").onclick = () => $("file").click();
$("file").onchange = () => {
  const file = $("file").files[0];
  if (file) importData(() => file.text(), file.name);
  $("file").value = "";
};
$("ingest").onclick = () => importData(() => $("paste").value, "Pasted data", true);
$("paste").onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") $("ingest").click();
};
$("forget").onclick = () => {
  clearSaved();
  $("error").textContent = "Saved data cleared.";
};
$("solar").onclick = () => example();
$("bench").onclick = () => example("bench");
$("launch-demo").onclick = $("cohorts").onclick = () => example("cohorts");
for (const button of document.querySelectorAll("[data-view]")) {
  button.onclick = () => {
    if (mix.active()) mix.deactivate();
    if (transit.active()) transit.deactivate();
    showView(button.dataset.view);
  };
}
for (const button of document.querySelectorAll(".close")) {
  button.onclick = () => button.closest("dialog").close();
}
const tip = element("div", "");
tip.id = "tip";
tip.hidden = true;
for (const canvas of document.querySelectorAll("canvas")) {
  canvas.setAttribute("role", "img");
  if (!canvas.hasAttribute("aria-label")) canvas.setAttribute("aria-label", titles[canvas.id]);
  canvas.onpointermove = (event) => {
    const text = canvas.read?.(event.offsetX, event.offsetY);
    tip.hidden = !text;
    if (!text) return;
    canvas.parentElement.append(tip);
    tip.textContent = text;
    tip.style.left =
      Math.max(
        0,
        canvas.offsetLeft + Math.min(event.offsetX + 10, canvas.clientWidth - tip.offsetWidth),
      ) + "px";
    tip.style.top = canvas.offsetTop + Math.max(0, event.offsetY - 42) + "px";
  };
  canvas.onpointerleave = () => {
    tip.hidden = true;
  };
}
let frame;
window.onresize = () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(redraw);
};
window.ondragover = (event) => {
  event.preventDefault();
  document.body.classList.add("drag");
};
window.ondragleave = (event) => {
  if (!event.relatedTarget) document.body.classList.remove("drag");
};
window.ondrop = (event) => {
  event.preventDefault();
  document.body.classList.remove("drag");
  $("save").close();
  const file = event.dataTransfer.files[0];
  if (transit.active()) return transit.drop(file, event.dataTransfer.getData("text/plain"));
  if (mix.active()) return mix.drop(file, event.dataTransfer.getData("text/plain"));
  if (file) importData(() => file.text(), file.name);
  else importData(() => event.dataTransfer.getData("text/plain"), "Dropped text", true);
};
document.onkeydown = (event) => {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.repeat ||
    event.target.matches("input,textarea,select") ||
    document.querySelector("dialog[open]")
  )
    return;
  switch (event.key.toLowerCase()) {
    case "d":
      $("theme").click();
      break;
    case "e":
      if (transit.active()) transit.export();
      else if (mix.active()) mix.export();
      else exportData("json");
      break;
    case "s":
      if (mix.active()) mix.deactivate();
      if (transit.active()) transit.deactivate();
      example();
      break;
  }
};
const demoKind = new URLSearchParams(location.search).get("demo");
if (demoKind === "transit") transit.activate();
if (demoKind === "mix" || demoKind === "device") mix.activate(demoKind);
try {
  theme(localStorage.getItem("statlab-theme") === "night");
  const saved = localStorage.getItem(savedText);
  if (saved && demoKind !== "stress") {
    load(
      saved,
      localStorage.getItem(savedName) || "Last session",
      localStorage.getItem("statlab-paste") !== "false",
    );
    $("remember").checked = true;
    $("forget").hidden = false;
  } else {
    if (!demoKind) transit.activate();
    example("cohorts", true);
  }
} catch {
  if (!demoKind) transit.activate();
  example("cohorts", true);
}
