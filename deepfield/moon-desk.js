export function moonDesk({ engine, plot, save, saveDraft, stop, draw }) {
  const $ = (id) => document.getElementById(id),
    put = (id, text) => ($(id).textContent = text);
  const desk = $("moon-desk"),
    transit = $("transit-desk");
  const seek = $("moon-seek"),
    period = $("moon-period"),
    angle = $("moon-phase"),
    probe = $("moon-probe");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let state,
    configs,
    data,
    scan,
    orbit,
    frame = 0,
    view = "time";
  const config = () => configs[state.index];
  const open = () => !desk.hidden;
  const record = () => (config()?.attach ? engine.record(data, orbit, config().choice) : null);
  const percentage = (n) => (100 * n).toFixed(1) + "%";
  const windows = Array.from($("moon-windows").children);
  const label = () => put("moon-link", record() ? "Review " + data.name : "Find a moon");
  function reset(index, previous, draft) {
    configs = [null, null];
    for (let i = 0; i < 2; i++) {
      const item = Array.isArray(draft?.moons) ? draft.moons[i] : i === index ? previous : null;
      if (!item) continue;
      const hours = Math.round((item.hours ?? item.period * 24) * 100) / 100;
      if (
        !Number.isFinite(hours) ||
        hours < engine.min ||
        hours > engine.max ||
        !Number.isFinite(item.phase) ||
        item.phase < 0 ||
        item.phase > 1
      )
        continue;
      const phase = engine.wrap(Math.round(item.phase * 360) / 360);
      const choice = item.choice ?? Math.round(item.window / hours + phase) - 1;
      configs[i] = {
        hours,
        phase,
        choice: [0, 1, 2].includes(choice) ? choice : 0,
        attach: item.attach !== false,
      };
    }
  }
  function select(selected) {
    pause();
    state = selected;
    data = scan = orbit = null;
    if (config() || open()) prepare();
    if (open()) show(false);
    label();
  }
  function prepare() {
    if (!data) {
      data = engine.observe(state.seed, state.index, state.signal.train.depth);
      scan = engine.scan(data);
    }
    if (!config()) initial();
    evaluate();
  }
  function initial() {
    const coarse = scan.grid
      .filter((p) => Number.isInteger(p.hours))
      .reduce((a, b) => (b.power > a.power ? b : a));
    configs[state.index] = { hours: coarse.hours, phase: 0.25, choice: 0, attach: false };
  }
  function evaluate() {
    const { hours, phase } = config();
    orbit = engine.evaluate(data, hours, phase);
    label();
  }
  function solve() {
    if (!scan) prepare();
    configs[state.index] = { hours: scan.hours, phase: scan.phase, choice: 0, attach: true };
    evaluate();
  }
  function change(hours, phase, choice = 0) {
    pause();
    configs[state.index] = { hours, phase, choice, attach: true };
    evaluate();
    seek.value = 0;
    update();
  }
  function duration() {
    return record() ? orbit.windows[config().choice].time : orbit.hours;
  }
  function renderScene() {
    if (!open()) return;
    const time = (seek.valueAsNumber / 1000) * duration();
    plot.scene($("moon-scene"), state, orbit, time, data.name);
    const phase = engine.wrap(orbit.phase + time / orbit.hours);
    const face = phase > 0.25 && phase < 0.75 ? "Far side" : "Near side";
    const position = face + " · " + (Math.round(phase * 360) % 360) + "°";
    put("moon-position", time ? position : "Drag orbit to set phase");
    fillRange(seek);
    put("moon-clock", "T + " + time.toFixed(2) + " h");
    seek.setAttribute("aria-valuetext", time.toFixed(2) + " hours from now, " + position);
  }
  function renderChart() {
    if (open()) plot.readings($("moon-plot"), data, scan, orbit, view);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    put("moon-play", "▶");
    $("moon-play").setAttribute("aria-label", "Play orbit");
  }
  function play() {
    if (frame) {
      pause();
      return;
    }
    if (seek.valueAsNumber >= 1000) seek.value = 0;
    if (reduced.matches) {
      seek.value = Math.min(1000, seek.valueAsNumber + 100);
      renderScene();
      return;
    }
    const initial = seek.valueAsNumber,
      start = performance.now();
    put("moon-play", "Ⅱ");
    $("moon-play").setAttribute("aria-label", "Pause orbit");
    const tick = (time) => {
      seek.value = initial + ((time - start) * 1.5) / duration();
      renderScene();
      if (seek.valueAsNumber === 1000) pause();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function fillRange(input) {
    input.style.setProperty(
      "--value",
      (100 * (input.valueAsNumber - input.min)) / (input.max - input.min) + "%",
    );
  }
  function update() {
    if (!open()) return;
    const current = record();
    put("moon-name", data.name);
    put("moon-parent", $("name").textContent);
    put(
      "moon-size",
      "Radius " + orbit.radius.toFixed(3) + " ± " + orbit.radiusSE.toFixed(3) + " × planet radius",
    );
    period.value = orbit.hours;
    angle.value = Math.round(orbit.phase * 360);
    fillRange(period);
    fillRange(angle);
    probe.value = Math.round((orbit.hours - engine.min) * 100);
    probe.setAttribute("aria-valuetext", orbit.hours.toFixed(2) + " hours");
    put("moon-hours", orbit.hours.toFixed(2) + " h");
    put("moon-angle", angle.value + "°");
    period.setAttribute("aria-valuetext", orbit.hours.toFixed(2) + " hours");
    angle.setAttribute("aria-valuetext", angle.value + " degrees");
    put("moon-score", percentage(orbit.confidence));
    put("moon-status", current ? "Orbit locked" : "Echo match");
    desk.classList.toggle("locked", !!current);
    $("moon-meter").firstElementChild.style.width = orbit.confidence * 100 + "%";
    put(
      "moon-guide",
      current
        ? "Test error " + orbit.rms.toFixed(3) + " s across 18 new echoes."
        : orbit.locked
          ? "The initial guess fits. Use Find orbit to confirm the strongest period."
          : "Match 80% on both sets. Adjust the sliders or search all 1,001 periods.",
    );
    windows.forEach((button, i) => {
      const w = orbit.windows[i];
      button.disabled = !current;
      button.setAttribute("aria-pressed", String(!!current && config().choice === i));
      button.firstElementChild.textContent = current
        ? "+" + w.time.toFixed(2) + " h"
        : "0" + (i + 1);
      button.lastElementChild.textContent = current
        ? "± " + Math.round(w.se * 60) + " min"
        : "Locked";
      button.setAttribute(
        "aria-label",
        current
          ? "Approach " +
              (i + 1) +
              " in " +
              w.time.toFixed(2) +
              " hours, ± " +
              Math.round(w.se * 60) +
              " minutes"
          : "Approach " + (i + 1) + " locked",
      );
    });
    put(
      "moon-forecast",
      current
        ? "Window " + (config().choice + 1) + " selected. Play the approach or drag the timeline."
        : "Lock the orbit to predict the next three passes.",
    );
    $("moon-clear").textContent = current ? "Remove moon" : "Leave lab";
    $("moon-confirm").disabled = !current;
    $("moon-confirm").innerHTML = $("confirm").innerHTML;
    $("moon-confirm").title = current ? "Include " + data.name : "Find an orbit first";
    renderScene();
    renderChart();
  }
  function show(focus = true) {
    stop();
    pause();
    prepare();
    transit.hidden = true;
    desk.hidden = false;
    seek.value = 0;
    update();
    if (focus) $("moon-back").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function back() {
    pause();
    desk.hidden = true;
    transit.hidden = false;
    draw();
    saveDraft();
    $("open-moon").focus({ preventScroll: true });
    $("open-moon").scrollIntoView({ block: "nearest" });
  }
  function details() {
    pause();
    const { depths, planetDepth } = data;
    const mean = depths.reduce((a, b) => a + b) / depths.length;
    put(
      "moon-depths",
      "Ten separate moon-only dips average " +
        Math.round(mean * 1e6) +
        " ppm. The planet blocks " +
        Math.round(planetDepth * 1e6) +
        " ppm. For uniform illumination the square root of their ratio gives " +
        orbit.radius.toFixed(3) +
        " planet radii. The quoted uncertainty uses the scatter of the ten dips and treats the planet depth as fixed.",
    );
    put(
      "moon-results",
      "Search " +
        percentage(orbit.train) +
        "  ·  Test " +
        percentage(orbit.test) +
        "  ·  Test RMS " +
        orbit.rms.toFixed(3) +
        " s",
    );
    $("moon-photo").disabled = !record();
    $("moon-photo").title = record() ? "Save discovery plate" : "Lock the orbit to include a moon";
    $("moon-info").showModal();
    $("moon-info").scrollTop = 0;
  }
  $("moon-method").onclick = details;
  $("moon-photo").onclick = () => $("download").click();
  $("moon-json").onclick = () =>
    save(
      new Blob(
        [
          JSON.stringify({
            simulated: true,
            star: state.name,
            seed: state.seed,
            index: state.index,
            units: {
              t: "hours",
              value: "seconds",
              phase: "cycles",
              depths: "fraction",
              radius: "planet radii",
            },
            data,
            scan,
            orbit,
            moon: record(),
          }),
        ],
        { type: "application/json" },
      ),
      "moon-fit.json",
    );
  $("moon-csv").onclick = () =>
    save(new Blob([engine.csv(data, orbit)], { type: "text/csv" }), "echoes.csv");
  $("open-moon").onclick = () => {
    show();
    saveDraft();
  };
  $("moon-back").onclick = back;
  $("moon-spectrum").onclick = () => {
    pause();
    desk.hidden = true;
    $("open-spectrum").click();
  };
  $("sp-moon").onclick = () => {
    $("sp-desk").hidden = true;
    $("open-moon").click();
  };
  $("moon-confirm").onclick = () => {
    if (record()) {
      pause();
      $("confirm").click();
    }
  };
  $("moon-clear").onclick = () => {
    configs[state.index] = null;
    label();
    back();
  };
  const scene = $("moon-scene");
  function pointer(event) {
    const box = scene.getBoundingClientRect();
    return plot
      .geometry(box.width, box.height)
      .phase(event.clientX - box.left, event.clientY - box.top);
  }
  function drag(event) {
    const { phase, distance } = pointer(event);
    if (distance > 0.08) change(orbit.hours, (Math.round(phase * 360) % 360) / 360);
  }
  scene.onpointerdown = (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const { distance } = pointer(event);
    if (distance < 0.42 || distance > 1.55) return;
    event.preventDefault();
    scene.setPointerCapture(event.pointerId);
    drag(event);
  };
  scene.onpointermove = (event) => {
    if (scene.hasPointerCapture(event.pointerId)) drag(event);
  };
  scene.onlostpointercapture = saveDraft;
  $("moon-play").onclick = play;
  seek.oninput = () => {
    pause();
    renderScene();
  };
  period.oninput = angle.oninput = () => change(period.valueAsNumber, angle.valueAsNumber / 360);
  period.onchange = angle.onchange = probe.onchange = saveDraft;
  $("moon-fit").onclick = () => {
    change(scan.hours, scan.phase);
    saveDraft();
  };
  $("moon-reset").onclick = () => {
    pause();
    initial();
    evaluate();
    seek.value = 0;
    update();
    saveDraft();
  };
  windows.forEach(
    (button, i) =>
      (button.onclick = () => {
        change(orbit.hours, orbit.phase, i);
        saveDraft();
        if (!reduced.matches) play();
      }),
  );
  const modes = ["time", "fold", "scan"];
  for (const mode of modes)
    $("moon-" + mode).onclick = () => {
      view = mode;
      for (const v of modes) $("moon-" + v).setAttribute("aria-pressed", String(v === view));
      probe.hidden = $("moon-tip").hidden = view !== "scan";
      $("moon-key").hidden = !probe.hidden;
      $("moon-plot").setAttribute(
        "aria-label",
        view === "scan"
          ? "Power by period. Use the slider to choose a peak."
          : view === "fold"
            ? "Measured delay folded over one orbit"
            : "Radar delay measurements and predicted timing",
      );
      renderChart();
    };
  function trial(i) {
    const p = scan.grid[i];
    change(p.hours, (Math.round(p.phase * 360) % 360) / 360);
  }
  probe.oninput = () => trial(probe.valueAsNumber);
  probe.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    probe.focus({ preventScroll: true });
    probe.setPointerCapture(e.pointerId);
    trial(plot.pick(probe, e.clientX));
  };
  probe.onpointermove = (e) => {
    if (probe.hasPointerCapture(e.pointerId)) trial(plot.pick(probe, e.clientX));
  };
  probe.onlostpointercapture = saveDraft;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  $("rename").addEventListener("click", pause);
  const resize = new ResizeObserver(() => {
    if (open()) {
      renderScene();
      renderChart();
    }
  });
  resize.observe($("moon-scene"));
  resize.observe($("moon-plot"));
  return {
    select,
    reset,
    solve,
    record,
    show,
    draft: () => ({ moons: configs, moonOpen: open() }),
    plate: () => (record() ? plot.plate(state, data, scan, orbit, record()) : null),
  };
}
