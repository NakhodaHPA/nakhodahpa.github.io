// Cost and reliability frontiers (Fig. 5 and Table 2 of the paper), from the same result table.
(function () {
  "use strict";
  const F = window.NAKHODA_FRONTIER, svg = document.getElementById("fr-svg"); if (!F || !svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const APPS = [["webapp", "Web application"], ["ic", "Image classification"], ["od", "Object detection"], ["tn", "Thumbnailing"], ["cmp", "Compression"]];
  const ORDER = ["HPA", "Fast30HPA", "Autopilot", "PHPA-Linear", "KEDAReq", "KEDALatency", "NakhodaSlo"];
  const W = 760, H = 440, M = { l: 58, r: 18, t: 22, b: 46 };
  let traffic = "bursty", app = "webapp", focus = null;
  const tip = document.getElementById("fr-tip");
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (parent || svg).appendChild(e); return e; };

  function shape(kind, x, y, s) {
    const p = { tri: [[0, -s], [s, s * .8], [-s, s * .8]], tridown: [[0, s], [s, -s * .8], [-s, -s * .8]], diamond: [[0, -s * 1.15], [s * 1.15, 0], [0, s * 1.15], [-s * 1.15, 0]], square: [[-s * .85, -s * .85], [s * .85, -s * .85], [s * .85, s * .85], [-s * .85, s * .85]] }[kind];
    if (kind === "circle") return { tag: "circle", a: { cx: x, cy: y, r: s } };
    if (kind === "plus" || kind === "cross") { const a = s * 1.1, b = s * .38, pts = [[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]]; return { tag: "polygon", a: { points: pts.map((q) => (x + q[0]) + "," + (y + q[1])).join(" "), transform: kind === "cross" ? "rotate(45 " + x + " " + y + ")" : "" } }; }
    return { tag: "polygon", a: { points: p.map((q) => (x + q[0]) + "," + (y + q[1])).join(" ") } };
  }
  const nice = (max, n) => { const raw = max / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag; };
  const setting = (p) => p.u != null ? "target " + p.u + "%" : (p.m === "KEDAReq" ? p.k + "× the default rate" : p.k + "× the SLO as latency target");

  function draw() {
    svg.textContent = "";
    const pts = (F[traffic] || {})[app] || [];
    const yCap = 16;   // points with more violations are drawn on the edge
    const xs = pts.map((p) => p.ch), xMax = Math.max(...xs) * 1.04, xMin = Math.min(...pts.map((p) => p.cl)) * 0.9;
    const pw = W - M.l - M.r, ph = H - M.t - M.b;
    const X = (c) => M.l + (1 - (c - xMin) / (xMax - xMin)) * pw;         // reversed: cheaper to the right
    const Y = (v) => M.t + (Math.min(v, yCap) / yCap) * ph;                // reversed: fewer violations at the top
    const xs1 = nice(xMax - xMin, 6), ys1 = nice(yCap, 6);
    for (let c = Math.ceil(xMin / xs1) * xs1; c <= xMax; c += xs1) { mk("line", { class: "grid", x1: X(c), x2: X(c), y1: M.t, y2: M.t + ph }); mk("text", { x: X(c), y: M.t + ph + 18, "text-anchor": "middle" }).textContent = Math.round(c); }
    for (let v = 0; v <= yCap + 1e-9; v += ys1) { mk("line", { class: "grid", x1: M.l, x2: M.l + pw, y1: Y(v), y2: Y(v) }); mk("text", { x: M.l - 10, y: Y(v) + 4, "text-anchor": "end" }).textContent = v + "%"; }
    mk("line", { class: "axisl", x1: M.l, x2: M.l, y1: M.t - 6, y2: M.t + ph }); mk("line", { class: "axisl", x1: M.l, x2: M.l + pw + 6, y1: M.t + ph, y2: M.t + ph });
    mk("text", { class: "ax-title", x: M.l + pw / 2, y: H - 6, "text-anchor": "middle" }).textContent = "cost (thousand pod-seconds), lower to the right";
    mk("text", { class: "ax-title", x: 14, y: M.t + ph / 2, "text-anchor": "middle", transform: "rotate(-90 14 " + (M.t + ph / 2) + ")" }).textContent = "SLO violations, fewer at the top";
    mk("line", { class: "limit", x1: M.l, x2: M.l + pw, y1: Y(5), y2: Y(5) }); mk("text", { class: "limit-t", x: M.l + 8, y: Y(5) + 15 }).textContent = "5% limit";
    mk("text", { class: "better", x: M.l + pw - 6, y: M.t + 14, "text-anchor": "end" }).textContent = "cheap and reliable";

    ORDER.forEach((m) => {
      const rows = pts.filter((p) => p.m === m); if (!rows.length) return;
      const meta = NK.methods[m], grp = mk("g", { class: "series" + (m === "NakhodaSlo" ? " ours" : "") + (focus && focus !== m ? " dim" : ""), style: "--c:var(" + meta.v + ")" });
      mk("path", { class: "ln", d: rows.map((p, i) => (i ? "L" : "M") + X(p.cost).toFixed(1) + " " + Y(p.viol).toFixed(1)).join(""), "stroke-dasharray": m === "KEDAReq" ? "2 4" : "" }, grp);
      rows.forEach((p) => {
        if (p.n > 1) { mk("line", { class: "err", x1: X(p.cl), x2: X(p.ch), y1: Y(p.viol), y2: Y(p.viol) }, grp); mk("line", { class: "err", x1: X(p.cost), x2: X(p.cost), y1: Y(p.vl), y2: Y(p.vh) }, grp); }
        const s = shape(meta.shape, X(p.cost), Y(p.viol), m === "NakhodaSlo" ? 5.6 : 4.6), node = mk(s.tag, Object.assign({ class: "pt", tabindex: 0 }, s.a), grp);
        const show = () => {
          const box = svg.getBoundingClientRect(), k = box.width / W;
          tip.innerHTML = "<b>" + meta.name + ", " + setting(p) + "</b><span>" + p.viol.toFixed(2) + "% violations" + (p.viol > yCap ? " (beyond the axis)" : "") + ", " + p.cost.toFixed(1) + "k pod-s, " + p.n + (p.n > 1 ? " runs" : " run") + "</span>";
          tip.style.left = Math.max(110, Math.min(box.width - 110, X(p.cost) * k)) + "px"; tip.style.top = Y(p.viol) * k + "px"; tip.hidden = false; node.classList.add("hot");
        };
        const hide = () => { tip.hidden = true; node.classList.remove("hot"); };
        node.addEventListener("pointerenter", show); node.addEventListener("pointerleave", hide); node.addEventListener("focus", show); node.addEventListener("blur", hide);
      });
    });
    limit(pts);
  }

  function limit(pts) {
    // The row of Table 2 for this service: the cheapest setting within the 5% limit.
    const best = (f) => pts.filter((p) => p.viol <= 5 && f(p)).sort((a, b) => a.cost - b.cost)[0];
    const us = best((p) => p.m === "NakhodaSlo"), other = best((p) => p.m !== "NakhodaSlo" && p.m !== "KEDAReq"), keda = best((p) => p.m === "KEDAReq");
    const line = (label, p) => "<br>" + label + ": " + (p ? "<b>" + p.cost.toFixed(1) + "k</b> pod-s (" + (label.startsWith("Best") ? NK.methods[p.m].name + ", " + setting(p) : setting(p)) + ")" + (us && p !== us && p.cost > us.cost ? ", we save <span class='num'>" + Math.round(100 * (1 - us.cost / p.cost)) + "%</span>" : "") : "no setting meets the limit");
    document.getElementById("fr-limit").innerHTML = "<b>Cheapest setting under 5% of violations</b>" + line("Nakhoda", us) + line("Best other baseline", other) + line("KEDA on request rate, tuned by hand", keda);
  }

  function legend() {
    const ul = document.getElementById("fr-legend"); ul.textContent = "";
    ["NakhodaSlo", "HPA", "Fast30HPA", "Autopilot", "PHPA-Linear", "KEDAReq", "KEDALatency"].forEach((m) => {
      const meta = NK.methods[m], li = document.createElement("li"); li.style.setProperty("--c", "var(" + meta.v + ")"); li.tabIndex = 0;
      const s = shape(meta.shape, 8, 8, 5); const attrs = Object.entries(s.a).map(([k, v]) => k + '="' + v + '"').join(" ");
      li.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><' + s.tag + " " + attrs + "/></svg>" + meta.name + (meta.note ? "<small>" + meta.note + "</small>" : "");
      const on = () => { focus = m; draw(); }, off = () => { focus = null; draw(); };
      li.addEventListener("pointerenter", on); li.addEventListener("pointerleave", off); li.addEventListener("focus", on); li.addEventListener("blur", off);
      ul.appendChild(li);
    });
  }

  const appSeg = document.getElementById("fr-app");
  APPS.forEach(([id, name]) => { const b = document.createElement("button"); b.type = "button"; b.dataset.v = id; b.textContent = name; appSeg.appendChild(b); });
  function sync() {
    document.querySelectorAll("#fr-traffic button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === traffic)));
    if (!(F[traffic] || {})[app]) app = "webapp";
    appSeg.querySelectorAll("button").forEach((b) => { b.disabled = !(F[traffic] || {})[b.dataset.v]; b.setAttribute("aria-pressed", String(b.dataset.v === app)); });
    draw();
  }
  document.getElementById("fr-traffic").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { traffic = b.dataset.v; sync(); } });
  appSeg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && !b.disabled) { app = b.dataset.v; sync(); } });
  legend(); sync();
})();
