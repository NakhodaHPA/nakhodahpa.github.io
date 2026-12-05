// Result charts with vertical bars: cost at the 5% limit, three further findings, and the demo run.
(function () {
  "use strict";
  const F = window.NAKHODA_FRONTIER;
  const NAMES = { tn: "Thumbnailing", ic: "Image classification", webapp: "Web application", cmp: "Compression", od: "Object detection" };

  // ---------- cost of the cheapest setting under 5% of violations (main table of the paper) ----------
  const host = document.getElementById("limit-bars");
  if (F && host) {
    const groups = [];
    [["bursty", "timed bursts", ["tn", "ic", "webapp", "cmp", "od"]], ["benign", "benign", ["tn", "ic", "webapp"]]].forEach(([traffic, label, apps]) => {
      apps.forEach((app) => {
        const pts = (F[traffic] || {})[app]; if (!pts) return;
        const best = (f) => pts.filter((p) => p.viol <= 5 && f(p)).sort((a, b) => a.cost - b.cost)[0];
        groups.push({ traffic, label, app, bars: [["var(--m-nakhoda)", best((p) => p.m === "NakhodaSlo")], ["var(--faint)", best((p) => p.m !== "NakhodaSlo" && p.m !== "KEDAReq")], ["var(--m-keda-rps)", best((p) => p.m === "KEDAReq")]] });
      });
    });
    const max = Math.max(...groups.flatMap((g) => g.bars.map((b) => (b[1] ? b[1].cost : 0))));
    let html = "", prev = null;
    groups.forEach((g) => {
      if (prev && prev !== g.traffic) html += '<div class="gb-sep"></div>';
      prev = g.traffic;
      const us = g.bars[0][1], others = g.bars.slice(1).map((b) => b[1]).filter(Boolean).sort((a, b) => a.cost - b.cost)[0];
      html += '<div class="gb-group"><div class="gb-save">' + (us && others && others.cost > us.cost ? Math.round(100 * (1 - us.cost / others.cost)) + "% less" : "") + '</div><div class="gb-plot">' +
        g.bars.map(([c, p]) => '<div class="gb-col" style="--c:' + c + '">' + (p ? '<span class="gb-val">' + p.cost.toFixed(0) + '</span><span class="gb-bar" style="--h:' + ((p.cost / max) * 86).toFixed(1) + '%"></span>' : '<span class="gb-miss" title="cannot meet the limit"></span>') + "</div>").join("") +
        '</div><div class="gb-label">' + NAMES[g.app] + "<small>" + g.label + "</small></div></div>";
    });
    host.innerHTML = html;
  }

  // ---------- three further findings (numbers from the evaluation of the paper) ----------
  const findings = document.getElementById("findings");
  if (findings) {
    const A = "var(--m-nakhoda)", R = "var(--violation)", H = "var(--m-hpa)", P = "var(--m-phpa)";
    const list = [
      { h: "A capacity model that is wrong by half does not break scaling", title: "SLO violations", hatched: true,
        items: [["From the model", R, 34, "34%"], ["Nakhoda", A, 4, "about 4%"]],
        p: "The model requests half of the needed replicas. A variant that follows the model fails on a third of the requests, and in Nakhoda the Anchor adds the missing replicas." },
      { h: "When bursts recur, the forecast lowers violations further", title: "SLO violations", hatched: true,
        items: [["HPA", H, 5.7, "5.7%"], ["Predictive HPA", P, 4.5, "4.5%"], ["Nakhoda", A, 3.5, "3.5%"], ["with forecast", A, 2.1, "2.1%"]],
        p: "The forecast requests replicas ahead of a recurring burst for up to 5% more cost." },
      { h: "Over half a day, Nakhoda stays cheaper and more reliable than HPA", title: "Relative to HPA (%)", min: 70, max: 100, ticks: [70, 80, 90, 100], sep: 2,
        items: [["HPA cost", H, 100, "100"], ["our cost", A, 86, "86"], ["HPA viol.", H, 100, "100"], ["our viol.", A, 80, "about 80"]],
        p: "On a long run with timed bursts, we use 14% fewer pod-seconds than HPA and have almost 20% fewer violations." },
    ];
    list.forEach((f) => {
      const art = document.createElement("article"), chart = document.createElement("div"), h = document.createElement("h3"), p = document.createElement("p");
      h.textContent = f.h; p.textContent = f.p; art.append(h, chart, p); findings.appendChild(art);
      NK.vbars(chart, { title: f.title, hatched: f.hatched, max: f.max, min: f.min, ticks: f.ticks, sep: f.sep, items: f.items.map(([label, color, value, text]) => ({ label, color, value, text })) });
    });
  }

  // ---------- requirements of the local demo ----------
  const demo = window.NAKHODA_DEMO, reqs = document.getElementById("demo-reqs");
  if (demo && demo.requirements && reqs) reqs.innerHTML = demo.requirements.map((r) => "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>").join("");
})();
