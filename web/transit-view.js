/**
 * Interactive experiment, also embedded in the offline HTML download.
 * All user-provided names and values are inserted through textContent.
 */
export function mountTransit(root, engine, plots, initial) {
  root.innerHTML = `
    <header class="tr-head">
      <div>
        <div class="tr-meta"><span id="tr-source"></span><span id="tr-info"></span></div>
        <h1 id="tr-title"></h1>
      </div>
      <div class="tr-options">
        <select id="tr-scenario" aria-label="Campaign">
          <option value="quiet">Twin transits</option>
          <option value="storm">High noise</option>
          <option value="null">Noise only</option>
        </select>
        <button id="tr-reset">Reset</button>
      </div>
    </header>
    <div id="tr-error" role="alert"></div>
    <div class="tr-split">
      <section class="tr-night" aria-label="Phase fold">
        <div class="tr-sky">
          <canvas id="tr-stage" role="img" aria-label="Phase-aligned measurements and fitted low interval"></canvas>
          <canvas id="tr-cursor" aria-hidden="true"></canvas>
          <div id="tr-telescope"></div>
          <button id="tr-focus" hidden></button>
        </div>
        <div class="tr-transport">
          <button id="tr-play"><span aria-hidden="true">▶</span> Play</button>
          <input id="tr-phase" type="range" min="-1000" max="1000" step="1" value="0" aria-label="Time from the center of the dip">
          <output for="tr-phase" id="tr-offset"></output>
        </div>
      </section>
      <section class="panel tr-card">
        <div class="tr-row">
          <h2 id="tr-candidate">Candidate 01</h2>
          <span id="tr-peak"></span>
        </div>
        <div class="tr-value" aria-live="polite"><strong id="tr-period"></strong> <span id="tr-unit"></span></div>
        <dl class="tr-facts">
          <div><dt>Dip depth</dt><dd id="tr-depth"></dd></div>
          <div><dt>Duration</dt><dd id="tr-duration"></dd></div>
          <div><dt>Repeats</dt><dd id="tr-repeats"></dd></div>
        </dl>
        <div class="tr-check">
          <h3>Does the dip repeat?</h3>
          <p id="tr-split-summary"></p>
          <div class="tr-check-row">
            <span>Search</span><div class="tr-track"><b id="tr-train-bar"></b></div>
            <strong id="tr-train-value"></strong>
          </div>
          <div class="tr-check-row">
            <span>Holdout</span><div class="tr-track"><b id="tr-test-bar"></b></div>
            <strong id="tr-test-value"></strong>
          </div>
          <div id="tr-verdict"></div>
          <small id="tr-se"></small>
        </div>
        <div class="tr-next">
          <button class="primary" id="tr-mask">Mask &amp; search again <span aria-hidden="true">→</span></button>
          <button id="tr-undo" hidden>Undo</button>
        </div>
        <p id="tr-masked"></p>
      </section>
    </div>
    <div class="tr-signals">
      <section class="panel">
        <div class="tr-row">
          <h2>Period search</h2>
          <button class="link" id="tr-best">Strongest peak</button>
        </div>
        <p id="tr-power"></p>
        <canvas id="tr-spectrum" role="img" aria-label="Variance explained across tested periods"></canvas>
        <div class="tr-tune">
          <label for="tr-tune">Fold at</label>
          <input id="tr-tune" type="number" step="any" aria-label="Trial period">
          <button id="tr-set">Apply</button>
          <button id="tr-half" aria-label="Half period">½×</button>
          <button id="tr-double" aria-label="Double period">2×</button>
        </div>
        <p id="tr-tune-error" role="alert"></p>
      </section>
      <section class="panel">
        <div class="tr-row"><h2 id="tr-series-title">Light curve</h2><button class="link" id="tr-inspect">Inspect samples</button></div>
        <p id="tr-samples"></p>
        <canvas id="tr-campaign" role="img" aria-label="Chronological measurements and holdout region"></canvas>
        <div id="tr-readout">Point to a reading to inspect its time, value and cycle.</div>
      </section>
    </div>
    <section class="panel tr-chance">
      <div class="tr-row"><h2>Could noise do this?</h2><button id="tr-shuffle">Shuffle &amp; search ×19</button></div>
      <p>Shuffle the search values across their timestamps. Each run keeps the strongest peak across all periods. This comparison assumes the values can be exchanged, which can fail with correlated noise.</p>
      <div id="tr-ranks" aria-hidden="true"></div>
      <p id="tr-null" role="status"></p>
    </section>
    <section class="panel tr-detail">
      <div class="tr-row"><h2>Evidence by event</h2><button id="tr-clear" class="link" hidden>Clear selection</button></div>
      <p>Choose an event to highlight its samples in white on the folded chart. Each depth compares that event with the baseline for its part of the campaign.</p>
      <div class="table">
        <table>
          <thead><tr><th>Event</th><th>Sample</th><th>Center time</th><th>Readings</th><th>Dip depth</th></tr></thead>
          <tbody id="tr-events"></tbody>
        </table>
      </div>
      <details id="tr-truth">
        <summary>Reveal the simulation settings</summary>
        <p id="tr-injected"></p>
      </details>
      <details>
        <summary>How the search works</summary>
        <p>Only the first 75% of elapsed time is searched. StatLab tests 3,137 frequencies. At each one, it lines up measurements by cycle, tries five window lengths and compares a two-level box with a flat line. The score is the fraction of search variance explained. The fitted period and phase then stay fixed for the remaining 25%.</p>
        <p>In the folded view, measurements from different cycles share one horizontal axis centered on the fitted dip. The white step is the search fit. Each dot is an individual measurement. The view zooms in around the dip. The lower timeline shows every sample, including masked points in gray.</p>
        <p>Try halving or doubling the period to compare competing explanations. Masking removes samples in the fitted windows from both sets and reruns the search. It can also hide overlapping events. Undo restores the prior fit.</p>
        <p>The dip is labeled persistent when its holdout depth exceeds twice the standard error. This is a descriptive rule of thumb. The holdout standard error uses separate sample variances for in-window and out-of-window points and assumes independent errors. Correlated noise, tuning after seeing the holdout and testing many periods can all produce misleading results. The selected peak alone cannot establish a planet. Try Noise only to see why.</p>
        <p id="tr-art"></p>
      </details>
    </section>
    <dialog id="tr-raw" aria-labelledby="tr-raw-title">
      <div class="bar"><h2 id="tr-raw-title">Sample inspector</h2><button id="tr-close">Close</button></div>
      <div class="tr-row">
        <select id="tr-filter" aria-label="Sample filter">
          <option value="all">All readings</option>
          <option value="dip">In dip</option>
          <option value="test">Holdout</option>
          <option value="masked">Masked</option>
        </select>
        <small id="tr-page"></small>
      </div>
      <div class="table">
        <table>
          <thead><tr><th>Row</th><th>Time</th><th>Value</th><th>Offset</th><th>Sample</th><th>Window</th></tr></thead>
          <tbody id="tr-sample-rows"></tbody>
        </table>
      </div>
      <div class="tr-row"><button id="tr-prev">Previous</button><button id="tr-next">Next</button></div>
    </dialog>
  `;
  const $ = (id) => root.querySelector("#tr-" + id);
  const put = (id, v) => {
    $(id).textContent = v;
  };
  const count = (n) => n.toLocaleString("en-US");
  const pretty = (x, n = 5) => Number(x.toPrecision(n)).toString();
  const fmt = (x) => (x == null ? "—" : flux ? (x * 100).toFixed(3) + "%" : pretty(x, 4));
  const unit = () => (flux ? " days" : " units");
  const periodText = (x) => (x >= 0.01 && x < 10000 ? x.toFixed(3) : pretty(x, 6));
  let campaign,
    flux,
    masks,
    dataset,
    scan,
    result,
    highlight = null,
    phase = 0,
    animation = null,
    rawPage = 0;
  let scores = initial.scores || [],
    generation = 0,
    comparing = false;
  function showScores() {
    const track = $("ranks");
    track.replaceChildren();
    $("shuffle").textContent = comparing
      ? "Cancel " + scores.length + " / 19"
      : scores.length === 19
        ? "Repeat shuffle"
        : "Shuffle & search ×19";
    if (!scores.length) {
      put("null", "");
      return;
    }
    const observed = scan.best.power;
    const largest = Math.max(observed, ...scores);
    for (const [i, power] of [...scores, observed].entries()) {
      const marker = document.createElement("span");
      marker.style.height = (100 * power) / largest + "%";
      if (i === scores.length) marker.className = "tr-observed";
      marker.title =
        (i === scores.length ? "Original" : "Shuffle " + (i + 1)) +
        " · " +
        (100 * power).toFixed(2) +
        "%";
      track.appendChild(marker);
    }
    const passed = scores.filter((score) => score >= observed - 1e-13).length;
    put(
      "null",
      passed +
        " of " +
        scores.length +
        " shuffled peaks matched or beat the original search maximum (" +
        (100 * observed).toFixed(2) +
        "%, purple). The largest shuffled peak explained " +
        (100 * Math.max(...scores)).toFixed(2) +
        "%. This small comparison cannot confirm a detection.",
    );
  }
  $("shuffle").onclick = async () => {
    const id = ++generation;
    if (comparing) {
      comparing = false;
      scores = [];
      showScores();
      return;
    }
    const trial = engine.shuffledSearches(dataset);
    scores = [];
    comparing = true;
    showScores();
    for (let i = 0; i < 19; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (generation !== id) return;
      scores.push(trial());
      if (i === 18) comparing = false;
      showScores();
    }
  };
  const imported = initial.campaign.mode === "custom";
  if (imported) $("scenario").add(new Option("Imported series", "custom"));
  function updateCursor(value) {
    phase = Math.max(-1, Math.min(1, value));
    $("phase").value = Math.round(phase * 1000);
    plots.move(phase);
    $("phase").setAttribute("aria-valuetext", $("offset").textContent);
  }
  function stop() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    $("play").innerHTML = '<span aria-hidden="true">▶</span> Play';
  }
  function draw() {
    if (!root.clientWidth || !result) return;
    plots.folded(result, flux, highlight);
    updateCursor(phase);
    plots.periodogram(scan, dataset, result.fit);
    plots.campaign(result, dataset, highlight);
  }
  function selectEvent(cycle) {
    highlight = cycle;
    $("clear").hidden = $("focus").hidden = cycle === null;
    for (const button of $("events").querySelectorAll("button")) {
      const selected = Number(button.dataset.cycle) === cycle;
      button.setAttribute("aria-pressed", String(selected));
      if (selected) put("focus", "Event " + button.textContent + " ×");
    }
    draw();
  }
  function render() {
    stop();
    const { fit, train, test, events, duration } = result;
    const synthetic = campaign.mode !== "custom";
    const plain = campaign.mode === "null";
    const active = dataset.train.length + dataset.test.length;
    const period = periodText(fit.period);
    const masked = dataset.samples.length - active;
    const strongest = fit.period === scan.best.period;
    const set = events.filter((e) => !e.test);
    const stride = flux ? 24 : 1;
    const qty = dataset.span;
    root.classList.toggle("tr-plain", !flux);
    $("scenario").value = campaign.mode;
    put("source", synthetic ? "Simulated campaign" : "Imported time series");
    put("info", pretty(qty) + unit() + "  ·  " + count(dataset.samples.length) + " readings");
    put(
      "title",
      plain
        ? "Can noise imitate a transit?"
        : !synthetic
          ? "Search for repeating dips"
          : masks.length === 0
            ? "Find a planet in the noise"
            : masks.length === 1
              ? "Look for a second signal"
              : "Search the remaining light",
    );
    $("telescope").hidden = !flux;
    put("telescope", synthetic ? campaign.name + "  /  Simulation" : campaign.name);
    put("candidate", "Candidate " + String(masks.length + 1).padStart(2, "0"));
    put("peak", strongest ? "Strongest peak" : "Trial period");
    put("period", period);
    put("unit", unit().trim());
    put("depth", fmt(train.depth));
    put("duration", pretty(duration * stride, 4) + (flux ? " h" : ""));
    put("repeats", count(set.length));
    put(
      "split-summary",
      "The final " + pretty(qty * 0.25) + unit() + " were kept out of the search.",
    );
    put("train-value", fmt(train.depth));
    put("test-value", fmt(test.depth));
    const largest = Math.max(Math.abs(train.depth), Math.abs(test.depth || 0));
    for (const [key, v] of [
      ["train", train.depth],
      ["test", test.depth],
    ]) {
      $(key + "-bar").style.width = (largest ? (100 * Math.max(0, v || 0)) / largest : 0) + "%";
    }
    const enough = test.se !== null && test.depth > 2 * test.se;
    put(
      "verdict",
      test.depth === null
        ? "No usable holdout comparison."
        : test.depth <= 0
          ? "The holdout shows no dip."
          : test.se === null
            ? "Too few samples to assess uncertainty."
            : enough
              ? "The dip persists in the holdout."
              : "The holdout dip is uncertain.",
    );
    $("verdict").classList.toggle("tr-weak", !enough);
    put(
      "se",
      test.se === null
        ? "At least two readings per group are needed."
        : "Holdout depth ± " + fmt(test.se) + " (1 standard error).",
    );
    $("undo").hidden = masks.length === 0;
    put(
      "masked",
      !masked
        ? "Hide this candidate’s windows to look for another signal."
        : count(masked) +
            " readings masked at " +
            masks.map((m) => periodText(m.period)).join(", ") +
            unit() +
            ".",
    );
    put(
      "power",
      "3,137 periods · " + (fit.power * 100).toFixed(2) + "% of search variance explained",
    );
    put("series-title", flux ? "Light curve" : "Time series");
    put(
      "samples",
      count(dataset.train.length) +
        " search · " +
        count(dataset.test.length) +
        " holdout · elapsed " +
        unit().trim(),
    );
    put("readout", "Point to a reading to inspect its time, value and cycle.");
    $("tune").value = pretty(fit.period, 10);
    $("tune").min = campaign.min;
    $("tune").max = campaign.max;
    $("half").disabled = fit.period / 2 < campaign.min;
    $("double").disabled = fit.period * 2 > campaign.max;
    $("best").disabled = strongest;
    put("error", "");
    put("tune-error", "");
    $("events").replaceChildren();
    for (const e of events) {
      const row = $("events").insertRow(),
        button = document.createElement("button");
      button.className = "link";
      button.textContent = "#" + (e.cycle + 1);
      button.dataset.cycle = e.cycle;
      button.onclick = () => {
        selectEvent(highlight === e.cycle ? null : e.cycle);
        if (highlight !== null) $("stage").scrollIntoView({ block: "center" });
      };
      row.insertCell().appendChild(button);
      for (const v of [e.test ? "Holdout" : "Search", pretty(e.center, 9), e.count, fmt(e.depth)])
        row.insertCell().textContent = v;
    }
    $("truth").hidden = !synthetic;
    if (synthetic) {
      put(
        "injected",
        "Seed " +
          campaign.seed +
          ". A 15-minute cadence with gaps and " +
          fmt(campaign.noise) +
          " Gaussian noise. " +
          (plain
            ? "No transits were injected. Any fitted dip comes from noise."
            : "Two trapezoidal transits were injected. " +
              campaign.injections
                .map((s) => s.period + " days at " + fmt(s.depth) + " depth")
                .join(" and ") +
              ". Recovered periods may differ because of noise and grid spacing."),
      );
    }
    put(
      "art",
      flux
        ? "The star is an illustration. The silhouette uses the square root of relative depth for scale, with a display minimum and maximum. A central chord and uniform brightness are simplifications. Flux values and depths are in percent of one unit."
        : "Times and durations use the input time unit. Depth is the difference between out-of-window and in-window means in the original value unit.",
    );
    selectEvent(null);
  }
  function load(next, history = [], choice = null, cursor = 0.12) {
    const prepared = engine.prepare(next, history),
      found = engine.search(prepared);
    const selected = engine.analyze(prepared, choice || found.best);
    if (campaign) scores = [];
    generation++;
    comparing = false;
    campaign = next;
    flux = next.mode !== "custom" || next.flux;
    masks = history;
    dataset = prepared;
    scan = found;
    result = selected;
    phase = cursor;
    render();
    showScores();
  }
  function tryFit(fit) {
    try {
      result = engine.analyze(dataset, fit);
      phase = 0.12;
      render();
    } catch (err) {
      put("tune-error", err.message);
    }
  }
  function tune(period) {
    if (!(period >= dataset.min && period <= dataset.max)) {
      put(
        "tune-error",
        "Use a period between " + pretty(dataset.min) + " and " + pretty(dataset.max) + ".",
      );
      return;
    }
    tryFit(engine.periodFit(dataset)(period));
  }
  $("scenario").onchange = () => {
    try {
      const mode = $("scenario").value;
      load(mode === "custom" ? initial.campaign : engine.simulate(mode));
    } catch (err) {
      $("scenario").value = campaign.mode;
      put("error", err.message);
    }
  };
  $("reset").onclick = () => load(campaign);
  $("mask").onclick = () => {
    try {
      load(campaign, masks.concat(result.fit));
    } catch (err) {
      put("error", err.message + " The previous candidate is still active.");
    }
  };
  $("undo").onclick = () => load(campaign, masks.slice(0, -1), masks.at(-1));
  $("best").onclick = () => tryFit(scan.best);
  $("half").onclick = () => tune(result.fit.period / 2);
  $("double").onclick = () => tune(result.fit.period * 2);
  $("set").onclick = () => tune($("tune").valueAsNumber);
  $("tune").onkeydown = (e) => {
    if (e.key === "Enter") $("set").click();
  };
  $("spectrum").onclick = (e) => tryFit(plots.peak(e.offsetX));
  $("campaign").onpointermove = $("campaign").onclick = (e) => {
    const p = plots.sample(e.offsetX, e.offsetY);
    if (!p) return;
    put(
      "readout",
      "Row " +
        p.row +
        "  ·  t " +
        pretty(p.t, 9) +
        "  ·  " +
        (flux ? "flux " : "value ") +
        pretty(p.y, 7) +
        "  ·  " +
        (p.masked >= 0 ? "masked" : (p.test ? "holdout" : "search") + " / cycle " + (p.cycle + 1)),
    );
  };
  $("focus").onclick = $("clear").onclick = () => selectEvent(null);
  $("phase").oninput = () => {
    stop();
    updateCursor($("phase").valueAsNumber / 1000);
  };
  $("cursor").onpointerdown = (e) => {
    $("cursor").setPointerCapture(e.pointerId);
    stop();
    updateCursor(plots.phase(e.offsetX));
  };
  $("cursor").onpointermove = (e) => {
    if ($("cursor").hasPointerCapture(e.pointerId)) updateCursor(plots.phase(e.offsetX));
  };
  $("play").onclick = () => {
    if (animation !== null) {
      stop();
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      updateCursor(phase >= 0.99 ? -1 : Math.min(1, phase + 0.25));
      return;
    }
    $("play").innerHTML = '<span aria-hidden="true">Ⅱ</span> Pause';
    const start = performance.now();
    function tick(t) {
      const elapsed = Math.max(0, (t - start) / 5800);
      updateCursor(-1 + elapsed * 2);
      if (elapsed < 1) animation = requestAnimationFrame(tick);
      else stop();
    }
    animation = requestAnimationFrame(tick);
  };
  function showRaw() {
    const which = $("filter").value;
    const rows = result.points.filter(
      (p) =>
        which === "all" ||
        (which === "test" && p.test && p.masked < 0) ||
        (which === "masked" && p.masked >= 0) ||
        (which === "dip" && p.inside && p.masked < 0),
    );
    $("sample-rows").replaceChildren();
    const start = rawPage * 15,
      last = Math.min(rows.length, start + 15);
    for (const p of rows.slice(start, last)) {
      const row = $("sample-rows").insertRow();
      for (const v of [
        p.row,
        p.t,
        p.y,
        pretty(p.dt, 6),
        p.masked >= 0 ? "Masked" : p.test ? "Holdout" : "Search",
        p.inside ? "In" : "Out",
      ])
        row.insertCell().textContent = v;
    }
    put(
      "page",
      rows.length
        ? count(start + 1) + "–" + count(last) + " of " + count(rows.length)
        : "No matching readings",
    );
    $("prev").disabled = !start;
    $("next").disabled = last === rows.length;
  }
  $("inspect").onclick = () => {
    stop();
    rawPage = 0;
    $("filter").value = "all";
    showRaw();
    $("raw").showModal();
  };
  $("filter").onchange = () => {
    rawPage = 0;
    showRaw();
  };
  $("prev").onclick = () => {
    rawPage--;
    showRaw();
  };
  $("next").onclick = () => {
    rawPage++;
    showRaw();
  };
  $("close").onclick = () => $("raw").close();
  load(initial.campaign, initial.masks, initial.choice, initial.phase);
  const observer = new ResizeObserver(draw);
  observer.observe($("stage"));
  return {
    stop,
    draw,
    snapshot: () => ({ campaign, masks, choice: result.fit, phase, scores }),
    report: () => ({
      campaign,
      masks,
      selected: result,
      peaks: scan.peaks,
      grid: scan.grid,
      shuffledMaximumPowers: scores,
      phaseBins: engine.bins,
      widths: engine.widths,
    }),
    destroy: () => {
      generation++;
      stop();
      observer.disconnect();
    },
  };
}
