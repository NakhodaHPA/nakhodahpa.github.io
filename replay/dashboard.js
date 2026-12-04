// Dashboard of the Nakhoda demo. It draws one compact recording, either the bundled
// one (replay) or the one that the local server builds during a live run.
"use strict";

const $ = (selector) => document.querySelector(selector);
const LANES = {
  nakhoda: { color: "--m-nakhoda", marker: "circle", dash: [], hatch: "", note: "adds replicas when the request rate grows, removes them by utilization" },
  hpa: { color: "--m-hpa", marker: "square", dash: [7, 4], hatch: "/", note: "Kubernetes default, holds replicas for minutes" },
  fasthpa: { color: "--m-fasthpa", marker: "triangle", dash: [2, 3], hatch: "\\", note: "HPA that releases replicas an order of magnitude faster" },
  predictive: { color: "--m-phpa", marker: "down", dash: [9, 3, 2, 3], hatch: ".", note: "linear forecast on top of HPA" },
  "keda-rps": { color: "--m-keda-rps", marker: "plus", dash: [5, 2], hatch: "+", note: "request rate per pod" },
  "keda-lat": { color: "--m-keda-lat", marker: "cross", dash: [1, 2], hatch: "-", note: "tail latency" },
  autopilot: { color: "--m-autopilot", marker: "diamond", dash: [12, 4], hatch: "x", note: "horizontal recommender" },
};
const MARKERS = {
  circle: '<circle cx="8" cy="8" r="6"/>', square: '<rect x="2.5" y="2.5" width="11" height="11"/>',
  triangle: '<path d="M8 1.5l7 12.5H1z"/>', down: '<path d="M8 14.5L1 2h14z"/>',
  plus: '<path d="M6 1h4v5h5v4h-5v5H6v-5H1V6h5z"/>', cross: '<path d="M3 1l5 5 5-5 2 2-5 5 5 5-2 2-5-5-5 5-2-2 5-5-5-5z"/>',
  diamond: '<path d="M8 1l7 7-7 7-7-7z"/>',
};
const MECHANISMS = {
  lookout: "Lookout adds replicas, the request rate grows",
  spotter: "Lookout adds replicas, the Spotter saw an onset",
  anchor: "Anchor (heuristics) sets the target by utilization",
};

const state = { rec: null, t: 0, playing: false, speed: 30, live: false, config: null, running: false, runId: null, follow: false };
let lanes = [];
let frame = 0;
let lastTick = 0;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const clock = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const number = (value, digits = 0) => Number(value).toFixed(digits);

function prepare(rec) {
  state.rec = rec;
  lanes = Object.entries(rec.lanes).map(([key, lane]) => {
    const offered = [0], violations = [0];
    for (let i = 0; i < rec.seconds; i++) {
      offered.push(offered[i] + (lane.offered[i] || 0));
      violations.push(violations[i] + (lane.violations[i] || 0));
    }
    // Pod-seconds up to each replica sample, for a fast integral at any time.
    const area = [0];
    for (let i = 1; i < lane.replicas.length; i++) {
      area.push(area[i - 1] + (lane.replicas[i][0] - lane.replicas[i - 1][0]) * lane.replicas[i - 1][1]);
    }
    return { key, ...lane, cumOffered: offered, cumViolations: violations, area, style: LANES[key] || LANES.nakhoda };
  });
  $("#scrub").max = rec.seconds;
}

function replicaIndex(lane, t) {
  let low = 0, high = lane.replicas.length - 1, found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lane.replicas[mid][0] <= t) { found = mid; low = mid + 1; } else high = mid - 1;
  }
  return found;
}

function totalsAt(lane, t) {
  const second = Math.min(state.rec.seconds, Math.floor(t));
  const index = replicaIndex(lane, t);
  const sample = index < 0 ? null : lane.replicas[index];
  const podSeconds = index < 0 ? 0 : lane.area[index] + (t - sample[0]) * sample[1];
  let tick = null;
  for (const entry of lane.ticks) {
    if (entry.at_ms / 1000 > t) break;
    tick = entry;
  }
  if (tick && t - tick.at_ms / 1000 > 16) tick = null;
  return { offered: lane.cumOffered[second], violations: lane.cumViolations[second], podSeconds, sample, tick };
}

// ---------- layout of the page ----------

