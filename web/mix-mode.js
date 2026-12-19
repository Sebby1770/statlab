import { countsCsv, readExperiment } from "./mix-data.js";
import { mixEngine } from "./mix-engine.js";
import { mountMix } from "./mix-view.js";

export function standaloneMix(payload, css, dark = false) {
  // Only fixed program text is executed. Encode imported strings separately
  // so even a literal closing script tag cannot break out of the JSON.
  const json = JSON.stringify(payload).replaceAll("<", "\\u003c");
  return (
    '<!doctype html><html lang="en" data-theme="' +
    (dark ? "night" : "day") +
    '">' +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link rel="icon" href="data:,">' +
    "<title>StatLab · A/B experiment</title><style>" +
    css +
    "</style></head>" +
    '<body class="mix-offline"><main id="mix-host"></main>' +
    '<script type="application/json" id="snapshot">' +
    json +
    "</script>" +
    '<script type="module">' +
    mixEngine.toString() +
    "\n" +
    mountMix.toString() +
    '\nmountMix(document.getElementById("mix-host"), mixEngine(), JSON.parse(document.getElementById("snapshot").textContent));' +
    "</script></body></html>"
  );
}

export function setupMix({ download, status }) {
  const $ = (id) => document.getElementById(id);
  const host = $("mix-host");
  const input = $("mix-import"),
    output = $("mix-save");
  const engine = mixEngine();
  let current,
    revision = 0;

  function display(text, name, demo = "") {
    const { data, weights } = readExperiment(text);
    current?.destroy();
    current = mountMix(host, engine, {
      name,
      synthetic: !!demo,
      demo,
      rows: data.groups,
      weights,
      progress: 1,
    });
    $("m-sample").onchange = (e) => {
      const value = e.target.value;
      e.target.value = demo || "custom";
      if (value === "custom") openImport();
      else example(value);
    };
    $("m-edit").onclick = () => openImport(true);
    input.close();
    $("mix-paste").value = "";
    $("export").disabled = false;
  }
  function openImport(edit = false) {
    current?.stop();
    $("mix-error").textContent = "";
    $("mix-heading").textContent = edit ? "Edit counts" : "Import an A/B test";
    $("mix-paste").value = edit && current ? countsCsv(current.result(), false) : "";
    if (!input.open) input.showModal();
  }
  async function load(read, name, demo = "") {
    const id = ++revision;
    try {
      const text = await read();
      if (id !== revision) return;
      display(text, name, demo);
    } catch (err) {
      if (id !== revision) return;
      if (!input.open) openImport();
      $("mix-error").textContent = err.message;
    }
  }
  function example(kind) {
    const device = kind === "device";
    return load(
      async () => {
        const res = await fetch(device ? "./device.csv" : "./checkout.csv");
        if (!res.ok)
          throw new Error("The example failed to load. Import your own experiment or try again.");
        return res.text();
      },
      device ? "Device trade-off" : "Checkout test",
      device ? "device" : "checkout",
    );
  }
  function fileLoad(file) {
    return load(() => file.text(), file.name);
  }

  $("mix-file").onchange = () => {
    const file = $("mix-file").files[0];
    if (file) fileLoad(file);
    $("mix-file").value = "";
  };
  $("mix-browse").onclick = () => $("mix-file").click();
  $("mix-submit").onclick = () => load(() => $("mix-paste").value, "Custom test");
  $("mix-paste").onkeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      $("mix-submit").click();
    }
  };
  $("mix-template").onclick = () => {
    $("mix-paste").value =
      "segment,a_total,a_conversions,b_total,b_conversions\nFirst,80,20,20,6\nSecond,20,2,80,12";
  };
  $("mix-events").onclick = () => {
    $("mix-paste").value =
      "segment,variant,converted\nDesktop,A,1\nDesktop,B,1\nMobile,A,0\nMobile,B,1";
  };
  $("mix-example").onclick = () => example("checkout");
  input.oncancel = () => {
    revision++;
  };
  $("mix-html").onclick = () => {
    try {
      const css = Array.from(document.styleSheets)
        .filter((sheet) => sheet.ownerNode?.matches("link[data-replay]"))
        .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
        .join("\n");
      const html = standaloneMix(
        current.snapshot(),
        css,
        document.documentElement.dataset.theme === "night",
      );
      download(new Blob([html], { type: "text/html;charset=utf-8" }), "audience-replay.html");
      output.close();
    } catch {
      output.close();
      status("The replay could not be saved. Export JSON to keep the counts.");
    }
  };
  $("mix-json").onclick = () => {
    download(
      new Blob([JSON.stringify(current.result(), null, 2)], { type: "application/json" }),
      "audience.json",
    );
    output.close();
  };
  $("mix-csv").onclick = () => {
    download(
      new Blob([countsCsv(current.result())], { type: "text/csv;charset=utf-8" }),
      "audience.csv",
    );
    output.close();
  };

  return {
    activate(kind) {
      document.body.classList.add("has-mix");
      host.hidden = false;
      $("mix-open").setAttribute("aria-current", "page");
      $("export").disabled = !current;
      document.querySelectorAll("[data-view]").forEach((b) => b.removeAttribute("aria-current"));
      document.querySelector(".skip").href = "#mix-host";
      if (!current || kind) example(kind);
    },
    deactivate() {
      ++revision;
      current?.stop();
      document.body.classList.remove("has-mix");
      host.hidden = true;
      $("mix-open").removeAttribute("aria-current");
      document.querySelector(".skip").href = "#studio";
    },
    active: () => !host.hidden,
    openImport,
    export: () => {
      if (current) {
        current.stop();
        output.showModal();
      }
    },
    drop(file, text) {
      output.close();
      if (file) fileLoad(file);
      else load(() => text, "Dropped data");
    },
  };
}
