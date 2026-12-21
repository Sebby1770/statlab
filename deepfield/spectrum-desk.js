export function spectrumDesk({ engine, plot, save, saveDraft, stop, draw }) {
  const $ = (id) => document.getElementById(id);
  const put = (id, text) => ($(id).textContent = text);
  const desk = $("sp-desk"),
    transit = $("transit-desk");
  const buttons = [],
    channels = $("sp-probe"),
    exposure = $("sp-exposure");
  let state,
    configs,
    source,
    scan,
    showOmission = true;
  const score = (g) => {
    if (g.confidence > 0.999) return ">99.9%";
    if (g.confidence >= 0.9495 && !g.detected) return "<95.0%";
    return (g.confidence * 100).toFixed(1) + "%";
  };
  const strength = (g) => Math.round(g.amplitude) + " ± " + Math.round(g.se);
  const open = () => !desk.hidden;
  const config = () => configs[state.index];
  const attached = () =>
    put("sp-link", scan ? "Review scan · " + scan.selected.formula : "Scan atmosphere");

  function measure() {
    const { target, exposure } = config();
    source ??= engine.source(state.seed, state.index, state.signal.train.depth);
    scan = engine.run(source, target, exposure);
    attached();
  }
  function reset(index, previous, draft) {
    configs = [null, null];
    for (let i = 0; i < 2; i++) {
      const input = Array.isArray(draft?.spectra)
        ? draft.spectra[i]
        : index === i
          ? previous
          : null;
      if (engine.keys.includes(input?.target) && Number.isFinite(input.exposure)) {
        configs[i] = {
          target: input.target,
          exposure: Math.max(1, Math.min(60, Math.round(input.exposure / 60))) * 60,
        };
      }
    }
  }
  function select(selected) {
    state = selected;
    source = scan = null;
    if (config()) measure();
    else attached();
    if (open()) show(false);
  }
  function probe(i = channels.valueAsNumber) {
    if (!open() || !scan) return;
    channels.value = i;
    const { depth, sigma, wave, baseline, full } = scan;
    const read =
      wave[i].toFixed(2) +
      " μm  ·  " +
      Math.round(depth[i] - baseline) +
      " ± " +
      Math.round(sigma[i]) +
      " ppm  ·  Fit " +
      Math.round(full.curve[i] - baseline);
    channels.setAttribute("aria-valuetext", read);
    put("sp-read", read);
    plot.redraw($("sp-plot"), scan, i, showOmission);
  }
  function redraw() {
    if (open() && scan) {
      plot.horizon($("sp-world"), state);
      probe();
    }
  }
  function update(center = false) {
    measure();
    const { selected: g, sigma, stats, record } = scan;
    const mins = record.exposure / 60;
    desk.style.setProperty("--target", g.color);
    exposure.style.setProperty("--elapsed", (100 * (mins - 1)) / 59 + "%");
    if (!clock) put("sp-play", mins === 60 ? "↻ Replay" : "▶ Stack");
    put("sp-minutes", mins + " min");
    exposure.value = mins;
    exposure.setAttribute("aria-valuetext", mins + " minutes");
    put(
      "sp-noise",
      "Median noise ±" + Math.round(sigma.slice().sort((a, b) => a - b)[110]) + " ppm",
    );
    put("sp-molecule", g.name);
    put("sp-amplitude", strength(g) + " ppm");
    put("sp-score", score(g));
    put("sp-status", g.detected ? "Detected" : "Unresolved");
    $("sp-status").classList.toggle("pass", g.detected);
    $("sp-bar").firstElementChild.style.width = g.confidence * 100 + "%";
    const weaker = Math.min(...g.z).toFixed(1);
    const prompt = g.detected
      ? "Both clear the 95% screen."
      : mins === 60
        ? "Compare a different molecule."
        : "Try a longer exposure.";
    put("sp-detail", "Weaker half " + weaker + "σ. " + prompt);
    put("sp-omit", "┅ Without " + g.formula);
    put("sp-cost", "Δχ² " + scan.deltaChi2.toFixed(1));
    $("sp-omit").setAttribute("aria-pressed", String(showOmission));
    stats.forEach((gas, i) => {
      const button = buttons[i];
      button.setAttribute("aria-pressed", String(g === gas));
      const status = (gas.detected ? "✓ " : "") + score(gas);
      button.lastChild.textContent = status;
      button.lastChild.classList.toggle("pass", gas.detected);
      button.setAttribute(
        "aria-label",
        gas.formula +
          ", " +
          gas.name +
          ", " +
          score(gas) +
          " evidence" +
          (gas.detected ? ", detected" : ""),
      );
    });
    const found = stats.filter((g) => g.detected).map((g) => g.formula);
    put(
      "sp-gases",
      found.length ? "Detected  ·  " + found.join("   /   ") : "No gases pass the screen.",
    );
    if (center) channels.value = scan.template.indexOf(Math.max(...scan.template));
    probe();
  }
  function show(focus = true) {
    stop();
    configs[state.index] ??= { target: "H2O", exposure: 600 };
    put("sp-name", $("name").textContent);
    $("sp-name").classList.toggle("wide", $("name").classList.contains("wide"));
    $("sp-confirm").innerHTML = $("confirm").innerHTML;
    $("sp-confirm").title = $("confirm").title;
    transit.hidden = true;
    desk.hidden = false;
    showOmission = true;
    update(true);
    plot.horizon($("sp-world"), state);
    if (focus) $("sp-back").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function back() {
    desk.hidden = true;
    transit.hidden = false;
    draw();
    saveDraft();
    $("open-spectrum").focus({ preventScroll: true });
    $("open-spectrum").scrollIntoView({ block: "nearest" });
  }
  function details() {
    const { selected, full, without, deltaChi2, stats } = scan;
    put(
      "sp-diff",
      "Full χ² " +
        full.chi2.toFixed(1) +
        " (" +
        full.dof +
        " df) · Without " +
        selected.formula +
        " " +
        without.chi2.toFixed(1) +
        " (" +
        without.dof +
        " df) · Δχ² " +
        deltaChi2.toFixed(1),
    );
    const table = $("sp-table");
    table.replaceChildren();
    for (const g of stats) {
      const row = table.insertRow();
      if (g === selected) row.className = "active";
      for (const v of [g.formula, strength(g), ...g.z.map((z) => z.toFixed(2) + "σ"), score(g)])
        row.insertCell().textContent = v;
    }
    $("sp-info").showModal();
    $("sp-info").scrollTop = 0;
  }
  for (const gas of engine.molecules) {
    const button = document.createElement("button");
    buttons.push(button);
    button.id = "sp-target-" + gas.key;
    button.title = gas.name;
    button.style.setProperty("--tint", gas.color);
    button.append(gas.formula, document.createElement("small"));
    button.onclick = () => {
      config().target = gas.key;
      update(true);
      saveDraft();
    };
    $("sp-targets").append(button);
  }
  $("open-spectrum").onclick = () => {
    show();
    saveDraft();
  };
  $("sp-confirm").onclick = () => $("confirm").click();
  $("sp-photo").onclick = () => $("download").click();
  $("sp-back").onclick = back;
  $("sp-clear").onclick = () => {
    configs[state.index] = scan = null;
    attached();
    back();
  };
  $("sp-method").onclick = details;
  $("sp-omit").onclick = () => {
    showOmission = !showOmission;
    $("sp-omit").setAttribute("aria-pressed", String(showOmission));
    probe();
  };
  $("sp-csv").onclick = $("sp-export").onclick = () =>
    save(new Blob([engine.csv(scan)], { type: "text/csv" }), "spectrum.csv");
  $("sp-json").onclick = () =>
    save(
      new Blob(
        [
          JSON.stringify({
            simulated: true,
            name: state.name,
            seed: state.seed,
            index: state.index,
            units: { wave: "μm", depth: "ppm", exposure: "seconds" },
            columns: ["intercept", "wavelength_minus_2.8", ...engine.keys],
            ...scan,
          }),
        ],
        { type: "application/json" },
      ),
      "spectrum.json",
    );
  let clock;
  function pause() {
    if (!clock) return;
    clearInterval(clock);
    clock = null;
    put("sp-play", exposure.valueAsNumber === 60 ? "↻ Replay" : "▶ Stack");
    saveDraft();
  }
  function step() {
    const minutes = (exposure.valueAsNumber % 60) + 1;
    config().exposure = minutes * 60;
    update();
    if (minutes === 60) pause();
  }
  $("sp-play").onclick = () => {
    if (clock) return pause();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      step();
      saveDraft();
      return;
    }
    clock = setInterval(step, 165);
    put("sp-play", "Ⅱ Pause");
    step();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  document.addEventListener(
    "click",
    (event) => {
      if (event.target !== $("sp-play")) pause();
    },
    true,
  );
  exposure.oninput = () => {
    pause();
    config().exposure = exposure.valueAsNumber * 60;
    update();
  };
  exposure.onchange = saveDraft;
  function chooseTime(mins) {
    exposure.value = mins;
    exposure.oninput();
    saveDraft();
  }
  $("sp-short").onclick = () => chooseTime(1);
  $("sp-long").onclick = () => chooseTime(60);
  channels.oninput = () => probe();
  channels.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    channels.focus({ preventScroll: true });
    channels.setPointerCapture(e.pointerId);
    probe(plot.index(channels, e.clientX));
  };
  channels.onpointermove = (e) => {
    if (e.pointerType === "mouse" || channels.hasPointerCapture(e.pointerId))
      probe(plot.index(channels, e.clientX));
  };
  const size = new ResizeObserver(redraw);
  size.observe($("sp-plot"));
  size.observe($("sp-world"));
  return {
    reset,
    select,
    show,
    draft: () => ({ spectra: configs, spectrumOpen: open() }),
    record: () => scan?.record,
    plate: () => scan && plot.plate(scan),
  };
}