function swatch(lane) {
  return `<svg class="sw" viewBox="0 0 30 18" aria-hidden="true"><line x1="0" y1="9" x2="30" y2="9" stroke="var(${lane.style.color})" stroke-width="2.6" stroke-dasharray="${lane.style.dash.join(" ")}"/><g fill="var(${lane.style.color})" transform="translate(9 3) scale(.75)">${MARKERS[lane.style.marker]}</g></svg>`;
}

function relative(value, reference, less, more) {
  const change = Math.round(100 * (value / reference - 1));
  return change === 0 ? "as much as" : `${Math.abs(change)}% ${change < 0 ? less : more} than`;
}

function buildStatic() {
  const rec = state.rec, meta = rec.metadata, work = meta.workload;
  const wave = rec.pulses.filter((pulse) => pulse.kind !== "manual").length;
  const facts = [
    ["Request trace", work.label || "Synthetic"],
    ["Timed bursts", wave ? `${wave} bursts of 50 s` : "none"],
    ["Peak rate per method", `${work.peak_rps} requests/s`],
    ["Latency objective (SLO)", `${meta.slo_ms} ms`],
    ["Replicas per method", `${meta.min_replicas ?? meta.initial_replicas} to ${meta.max_replicas}`],
    ["Startup delay of a pod", meta.startup_delay_s == null ? "none" : `${meta.startup_delay_s} s, emulated`],
    ["CPU target", "50%"],
  ];
  $("#facts").innerHTML = facts.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join("");
  $("#lanes").innerHTML = lanes.map((lane) => `
    <li data-lane="${lane.key}">${swatch(lane)}
      <span><b>${lane.name}</b><span class="note">${lane.style.note}</span>
      <span class="now" data-f="pods"></span>
      ${lane.key === "nakhoda" && lane.ticks.length ? '<span class="chip" data-f="mech">waiting for the first control period</span>' : ""}</span>
    </li>`).join("");
  $("#latency-legend").innerHTML = lanes.map((lane) => `<li>${swatch(lane).replace('class="sw"', 'width="30" height="18"')}${lane.name}, 95th percentile over 5 s</li>`).join("")
    + '<li><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--violation)" stroke-width="1.6" stroke-dasharray="3 3"/></svg>SLO</li><li><span class="k pulse"></span>timed burst</li>';
  $("#legend-mech").hidden = !lanes.some((lane) => lane.key === "nakhoda" && lane.ticks.length);
  const by = Object.fromEntries(lanes.map((lane) => [lane.key, lane.totals]));
  let title = "Cost and violations up to the current time";
  if (rec.done && by.nakhoda && by.hpa && by.fasthpa && by.hpa.pod_seconds && by.fasthpa.violations) {
    title = `Over the whole run, Nakhoda costs ${relative(by.nakhoda.pod_seconds, by.hpa.pod_seconds, "less", "more")} HPA and misses the SLO ${relative(by.nakhoda.violations, by.fasthpa.violations, "less often", "more often")} FastHPA`;
  }
  $("#bars-title").textContent = title;
  buildSummary();
}

function buildSummary() {
  const rec = state.rec;
  const rows = lanes.map((lane) => {
    const total = lane.totals;
    return `<tr style="--c: var(${lane.style.color})"><td>${lane.name}</td><td>${number(total.offered)}</td><td>${number(total.violations)}</td><td>${total.violation_rate.toFixed(2)}%</td><td>${number(total.pod_seconds)}</td><td>${total.peak_allocated}</td></tr>`;
  }).join("");
  $("#summary").innerHTML = `<thead><tr><th>${rec.done ? "Whole run" : "So far"}</th><th>Requests offered</th><th>SLO violations</th><th>Violation rate</th><th>Cost (pod-seconds)</th><th>Most pods</th></tr></thead><tbody>${rows}</tbody>`;
  const meta = rec.metadata, hardware = meta.hardware || {};
  const docker = hardware.docker || {};
  const misses = lanes.reduce((sum, lane) => sum + lane.totals.deadline_misses, 0);
  const parts = [];
  if (rec.done) parts.push(`The load generator missed ${misses} of its send deadlines (tolerance ${meta.generator_deadline_tolerance_ms} ms).`);
  if (docker.cpu) parts.push(`We recorded this run on an ${hardware.node_architecture || docker.architecture} machine with ${docker.cpu} CPUs and ${number(docker.memory_mib)} MiB given to Docker.`);
  parts.push("The methods share the machine, so the numbers compare the methods within this run and are not a benchmark.");
  $("#provenance").textContent = parts.join(" ");
}

