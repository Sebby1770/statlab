export function acousticChart(engine, seed, analysis) {
  const { width, height, receivers } = engine;
  const sea = seabed(engine, seed);
  const colors = ["#ffffff", "#50f3df", "#ffb45f", "#cdacff"];
  const curves = analysis.observed.map((v, i) => isochron(engine, i + 1, v));
  const tau = 2 * Math.PI;
  const surface = document.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const g = surface.getContext("2d");
  g.putImageData(new ImageData(sea.raster(width, height), width, height), 0, 0);
  const shade = g.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "#031527c2");
  shade.addColorStop(0.28, "#03152712");
  shade.addColorStop(0.68, "#03152714");
  shade.addColorStop(1, "#031527d9");
  g.fillStyle = shade;
  g.fillRect(0, 0, width, height);
  function line(c, x1, y1, x2, y2) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  function circle(c, x, y, r, color, weight = 1) {
    c.beginPath(); c.arc(x, y, r, 0, tau);
    c.strokeStyle = color; c.lineWidth = weight; c.stroke();
  }
  function disk(c, x, y, r, color) {
    c.beginPath(); c.arc(x, y, r, 0, tau); c.fillStyle = color; c.fill();
  }
  function halo(c, x, y, r, color) {
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color + "a6");
    glow.addColorStop(0.32, color + "45");
    glow.addColorStop(1, color + "00");
    c.fillStyle = glow; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  g.lineWidth = 1;
  for (let x = 0; x <= width; x += 25) {
    g.strokeStyle = "#e1ffff91";
    line(g, x + 0.5, 0, x + 0.5, x % 150 === 0 ? 16 : 7);
    line(g, x + 0.5, height, x + 0.5, height - (x % 150 === 0 ? 16 : 7));
    if (x % 150 === 0) {
      g.strokeStyle = "#d2ffff2a"; line(g, x + 0.5, 0, x + 0.5, height);
    }
  }
  for (let y = 0; y <= height; y += 25) {
    g.strokeStyle = "#e1ffff91";
    line(g, 0, y + 0.5, y % 150 === 0 ? 16 : 7, y + 0.5);
    line(g, width, y + 0.5, width - (y % 150 === 0 ? 16 : 7), y + 0.5);
    if (y % 150 === 0) {
      g.strokeStyle = "#d2ffff2a"; line(g, 0, y + 0.5, width, y + 0.5);
      g.strokeStyle = "#ccffff6a";
      for (let x = 150; x < width; x += 150) {
        line(g, x - 5, y, x + 5, y); line(g, x, y - 5, x, y + 5);
      }
    }
  }

  function guides(c, enabled, small) {
    for (const [i, segments] of curves.entries()) {
      if (!enabled[i]) continue;
      c.save();
      c.beginPath();
      for (const [[x, y], [x2, y2]] of segments) {
        c.moveTo(x * width, y * height);
        c.lineTo(x2 * width, y2 * height);
      }
      c.lineCap = "round";
      c.lineWidth = small ? 9 : 6; c.strokeStyle = "#001723ac"; c.stroke();
      c.lineWidth = small ? 5 : 2.7; c.strokeStyle = colors[i + 1]; c.stroke();
      c.restore();
    }
  }
  function scale(c, small) {
    c.save();
    c.translate(60, height - 57);
    c.fillStyle = "#e2fffa";
    c.font = "500 " + (small ? 29 : 18) + "px monospace";
    c.fillText("150 m", 0, -15);
    c.lineWidth = 2; c.strokeStyle = c.fillStyle;
    line(c, 0, 0, 150, 0);
    for (let i = 0; i <= 3; i++) {
      if (i % 2 === 0) c.fillRect(i * 50, -5, 50, 5);
      line(c, i * 50, -7, i * 50, 1);
    }
    c.translate(small ? 806 : 856, 0);
    const ramp = c.createLinearGradient(0, 0, 220, 0);
    sea.palette.forEach((p, i) => ramp.addColorStop(i / (sea.palette.length - 1), "rgb(" + p.join(",") + ")"));
    c.fillStyle = ramp; c.fillRect(0, -9, 220, 10);
    c.strokeStyle = "#c3ffee77"; c.lineWidth = 1; c.strokeRect(0, -9, 220, 10);
    c.fillStyle = "#dbf4f5";
    c.fillText("150", 0, -23);
    c.textAlign = "right"; c.fillText("1800 m", 220, -23);
    c.restore();
  }
  function compass(c, small) {
    c.save();
    c.translate(1114, 99);
    c.fillStyle = "#e6ffff"; c.font = "bold 22px monospace"; c.textAlign = "center";
    c.fillText("N", 0, -53);
    circle(c, 0, 0, 38, "#deffff9c");
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = "#e6ffffae"; c.lineWidth = 1.5;
      line(c, 0, 38, 0, i % 6 === 0 ? 48 : 41);
      c.rotate(tau / 24);
    }
    c.beginPath(); c.moveTo(0, -36); c.lineTo(9, 13); c.lineTo(0, 5); c.lineTo(-9, 13); c.closePath();
    c.fill(); c.restore();
  }
  function stations(c, small) {
    c.save();
    c.lineCap = "round";
    for (const [i, p] of receivers.entries()) {
      const x = width * p.x, y = height * p.y, color = colors[i];
      c.save();
      c.translate(x, y);
      if (small) c.scale(1.38, 1.38);
      circle(c, 0, 0, 45, color + "45", 1.5);
      circle(c, 0, 0, 68, color + "2b", 1.3);
      halo(c, 0, 0, 37, color);
      disk(c, 0, 0, 17, "#071d2b");
      circle(c, 0, 0, 18, color, 2);
      disk(c, 0, 0, 7.5, color);
      const dx = x < width / 2 ? -56 : 56;
      const dy = y < height / 2 && !small ? -32 : 36;
      c.strokeStyle = color; c.lineWidth = 1.8;
      line(c, dx, dy, dx * 0.32, dy * 0.32);
      disk(c, dx, dy, 22, "#061729");
      circle(c, dx, dy, 22, color + "ac");
      c.fillStyle = color;
      c.font = "600 25px monospace"; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(p.id, dx, dy + 1);
      c.restore();
    }
    c.restore();
  }
  // Top-down identification symbol. Its five paired lights follow measured
  // note onsets when the listener plays the focused recording.
  function ray(c, point, time, note, small) {
    const beat = Math.sin(4.2 * time);
    c.save();
    c.translate(point.x * width, point.y * height);
    c.rotate(-0.47 + Math.sin(2 * time) * 0.055);
    const scale = small ? 1.08 : 1;
    c.scale(scale, scale);
    halo(c, 0, 0, 148, "#1bc7f2");
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(-14, 0);
      const dy = 8 * Math.cos(4 * time + i / 4);
      c.bezierCurveTo(-67, dy - 16 + i * 9, -81, -dy, -123 + 4 * i, dy - 13 + 8 * i);
      c.lineCap = "round"; c.strokeStyle = "#73f8ffcc"; c.lineWidth = 2.7 - 0.5 * i; c.stroke();
    }
    c.shadowColor = "#092244"; c.shadowBlur = 5;
    for (const sign of [-1, 1]) {
      c.save();
      c.scale(1, sign * (1 + beat * 0.075));
      const paint = c.createLinearGradient(0, 0, 0, 102);
      paint.addColorStop(0, "#042048"); paint.addColorStop(0.68, "#056295");
      paint.addColorStop(1, "#2ae4e0");
      c.beginPath(); c.moveTo(58, -1);
      c.bezierCurveTo(22, 43, -30, 68, -79, 105);
      c.bezierCurveTo(-49, 55, -68, 41, -34, 0);
      c.closePath(); c.fillStyle = paint; c.fill();
      c.lineWidth = 1.6; c.strokeStyle = "#8efbff"; c.stroke();
      c.clip();
      for (let i = 0; i < 16; i++) {
        const u = i / 16;
        c.beginPath(); c.moveTo(56 - 86 * u, 2);
        c.quadraticCurveTo(-24 - 28 * u, 35, -92 + 23 * u, 109);
        c.lineWidth = 0.9; c.strokeStyle = "#92ffff54"; c.stroke();
      }
      for (let j = 0; j < 5; j++) {
        const x = 31 - j * 20, y = 16 + 15 * j;
        halo(c, x, y, j === note ? 25 : 11, "#ffd075");
        disk(c, x, y, j === note ? 5 : 2.6, "#fff2b5");
        for (let k = 0; k < 7; k++)
          disk(c, x - k * 3, y - 8 + 2.1 * k, 1.25, "#b2fff3");
      }
      c.restore();
    }
    const body = c.createLinearGradient(0, -28, 0, 28);
    body.addColorStop(0, "#17c2c0"); body.addColorStop(0.5, "#063868");
    body.addColorStop(1, "#17c2c0");
    c.beginPath(); c.moveTo(-60, 0);
    c.bezierCurveTo(-4, -6, -6, -42, 52, -19);
    c.quadraticCurveTo(69, -9, 83, -18);
    c.quadraticCurveTo(80, -7, 61, 0);
    c.quadraticCurveTo(80, 7, 83, 18);
    c.quadraticCurveTo(69, 9, 52, 19);
    c.bezierCurveTo(-6, 42, -4, 6, -60, 0);
    c.fillStyle = body; c.fill(); c.strokeStyle = "#8ffaf9"; c.lineWidth = 1.5; c.stroke();
    for (const y of [-12, 12]) disk(c, 42, y, 3, "#ffffff");
    for (let j = 0; j < 8; j++) disk(c, 27 - 8 * j, 0, 1.3, "#aefff4");
    c.restore();
  }
  function mark(c, state, small) {
    const { point, locked } = state;
    const x = point.x * width, y = point.y * height;
    const color = locked ? "#fff5a3" : "#fff";
    c.save();
    c.translate(x, y);
    if (small) c.scale(1.28, 1.28);
    c.shadowColor = "#032133"; c.shadowBlur = 7;
    if (locked) {
      circle(c, 0, 0, 104, "#affff977", 1.7);
      circle(c, 0, 0, 140, "#affff94f", 1.3);
      c.setLineDash([3, 10]);
      circle(c, 0, 0, 127, "#bbffefcf", 2.5);
      c.restore();
      return;
    }
    c.setLineDash([3, 6]);
    circle(c, 0, 0, 53, color, 1.5);
    c.setLineDash([]);
    disk(c, 0, 0, 30, "#041324d2");
    circle(c, 0, 0, 30, color, 2.8);
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4);
      line(c, 0, 20, 0, 45);
    }
    disk(c, 0, 0, 6, color);
    c.restore();
  }
  function base(canvas, state, small = false) {
    const c = canvas.getContext("2d");
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.drawImage(surface, 0, 0);
    c.globalAlpha = state.locked ? 0.43 : 1;
    guides(c, state.guides, small);
    c.globalAlpha = 1;
    scale(c, small);
    compass(c, small);
    stations(c, small);
    if (state.blind) {
      c.save();
      c.textAlign = "center"; c.textBaseline = "middle";
      c.font = "bold " + (small ? 29 : 20) + "px monospace";
      for (const [index, pin] of state.pins.entries()) {
        const x = pin.x * width, y = pin.y * height;
        const r = small ? 22 : 15;
        disk(c, x, y, r, "#071827ef");
        circle(c, x, y, r, "#ffc87fbd", 2);
        c.fillStyle = "#ffc87f";
        c.fillText(String(index + Math.max(0,state.attempts - 5) + 1), x, y + 1);
      }
      c.restore();
    }
    if (state.point) mark(c, state, small);
  }
  function waves(canvas, state, clock, playing = false) {
    const c = canvas.getContext("2d");
    c.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    c.clearRect(0, 0, width, height);
    const travel = state.mode === "focus" ? engine.times(state.point) : [0, 0, 0, 0];
    const first = Math.min(...travel);
    const active = receivers.findIndex((r) => r.id === state.mode);
    let note = -1;
    if (playing) for (const [i, event] of analysis.events.entries()) {
      for (const [j, t] of event.arrivals.entries()) {
        if (active >= 0 && active !== j) continue;
        const dt = clock - (t - (travel[j] - first));
        if (dt < 0 || dt > 0.62) continue;
        if (dt < 0.46) note = i;
        const r = receivers[j], x = width * r.x, y = height * r.y;
        c.globalAlpha = 1 - dt / 0.62;
        circle(c, x, y, 25 + dt * 210, colors[j], 4);
        halo(c, x, y, 69, colors[j]);
        c.globalAlpha = 1;
      }
    }
    if (state.locked) ray(c, state.point, playing ? clock : 0, note, canvas.clientWidth < 560);
  }
  function plate(moon, fit) {
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    base(canvas, { guides: [true, true, true], point: fit, locked: true });
    const c = canvas.getContext("2d");
    ray(c, fit, 0, -1, false);
    c.fillStyle = "#062235ed";
    c.fillRect(0, 0, width, 123);
    c.font = "bold 22px monospace"; c.fillStyle = "#61f5da";
    c.fillText("01   /   ACOUSTIC FIX      +      SIMULATED", 44, 45);
    c.fillStyle = "#f5ffff"; c.font = "600 42px sans-serif";
    c.fillText(moon + "  ·  " + Math.round(sea.depth(fit.x, fit.y)) + " m", 42, 99, 610);
    c.textAlign = "right"; c.font = "25px monospace";
    c.fillText(Math.round(fit.x * width) + " m E  /  " + Math.round(fit.y * height) + " m S", width - 42, 53);
    c.fillStyle = "#ffdc9a"; c.font = "bold 24px monospace";
    c.fillText(analysis.notes.map((n) => engine.hz[n]).join(" · ") + " Hz", width - 42, 96);
    // Stay inside the host's budget even with unusually detailed terrain.
    for (const quality of [0.89, 0.78, 0.63, 0.48]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length < 500000) return data;
    }
    throw new Error("The survey image could not be encoded.");
  }
  return { base, waves, plate, depth: sea.depth };
}
