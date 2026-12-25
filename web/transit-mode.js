import { parseCsv } from "./stats.js";
import { transitEngine } from "./transit-engine.js";
import { transitPlots } from "./transit-plots.js";
import { mountTransit } from "./transit-view.js";

export function readSeries(text, name, min, max) {
  const csv = parseCsv(text, { preserveText: true, strictWidth: true });
  if (
    csv.headers.length !== 2 ||
    csv.headers[0] !== "time" ||
    !["flux", "value"].includes(csv.headers[1])
  )
    throw new Error("Use the exact headers time,flux or time,value.");
  const field = csv.headers[1];
  const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
  const rows = csv.rows.map((row, i) => {
    if (!decimal.test(row.time) || !decimal.test(row[field]))
      throw new Error("Check the two numbers on data row " + (i + 1) + ".");
    return [Number(row.time), Number(row[field])];
  });
  transitEngine().validate(rows, min, max);
  return { mode: "custom", flux: field === "flux", name, rows, min, max };
}

export function seriesCsv(campaign) {
  const column = campaign.mode === "custom" && !campaign.flux ? "value" : "flux";
  return (
    "time," + column + "\r\n" + campaign.rows.map((row) => row.join(",")).join("\r\n") + "\r\n"
  );
}

export function foldedCsv(report) {
  const heading = "row,time,value,phase_offset,cycle,partition,in_window,masked_by";
  return (
    heading +
    "\r\n" +
    report.selected.points
      .map((p) =>
        [
          p.row,
          p.t,
          p.y,
          p.dt,
          p.cycle + 1,
          p.test ? "holdout" : "search",
          Number(p.inside),
          p.masked < 0 ? "" : p.masked + 1,
        ].join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}

export function standaloneTransit(data, css, dark) {
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  return (
    '<!doctype html><html lang="en" data-theme="' +
    (dark ? "night" : "day") +
    '"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link rel="icon" href="data:,"><title>StatLab · Transit lab</title><style>' +
    css +
    "</style></head>" +
    '<body><main id="transit-host"></main>' +
    '<script type="application/json" id="experiment">' +
    json +
    "</script>" +
    '<script type="module">' +
    [transitEngine, transitPlots, mountTransit].map((fn) => fn.toString()).join("\n") +
    '\nconst root=document.getElementById("transit-host");' +
    '\nmountTransit(root,transitEngine(),transitPlots(root),JSON.parse(document.getElementById("experiment").textContent));' +
    "</script></body></html>"
  );
}

export function setupTransit({ download, status }) {
  const $ = (id) => document.getElementById(id);
  const root = $("transit-host"),
    input = $("transit-input"),
    output = $("transit-output");
  const engine = transitEngine();
  let current,
    revision = 0;
  function display(campaign) {
    // Validate before replacing a working analysis after a failed import.
    if (campaign.mode === "custom") engine.search(engine.prepare(campaign));
    current?.destroy();
    current = mountTransit(root, engine, transitPlots(root), { campaign });
    const discover = document.createElement("a");
    discover.className = "deepfield-entry";
    discover.href = "./deepfield.html";
    discover.target = "_blank";
    discover.rel = "noopener";
    discover.textContent = "Explore Deepfield ↗";
    const spectroscopy = discover.cloneNode(false);
    spectroscopy.href = "./deepfield.html?lab=spectrum";
    spectroscopy.textContent = "Spectroscopy ↗";
    const moon = discover.cloneNode(false);
    moon.href = "./deepfield.html?lab=moon";
    moon.textContent = "Moonfall ↗";
    const ocean = discover.cloneNode(false);
    ocean.href = "./ocean.html";
    ocean.textContent = "The Singing Sea ↗";
    const links = document.createElement("div");
    links.className = "deepfield-links";
    links.setAttribute("role", "group");
    links.setAttribute("aria-label", "Deepfield instruments");
    links.append(discover, spectroscopy, moon, ocean);
    root.querySelector(".tr-meta").append(links);
    $("export").disabled = false;
    input.close();
    $("transit-paste").value = "";
  }
  function openImport() {
    current?.stop();
    const campaign = current?.snapshot().campaign;
    $("transit-error").textContent = "";
    $("transit-min").value = campaign?.min ?? 1;
    $("transit-max").value = campaign?.max ?? 8;
    if (!input.open) input.showModal();
  }
  function submit() {
    try {
      display(
        readSeries(
          $("transit-paste").value,
          "Local time series",
          $("transit-min").valueAsNumber,
          $("transit-max").valueAsNumber,
        ),
      );
    } catch (error) {
      $("transit-error").textContent = error.message;
    }
  }
  async function receive(file, text) {
    const id = ++revision;
    output.close();
    openImport();
    try {
      const source = file ? await file.text() : text;
      if (id !== revision || !input.open) return;
      $("transit-paste").value = source;
      $("transit-error").textContent = "Check the period range and start the search.";
    } catch {
      if (id === revision) $("transit-error").textContent = "Could not read this file.";
    }
  }
  $("transit-browse").onclick = () => $("transit-file").click();
  $("transit-file").onchange = (e) => {
    const file = e.target.files[0];
    if (file) receive(file);
    e.target.value = "";
  };
  $("transit-search").onclick = submit;
  $("transit-paste").onkeydown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  };
  $("transit-sample").onclick = () => {
    $("transit-paste").value = seriesCsv(engine.simulate());
    $("transit-min").value = 1;
    $("transit-max").value = 8;
    $("transit-error").textContent =
      "Simulated readings loaded. Imports use the same blind search as your own data.";
  };
  input.addEventListener("close", () => {
    revision++;
  });
  const save = (body, type, filename) => {
    download(new Blob([body], { type: type + ";charset=utf-8" }), filename);
    output.close();
  };
  $("transit-raw").onclick = () =>
    save(seriesCsv(current.snapshot().campaign), "text/csv", "timeseries.csv");
  $("transit-fold").onclick = () => save(foldedCsv(current.report()), "text/csv", "folded.csv");
  $("transit-json").onclick = () =>
    save(JSON.stringify(current.report()), "application/json", "transit.json");
  $("transit-html").onclick = () => {
    try {
      const css = Array.from(document.styleSheets)
        .filter((sheet) => sheet.ownerNode?.matches("link[data-transit]"))
        .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
        .join("\n");
      save(
        standaloneTransit(
          current.snapshot(),
          css,
          document.documentElement.dataset.theme === "night",
        ),
        "text/html",
        "transit.html",
      );
    } catch {
      output.close();
      status("Could not make the replay. Export the time series and analysis instead.");
    }
  };
  return {
    active: () => !root.hidden,
    activate() {
      root.hidden = false;
      document.body.classList.add("has-transit");
      document.querySelector(".skip").href = "#transit-host";
      document
        .querySelectorAll(".mast nav button")
        .forEach((b) => b.removeAttribute("aria-current"));
      $("transit-open").setAttribute("aria-current", "page");
      $("export").disabled = false;
      if (!current) display(engine.simulate());
      else current.draw();
    },
    deactivate() {
      current?.stop();
      root.hidden = true;
      document.body.classList.remove("has-transit");
      document.querySelector(".skip").href = "#studio";
      $("transit-open").removeAttribute("aria-current");
    },
    openImport,
    drop: receive,
    export() {
      current.stop();
      output.showModal();
    },
    draw() {
      current?.draw();
    },
  };
}