// ---------- drawing ----------

function setup(canvas, height) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = `${height}px`;
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  return [context, width];
}

function geometry(width) {
  const left = width < 560 ? 38 : 44, right = width < 560 ? 8 : 14;
  return { left, right, plot: width - left - right, x: (t) => left + (t / state.rec.seconds) * (width - left - right) };
}

function timeAxis(context, g, y, colors) {
  const seconds = state.rec.seconds;
  const step = g.plot < 420 ? 300 : seconds > 600 ? 120 : 60;
  context.font = `400 11px ${css("--mono")}`;
  context.fillStyle = colors.faint;
  context.textAlign = "center";
  context.textBaseline = "top";
  for (let t = 0; t <= seconds; t += step) {
    context.textAlign = t === 0 ? "left" : t + step > seconds && t === seconds ? "right" : "center";
    context.fillText(clock(t), g.x(t), y + 5);
  }
}

function palette() {
  return {
    text: css("--text"), muted: css("--muted"), faint: css("--faint"), line: css("--line"), soft: css("--line-soft"),
    sea: css("--sea"), seaDeep: css("--sea-deep"), violation: css("--violation"), surface: css("--surface"),
  };
}

function drawTimeline() {
  const rec = state.rec;
  const narrow = $("#timeline").clientWidth < 560;
  const seaH = narrow ? 54 : 66, rowH = narrow ? 84 : 98, gap = 16, axisH = 24, top = 4;
  const height = top + seaH + lanes.length * (rowH + gap) + axisH;
  const [context, width] = setup($("#timeline"), height);
  const g = geometry(width), colors = palette(), t = state.t;
  const bottom = height - axisH;

  // Timed bursts as bands over all rows.
  for (const pulse of rec.pulses) {
    const x0 = g.x(pulse.start_s), x1 = g.x(Math.min(rec.seconds, pulse.start_s + pulse.seconds));
    context.fillStyle = colors.violation;
    context.globalAlpha = 0.1;
    context.fillRect(x0, top, x1 - x0, bottom - top);
    context.globalAlpha = 0.4;
    context.fillRect(x0, top, 1, bottom - top);
    context.fillRect(x1 - 1, top, 1, bottom - top);
    context.globalAlpha = 1;
  }

  // The sea: offered requests per second, the same for every method.
  const offered = lanes[0].offered;
  const peak = Math.max(10, ...offered);
  const seaY = (value) => top + seaH - (value / peak) * (seaH - 20);
  const area = (until, alpha) => {
    context.beginPath();
    context.moveTo(g.x(0), top + seaH);
    const last = Math.min(rec.seconds, Math.ceil(until));
    for (let i = 0; i < last; i++) { context.lineTo(g.x(i), seaY(offered[i])); context.lineTo(g.x(Math.min(i + 1, until)), seaY(offered[i])); }
    context.lineTo(g.x(Math.min(last, until)), top + seaH);
    context.closePath();
    context.globalAlpha = alpha;
    context.fillStyle = colors.sea;
    context.fill();
    context.globalAlpha = 1;
  };
  area(rec.seconds, 0.45);
  area(t, 1);
  context.font = `500 11px ${css("--mono")}`;
  context.fillStyle = colors.muted;
  context.textAlign = "left";
  context.textBaseline = "top";
  context.fillText("offered requests/s per method", g.left + 6, top);
  context.textAlign = "right";
  context.textBaseline = "middle";
  context.fillStyle = colors.faint;
  context.fillText(String(peak), g.left - 6, seaY(peak));
  context.fillText("0", g.left - 6, top + seaH);

  // One row per method.
  const cap = rec.metadata.max_replicas;
  lanes.forEach((lane, row) => {
    const y0 = top + seaH + gap + row * (rowH + gap), y1 = y0 + rowH;
    const color = css(lane.style.color);
    const ry = (value) => y1 - (value / cap) * (rowH - 20);
    context.strokeStyle = colors.soft;
    context.lineWidth = 1;
    for (const value of [0, cap / 2, cap]) {
      context.beginPath(); context.moveTo(g.left, Math.round(ry(value)) + .5); context.lineTo(g.left + g.plot, Math.round(ry(value)) + .5); context.stroke();
      context.fillStyle = colors.faint; context.textAlign = "right"; context.textBaseline = "middle";
      context.font = `400 11px ${css("--mono")}`;
      context.fillText(String(value), g.left - 6, ry(value));
    }
    // Share of the requests of each second that miss the SLO, as bars.
    const until = Math.min(rec.seconds, Math.floor(t));
    const barW = Math.max(1, g.plot / rec.seconds);
    context.fillStyle = colors.violation;
    for (let i = 0; i < until; i++) {
      if (!lane.violations[i]) continue;
      const share = lane.violations[i] / Math.max(1, lane.offered[i]);
      const h = Math.max(2, share * (rowH - 20) * 0.5);
      context.globalAlpha = 0.7;
      context.fillRect(g.x(i), y1 - h, barW + .3, h);
    }
    context.globalAlpha = 1;
    // Replica step lines up to the playhead. Ready is dashed, allocated is solid.
    for (const [column, dash, widthPx, alpha] of [[2, [4, 3], 1.4, 0.9], [1, [], 2.4, 1]]) {
      context.beginPath();
      let started = false;
      let value = null;
      for (const sample of lane.replicas) {
        if (sample[0] > t) break;
        if (!started) { context.moveTo(g.x(sample[0]), ry(sample[column])); started = true; }
        else { context.lineTo(g.x(sample[0]), ry(value)); context.lineTo(g.x(sample[0]), ry(sample[column])); }
        value = sample[column];
      }
      if (started) context.lineTo(g.x(Math.min(t, rec.seconds)), ry(value));
      context.lineJoin = "round";
      if (column === 1) { context.lineWidth = widthPx + 3; context.strokeStyle = colors.surface; context.globalAlpha = 0.85; context.stroke(); }
      context.setLineDash(dash); context.lineWidth = widthPx; context.strokeStyle = color; context.globalAlpha = alpha;
      context.stroke();
      context.setLineDash([]); context.globalAlpha = 1;
    }
    // Control periods in which Nakhoda raised its target above the Anchor.
    if (lane.key === "nakhoda") {
      context.fillStyle = color;
      for (const tick of lane.ticks) {
        const at = tick.at_ms / 1000;
        if (at > t) break;
        if (tick.mechanism !== "lookout" && tick.mechanism !== "spotter") continue;
        const x = g.x(at);
        context.beginPath(); context.moveTo(x - 4.5, y0 + 17); context.lineTo(x + 4.5, y0 + 17); context.lineTo(x, y0 + 25); context.closePath(); context.fill();
      }
    }
    context.font = `700 14px ${css("--sans")}`;
    context.fillStyle = color; context.textAlign = "left"; context.textBaseline = "top";
    context.fillText(lane.name, g.left + 6, y0 - 2);
    if (row === 0) {
      context.font = `400 11px ${css("--mono")}`; context.fillStyle = colors.faint; context.textAlign = "right";
      context.fillText("replicas", g.left + g.plot - 4, y0);
    }
  });

  timeAxis(context, g, bottom, colors);
  // Playhead.
  context.fillStyle = colors.text;
  context.globalAlpha = 0.75;
  context.fillRect(Math.round(g.x(Math.min(t, rec.seconds))), top, 1, bottom - top);
  context.globalAlpha = 1;
}

