// The measured replay in the hero. It plays the three runs behind Fig. 1 of the paper:
// request rate, replicas and SLO violations per second, as recorded on our cluster.
(function () {
  "use strict";
  const R = window.NAKHODA_RUNS; if (!R) return;
  const ORDER = ["HPA", "Fast30HPA", "NakhodaSlo"];
  const T = 930, RPS_MAX = 1100, REP_MAX = 48;
  const lanesEl = document.getElementById("lb-lanes");
  const scrub = document.getElementById("lb-scrub"), playBtn = document.getElementById("lb-play");
  const speedBtn = document.getElementById("lb-speed"), clock = document.getElementById("lb-time");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const speeds = [30, 60, 10]; let speed = 30, t = reduce ? T : 0, playing = !reduce, last = 0, visible = true;

  // cumulative sums, so the side numbers are a lookup
  const lanes = ORDER.map((m) => {
    const run = R[m], pod = [0], vio = [0], req = [0];
    for (let i = 0; i < run.replicas.length; i++) {
      pod.push(pod[i] + run.replicas[i]); vio.push(vio[i] + run.viol[i]); req.push(req[i] + run.rps[i]);
    }
    const meta = NK.methods[m];
    const el = document.createElement("div"); el.className = "lb-lane"; el.style.setProperty("--c", "var(" + meta.v + ")");
    el.innerHTML = '<canvas aria-label="' + meta.name + ': request rate, replicas and violations over time" role="img"></canvas><span class="lb-name">' + meta.name + "</span>";
    lanesEl.appendChild(el);
    const cv = el.querySelector("canvas");
    return { m, run, pod, vio, req, meta, cv, g: cv.getContext("2d") };
  });
  const barsEl = document.getElementById("lb-bars"), costEl = document.createElement("div"), vioEl = document.createElement("div");
  barsEl.append(costEl, vioEl);
  const costMax = Math.max(...lanes.map((L) => L.pod[T])), vioMax = Math.max(...lanes.map((L) => (100 * L.vio[T]) / L.req[T])) * 1.6;

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    lanes.forEach((L) => { const r = L.cv.getBoundingClientRect(); L.w = r.width; L.h = r.height; L.cv.width = Math.round(r.width * dpr); L.cv.height = Math.round(r.height * dpr); L.g.setTransform(dpr, 0, 0, dpr, 0, 0); });
    draw();
  }

  function draw() {
    const sea = NK.css("--sea"), seaDeep = NK.css("--sea-deep"), line = NK.css("--line-soft"), faint = NK.css("--faint"), vio = NK.css("--violation"), text = NK.css("--text");
    const now = Math.floor(t);
    lanes.forEach((L, li) => {
      const g = L.g, w = L.w, h = L.h, padL = 26, padB = 20, pw = w - padL - 4, ph = h - padB - 6, top = 6;
      const x = (s) => padL + (s / T) * pw, yRep = (r) => top + ph - (r / REP_MAX) * ph, yRps = (q) => top + ph - (q / RPS_MAX) * ph;
      const col = NK.css(L.meta.v);
      g.clearRect(0, 0, w, h);
      // pulses of timed traffic
      g.fillStyle = "rgba(127,127,160,.10)";
      L.run.pulses.forEach((p) => g.fillRect(x(p), top, x(p + 50) - x(p), ph));
      // grid and replica axis
      g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = faint; g.font = "10px " + NK.css("--mono"); g.textAlign = "right"; g.textBaseline = "middle";
      [0, 20, 40].forEach((r) => { g.beginPath(); g.moveTo(padL, yRep(r) + .5); g.lineTo(w - 4, yRep(r) + .5); g.stroke(); g.fillText(r, padL - 6, yRep(r)); });
      // request rate, the sea: the part that has played is filled, the rest is an outline
      const sea_path = (to) => { g.beginPath(); g.moveTo(x(0), yRps(0)); for (let s = 0; s <= to; s += 2) g.lineTo(x(s), yRps(L.run.rps[s])); g.lineTo(x(to), yRps(0)); g.closePath(); };
      sea_path(T); g.fillStyle = sea; g.globalAlpha = .32; g.fill(); g.globalAlpha = 1;
      sea_path(now); g.fillStyle = sea; g.fill();
      g.beginPath(); for (let s = 0; s <= now; s += 2) g.lineTo(x(s), yRps(L.run.rps[s])); g.strokeStyle = seaDeep; g.lineWidth = 1; g.stroke();
      // replicas, a step line
      const steps = (to) => { g.beginPath(); g.moveTo(x(0), yRep(L.run.replicas[0])); for (let s = 1; s <= to; s++) { g.lineTo(x(s), yRep(L.run.replicas[s - 1])); g.lineTo(x(s), yRep(L.run.replicas[s])); } };
      steps(T); g.strokeStyle = col; g.globalAlpha = .25; g.lineWidth = 1.4; g.stroke(); g.globalAlpha = 1;
      steps(now); g.lineWidth = 2.2; g.lineJoin = "round"; g.stroke();
      // violations per second, as marks under the axis
      g.fillStyle = vio;
      for (let s = 0; s <= now; s += 3) {
        const v = Math.max(L.run.viol[s], L.run.viol[s + 1] || 0, L.run.viol[s + 2] || 0);
        if (v > 1) { const hh = Math.min(12, 2 + Math.sqrt(v) * .8); g.fillRect(x(s), h - padB + 3, Math.max(1.4, pw / 310), hh); }
      }
      // time axis on the last lane
      if (li === lanes.length - 1) { g.fillStyle = faint; g.textAlign = "center"; g.textBaseline = "alphabetic"; [0, 300, 600, 900].forEach((s) => g.fillText(s + " s", Math.min(x(s), w - 16), h - 1)); }
      // playhead
      g.strokeStyle = text; g.globalAlpha = .55; g.lineWidth = 1; g.beginPath(); g.moveTo(x(t) + .5, top); g.lineTo(x(t) + .5, h - padB + 14); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = col; g.beginPath(); g.arc(x(t), yRep(L.run.replicas[now]), 3.6, 0, 7); g.fill();
    });
    const item = (L, value, text) => ({ label: L.meta.name, color: "var(" + L.meta.v + ")", value, text });
    NK.vbars(costEl, { title: "Cost (thousand pod-s)", max: costMax, items: lanes.map((L) => item(L, L.pod[now], (L.pod[now] / 1000).toFixed(1))) });
    // Violations as a share of the requests of the run, so the bar grows to the final rate.
    NK.vbars(vioEl, { title: "SLO violations", hatched: true, max: vioMax, items: lanes.map((L) => { const all = L.req[L.req.length - 1], r = all > 0 ? (100 * L.vio[now]) / all : 0; return item(L, r, r.toFixed(1) + "%"); }) });
    clock.textContent = now; scrub.value = now;
  }

  function frame(ts) {
    if (playing && visible) {
      if (last) t += ((ts - last) / 1000) * speed;
      if (t >= T) { t = T; playing = false; playBtn.classList.add("paused"); setTimeout(() => { if (!playing && t >= T) { t = 0; setPlaying(true); } }, 5000); }
      draw();
    }
    last = ts; requestAnimationFrame(frame);
  }
  function setPlaying(p) { playing = p; last = 0; playBtn.classList.toggle("paused", !p); playBtn.setAttribute("aria-label", p ? "Pause the replay" : "Play the replay"); }
  playBtn.addEventListener("click", () => { if (t >= T) t = 0; setPlaying(!playing); });
  speedBtn.addEventListener("click", () => { speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length]; speedBtn.textContent = speed + "×"; });
  scrub.addEventListener("input", () => { t = +scrub.value; setPlaying(false); draw(); });
  lanes.forEach((L) => {
    const seek = (e) => { const r = L.cv.getBoundingClientRect(); t = Math.max(0, Math.min(T, ((e.clientX - r.left - 26) / (r.width - 30)) * T)); setPlaying(false); draw(); };
    L.cv.addEventListener("pointerdown", (e) => { L.cv.setPointerCapture(e.pointerId); seek(e); });
    L.cv.addEventListener("pointermove", (e) => { if (e.buttons) seek(e); });
  });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; }).observe(document.getElementById("logbook"));
  new ResizeObserver(size).observe(lanesEl); NK.onTheme.push(draw);
  setPlaying(playing); size(); requestAnimationFrame(frame);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
})();
