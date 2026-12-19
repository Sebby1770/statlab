/**
 * Kept independent of the rest of the studio so a saved replay runs offline.
 * The template is constant. All imported labels are inserted via textContent.
 */
export function mountMix(root, engine, initial) {
  const { name, synthetic } = initial;
  const data = engine.study(initial.rows);
  const { groups, observedA, observedB, observedGap } = data;
  const colors = ["#6859e8", "#13aaa3", "#f29b40", "#e45986", "#4387d9", "#8ca745", "#ae68cc"];
  const ink = (i) => colors[i % colors.length];
  const integer = (n) => n.toLocaleString("en-US");
  const pct = (rate, places = 2) => (rate * 100).toFixed(places) + "%";
  const compact = (rate) => Number((rate * 100).toFixed(1)) + "%";
  const tie = (n) => Math.abs(n) < 1e-14;
  const signed = (n) =>
    (tie(n)
      ? "0.00"
      : (n < 0 ? "−" : "+") +
        (Math.abs(n) < 0.00005
          ? (Math.abs(n) * 100).toExponential(1)
          : (Math.abs(n) * 100).toFixed(2))) + " pp";
  const winner = (n) => (n > 0 ? "B" : "A");
  const by = (n) => winner(n) + " leads by " + signed(Math.abs(n)).slice(1);
  const key = (id) => root.querySelector("#m-" + id);
  const put = (id, value) => (key(id).textContent = value);
  const el = (tag, text, parent) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const $svg = (tag, attributes, parent, content) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content != null) node.textContent = content;
    parent.append(node);
    return node;
  };
  let weights = initial.weights || data.weights.pooled;
  let progress = initial.progress ?? 1;
  let model,
    animation,
    playing = false,
    markerA,
    markerB,
    markerX;
  let previousWeights = null;

  root.innerHTML = `
    <div class="m-heading">
      <div>
        <div class="m-brow"><span id="m-flag"></span><span id="m-source"></span></div>
        <h1 id="m-headline"></h1>
        <p id="m-reason"></p>
      </div>
      <div class="m-examples">
        <select id="m-sample" aria-label="Experiment">
          <option value="checkout">Checkout test</option>
          <option value="device">Device trade-off</option>
          <option value="custom">Import experiment…</option>
        </select>
      </div>
    </div>
    <div class="m-layout">
      <section class="panel m-river">
        <div class="m-row m-river-title"><h2>Audience flow</h2><span class="m-help">Band width shows traffic share</span></div>
        <div class="m-score">
          <div><span><b>A</b>Original</span><strong id="m-raw-a"></strong><small id="m-count-a"></small></div>
          <div><span>Shared audience</span><strong id="m-common"></strong><small id="m-target-count"></small></div>
          <div><span>Challenger<b>B</b></span><strong id="m-raw-b"></strong><small id="m-count-b"></small></div>
        </div>
        <svg id="m-flow" role="img" aria-label="Observed audience for A on the left, shared target in the middle, observed audience for B on the right"></svg>
        <div class="m-animation">
          <div class="m-row">
            <button id="m-play"><svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 2l11 6-11 6Z"/></svg><span>Replay</span></button>
            <label for="m-balance">Audience alignment <output id="m-percent"></output></label>
            <button class="link" id="m-cross"></button>
          </div>
          <div class="m-track"><div id="m-pin"></div><input id="m-balance" type="range" min="0" max="100" step="0.1"></div>
          <div class="m-row m-ticks"><span>Observed mix</span><span>Same mix</span></div>
        </div>
        <div class="m-live" aria-live="polite"><span id="m-now-a"></span><strong id="m-lead"></strong><span id="m-now-b"></span></div>
      </section>
      <section class="panel m-controls">
        <div class="m-row"><h2>Target audience</h2><button class="link" id="m-reset">Reset</button></div>
        <div class="m-presets" role="group" aria-label="Target audience presets">
          <button data-preset="pooled">Pooled</button><button data-preset="equal">Equal</button>
          <button data-preset="a">A’s mix</button><button data-preset="b">B’s mix</button>
        </div>
        <div id="m-weights"></div>
        <div class="m-lift">
          <div class="m-row"><h3>Conversion gap</h3><span>B − A</span></div>
          <dl>
            <div><dt>Observed</dt><dd id="m-before"></dd></div>
            <div><dt>Same mix</dt><dd id="m-after"></dd></div>
          </dl>
          <p id="m-impact"></p>
        </div>
      </section>
    </div>
    <section class="panel m-breakdown">
      <div class="m-row"><h2>Inside each segment</h2><button id="m-edit" class="link">Edit counts</button></div>
      <p>Counts show conversions out of visitors. Contributions add up to the same-mix gap. Select a segment to give it 100% of the audience.</p>
      <div class="table"><table>
        <thead><tr><th>Segment</th><th>A rate</th><th>B rate</th><th>B − A</th><th>Target share</th><th>Contribution</th></tr></thead>
        <tbody id="m-rows"></tbody>
      </table></div>
      <div class="m-math" id="m-decomposition"></div>
      <details>
        <summary>How the comparison works</summary>
        <p>Each observed rate is total conversions divided by total visitors. The same-mix rate applies one set of segment shares to both variants, keeping the conversion rate inside each segment fixed. Pooled weights use the combined visitor counts from A and B.</p>
        <p>Audience alignment moves each variant from its observed mix to that shared target by the same fraction. The two rates vary linearly. A tie marks where the sign of the gap changes. Percentage points (pp) measure the difference between rates.</p>
        <p>Simpson’s paradox requires the same strict winner in every segment and the opposite winner overall. Reweighting describes a scenario. Sampling error, allocation bias and other differences between audiences can still matter. These results do not establish a causal effect.</p>
      </details>
    </section>
  `;

  const oneWay = data.unanimous !== 0;
  const top = winner(data.unanimous);
  const overall = winner(data.direction);
  put(
    "flag",
    data.reversal ? "Simpson’s paradox" : oneWay ? "Consistent segments" : "Mixed results",
  );
  put(
    "source",
    (synthetic ? "Synthetic example" : name) +
      "  ·  " +
      integer(data.totalA + data.totalB) +
      " visitors",
  );
  put(
    "headline",
    data.reversal
      ? top + " wins every segment, yet " + overall + " wins overall."
      : !data.direction
        ? "The two variants tie overall."
        : oneWay
          ? overall + " leads overall and in every segment."
          : overall + " leads overall. Does the audience change that?",
  );
  const driver = groups.reduce(
    (best, g, i) => {
      const diff = data.weights.a[i] - data.weights.b[i];
      const value = diff * ((g.rateA + g.rateB - observedA - observedB) / 2) * -data.direction;
      return value > best.value ? { value, i } : best;
    },
    { value: -Infinity, i: 0 },
  );
  const idx = driver.i,
    segment = groups[idx];
  const focus = data.direction > 0 ? data.weights.b : data.weights.a;
  const other = data.direction > 0 ? data.weights.a : data.weights.b;
  const reason =
    !data.direction || Math.abs(focus[idx] - other[idx]) < 1e-14
      ? "Change the target mix to compare both variants on the same audience."
      : segment.segment +
        " accounts for " +
        compact(focus[idx]) +
        " of " +
        overall +
        "’s visitors and " +
        compact(other[idx]) +
        " of " +
        (overall === "A" ? "B" : "A") +
        "’s. " +
        "Compare both variants on the same audience.";
  put("reason", reason);
  put("raw-a", pct(observedA));
  put("raw-b", pct(observedB));
  put("count-a", integer(data.convertedA) + " / " + integer(data.totalA));
  put("count-b", integer(data.convertedB) + " / " + integer(data.totalB));
  put("before", signed(observedGap));
  key("sample").value = initial.demo || "custom";
  if (!initial.demo) key("sample").options[2].textContent = name;
  const styles = groups.map((g, i) => {
    const wrap = el("div", "", key("weights"));
    const line = el("div", "", wrap);
    line.className = "m-row";
    const label = el("label", g.segment, line);
    label.htmlFor = "m-share-" + i;
    label.style.setProperty("--segment", ink(i));
    const display = el("output", "", line);
    display.setAttribute("for", label.htmlFor);
    const slider = el("input", "", wrap);
    slider.id = label.htmlFor;
    slider.type = "range";
    slider.min = 0;
    slider.max = 100;
    slider.step = 0.1;
    slider.disabled = groups.length === 1;
    slider.style.setProperty("--segment", ink(i));
    slider.oninput = () => {
      stop();
      weights = engine.reallocate(weights, i, slider.valueAsNumber / 100);
      progress = 1;
      update();
    };
    const row = key("rows").insertRow();
    const cell = row.insertCell();
    const labelCell = el("button", g.segment, cell);
    labelCell.className = "m-only";
    labelCell.title = "Use only this segment";
    labelCell.style.setProperty("--segment", ink(i));
    labelCell.onclick = () => {
      slider.value = 100;
      slider.oninput();
    };
    for (const [r, k, n] of [
      [g.rateA, g.aConversions, g.aTotal],
      [g.rateB, g.bConversions, g.bTotal],
    ]) {
      const rate = row.insertCell();
      el("strong", pct(r), rate);
      el("small", integer(k) + " / " + integer(n), rate);
    }
    row.insertCell().textContent = signed(g.gap);
    const share = row.insertCell(),
      contribution = row.insertCell();
    return { slider, display, share, contribution };
  });
  // Keep ribbon thickness proportional at both boundaries and at the target.
  // A cubic reaches a fraction p of the vertical change at the inverse
  // smoothstep parameter. Use the same parameter for the cursor's x position.
  function flow() {
    const svg = key("flow");
    const width = svg.clientWidth || 720;
    const narrow = width < 520;
    const height = svg.clientHeight || 260;
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.replaceChildren();
    const inset = narrow ? 41 : 50;
    const mid = width / 2,
      right = width - inset;
    const gap = Math.min(6, (height * 0.17) / groups.length);
    const scale = height - gap * (groups.length - 1) - 4;
    const defs = $svg("defs", {}, svg);
    let leftY = 2,
      centerY = 2,
      rightY = 2;
    const labels = [];
    const edge = (a, b, ay, by) =>
      " C " + (a + b) / 2 + " " + ay + " " + (a + b) / 2 + " " + by + " " + b + " " + by;
    model.groups.forEach((g, i) => {
      const leftH = g.shareA * scale,
        centerH = g.weight * scale,
        rightH = g.shareB * scale;
      const color = ink(i);
      const gradient = $svg("linearGradient", { id: "mix-g" + i }, defs);
      for (const [offset, alpha] of [
        [0, 0.94],
        [0.48, 0.66],
        [1, 0.94],
      ])
        $svg("stop", { offset, "stop-color": color, "stop-opacity": alpha }, gradient);
      const path =
        "M " +
        inset +
        " " +
        leftY +
        edge(inset, mid, leftY, centerY) +
        edge(mid, right, centerY, rightY) +
        " L " +
        right +
        " " +
        (rightY + rightH) +
        edge(right, mid, rightY + rightH, centerY + centerH) +
        edge(mid, inset, centerY + centerH, leftY + leftH) +
        " Z";
      const ribbon = $svg("path", { d: path, fill: "url(#mix-g" + i + ")" }, svg);
      $svg(
        "title",
        {},
        ribbon,
        g.segment +
          " · A " +
          compact(g.shareA) +
          " · target " +
          compact(g.weight) +
          " · B " +
          compact(g.shareB),
      );
      for (const [axis, y, h] of [
        [inset, leftY, leftH],
        [right, rightY, rightH],
      ]) {
        if (h > 0)
          $svg(
            "rect",
            { x: axis - 3, y, width: 6, height: h, rx: Math.min(2, h / 2), fill: color },
            svg,
          );
      }
      const text = (px, py, alignment, label) =>
        $svg(
          "text",
          {
            x: px,
            y: py,
            "dominant-baseline": "central",
            "text-anchor": alignment,
            fill: "var(--ink)",
            "font-size": narrow ? 10 : 12,
            "font-weight": 550,
          },
          svg,
          label,
        );
      if (leftH >= 14) text(inset - 9, leftY + leftH / 2, "end", compact(g.shareA));
      if (rightH >= 14) text(right + 9, rightY + rightH / 2, "start", compact(g.shareB));
      if (centerH >= (narrow ? 19 : 28)) labels.push([g, centerY + centerH / 2, i]);
      leftY += leftH + gap;
      centerY += centerH + gap;
      rightY += rightH + gap;
    });
    const cursor = (stroke) =>
      $svg(
        "line",
        { x1: 0, x2: 0, y1: 0, y2: height, stroke, "stroke-width": 2, "stroke-dasharray": "5 4" },
        svg,
      );
    markerA = cursor("var(--ink)");
    markerB = cursor("var(--ink)");
    markerX = (p) => {
      const t = 0.5 - Math.sin(Math.asin(1 - 2 * p) / 3);
      const fraction = 1.5 * t * (1 - t) + t * t * t;
      const dx = (mid - inset) * fraction;
      for (const [node, px] of [
        [markerA, inset + dx],
        [markerB, right - dx],
      ]) {
        node.setAttribute("x1", px);
        node.setAttribute("x2", px);
        node.setAttribute("opacity", p > 0.002 && p < 0.999 ? ".69" : "0");
      }
    };
    markerX(progress);
    for (const [g, y, i] of labels) {
      const label = $svg("g", { "pointer-events": "none" }, svg);
      const name =
        g.segment.length > (narrow ? 16 : 28)
          ? g.segment.slice(0, narrow ? 15 : 27) + "…"
          : g.segment;
      const text = $svg(
        "text",
        {
          x: mid,
          y,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-size": narrow ? 10 : 12,
          "font-weight": 600,
          fill: "var(--ink)",
        },
        label,
        name + "   " + compact(g.weight),
      );
      const w = text.getComputedTextLength() + (narrow ? 13 : 25),
        h = narrow ? 19 : 27;
      const rect = $svg(
        "rect",
        {
          x: mid - w / 2,
          y: y - h / 2,
          width: w,
          height: h,
          rx: h / 2,
          fill: "var(--paper)",
          "fill-opacity": ".96",
        },
        label,
      );
      label.insertBefore(rect, text);
    }
  }
  function update() {
    model = engine.adjust(data, weights, progress);
    const { adjustedA, adjustedB, adjustedGap, currentA, currentB, currentGap, crossing } = model;
    if (previousWeights !== weights) {
      previousWeights = weights;
      for (const [i, g] of model.groups.entries()) {
        const { slider, display, share, contribution } = styles[i];
        slider.value = g.weight * 100;
        slider.style.setProperty("--percent", g.weight * 100 + "%");
        slider.setAttribute("aria-valuetext", compact(g.weight));
        display.textContent = share.textContent = compact(g.weight);
        contribution.textContent = signed(g.contribution);
      }
      for (const button of root.querySelectorAll("[data-preset]")) {
        const preset = data.weights[button.dataset.preset];
        button.setAttribute(
          "aria-pressed",
          String(model.target.every((w, i) => Math.abs(w - preset[i]) < 1e-12)),
        );
      }
      put(
        "common",
        tie(adjustedGap)
          ? "Tie"
          : winner(adjustedGap) + " +" + signed(Math.abs(adjustedGap)).slice(1),
      );
      put("target-count", "A " + pct(adjustedA) + "  ·  B " + pct(adjustedB));
      put("after", signed(adjustedGap));
      put(
        "impact",
        tie(adjustedGap)
          ? "Both variants have the same conversion rate at these weights."
          : "At this mix, " +
              winner(adjustedGap) +
              " would convert " +
              (Math.abs(adjustedGap) * 10000 < 0.5
                ? "less than one"
                : "about " + integer(Math.round(Math.abs(adjustedGap) * 10000))) +
              " more visitors per 10,000.",
      );
      put(
        "decomposition",
        "Observed gap " +
          signed(observedGap) +
          "  =  same-mix gap " +
          signed(adjustedGap) +
          "  +  audience mix effect " +
          signed(model.audienceEffect) +
          ".",
      );
      key("pin").hidden = crossing === null;
      key("cross").hidden = crossing === null;
      if (crossing !== null) {
        key("pin").style.left = pct(crossing, 5);
        put("cross", "Jump to tie · " + compact(crossing));
      }
      flow();
    } else markerX(progress);
    put("percent", compact(progress));
    key("balance").value = progress * 100;
    key("balance").style.setProperty("--percent", progress * 100 + "%");
    put("now-a", "A  " + pct(currentA));
    put("now-b", "B  " + pct(currentB));
    put("lead", tie(currentGap) ? "Rates are tied" : by(currentGap));
  }
  function stop() {
    cancelAnimationFrame(animation);
    playing = false;
    key("play").querySelector("span").textContent = "Replay";
    key("play").querySelector("path").setAttribute("d", "M3 2l11 6-11 6Z");
  }
  key("play").onclick = () => {
    if (playing) {
      stop();
      return;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      progress = progress >= 1 ? 0 : progress === 0 && model.crossing !== null ? model.crossing : 1;
      update();
      return;
    }
    playing = true;
    key("play").querySelector("span").textContent = "Pause";
    key("play").querySelector("path").setAttribute("d", "M3 2h4v12H3zM9 2h4v12H9z");
    const start = performance.now();
    const tick = (time) => {
      progress = Math.min(1, Math.max(0, (time - start) / 3900));
      update();
      if (progress < 1) animation = requestAnimationFrame(tick);
      else stop();
    };
    animation = requestAnimationFrame(tick);
  };
  key("balance").oninput = () => {
    stop();
    progress = key("balance").valueAsNumber / 100;
    update();
  };
  key("cross").onclick = () => {
    stop();
    progress = model.crossing;
    update();
  };
  for (const button of root.querySelectorAll("[data-preset]")) {
    button.onclick = () => {
      stop();
      weights = data.weights[button.dataset.preset];
      progress = 1;
      update();
    };
  }
  key("reset").onclick = () => {
    stop();
    weights = initial.weights || data.weights.pooled;
    progress = initial.progress ?? 1;
    update();
  };
  update();
  const resize = new ResizeObserver(() => {
    if (root.clientWidth) flow();
  });
  resize.observe(key("flow"));
  return {
    snapshot: () => ({ ...initial, weights: model.target, progress }),
    result: () => ({ name, synthetic, ...model }),
    stop,
    destroy: () => {
      stop();
      resize.disconnect();
    },
  };
}