function drawLatency() {
  const rec = state.rec;
  const plotH = 132, axisH = 24, top = 6;
  const [context, width] = setup($("#latency"), top + plotH + axisH);
  const g = geometry(width), colors = palette(), t = state.t;
  const low = Math.log10(10), high = Math.log10(6000);
  const y = (ms) => top + plotH - ((Math.log10(Math.max(10, Math.min(6000, ms))) - low) / (high - low)) * plotH;
  context.font = `400 11px ${css("--mono")}`;
  for (const ms of [10, 100, 1000]) {
    context.strokeStyle = colors.soft; context.lineWidth = 1;
    context.beginPath(); context.moveTo(g.left, Math.round(y(ms)) + .5); context.lineTo(g.left + g.plot, Math.round(y(ms)) + .5); context.stroke();
    context.fillStyle = colors.faint; context.textAlign = "right"; context.textBaseline = "middle";
    context.fillText(ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`, g.left - 4, y(ms));
  }
  for (const pulse of rec.pulses) {
    const x0 = g.x(pulse.start_s), x1 = g.x(Math.min(rec.seconds, pulse.start_s + pulse.seconds));
    context.fillStyle = colors.violation; context.globalAlpha = 0.1;
    context.fillRect(x0, top, x1 - x0, plotH); context.globalAlpha = 1;
  }
  context.strokeStyle = colors.violation; context.setLineDash([3, 3]); context.lineWidth = 1.4;
  context.beginPath(); context.moveTo(g.left, y(rec.metadata.slo_ms)); context.lineTo(g.left + g.plot, y(rec.metadata.slo_ms)); context.stroke();
  context.setLineDash([]);
  context.fillStyle = colors.violation; context.textAlign = "right"; context.textBaseline = "bottom";
  context.fillText(`SLO ${rec.metadata.slo_ms} ms`, g.left + g.plot - 4, y(rec.metadata.slo_ms) - 3);
  const window = rec.latency_window_s;
  for (const lane of [...lanes].reverse()) {
    context.beginPath();
    let pen = false;
    lane.p95_ms.forEach((value, index) => {
      const at = (index + 0.5) * window;
      if (value == null || at > t) { if (at > t) return; pen = false; return; }
      if (pen) context.lineTo(g.x(at), y(value)); else { context.moveTo(g.x(at), y(value)); pen = true; }
    });
    context.strokeStyle = css(lane.style.color); context.lineWidth = lane.key === "nakhoda" ? 2.4 : 1.8;
    context.setLineDash(lane.style.dash); context.lineJoin = "round"; context.stroke(); context.setLineDash([]);
  }
  timeAxis(context, g, top + plotH, colors);
  context.fillStyle = colors.text; context.globalAlpha = 0.75;
  context.fillRect(Math.round(g.x(Math.min(t, rec.seconds))), top, 1, plotH); context.globalAlpha = 1;
}

function hatchFill(context, kind, color, surface) {
  if (!kind) return color;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 8;
  const pen = tile.getContext("2d");
  pen.fillStyle = color; pen.fillRect(0, 0, 8, 8);
  pen.strokeStyle = surface; pen.lineWidth = 1.6; pen.globalAlpha = 0.75;
  pen.beginPath();
  if (kind === "/") { pen.moveTo(-2, 10); pen.lineTo(10, -2); pen.moveTo(-6, 6); pen.lineTo(6, -6); pen.moveTo(2, 14); pen.lineTo(14, 2); }
  else if (kind === "\\") { pen.moveTo(-2, -2); pen.lineTo(10, 10); pen.moveTo(-6, 2); pen.lineTo(6, 14); pen.moveTo(2, -6); pen.lineTo(14, 6); }
  else { pen.moveTo(0, 4); pen.lineTo(8, 4); if (kind !== "-") { pen.moveTo(4, 0); pen.lineTo(4, 8); } }
  pen.stroke();
  return context.createPattern(tile, "repeat");
}

function drawBars(canvas, values, full, format) {
  const height = 200;
  const [context, width] = setup(canvas, height);
  const colors = palette();
  const top = 20, bottom = height - 34, slot = width / lanes.length, barW = Math.min(34, slot * 0.5);
  const max = Math.max(1e-9, ...full, ...values) * 1.08;
  context.strokeStyle = colors.line; context.lineWidth = 1;
  context.beginPath(); context.moveTo(0, bottom + .5); context.lineTo(width, bottom + .5); context.stroke();
  lanes.forEach((lane, index) => {
    const color = css(lane.style.color);
    const x = slot * index + (slot - barW) / 2;
    const h = (values[index] / max) * (bottom - top);
    // Outline of the value at the end of the run, so the bar has a visible goal.
    context.strokeStyle = color; context.globalAlpha = 0.45; context.setLineDash([3, 3]);
    const goal = (full[index] / max) * (bottom - top);
    context.strokeRect(x + .5, bottom - goal + .5, barW - 1, goal);
    context.setLineDash([]); context.globalAlpha = 1;
    context.fillStyle = hatchFill(context, lane.style.hatch, color, colors.surface);
    context.fillRect(x, bottom - h, barW, h);
    context.fillStyle = colors.text; context.textAlign = "center"; context.textBaseline = "bottom";
    context.font = `500 12px ${css("--mono")}`;
    context.fillText(format(values[index]), x + barW / 2, bottom - Math.max(h, 0) - 4);
    context.font = `400 12.5px ${css("--sans")}`; context.textBaseline = "top"; context.fillStyle = colors.muted;
    const words = lane.name.split(" ");
    words.forEach((word, line) => context.fillText(word, x + barW / 2, bottom + 5 + line * 14));
  });
}

function updateSide() {
  const now = lanes.map((lane) => totalsAt(lane, state.t));
  drawBars($("#bar-cost"), now.map((entry) => entry.podSeconds), lanes.map((lane) => lane.totals.pod_seconds), (value) => String(Math.round(value)));
  drawBars($("#bar-viol"), now.map((entry) => (entry.offered ? (100 * entry.violations) / entry.offered : 0)),
    lanes.map((lane) => lane.totals.violation_rate), (value) => `${value.toFixed(1)}%`);
  lanes.forEach((lane, index) => {
    const item = document.querySelector(`#lanes li[data-lane="${lane.key}"]`);
    if (!item) return;
    const entry = now[index];
    const pods = item.querySelector('[data-f="pods"]');
    const text = entry.sample ? `${entry.sample[2]} Ready of ${entry.sample[1]} allocated` : "";
    if (pods.textContent !== text) pods.textContent = text;
    const chip = item.querySelector('[data-f="mech"]');
    if (chip) {
      const kind = entry.tick && entry.tick.mechanism;
      const label = kind ? MECHANISMS[kind] : "between control periods";
      if (chip.textContent !== label) chip.textContent = label;
      chip.classList.toggle("on", kind === "lookout" || kind === "spotter");
    }
  });
}

