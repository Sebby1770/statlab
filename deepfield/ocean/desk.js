export function echoDesk(engine, input) {
  const $ = (id) => document.getElementById(id);
  const put = (id, text) => ($(id).textContent = text);
  const show = (id, visible) => ($(id).hidden = !visible);
  const { width, height, rate, limit, seconds } = engine;
  const embedded = input?.mode === "ocean";
  const post = (type, value) => {
    if (embedded) parent.postMessage({ type, stage: "echo", value }, "*");
  };
  const params = new URLSearchParams(location.search);
  const name = Array.from(String(input?.name || params.get("system") || "").trim().normalize("NFC"))
    .slice(0, 30).join("") || "Lyra 47";
  const seed = embedded ? input.seed >>> 0 : seedFor(name);
  const worlds = ["Vesper", "Nacre", "Halcyon", "Boreal", "Thalassa", "Serein"];
  const moon = input?.moon || (name === "Lyra 47" ? "Vesper" : worlds[seed % worlds.length]);
  const { channels } = engine.simulate(seed, input?.source?.notes);
  const analysis = engine.observe(channels);
  const fit = engine.solve(analysis);
  const chart = acousticChart(engine, seed, analysis);
  const reading = {
    x: fit.x,
    y: fit.y,
    depth: Math.round(chart.depth(fit.x, fit.y)),
    frequency: engine.hz[analysis.notes[0]],
    confidence: fit.confidence,
    notes: analysis.notes,
  };
  let plate;
  function result() {
    // A saved solution can have been encoded on a different browser. Reuse the
    // plate on an exact replay so an encoder change cannot displace a later dive.
    if (!plate) {
      const old = input?.echo;
      const same = old && Object.keys(reading).every((key) =>
        JSON.stringify(old[key]) === JSON.stringify(reading[key]));
      plate = same && old.image ? old.image : chart.plate(moon, fit);
    }
    return { ...reading, image: plate };
  }
  if (embedded && input.quickStart === "dive") {
    post("deepfield:complete", result());
    return;
  }

  document.body.classList.toggle("embedded", embedded);
  show("top", !embedded);
  document.title = moon + " · The Singing Sea · StatLab";
  put("moon", moon);
  $("back").href += "&system=" + encodeURIComponent(name);
  $("continue").href = "https://sebby1770.github.io/murmurarium/deepfield.html?view=dive&system=" +
    encodeURIComponent(name);
  if (!embedded) put("echo-confirm", "Save chart ↓");

  const modes = ["raw", "focus", ...engine.receivers.map((r) => r.id)];
  const draft = input?.draft;
  const initial = draft?.point;
  const valid = (p) => p && [p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
  const blind = draft?.blind === true;
  const state = {
    blind,
    attempts: blind && Number.isInteger(draft.attempts) ? limit(draft.attempts, 0, 9999) : 0,
    pins: blind && Array.isArray(draft.pins)
      ? draft.pins.slice(-5).filter(valid).map(({ x, y }) => ({ x, y })) : [],
    guides: [0, 1, 2].map((i) => !blind && draft?.guides?.[i] !== false),
    point: valid(initial) ? { x: initial.x, y: initial.y } : null,
    locked: draft ? draft.locked === true : !!input?.echo,
    mode: modes.includes(draft?.mode) ? draft.mode : "raw",
  };
  if (state.locked) state.point = { x: fit.x, y: fit.y };
  if (state.mode === "focus" && !state.point) state.mode = "raw";
  const save = () => post("deepfield:draft", state);
  const signed = (s) => (s > 0 ? "+" : "") + (s * 1000).toFixed(1) + " ms";
  const ms = (s) => (s * 1000).toFixed(2) + " ms";
  let noticeTimer;
  function notice(text) {
    clearTimeout(noticeTimer);
    put("notice", text); show("notice", true);
    noticeTimer = setTimeout(() => show("notice", false), 3300);
  }
  function download(body, mime, file) {
    const a = document.createElement("a");
    const url = URL.createObjectURL(new Blob([body], { type: mime }));
    a.href = url; a.download = "echo-" + seed + "-" + file;
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function saveChart() {
    const a = document.createElement("a");
    a.href = result().image; a.download = "echo-" + seed + "-chart.jpg";
    a.click();
  }

  // One player drives the visual transport and the same PCM feeds the export.
  const player = new Audio();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let audioURL, audioBytes, animation;
  player.preload = "auto";
  function clock(t) {
    put("clock", t.toFixed(1) + " / " + seconds + " s");
    $("scrub").value = Math.round(t * 1000);
    $("scrub").setAttribute("aria-valuetext", t.toFixed(1) + " seconds");
    $("needle").style.left = (100 * t / seconds) + "%";
    show("needle", t > 0 && t < seconds);
    chart.waves($("waves"), state, t, !player.paused && !reduceMotion.matches);
  }
  function animate() {
    clock(player.currentTime);
    if (!player.paused) animation = requestAnimationFrame(animate);
  }
  function playing(on) {
    cancelAnimationFrame(animation);
    const label = on ? "Pause recording" : "Play recording";
    $("echo-play").title = label;
    $("echo-play").setAttribute("aria-label", label);
    $("play-icon").setAttribute("d", on ? "M5 4h5v16H5ZM14 4h5v16h-5Z" : "M6 3 21 12 6 21Z");
    animate();
  }
  function monitor() {
    player.pause();
    if (audioURL) URL.revokeObjectURL(audioURL);
    const mix = engine.mix(channels, state.point || { x: 0.5, y: 0.5 }, state.mode);
    audioBytes = engine.wav(mix);
    audioURL = URL.createObjectURL(new Blob([audioBytes], { type: "audio/wav" }));
    player.src = audioURL;
    drawSpectrum($("spectrum"), spectrogram(mix));
    $("mode").value = state.mode;
    clock(0);
  }
  $("mode").onchange = () => {
    state.mode = $("mode").value;
    monitor(); save();
  };
  $("echo-play").onclick = () => {
    if (player.paused) player.play().catch((e) => {
      if (e.name !== "AbortError") notice("Audio unavailable here. Save the WAV to listen.");
    });
    else player.pause();
  };
  player.onplay = () => playing(true);
  player.onpause = () => playing(false);
  player.onended = () => { playing(false); clock(0); };
  $("scrub").oninput = () => {
    player.currentTime = $("scrub").valueAsNumber / 1000;
    clock(player.currentTime);
  };
  $("save-wav").onclick = () => download(audioBytes, "audio/wav", state.mode + ".wav");
  document.addEventListener("visibilitychange", () => { if (document.hidden) player.pause(); });

  const map = $("map");
  const rows = analysis.observed.map((time, i) => {
    const pair = document.createElement("div");
    pair.className = "pair";
    pair.style.setProperty("--color", ["#50f3df", "#ffb45f", "#cdacff"][i]);
    const toggle = document.createElement("button");
    const id = engine.receivers[i + 1].id;
    toggle.setAttribute("aria-label", "Guide A to " + id);
    toggle.append(document.createElement("i"), "A–" + id);
    const observed = document.createElement("span");
    observed.textContent = signed(time);
    const proposed = document.createElement("output");
    pair.append(toggle, observed, proposed);
    $("pairs").append(pair);
    toggle.onclick = () => {
      state.guides[i] = !state.guides[i];
      update(); save();
    };
    return { toggle, proposed };
  });
  function paintMap() {
    chart.base(map, state, map.clientWidth < 560);
    chart.waves($("waves"), state, player.currentTime, !player.paused && !reduceMotion.matches);
  }
  new ResizeObserver(paintMap).observe(map);
  function update() {
    const { locked, point } = state;
    const estimate = point && engine.score(analysis.observed, point);
    document.body.classList.toggle("locked", locked);
    for (const [i, row] of rows.entries()) {
      row.toggle.setAttribute("aria-pressed", String(state.guides[i]));
      row.toggle.disabled = state.blind;
      row.proposed.textContent = point ? signed(estimate.predicted[i]) : "—";
    }
    show("echo-fit", !locked);
    show("challenge", !locked);
    put("challenge", state.blind ? "Restore guides" : "Blind survey");
    $("challenge").setAttribute("aria-pressed", String(state.blind));
    show("echo-confirm", locked);
    show("clear", !!point);
    show("save-chart", embedded && locked);
    show("continue", !embedded && locked);
    show("label", !locked);
    show("pin-label", !!point);
    $("focus").disabled = !point;
    put("title", locked ? "Choir ray" : state.blind ? "Blind survey" : "Find the singer");
    put("hint", locked
      ? (state.blind ? "You found the singer in " + state.attempts + (state.attempts === 1 ? " pin." : " pins.")
          : "The five notes belong to a Choir ray.") + " The seafloor here is " + reading.depth + " m deep."
      : state.blind
      ? "Try to find the singer in five pins. Place a pin and compare delays. Smaller timing errors mean a closer match."
      : "Four hydrophones heard the same five notes. Tap where the three curves meet to locate the call.");
    if (point) {
      const label = $("pin-label");
      label.style.left = 100 * limit(point.x, 0.19, 0.81) + "%";
      label.style.top = 100 * (locked ? point.y + 0.148 :
        point.y < 0.77 ? point.y + 0.092 : point.y - 0.18) + "%";
      label.textContent = locked
        ? Math.round(point.x * width) + " E · " + Math.round(point.y * height) + " S"
        : (state.blind ? state.attempts + (state.attempts <= 5 ? " / 5 · " : " pins · ") : "Δ ") + ms(estimate.error);
    }
    let fill = 0;
    if (locked) {
      put("caption", "Fifth note check");
      put("value", (100 * reading.confidence).toFixed(1) + "%");
      fill = reading.confidence;
      put("feedback", "Timing error " + ms(fit.holdout.error) + " on the held-out note. " +
        (input?.source?.notes ? "The song repeats your radio call." : "Play the aligned call to light the wings."));
    } else if (point) {
      put("caption", "Timing error");
      put("value", ms(estimate.error));
      fill = 1 / (1 + estimate.error / 0.065);
      put("feedback", state.blind
        ? "If the pin delay for B is too high, try moving closer to B. Focus at pin aligns the song for your guess."
        : "Smaller errors put you closer. Drag the pin or use the arrow keys, then press Enter.");
    } else {
      put("caption", "Pin a location"); put("value", "—");
      put("feedback", state.blind
        ? "Negative delays mean the receiver heard the call before A. Start near the earliest receiver."
        : "Each curve joins points with the same delay from A. Toggle the guides to test your ear.");
    }
    $("match").style.width = 100 * fill + "%";
    paintMap();
  }
  function lock() {
    state.point = { x: fit.x, y: fit.y };
    state.locked = true;
    state.mode = "focus";
    monitor(); update(); save();
    if (document.activeElement !== map) $("echo-confirm").focus({ preventScroll: true });
  }
  function check() {
    const p = state.point;
    if (!p) return;
    if (state.blind) {
      state.attempts++;
      state.pins = [...state.pins, p].slice(-5);
    }
    if (Math.hypot((p.x - fit.x) * width, (p.y - fit.y) * height) <= 40) lock();
    else {
      if (state.mode === "focus") monitor();
      update(); save();
    }
  }
  let drag = null;
  function pointAt(event) {
    const rect = map.getBoundingClientRect();
    state.point = { x: limit((event.clientX - rect.left) / rect.width),
      y: limit((event.clientY - rect.top) / rect.height) };
    update();
  }
  map.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || state.locked) return;
    drag = e.pointerId;
    map.setPointerCapture(drag);
    pointAt(e);
  };
  map.onpointermove = (e) => { if (e.pointerId === drag) pointAt(e); };
  map.onlostpointercapture = (e) => {
    if (e.pointerId === drag) { drag = null; check(); }
  };
  map.onkeydown = (e) => {
    if (state.locked) return;
    if (e.key === "Enter") { check(); return; }
    const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (!Object.hasOwn(moves, e.key)) return;
    e.preventDefault();
    const [dx, dy] = moves[e.key];
    const p = state.point || { x: 0.5, y: 0.5 }, step = e.shiftKey ? 50 : 5;
    state.point = { x: limit(p.x + step * dx / width), y: limit(p.y + step * dy / height) };
    if (state.mode === "focus") monitor();
    update(); save();
  };
  function setBlind(value) {
    state.blind = value;
    state.guides.fill(!value);
    state.attempts = 0;
    state.pins = [];
  }
  $("echo-fit").onclick = () => {
    if (state.blind) setBlind(false);
    lock();
  };
  $("challenge").onclick = () => {
    setBlind(!state.blind);
    state.point = null;
    if (state.mode === "focus") { state.mode = "raw"; monitor(); }
    update(); save();
    map.focus({ preventScroll: true });
  };
  $("clear").onclick = () => {
    if (state.blind) setBlind(true);
    state.point = null; state.locked = false; state.mode = "raw";
    monitor(); update(); save();
    map.focus({ preventScroll: true });
  };
  $("echo-confirm").onclick = () => {
    if (!state.locked) return;
    if (!embedded) return saveChart();
    player.pause();
    post("deepfield:complete", result());
  };
  $("save-chart").onclick = saveChart;

  for (const event of analysis.events) {
    const tr = document.createElement("tr");
    for (const val of [engine.hz[event.note] + " Hz", ...event.arrivals.map((t) => (1000 * t).toFixed(2))]) {
      const td = document.createElement("td"); td.textContent = val; tr.append(td);
    }
    $("events").append(tr);
  }
  $("help").onclick = () => $("method").showModal();
  $("echo-data").onclick = () => {
    drawTraces($("traces"), engine, channels, analysis);
    put("metrics", state.locked
      ? "Fit error " + ms(fit.error) + " on four notes. Fifth note error " + ms(fit.holdout.error) + "."
      : "Pin the source to compare the four-note fit with the final observation.");
    $("log").showModal();
  };
  $("csv").onclick = () => download(engine.csv(channels), "text/csv", "samples.csv");
  $("json").onclick = () => {
    const report = { simulated: true, name, moon, seed, rateHz: rate,
      planeMetres: [width, height], soundSpeedMps: engine.speed,
      coordinates: "Normalized east and south from northwest. All times in seconds.",
      hydrophones: engine.receivers, events: analysis.events, frequenciesHz: engine.hz,
      lagOrder: ["B-A", "C-A", "D-A"], observed: analysis.observed,
      ...(state.locked && { fit, depthMetres: reading.depth }) };
    download(JSON.stringify(report, null, 2), "application/json", "analysis.json");
  };
  $("new").onclick = () => {
    $("name").value = name;
    $("choose").showModal(); $("name").select();
  };
  $("system-form").onsubmit = (e) => {
    e.preventDefault();
    const next = $("name").value.trim();
    if (!next) return $("name").focus();
    location.search = new URLSearchParams({ system: next }).toString();
  };
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.onclick = () => el.closest("dialog").close();
  });
  monitor(); update();
}
