// Storm Lab: a small model of three autoscalers under the same traffic.
// It follows the rules described in the paper (HPA's replica rule with its tolerance,
// stabilization window and scale-up limit, and Algorithm 1 for Nakhoda without the forecast).
// It is a teaching model. The numbers of the paper come from measurements on a cluster.
(function () {
  "use strict";
  const cv = document.getElementById("lab-canvas"); if (!cv) return;
  const g = cv.getContext("2d");
  const $ = (id) => document.getElementById(id);

  // ---- model constants ----
  const TS = 15;                 // control period (s)
  const MU = 40;                 // requests/s that one Ready pod serves at 100% CPU
  const TARGET = 0.5;            // target utilization
  const TOL = 0.1;               // HPA tolerance
  const R_MIN = 4, R_MAX = 60;
  // A burst rises over RAMP seconds, stays for HOLD and falls over FALL.
  const RAMP = 30, HOLD = 50, FALL = 20, BURST_LEN = RAMP + HOLD + FALL;
  // Timed bursts: the next one starts after HPA has released the replicas of the last one.
  const GAP_MIN = 450, GAP_SPAN = 60, VIEW = 900, SPEED = 30;
  const CHI2 = 5.41;             // one-sided threshold at level 0.01, as in the controller
  const DEFS = [
    { id: "HPA", name: "HPA", v: "--m-hpa", window: 300, lookout: false, note: "300 s window" },
    { id: "Fast30HPA", name: "FastHPA", v: "--m-fasthpa", window: 30, lookout: false, note: "30 s window" },
    { id: "NakhodaSlo", name: "Nakhoda", v: "--m-nakhoda", window: 30, lookout: true, note: "30 s window" },
  ];

  let S, startup = 45, height = 400, err = 1, auto = true, visible = false, last = 0, acc = 0;
  let seed = 20261204; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function reset() {
    seed = 20261204;
    S = { t: 0, abs: 0, rate: [], bursts: [], nextAuto: 60,
      c: DEFS.map((d) => ({ d, pods: Array.from({ length: 10 }, () => -1e9), spec: [], ready: [], viol: [], util: [], recs: [], podSec: 0, violSum: 0, reqSum: 0, wPrev: null, marks: [] })) };
    for (let i = 0; i < VIEW; i++) step();       // some history, so the chart is not empty
    S.c.forEach((c) => { c.podSec = 0; c.violSum = 0; c.reqSum = 0; });
  }

  function demand(t) {
    let q = 200 + 26 * Math.sin(t / 97) + 14 * Math.sin(t / 23 + 1) + (rnd() - 0.5) * 30;
    for (const b of S.bursts) { const dt = t - b.t; if (dt >= 0 && dt < BURST_LEN) q += b.h * Math.min(1, dt / RAMP, (BURST_LEN - dt) / FALL); }
    return Math.max(0, q);
  }
  const mean = (a, from, to) => { let s = 0, n = 0; for (let i = Math.max(0, from); i < to; i++) { s += a[i]; n++; } return n ? s / n : 0; };

  function decide(c, t) {
    const r = c.pods.length;
    // The metrics pipeline reports the pods as they were one control period ago:
    // their utilization and how many of them were Ready.
    const u = mean(c.util, t - 2 * TS, t - TS), ready = Math.round(mean(c.ready, t - 2 * TS, t - TS));
    let ratio = u / TARGET, raw = r;
    if (ratio > 1 + TOL) {
      // As in Kubernetes, pods that are still starting count as idle before a scale-up.
      if (ready < r) ratio = (ready * u) / (r * TARGET);
      if (ratio > 1 + TOL) raw = Math.ceil(r * ratio);
    } else if (ratio < 1 - TOL) raw = Math.ceil(ready * ratio);
    raw = Math.max(R_MIN, Math.min(R_MAX, raw));
    let want = raw, by = raw > r ? "util" : null;
    if (c.d.lookout) {
      const w = mean(S.rate, t - TS, t);
      // Spotter: two 10 s windows, likelihood-ratio test for a common Poisson rate.
      const x0 = mean(S.rate, t - 20, t - 10) * 10, x1 = mean(S.rate, t - 10, t) * 10;
      let wt = w, onset = false;
      if (x1 > x0 && x0 > 0) {
        const lr = 2 * (x1 * Math.log((2 * x1) / (x0 + x1)) + x0 * Math.log((2 * x0) / (x0 + x1)));
        if (lr > CHI2) { onset = true; wt = Math.max(w, x1 / 10); }
      }
      const cap = (q) => Math.max(R_MIN, Math.min(R_MAX, Math.ceil((q * err) / (MU * TARGET))));
      if (c.wPrev !== null) {
        const dObs = Math.max(0, cap(wt) - cap(c.wPrev));
        const req = Math.max(r, Math.min(r + dObs, cap(wt)));
        // Fuse: the Lookout may raise the target, and otherwise the Anchor decides.
        if (req > r && req > want) { want = req; by = onset ? "onset" : "growth"; }
      }
      c.wPrev = wt;
    }
    // Policy: stabilization window for scale-down, rate limit for scale-up, bounds.
    c.recs.push({ t, v: want }); c.recs = c.recs.filter((x) => x.t > t - c.d.window);
    let target = want >= r ? want : Math.min(r, Math.max(...c.recs.map((x) => x.v)));
    const limit = c.d.lookout ? Math.max(4 * r, r + 16) : Math.max(2 * r, r + 4);
    target = Math.max(R_MIN, Math.min(R_MAX, Math.min(target, limit)));
    if (target > r) { for (let i = r; i < target; i++) c.pods.push(t + startup * (0.3 + 0.7 * rnd())); c.marks.push({ t, by }); }
    else if (target < r) { c.pods.sort((a, b) => a - b); c.pods.length = target; }
  }

  function step() {
    const t = S.t;
    if (auto && t >= S.nextAuto) { S.bursts.push({ t, h: height }); S.nextAuto = t + GAP_MIN + Math.round(GAP_SPAN * rnd()); }
    const q = demand(t); S.rate.push(q);
    for (const c of S.c) {
      if (S.abs % TS === 0 && S.abs >= 3 * TS) decide(c, t);
      const ready = c.pods.filter((p) => p <= t).length, capNow = ready * MU;
      const v = Math.max(0, q - capNow * 0.96);
      c.spec.push(c.pods.length); c.ready.push(ready); c.viol.push(v); c.util.push(Math.min(1, q / Math.max(1, capNow)));
      c.podSec += c.pods.length; c.violSum += v; c.reqSum += q;
    }
    S.t++; S.abs++;
    if (S.rate.length > VIEW + 400) { const cut = S.rate.length - (VIEW + 400); S.off = (S.off || 0) + cut; S.rate.splice(0, cut); S.c.forEach((c) => ["spec", "ready", "viol", "util"].forEach((k) => c[k].splice(0, cut))); S.t -= cut; S.bursts.forEach((b) => (b.t -= cut)); S.nextAuto -= cut; S.c.forEach((c) => { c.pods = c.pods.map((p) => p - cut); c.recs.forEach((x) => (x.t -= cut)); c.marks.forEach((m) => (m.t -= cut)); c.marks = c.marks.filter((m) => m.t > -50); }); S.bursts = S.bursts.filter((b) => b.t > -100); }
  }

  // ---- drawing ----
  let W = 800, H = 450;
  function size() { const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); }
  function draw() {
    const css = NK.css, small = W < 560;
    const line = css("--line-soft"), faint = css("--faint"), muted = css("--muted"), text = css("--text"), sea = css("--sea"), seaDeep = css("--sea-deep"), vio = css("--violation");
    const mono = (px) => "500 " + px + "px " + css("--mono"), sans = (px, wgt) => (wgt || 500) + " " + px + "px " + css("--sans");
    const padL = small ? 30 : 44, padR = 10, padT = 8, padB = 8;
    const pw = W - padL - padR, seaH = (H - padT - padB) * 0.26, laneH = (H - padT - padB - seaH) / 3;
    const t1 = S.t, t0 = t1 - VIEW, x = (t) => padL + ((t - t0) / VIEW) * pw;
    g.clearRect(0, 0, W, H);
    // bursts
    g.fillStyle = "rgba(127,127,160,.11)";
    for (const b of S.bursts) { const a = Math.max(x(b.t), padL), e = Math.min(x(b.t + BURST_LEN), W - padR); if (e > a) g.fillRect(a, padT, e - a, H - padT - padB); }
    // request rate
    const rMax = 1100, yq = (q) => padT + seaH - (Math.min(q, rMax) / rMax) * (seaH - 4);
    g.beginPath(); g.moveTo(x(Math.max(t0, 0)), padT + seaH);
    for (let t = Math.max(t0, 0); t < t1; t++) g.lineTo(x(t), yq(S.rate[t]));
    g.lineTo(x(t1 - 1), padT + seaH); g.closePath(); g.fillStyle = sea; g.fill();
    g.beginPath(); for (let t = Math.max(t0, 0); t < t1; t++) g.lineTo(x(t), yq(S.rate[t])); g.strokeStyle = seaDeep; g.lineWidth = 1.2; g.stroke();
    
    g.font = mono(10); g.fillStyle = faint; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText("1k", padL - 6, yq(1000)); g.fillText("0", padL - 6, yq(0));
    // lanes
    S.c.forEach((c, i) => {
      const top = padT + seaH + i * laneH, base = top + laneH - 16, col = css(c.d.v), yr = (r) => base - (r / 44) * (laneH - 26);
      g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(padL, top + .5); g.lineTo(W - padR, top + .5); g.stroke();
      g.font = mono(10); g.fillStyle = faint; g.textAlign = "right"; g.textBaseline = "middle";
      [0, 20, 40].forEach((r) => { g.fillText(r, padL - 6, yr(r)); if (r) { g.strokeStyle = line; g.beginPath(); g.moveTo(padL, yr(r) + .5); g.lineTo(W - padR, yr(r) + .5); g.stroke(); } });
      // Ready pods (thin, dashed) and requested replicas (solid)
      const path = (arr) => { g.beginPath(); let started = false; for (let t = Math.max(t0, 0); t < t1; t++) { const X = x(t), Y = yr(arr[t]); if (!started) { g.moveTo(X, Y); started = true; } else { g.lineTo(X, yr(arr[t - 1])); g.lineTo(X, Y); } } };
      path(c.ready); g.setLineDash([3, 3]); g.strokeStyle = col; g.globalAlpha = .6; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      path(c.spec); g.lineWidth = 2.2; g.lineJoin = "round"; g.stroke();
      g.lineTo(x(t1 - 1), base); g.lineTo(x(Math.max(t0, 0)), base); g.closePath(); g.fillStyle = col; g.globalAlpha = .09; g.fill(); g.globalAlpha = 1;
      // which signal asked for a scale-up
      for (const m of c.marks) { if (m.t < t0) continue; const X = x(m.t), Y = yr(c.spec[Math.min(m.t, t1 - 1)]) - 7; g.fillStyle = col; if (m.by === "util") { g.fillRect(X - 3, Y - 3, 6, 6); } else { g.beginPath(); g.moveTo(X, Y - 5); g.lineTo(X + 4.5, Y + 3); g.lineTo(X - 4.5, Y + 3); g.closePath(); g.fill(); } }
      // violations
      g.fillStyle = vio;
      for (let t = Math.max(t0, 0); t < t1; t += 2) { const v = Math.max(c.viol[t], c.viol[t + 1] || 0); if (v > 0.5) g.fillRect(x(t), base + 3, Math.max(1.5, (pw / VIEW) * 2), Math.min(11, 2 + Math.sqrt(v) * .55)); }
      g.font = sans(small ? 12 : 14, 600); g.textAlign = "left"; g.textBaseline = "top"; g.lineWidth = 4; g.strokeStyle = css("--surface"); g.strokeText(c.d.name, padL + 6, top + 5); g.fillStyle = col; g.fillText(c.d.name, padL + 6, top + 5);
    });
  }

  const barsEl = document.getElementById("lab-bars"), vioEl = document.createElement("div"), costEl = document.createElement("div");
  barsEl.append(vioEl, costEl);
  function score() {
    const item = (c, value, text) => ({ label: c.d.name, color: "var(" + c.d.v + ")", value, text });
    NK.vbars(vioEl, { title: "Violations", hatched: true, items: S.c.map((c) => { const r = c.reqSum ? (100 * c.violSum) / c.reqSum : 0; return item(c, r, r.toFixed(1) + "%"); }) });
    NK.vbars(costEl, { title: "Cost (thousand pod-s)", items: S.c.map((c) => item(c, c.podSec, (c.podSec / 1000).toFixed(1))) });
  }
  function frame(ts) {
    if (visible) {
      if (last) acc += ((ts - last) / 1000) * SPEED;
      let n = Math.min(40, Math.floor(acc)); acc -= n;
      if (n) { while (n--) step(); draw(); score(); }
    }
    last = ts; requestAnimationFrame(frame);
  }

  // ---- controls ----
  const out = () => { $("lab-do").textContent = startup + " s"; $("lab-ho").textContent = "+" + height + " req/s"; $("lab-eo").textContent = err === 1 ? "none" : "asks for " + err + "× the replicas"; };
  $("lab-d").addEventListener("input", (e) => { startup = +e.target.value; out(); });
  $("lab-h").addEventListener("input", (e) => { height = +e.target.value; out(); });
  $("lab-e").addEventListener("input", (e) => { err = +e.target.value / 100; out(); });
  $("lab-burst").addEventListener("click", () => S.bursts.push({ t: S.t, h: height }));
  const autoBtn = $("lab-auto");
  const setAuto = (a) => { if (a && !auto && S) S.nextAuto = S.t + 15; auto = a; autoBtn.setAttribute("aria-pressed", String(a)); };
  autoBtn.addEventListener("click", () => setAuto(!auto));
  $("lab-reset").addEventListener("click", () => { reset(); draw(); score(); });

  // For checks from the console: run the model for a number of seconds and return the totals.
  NK.labSim = (o) => { startup = o.startup; height = o.height; err = o.err; auto = true; reset(); for (let i = 0; i < o.seconds; i++) step(); return S.c.map((c) => [c.d.id, +(100 * c.violSum / c.reqSum).toFixed(2), Math.round(c.podSec)]); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) auto = false;
  reset(); setAuto(auto); out(); size(); score();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; }, { threshold: 0.15 }).observe(cv);
  new ResizeObserver(size).observe(cv); NK.onTheme.push(draw);
  requestAnimationFrame(frame);
})();