function render() {
  if (!state.rec) return;
  drawTimeline();
  drawLatency();
  updateSide();
  $("#scrub").value = state.t;
  $("#clock").textContent = `${clock(state.t)} / ${clock(state.rec.seconds)}`;
  $("#play").classList.toggle("playing", state.playing);
  $("#play").setAttribute("aria-label", state.playing ? "Pause" : "Play");
  $("#play-label").textContent = state.playing ? "Pause" : "Play";
}

// ---------- playback ----------

function limit() {
  return state.running ? state.rec.position_s : state.rec.seconds;
}

function step(now) {
  frame = 0;
  if (!state.playing) return;
  const elapsed = Math.min(0.25, (now - lastTick) / 1000);
  lastTick = now;
  state.t = Math.min(limit(), state.t + elapsed * state.speed);
  if (state.t >= state.rec.seconds) state.playing = false;
  render();
  if (state.playing) frame = requestAnimationFrame(step);
}

function play(on) {
  state.playing = on;
  state.follow = false;
  if (on && state.t >= state.rec.seconds) state.t = 0;
  lastTick = performance.now();
  if (on && !frame) frame = requestAnimationFrame(step);
  render();
}

function seek(t) {
  state.follow = false;
  state.t = Math.max(0, Math.min(limit(), t));
  render();
}

