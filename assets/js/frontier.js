// Cost and reliability frontiers, from the result table behind the frontier figure of the paper.
(function () {
  "use strict";
  const F = window.NAKHODA_FRONTIER, svg = document.getElementById("fr-svg"); if (!F || !svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const APPS = [["tn", "Thumbnailing"], ["ic", "Image classification"], ["webapp", "Web application"], ["cmp", "Compression"], ["od", "Object detection"]];
  const ORDER = ["HPA", "Fast30HPA", "Autopilot", "PHPA-Linear", "KEDAReq", "KEDALatency", "NakhodaSlo"];
  const W = 760, H = 460, M = { l: 70, r: 26, t: 34, b: 58 };
  let traffic = "bursty", app = "tn", focus = null;
  const tip = document.getElementById("fr-tip");
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (parent || svg).appendChild(e); return e; };

  function shape(kind, x, y, s) {
    const p = { tri: [[0, -s], [s, s * .8], [-s, s * .8]], tridown: [[0, s], [s, -s * .8], [-s, -s * .8]], diamond: [[0, -s * 1.15], [s * 1.15, 0], [0, s * 1.15], [-s * 1.15, 0]], square: [[-s * .85, -s * .85], [s * .85, -s * .85], [s * .85, s * .85], [-s * .85, s * .85]] }[kind];
    if (kind === "circle") return { tag: "circle", a: { cx: x, cy: y, r: s } };
    if (kind === "plus" || kind === "cross") { const a = s * 1.1, b = s * .38, pts = [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]]; return { tag: "polygon", a: { points: pts.map((q) => (x + q[0]) + "," + (y + q[1])).join(" "), transform: kind === "cross" ? "rotate(45 " + x + " " + y + ")" : "" } }; }
    return { tag: "polygon", a: { points: p.map((q) => (x + q[0]) + "," + (y + q[1])).join(" ") } };
  }
  const nice = (span, n) => { const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag; };
  const setting = (p) => p.u != null ? "utilization target " + p.u + "%" : (p.m === "KEDAReq" ? p.k + " times the default rate per pod" : "latency target of " + p.k + " times the SLO");

  function draw() {
    svg.textContent = "";
    const pts = (F[traffic] || {})[app] || [];
    // The violation axis is logarithmic, so every baseline stays visible.
    const vs = pts.map((p) => Math.max(p.viol, 0.3)), TICKS = [0.5, 1, 2, 5, 10, 20, 50, 100];
    const yLo = Math.max(...TICKS.filter((v) => v <= Math.min(...vs)), 0.5), yHi = Math.min(...TICKS.filter((v) => v >= Math.max(...vs)), 100);
    const xMax = Math.max(...pts.map((p) => p.cost)) * 1.06, xMin = Math.min(...pts.map((p) => p.cost)) * 0.86;
    const pw = W - M.l - M.r, ph = H - M.t - M.b;
    const X = (c) => M.l + (1 - (c - xMin) / (xMax - xMin)) * pw;                                  // reversed: cheaper to the right
    const Y = (v) => M.t + (Math.log(Math.max(v, yLo) / yLo) / Math.log(yHi / yLo)) * ph;           // reversed: fewer violations at the top
    const xs1 = nice(xMax - xMin, 6);
    for (let c = Math.ceil(xMin / xs1) * xs1; c <= xMax; c += xs1) { mk("line", { class: "grid", x1: X(c), x2: X(c), y1: M.t, y2: M.t + ph }); mk("text", { x: X(c), y: M.t + ph + 20, "text-anchor": "middle" }).textContent = Math.round(c); }
    TICKS.filter((v) => v >= yLo && v <= yHi).forEach((v) => { mk("line", { class: "grid", x1: M.l, x2: M.l + pw, y1: Y(v), y2: Y(v) }); mk("text", { x: M.l - 10, y: Y(v) + 4, "text-anchor": "end" }).textContent = v + "%"; });
    mk("line", { class: "axisl", x1: M.l, x2: M.l, y1: M.t, y2: M.t + ph }); mk("line", { class: "axisl", x1: M.l, x2: M.l + pw, y1: M.t + ph, y2: M.t + ph });
    mk("text", { class: "ax-title", x: M.l, y: H - 8 }).textContent = "Cost (thousand pod-seconds)";
    mk("text", { class: "ax-title", x: 16, y: M.t + ph, transform: "rotate(-90 16 " + (M.t + ph) + ")" }).textContent = "SLO violations";
    // arrows toward the better direction on both axes
    const ax = M.l + pw, ay = H - 13;
    mk("text", { class: "better", x: ax - 96, y: ay + 5, "text-anchor": "end" }).textContent = "lower cost is better";
    mk("path", { class: "better-line", d: "M" + (ax - 88) + " " + ay + "H" + (ax - 8) }); mk("path", { class: "better-head", d: "M" + ax + " " + ay + "l-11 -6v12z" });
    const bx = 22, by = M.t;
    mk("text", { class: "better", x: bx + 14, y: by - 14 }).textContent = "fewer violations are better";
    mk("path", { class: "better-line", d: "M" + bx + " " + (by + 78) + "V" + (by - 12) }); mk("path", { class: "better-head", d: "M" + bx + " " + (by - 22) + "l-6 11h12z" });
    if (yLo < 5 && yHi > 5) { mk("line", { class: "limit", x1: M.l, x2: M.l + pw, y1: Y(5), y2: Y(5) }); mk("text", { class: "limit-t", x: M.l + 8, y: Y(5) + 16 }).textContent = "5% limit"; }

    ORDER.forEach((m) => {
      const rows = pts.filter((p) => p.m === m); if (!rows.length) return;
      const meta = NK.methods[m], grp = mk("g", { class: "series" + (m === "NakhodaSlo" ? " ours" : "") + (focus && focus !== m ? " dim" : ""), style: "--c:var(" + meta.v + ")" });
      mk("path", { class: "ln", d: rows.map((p, i) => (i ? "L" : "M") + X(p.cost).toFixed(1) + " " + Y(p.viol).toFixed(1)).join(""), "stroke-dasharray": m === "KEDAReq" ? "3 5" : "" }, grp);
      rows.forEach((p) => {
        const s = shape(meta.shape, X(p.cost), Y(p.viol), m === "NakhodaSlo" ? 7 : 5.6), node = mk(s.tag, Object.assign({ class: "pt", tabindex: 0 }, s.a), grp);
        const show = () => {
          const box = svg.getBoundingClientRect(), k = box.width / W;
          tip.innerHTML = "<b>" + meta.name + "</b><span>" + setting(p) + "<br>" + p.viol.toFixed(1) + "% violations, cost " + p.cost.toFixed(1) + "k pod-s</span>";
          tip.style.left = Math.max(120, Math.min(box.width - 120, X(p.cost) * k)) + "px"; tip.style.top = Y(p.viol) * k + "px"; tip.hidden = false; node.classList.add("hot");
        };
        const hide = () => { tip.hidden = true; node.classList.remove("hot"); };
        node.addEventListener("pointerenter", show); node.addEventListener("pointerleave", hide); node.addEventListener("focus", show); node.addEventListener("blur", hide);
      });
    });
  }

  function legend() {
    const ul = document.getElementById("fr-legend"); ul.textContent = "";
    ["NakhodaSlo", "HPA", "Fast30HPA", "Autopilot", "PHPA-Linear", "KEDAReq", "KEDALatency"].forEach((m) => {
      const meta = NK.methods[m], li = document.createElement("li"); li.style.setProperty("--c", "var(" + meta.v + ")"); li.tabIndex = 0;
      const s = shape(meta.shape, 8, 8, 5); const attrs = Object.entries(s.a).map(([k, v]) => k + '="' + v + '"').join(" ");
      li.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><' + s.tag + " " + attrs + "/></svg>" + meta.name;
      const on = () => { focus = m; draw(); }, off = () => { focus = null; draw(); };
      li.addEventListener("pointerenter", on); li.addEventListener("pointerleave", off); li.addEventListener("focus", on); li.addEventListener("blur", off);
      ul.appendChild(li);
    });
  }

  const appSeg = document.getElementById("fr-app");
  function sync() {
    document.querySelectorAll("#fr-traffic button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === traffic)));
    const have = APPS.filter(([id]) => (F[traffic] || {})[id]);
    if (!have.some(([id]) => id === app)) app = have[0][0];
    appSeg.textContent = "";
    have.forEach(([id, name]) => { const b = document.createElement("button"); b.type = "button"; b.dataset.v = id; b.textContent = name; b.setAttribute("aria-pressed", String(id === app)); appSeg.appendChild(b); });
    draw();
  }
  document.getElementById("fr-traffic").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { traffic = b.dataset.v; sync(); } });
  appSeg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { app = b.dataset.v; sync(); } });
  legend(); sync();
})();
