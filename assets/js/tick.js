// One control period of Nakhoda (Algorithm 1 of the paper), with the forecast off.
// The capacity model is a toy: 20 requests/s per replica at the target utilization.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = { w0: $("tk-w0"), w1: $("tk-w1"), u: $("tk-u"), r: $("tk-r"), steps: $("tk-steps") };
  if (!el.steps) return;
  const TARGET = 50, PER_REPLICA = 20, R_MIN = 1, R_MAX = 60;
  let lost = false;
  const cap = (w) => Math.max(R_MIN, Math.min(R_MAX, Math.ceil(w / PER_REPLICA)));

  function render() {
    const w0 = +el.w0.value, w1 = +el.w1.value, u = +el.u.value, r = +el.r.value;
    $("tk-w0o").textContent = w0 + " req/s"; $("tk-w1o").textContent = lost ? "missing" : w1 + " req/s";
    $("tk-uo").textContent = u + "%"; $("tk-ro").textContent = r;
    el.w1.disabled = el.w0.disabled = lost;
    const c0 = cap(w0), c1 = cap(w1), dObs = Math.max(0, c1 - c0);
    const req = Math.max(r, Math.min(r + dObs, c1));
    const ratio = u / TARGET, hpa = Math.abs(ratio - 1) <= 0.1 ? r : Math.max(R_MIN, Math.ceil(r * ratio));
    let target, why;
    if (lost) { target = hpa; why = "The request rate is missing, so the Anchor decides."; }
    else if (req > r) { target = Math.max(hpa, req); why = target === req && req > hpa ? "Requests grow. The Lookout requests more than the Anchor, so its count is the target." : "Requests grow, and the Anchor requests at least as many replicas."; }
    else { target = hpa; why = hpa < r ? "The request rate does not grow. The Anchor decides, and it removes replicas after a short hold." : hpa > r ? "The request rate does not grow. The Anchor decides, and it adds replicas on utilization." : "The request rate does not grow, and utilization is at the target. The count stays."; }
    const row = (c, ph, ex, val, cls) => '<li style="--c:var(' + c + ')"' + (cls ? ' class="' + cls + '"' : "") + '><span class="ph">' + ph + '</span><span class="ex">' + ex + '</span><span class="val">' + val + "</span></li>";
    el.steps.innerHTML =
      row("--p-observe", "Observe", lost ? "The ingress rate is <b>missing</b>. Utilization is <b>" + u + "%</b>." : "The rate went from <b>" + w0 + "</b> to <b>" + w1 + " req/s</b>. Utilization is <b>" + u + "%</b>.", "") +
      row("--p-lookout", "Lookout", lost ? "The Lookout waits for the request rate to return." : "The model gives <b>" + c0 + "</b> replicas for the previous rate and <b>" + c1 + "</b> for the last one. Growth adds <b>" + dObs + "</b>, capped at " + c1 + ".", lost ? "" : req) +
      row("--p-anchor", "Anchor", "The scaling heuristics on <b>" + r + "</b> replicas at " + u + "% with a target of " + TARGET + "%.", hpa) +
      row("--p-fuse", "Fuse", why, target, "result");
  }
  const presets = {
    onset: { w0: 160, w1: 320, u: 52, r: 8, lost: false },
    after: { w0: 320, w1: 160, u: 24, r: 16, lost: false },
    busy: { w0: 320, w1: 200, u: 72, r: 12, lost: false },
    lost: { w0: 160, w1: 320, u: 86, r: 8, lost: true },
  };
  document.querySelectorAll("#tick [data-preset]").forEach((b) => b.addEventListener("click", () => {
    const p = presets[b.dataset.preset]; el.w0.value = p.w0; el.w1.value = p.w1; el.u.value = p.u; el.r.value = p.r; lost = p.lost; render();
  }));
  [el.w0, el.w1, el.u, el.r].forEach((i) => i.addEventListener("input", () => { if (i === el.w0 || i === el.w1) lost = false; render(); }));
  render();
})();