function bindControls() {
  $("#play").addEventListener("click", () => play(!state.playing));
  $("#speeds").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-speed]");
    if (!button) return;
    state.speed = Number(button.dataset.speed);
    for (const other of $("#speeds").children) other.setAttribute("aria-pressed", String(other === button));
  });
  $("#scrub").addEventListener("input", (event) => { state.playing = false; seek(Number(event.target.value)); });
  const canvas = $("#timeline");
  const fromPointer = (event) => {
    const box = canvas.getBoundingClientRect(), g = geometry(box.width);
    seek(((event.clientX - box.left - g.left) / g.plot) * state.rec.seconds);
  };
  canvas.addEventListener("pointerdown", (event) => { state.playing = false; canvas.setPointerCapture(event.pointerId); fromPointer(event); });
  canvas.addEventListener("pointermove", (event) => { if (event.buttons & 1) fromPointer(event); });
  document.addEventListener("keydown", (event) => {
    if (event.target.matches("input, select, button, textarea")) return;
    if (event.key === " ") { event.preventDefault(); play(!state.playing); }
    if (event.key === "ArrowRight") seek(state.t + 5);
    if (event.key === "ArrowLeft") seek(state.t - 5);
  });
  $("#theme").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("nakhoda-theme", next); } catch (e) { /* private window */ }
    render();
  });
  new ResizeObserver(() => render()).observe($(".charts"));
}

