// Result charts with vertical bars: cost at the 5% limit, four further findings, and the demo run.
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
        g.bars.map(([c, p]) => '<div class="gb-col" style="--c:' + c + '">' + (p ? '<span class="gb-val">' + p.cost.toFixed(0) + '</span><span class="gb-bar" style="--h:' + ((p.cost / max) * 86).toFixed(1) + '%"></span>' : '<span class="gb-miss" title="misses the limit at every setting"></span>') + "</div>").join("") +
        '</div><div class="gb-label">' + NAMES[g.app] + "<small>" + g.label + "</small></div></div>";
    });
    host.innerHTML = html;
  }

  // ---------- four further findings (numbers from the evaluation of the paper) ----------
  const findings = document.getElementById("findings");
  if (findings) {
    const A = "var(--m-nakhoda)", G = "var(--faint)", R = "var(--violation)", H = "var(--m-hpa)", P = "var(--m-phpa)";
    const list = [
      { h: "A capacity model that is wrong by half does not break scaling", title: "SLO violations", hatched: true,
        items: [["Model alone", R, 34, "34%"], ["Nakhoda", A, 4, "about 4%"]],
        p: "The model asks for half of the needed replicas. A variant that follows the model fails on a third of the requests. In Nakhoda, the Anchor adds the missing replicas." },
      { h: "Losing the request rate during a run leaves violations unchanged", title: "SLO violations", hatched: true, max: 34,
        items: [["All inputs", A, 3.1, "3.1%"], ["Rate lost", G, 3.1, "3.1%"]],
        p: "We stop reading the request rate during a run. The controller follows the Anchor from the next control period on and keeps scaling on utilization." },
      { h: "When bursts recur, the forecast lowers violations further", title: "SLO violations", hatched: true,
        items: [["HPA", H, 5.7, "5.7%"], ["Predictive HPA", P, 4.5, "4.5%"], ["Nakhoda", A, 3.5, "3.5%"], ["with forecast", A, 2.1, "2.1%"]],
        p: "The forecast requests replicas ahead of a recurring burst for up to 5% more cost. HPA pays almost twice our cost here." },
      { h: "Over half a day, Nakhoda stays cheaper and more reliable than HPA", title: "Relative to HPA",
        items: [["HPA cost", H, 100, "100"], ["our cost", A, 86, "86"], ["HPA viol.", H, 100, "100"], ["our viol.", A, 80, "about 80"]],
        p: "On a long run with timed bursts, we use 14% fewer pod-seconds than HPA and have almost 20% fewer violations." },
    ];
    list.forEach((f) => {
      const art = document.createElement("article"), chart = document.createElement("div"), h = document.createElement("h3"), p = document.createElement("p");
      h.textContent = f.h; p.textContent = f.p; art.append(h, chart, p); findings.appendChild(art);
      NK.vbars(chart, { title: f.title, hatched: f.hatched, max: f.max, items: f.items.map(([label, color, value, text]) => ({ label, color, value, text })) });
    });
  }

  // ---------- the recorded run of the local demo ----------
  const demo = window.NAKHODA_DEMO, fig = document.getElementById("demo-fig");
  if (demo && demo.rows && fig) {
    const colors = { nakhoda: "var(--m-nakhoda)", hpa: "var(--m-hpa)", fasthpa: "var(--m-fasthpa)" };
    const bars = document.getElementById("demo-bars"), a = document.createElement("div"), b = document.createElement("div"); bars.append(a, b);
    const items = (f, t) => demo.rows.map((r) => ({ label: r.name, color: colors[r.id] || "var(--faint)", value: f(r), text: t(r) }));
    NK.vbars(a, { title: "SLO violations", hatched: true, items: items((r) => r.rate, (r) => r.rate.toFixed(2) + "%") });
    NK.vbars(b, { title: "Cost (thousand pod-s)", items: items((r) => r.pod_seconds, (r) => (r.pod_seconds / 1000).toFixed(1)) });
    document.getElementById("demo-claim").textContent = demo.claim || "";
    document.getElementById("demo-caption").textContent = demo.caption || "";
    fig.hidden = false;
    if (demo.requirements) document.getElementById("demo-reqs").innerHTML = demo.requirements.map((r) => "<div><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>").join("");
  }
})();
