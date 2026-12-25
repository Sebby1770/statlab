export function discover(model, renderer, incoming) {
  const $ = (id) => document.getElementById(id);
  const put = (id, value) => ($(id).textContent = value);
  const embedded = !!incoming;
  const number = (n) => n.toLocaleString("en-US");
  const percent = (v) => (v === null ? "—" : (v * 100).toFixed(3) + "%");
  const nameOf = (raw) =>
    Array.from(
      String(raw || "")
        .trim()
        .normalize("NFC"),
    )
      .slice(0, 30)
      .join("") || "Lyra 47";
  const playIcon = $("play").innerHTML;
  let campaign,
    results,
    state,
    timer,
    moving = false,
    frame = 0;
  function notice(value) {
    clearTimeout(timer);
    put("message", value);
    timer = setTimeout(() => put("message", ""), 3200);
  }
  function stop() {
    cancelAnimationFrame(frame);
    moving = false;
    $("play").innerHTML = playIcon;
    $("play").setAttribute("aria-label", "Play transit");
    $("play").title = "Play transit";
  }
  function displayTime(point) {
    if (!point) return;
    const label = (point.hours >= 0 ? "+" : "−") + Math.abs(point.hours).toFixed(2) + " h";
    put("time", label + "  ·  " + (point.inDip ? "In dip" : "Baseline"));
    $("phase").setAttribute("aria-valuetext", $("time").textContent);
    $("phase").value = Math.round(state.cursor * 1000);
    $("phase").style.setProperty("--fill", (state.cursor + 1) * 50 + "%");
  }
  function drag(value) {
    state.cursor = Math.max(-1, Math.min(1, value));
    displayTime(renderer.move(state.cursor));
  }
  function draw() {
    if (state) displayTime(renderer.redraw(state));
  }
  const follow = spectrumDesk({
    engine: spectrumEngine(),
    plot: spectrumPlot(),
    save,
    saveDraft,
    stop,
    draw,
  });
  const engine = moonEngine();
  const moon = moonDesk({
    engine,
    plot: moonRenderer(engine, model.randomSequence),
    save,
    saveDraft,
    stop,
    draw,
  });
  function saveDraft() {
    if (!embedded) return;
    window.parent.postMessage(
      {
        type: "deepfield:draft",
        stage: "discover",
        value: {
          index: state.index,
          unlocked: results.length === 2,
          cursor: state.cursor,
          ...follow.draft(),
          ...moon.draft(),
        },
      },
      "*",
    );
  }
  function select(index, cursor = 0.13) {
    stop();
    const signal = results[index];
    state = { ...state, index, signal, cursor };
    const { train, test, fit, duration, supports, held, repeats } = signal;
    const unlocked = results.length === 2;
    const planet = state.name + (index ? " c" : " b");
    put("name", planet);
    $("name").classList.toggle("wide", planet.length > 18);
    put("period", fit.period.toFixed(3) + " d");
    put("depth", percent(train.depth));
    put("duration", (24 * duration).toFixed(2) + " h");
    put("summary", supports ? "Persistent" : test.depth === null ? "No coverage" : "Uncertain");
    $("summary").classList.toggle("uncertain", !supports);
    put("fit-d", percent(train.depth));
    put("test-d", percent(test.depth));
    const scale = Math.max(train.depth, Math.abs(test.depth || 0));
    $("fit-level").style.width = (100 * train.depth) / scale + "%";
    $("test-level").style.width = (100 * Math.max(0, test.depth || 0)) / scale + "%";
    put(
      "evidence",
      repeats +
        " search events · " +
        held.length +
        " holdout events. " +
        (test.se === null
          ? "Too few readings to estimate uncertainty."
          : "Holdout depth ± " + percent(test.se) + " (1 SE)."),
    );
    $("choices").hidden = !unlocked;
    $("method").hidden = unlocked;
    $("learn").hidden = !unlocked;
    $("choose-b").setAttribute("aria-pressed", String(index === 0));
    $("choose-c").setAttribute("aria-pressed", String(index === 1));
    $("mask").hidden = unlocked;
    $("reset").hidden = !unlocked;
    put(
      "hint",
      unlocked
        ? index === 1
          ? number(signal.masked) +
            " readings masked around b. The second dip repeats every " +
            fit.period.toFixed(3) +
            " days."
          : "Showing b on the complete series. Select c above to inspect the masked search."
        : "Hide this dip and search the remaining readings for a second candidate.",
    );
    $("confirm").innerHTML =
      (embedded ? "Tune signal" : "Save discovery") +
      ' <svg viewBox="0 0 22 22" aria-hidden="true"><path d="' +
      (embedded ? "M3 11h16m-6-6 6 6-6 6" : "M11 3v11m-4-4 4 4 4-4M4 15v4h14v-4") +
      '"/></svg>';
    $("confirm").title =
      (embedded ? "Send to the radio" : "Save record and image for") + " · " + planet;
    follow.select(state);
    moon.select(state);
    draw();
  }
  function start(name, seed, draft, selected, previous, previousMoon) {
    const next = model.simulate(seed);
    const first = model.search(next);
    campaign = next;
    results = [first];
    const chooseSecond = selected === 1 || (selected !== 0 && draft?.index === 1);
    if (chooseSecond || draft?.unlocked) results.push(model.search(next, first));
    state = { name, seed };
    const site = /^https?:$/.test(location.protocol) ? "./ocean.html" :
      "https://sebby1770.github.io/statlab/ocean.html";
    $("open-ocean").href = site + "?system=" + encodeURIComponent(name);
    $("space-mission").href = "https://sebby1770.github.io/murmurarium/deepfield.html?view=space&system=" +
      encodeURIComponent(name);
    follow.reset(selected, previous, draft);
    moon.reset(selected, previousMoon, draft);
    const cursor =
      Number.isFinite(draft?.cursor) && Math.abs(draft.cursor) <= 1 ? draft.cursor : 0.13;
    select(chooseSecond ? 1 : 0, cursor);
  }
  function save(blob, file) {
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = "deepfield-" + state.seed + "-" + (state.index ? "c" : "b") + "-" + file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  }
  function snapshot() {
    const image = renderer.plate(state, follow.plate(), moon.plate());
    const value = model.record(state.name, state.index, state.signal, image);
    if (follow.record()) value.spectrum = follow.record();
    if (moon.record()) value.moon = moon.record();
    return value;
  }
  function spectrum() {
    const canvas = $("spectrum"),
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    const ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
    const { fit, grid } = state.signal;
    const xx = (p) => 7 + ((w - 14) * (p - 1)) / 7,
      yy = (v) => h - 27 - ((h - 35) * v) / fit.power;
    ctx.font = "11px ui-monospace,monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#afbdd0";
    ctx.strokeStyle = "#263044";
    for (let i = 1; i <= 8; i++) {
      const x = xx(i);
      ctx.fillText(String(i), x, h - 7);
      ctx.beginPath();
      ctx.moveTo(x, 5);
      ctx.lineTo(x, h - 25);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(7, h - 26);
    for (const f of grid) ctx.lineTo(xx(f.period), yy(f.power));
    ctx.strokeStyle = "#79e3d8";
    ctx.stroke();
    ctx.lineTo(w - 7, h - 26);
    ctx.fillStyle = "#79e3d82c";
    ctx.fill();
    ctx.fillStyle = "#ffab62";
    ctx.beginPath();
    ctx.arc(xx(fit.period), yy(fit.power), 4, 0, 2 * Math.PI);
    ctx.fill();
  }
  function inspect() {
    stop();
    const signal = state.signal;
    put(
      "sample-count",
      number(campaign.rows.length) + " readings · 48 days · " + number(signal.masked) + " masked.",
    );
    put(
      "power",
      "The strongest of " +
        number(signal.grid.length) +
        " periods explains " +
        (100 * signal.fit.power).toFixed(2) +
        "% of the search variance at " +
        signal.fit.period.toFixed(3) +
        " days.",
    );
    const rows = $("events");
    rows.replaceChildren();
    for (const event of signal.events) {
      const tr = rows.insertRow();
      if (event.test) tr.className = "late";
      for (const value of [
        event.test ? "Holdout" : "Search",
        event.center.toFixed(3),
        event.count,
        percent(event.depth),
      ]) {
        tr.insertCell().textContent = value;
      }
    }
    $("data-dialog").showModal();
    spectrum();
  }
  function begin() {
    if (moving) {
      stop();
      saveDraft();
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      drag(state.cursor >= 0.999 ? -1 : state.cursor + 0.25);
      saveDraft();
      return;
    }
    moving = true;
    $("play").innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor"/></svg>';
    $("play").setAttribute("aria-label", "Pause transit");
    $("play").title = "Pause transit";
    const t0 = performance.now();
    function tick(time) {
      if (!moving) return;
      const x = (time - t0) / 8200;
      drag(x * 2 - 1);
      if (x >= 1) {
        stop();
        saveDraft();
        return;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  $("play").onclick = begin;
  $("phase").oninput = () => {
    stop();
    drag($("phase").valueAsNumber / 1000);
  };
  $("phase").onchange = saveDraft;
  $("sky").onpointerdown = (e) => {
    if (e.button !== 0) return;
    stop();
    $("sky").setPointerCapture(e.pointerId);
    drag(renderer.cursorAt(e.clientX));
  };
  $("sky").onpointermove = (e) => {
    if ($("sky").hasPointerCapture(e.pointerId)) drag(renderer.cursorAt(e.clientX));
  };
  $("sky").onpointerup = saveDraft;
  $("mask").onclick = () => {
    stop();
    try {
      results = [results[0], model.search(campaign, results[0])];
      select(1);
      saveDraft();
    } catch {
      notice("No second repeating dip could be fitted.");
    }
  };
  $("choose-b").onclick = () => {
    select(0);
    saveDraft();
  };
  $("choose-c").onclick = () => {
    select(1);
    saveDraft();
  };
  $("reset").onclick = () => {
    results = [results[0]];
    select(0);
    saveDraft();
  };
  $("method").onclick = $("learn").onclick = () => {
    stop();
    $("help-dialog").showModal();
  };
  $("inspect").onclick = inspect;
  $("rename").onclick = () => {
    stop();
    put("invalid", "");
    $("target").value = state.name;
    $("input-dialog").showModal();
    $("target").select();
  };
  $("input-form").onsubmit = (e) => {
    e.preventDefault();
    const text = $("target").value.trim();
    if (!text) {
      put("invalid", "Enter a star name.");
      return;
    }
    const name = nameOf(text);
    start(name, model.seedFor(name));
    $("input-dialog").close();
  };
  for (const b of document.querySelectorAll("[data-close]"))
    b.onclick = () => b.closest("dialog").close();
  $("raw").onclick = () =>
    save(
      new Blob(["time,flux\n" + campaign.rows.map((row) => row.join(",")).join("\n") + "\n"], {
        type: "text/csv",
      }),
      "readings.csv",
    );
  $("fit").onclick = () =>
    save(
      new Blob(
        [
          JSON.stringify({
            simulated: true,
            name: state.name,
            seed: state.seed,
            index: state.index,
            spanDays: 48,
            holdoutDays: 12,
            bins: 160,
            signal: state.signal,
          }),
        ],
        { type: "application/json" },
      ),
      "fit.json",
    );
  $("download").onclick = () => {
    stop();
    const a = document.createElement("a");
    a.href = renderer.plate(state, follow.plate(), moon.plate());
    a.download = "deepfield-" + state.seed + "-" + (state.index ? "c" : "b") + ".jpg";
    a.click();
  };
  $("confirm").onclick = () => {
    stop();
    const value = snapshot();
    if (embedded) {
      saveDraft();
      window.parent.postMessage({ type: "deepfield:complete", stage: "discover", value }, "*");
    } else {
      save(
        new Blob(
          [
            JSON.stringify(
              { version: 1, name: state.name, seed: state.seed, simulated: true, discover: value },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
        "discovery.json",
      );
      notice(
        value.moon
          ? "Saved the moon and its launch window with this discovery."
          : value.spectrum
            ? "Saved transit and spectrum in one JSON record."
            : "Saved the candidate and light curve in one JSON record.",
      );
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  const input = incoming || {};
  const name = nameOf(input.name || new URLSearchParams(location.search).get("name"));
  const seed = Number.isInteger(input.seed) ? input.seed >>> 0 : model.seedFor(name);
  $("local").hidden = embedded;
  document.body.classList.toggle("embedded", embedded);
  if (embedded && input.quickStart === "moon") {
    start(name, seed);
    moon.solve();
    $("confirm").click();
    return;
  }
  start(
    name,
    seed,
    input.draft,
    input.discover?.index,
    input.discover?.spectrum,
    input.discover?.moon,
  );
  const lab = new URLSearchParams(location.search).get("lab");
  if (input.draft?.moonOpen || (!embedded && lab === "moon")) moon.show(false);
  else if (input.draft?.spectrumOpen || (!embedded && lab === "spectrum")) follow.show(false);
  const obs = new ResizeObserver(() => {
    draw();
    if ($("data-dialog").open) spectrum();
  });
  obs.observe($("sky"));
}