// ---------- live mode ----------

async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
  return data;
}

function status(text, error = false) {
  $("#status").textContent = text;
  $("#status").classList.toggle("error", error);
}

function setupLive(config) {
  state.live = true;
  state.config = config;
  $("#live").hidden = false;
  $("#mode").textContent = "live cluster on this machine";
  $("#lane-select").insertAdjacentHTML("beforeend", Object.entries(config.lanes).map(([key, name]) => `<label><input type="checkbox" value="${key}" checked> ${name}</label>`).join(""));
  status("The cluster is ready. The charts show the bundled recording until you start a run.");
  $("#start").addEventListener("click", async () => {
    const selected = [...document.querySelectorAll("#lane-select input:checked")].map((input) => input.value);
    try {
      const result = await api("api/run", { lanes: selected, seconds: Number($("#duration").value) });
      state.runId = result.run_id;
      status("Preparing the run.");
      poll();
    } catch (error) { status(error.message, true); }
  });
  $("#stop").addEventListener("click", async () => {
    try { await api("api/stop", { run_id: state.runId }); } catch (error) { status(error.message, true); }
  });
  $("#burst").addEventListener("click", async () => {
    const perLane = Math.max(4, Math.floor(config.max_total_rps / lanes.length) - 16);
    try { await api("api/burst", { rate: Math.min(perLane, 24), seconds: 20 }); } catch (error) { status(error.message, true); }
  });
  poll();
}

let pollTimer = 0;
async function poll() {
  clearTimeout(pollTimer);
  let live;
  try { live = await api("api/state"); } catch (error) { status("The local server does not answer. Is the demo still running?", true); return; }
  const active = live.active;
  $("#start").disabled = active;
  $("#stop").disabled = !active;
  $("#burst").disabled = !(active && live.phase === "measuring");
  for (const input of document.querySelectorAll("#lane-select input, #duration")) input.disabled = active;
  $("#mode").classList.toggle("on-air", active);
  if (live.run_id) state.runId = live.run_id;
  if (live.recording) {
    const first = !state.running && active;
    const wasAtEnd = state.follow || first || !state.rec || state.rec.metadata.run_id !== live.recording.metadata.run_id;
    prepare(live.recording);
    const done = live.recording.done;
    if (first || done !== state.shownDone || document.querySelectorAll("#lanes li").length !== lanes.length
        || lanes.some((lane) => !document.querySelector(`#lanes li[data-lane="${lane.key}"]`))) buildStatic();
    else buildSummary();
    state.shownDone = done;
    state.running = active;
    if (wasAtEnd) { state.follow = active; state.playing = false; state.t = live.recording.position_s; }
    if (state.follow) state.t = live.recording.position_s;
    render();
  } else {
    state.running = false;
  }
  if (live.error) status(live.error, true);
  else if (live.phase === "preparing" && active) status(`Bringing the methods to ${state.config.min_replicas} Ready replicas and clearing the metrics. This takes up to a minute.`);
  else if (live.phase === "warm-up") status(`Warm-up, ${clock(live.warmup_ms / 1000)} of ${clock(live.warmup_s)}.`);
  else if (live.phase === "measuring") status(live.stopping ? "Stopping." : "Measuring. The methods receive the same requests at the same times.");
  else if (live.phase === "done") status(`Run finished. The recording is in .demo/recordings/${live.run_id}/recording.json.`);
  else if (live.phase === "stopped") status("Run stopped.");
  if (active) pollTimer = setTimeout(poll, 1000);
}

// ---------- start ----------

async function start() {
  bindControls();
  let config = null;
  try {
    const response = await fetch("api/config");
    if (response.ok) config = await response.json();
  } catch (error) { /* static replay */ }
  const bundled = await fetch("recording.json").then((response) => (response.ok ? response.json() : null)).catch(() => null);
  if (bundled) { prepare(bundled); buildStatic(); }
  if (config) setupLive(config);
  if (!state.rec) { status("No recording is available yet. Start a run.", true); return; }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
  render();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wanted = new URLSearchParams(location.search).get("t");
  if (wanted !== null) seek(Number(wanted));
  else if (!state.running && !reduced) play(true);
  else if (!state.running) seek(state.rec.seconds);
}

start();
