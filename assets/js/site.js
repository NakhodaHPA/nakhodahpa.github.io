// Theme, identity cover, navigation and small helpers shared by the page.
(function () {
  "use strict";
  const root = document.documentElement;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // Colors of the current theme, for the canvas drawings.
  window.NK = {
    css: (name) => getComputedStyle(root).getPropertyValue(name).trim(),
    onTheme: [],
    methods: {
      NakhodaSlo: { name: "Nakhoda", v: "--m-nakhoda", shape: "circle" },
      HPA: { name: "HPA", v: "--m-hpa", shape: "square" },
      Fast30HPA: { name: "FastHPA", v: "--m-fasthpa", shape: "tri" },
      Autopilot: { name: "Autopilot", v: "--m-autopilot", shape: "diamond" },
      "PHPA-Linear": { name: "PredictiveHPA", v: "--m-phpa", shape: "tridown" },
      KEDAReq: { name: "KEDA, request rate", v: "--m-keda-rps", shape: "plus" },
      KEDALatency: { name: "KEDA, latency", v: "--m-keda-lat", shape: "cross" },
    },
    // Vertical bars that can grow: items are {label, color, value, text}.
    vbars(el, o) {
      const lo = o.min || 0, hi = o.max || Math.max(1e-9, ...o.items.map((it) => it.value));
      if (!el._vb) {
        el.className = "vb" + (o.hatched ? " hatched" : "");
        el.innerHTML = (o.title ? '<div class="vb-title">' + o.title + "</div>" : "") + '<div class="vb-plot">' + (o.ticks ? o.ticks.map((v) => '<span class="vb-tick" style="--y:' + (((v - lo) / (hi - lo)) * 82).toFixed(1) + '%">' + v + "</span>").join("") : "") +
          o.items.map((it, i) => (o.sep === i ? '<i class="vb-sep"></i>' : "") + '<div class="vb-col"><span class="vb-val"></span><span class="vb-bar" style="--c:' + it.color + '"></span></div>').join("") +
          '</div><div class="vb-labels">' + o.items.map((it, i) => (o.sep === i ? '<i class="vb-sep"></i>' : "") + "<span>" + it.label + "</span>").join("") + "</div>";
        if (o.ticks) el.classList.add("ticked");
        el._vb = { vals: el.querySelectorAll(".vb-val"), bars: el.querySelectorAll(".vb-bar") };
      }
      o.items.forEach((it, i) => { el._vb.vals[i].textContent = it.text; el._vb.bars[i].style.setProperty("--h", Math.max(0, Math.min(100, ((it.value - lo) / (hi - lo)) * 82)) + "%"); });
    },
    fmt: (x, d) => x.toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }),
  };

  // ---------- theme ----------
  const themeBtn = $("#theme");
  function labelTheme() {
    const t = root.dataset.theme === "light" ? "Switch to the dark theme" : "Switch to the light theme";
    themeBtn.setAttribute("aria-label", t); themeBtn.title = t;
  }
  themeBtn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    store("nakhoda-theme", root.dataset.theme); labelTheme(); speckle();
    NK.onTheme.forEach((f) => f());
  });
  labelTheme();

  // ---------- identity cover ----------
  // The identity data is encoded in assets/data/identity.js and is decoded only when the
  // visitor asks for it. While it is covered, the names are absent from the document.
  let ident = null;
  function decode() {
    if (ident) return ident;
    const bin = atob(window.NAKHODA_ID.split("").reverse().join(""));
    ident = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return ident;
  }
  function speckle() {
    // Two tiles of fine dots that drift over each other, like the spoiler cover of a messenger.
    const ink = root.dataset.theme === "dark" ? "236,234,246" : "23,20,43";
    const tile = (seed, n) => {
      const c = document.createElement("canvas"); c.width = c.height = 96;
      const g = c.getContext("2d"); let s = seed;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n; i++) {
        g.fillStyle = "rgba(" + ink + "," + (0.25 + rnd() * 0.6).toFixed(2) + ")";
        const r = 0.5 + rnd() * 0.9; g.beginPath(); g.arc(rnd() * 96, rnd() * 96, r, 0, 7); g.fill();
      }
      return "url(" + c.toDataURL() + ")";
    };
    root.style.setProperty("--speckle-a", tile(7, 420));
    root.style.setProperty("--speckle-b", tile(91, 300));
  }
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const TITLE = "Weathering Traffic Storms: Lowering Cost and SLO Violations of Cloud Services with the Nakhoda Autoscaler";
  function bibtex(shown) {
    const d = shown ? decode() : null;
    return "@misc{" + (shown ? d.bibtex_key : "nakhoda2027") + ",\n" +
      "  author = {" + (shown ? d.bibtex_authors : "Anonymous Author(s)") + "},\n" +
      "  title  = {" + TITLE + "},\n" +
      "  year   = {2026},\n" +
      "  note   = {Under review}\n}";
  }
  function applyIdentity() {
    const shown = root.dataset.identity === "shown";
    // While identities are covered, the teaser plays with a disguised voice.
    const vid = $("#teaser video"), want = "assets/video/nakhoda-teaser" + (shown ? "" : "-anon") + ".mp4";
    if (vid && !vid.currentSrc.endsWith(want)) { const t = vid.currentTime, playing = !vid.paused; vid.querySelector("source").src = want; vid.load(); if (t) vid.currentTime = t; if (playing) vid.play(); }
    const idBtn = $("#identity");
    idBtn.setAttribute("aria-pressed", String(shown));
    const lab = shown ? "Deanonymized version. Switch to the anonymized version" : "Anonymized version. Switch to the deanonymized version";
    idBtn.setAttribute("aria-label", lab); idBtn.title = lab;
    $(".icon-label", idBtn).textContent = shown ? "Deanonymized version" : "Anonymized version";
    const note = $("#teaser-note");
    if (note) note.innerHTML = shown ? "Subtitles are available from the CC menu of the player."
      : "* This teaser plays with a disguised voice for double-blind review. For the actual voice, choose <b>Deanonymized version</b> with the eye button in the top bar. Subtitles are available from the CC menu of the player.";
    $$(".idc").forEach((el) => {
      el.style.setProperty("--w", el.dataset.w || 20);
      if (!shown) { el.textContent = ""; el.title = "Covered for double-blind review"; el.setAttribute("aria-label", "covered for double-blind review"); return; }
      const d = decode(); el.removeAttribute("title"); el.removeAttribute("aria-label");
      if (el.dataset.id === "authors") {
        const many = d.affiliations.length > 1;
        el.innerHTML = d.authors.map((a) => esc(a.name) + (many ? "<sup>" + a.aff.join(",") + "</sup>" : "")).join(", ");
      } else if (el.dataset.id === "affiliations") {
        const many = d.affiliations.length > 1;
        el.innerHTML = d.affiliations.map((a, i) => (many ? "<sup>" + (i + 1) + "</sup>" : "") + esc(a)).join(" &nbsp; ");
      } else if (el.dataset.id === "copyright") {
        el.innerHTML = '<a href="' + esc(d.owner.url) + '">' + esc(d.owner.name) + "</a>";
      } else el.textContent = d[el.dataset.id] || "";
    });
    $$(".idlink").forEach((a) => {
      if (!a.dataset.label) a.dataset.label = a.textContent;
      if (shown) {
        a.href = decode().repos[a.dataset.id]; a.textContent = a.dataset.label; a.removeAttribute("title"); a.rel = "noreferrer";
      } else {
        a.href = "#code"; a.title = "The link is covered for double-blind review";
        a.innerHTML = esc(a.dataset.label) + ' <span class="cover" style="--w:9" aria-hidden="true"></span>';
      }
    });
    const bib = $("#bibtex code"); if (bib) bib.textContent = bibtex(shown);
    const rel = $("#related"); if (rel) { const txt = shown ? (decode().related_bib || "") : ""; rel.hidden = !txt; $("#related-bib code").textContent = txt; }
    const bundle = $("#bundle"); if (bundle) bundle.hidden = shown || !bundle.dataset.ready;
  }
  // Links to other pages open in a new tab. Links to sections of this page stay in it.
  function newTabs() {
    $$("a[href]").forEach((a) => {
      const external = !a.getAttribute("href").startsWith("#");
      a.target = external ? "_blank" : "_self";
      if (external && !/noopener/.test(a.rel)) a.rel = (a.rel + " noopener").trim();
    });
  }
  function setIdentity(v) { root.dataset.identity = v; root.dataset.asked = "yes"; store("nakhoda-identity", v); applyIdentity(); newTabs(); $("#blind").hidden = true; }
  // Reviewers should stay anonymized, so the eye button asks before it shows the names.
  const reveal = $("#id-confirm");
  $("#identity").addEventListener("click", () => {
    if (root.dataset.identity === "shown") return setIdentity("covered");
    if (!reveal || !reveal.showModal) return setIdentity("shown");
    reveal.returnValue = "keep";
    reveal.showModal();
  });
  if (reveal) reveal.addEventListener("close", () => { if (reveal.returnValue === "show") setIdentity("shown"); });
  $$("#blind [data-identity]").forEach((b) => b.addEventListener("click", () => setIdentity(b.dataset.identity)));
  speckle(); applyIdentity(); newTabs();
  if (root.dataset.asked === "no") $("#blind").hidden = false;
  // The anonymized bundle is offered only if it has been built into the site.
  fetch("assets/nakhoda-anonymous-source.zip", { method: "HEAD" }).then((r) => {
    if (r.ok) { $("#bundle").dataset.ready = "1"; applyIdentity(); } else $(".bundle-note").hidden = true;
  }).catch(() => { $(".bundle-note").hidden = true; });

  // ---------- navigation ----------
  const bar = $("#topbar"), toTop = $("#to-top"), menu = $("#menu");
  new IntersectionObserver(([e]) => {
    bar.classList.toggle("scrolled", !e.isIntersecting); toTop.classList.toggle("shown", !e.isIntersecting);
  }, { rootMargin: "-70px 0px 0px 0px" }).observe($(".hero h1"));
  toTop.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
  const setMenu = (open) => { bar.classList.toggle("open", open); menu.setAttribute("aria-expanded", String(open)); menu.setAttribute("aria-label", open ? "Close the menu" : "Open the menu"); };
  menu.addEventListener("click", (e) => { e.stopPropagation(); setMenu(!bar.classList.contains("open")); });
  $("#nav-links").addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("click", (e) => { if (!bar.contains(e.target)) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
  const links = $$("#nav-links a");
  const spy = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle("here", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach((s) => spy.observe(s));

  // ---------- copy buttons and tabs ----------
  $$(".copy").forEach((b) => b.addEventListener("click", () => {
    const text = $("#" + b.dataset.copy).textContent.replace(/\s+#.*$/gm, "");
    navigator.clipboard.writeText(text).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = "Copy"), 1400); });
  }));
  $$(".tabs").forEach((tabs) => $$("button", tabs).forEach((b) => b.addEventListener("click", () => {
    $$("button", tabs).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $$("[data-panel]", tabs.parentElement).forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
  })));

  // ---------- the three delays ----------
  const hot = (d, on) => $$('[data-d="' + d + '"]').forEach((el) => el.classList.toggle("on", on));
  $$("#delays li, #gap-svg .brk").forEach((el) => {
    el.addEventListener("pointerenter", () => hot(el.dataset.d, true));
    el.addEventListener("pointerleave", () => hot(el.dataset.d, false));
  });

  // ---------- the paper button ----------
  let toastTimer = 0;
  $("#paper-btn").addEventListener("click", () => {
    const url = window.NAKHODA_PAPER_URL; if (url) { window.open(url, "_blank", "noopener"); return; }
    const t = $("#toast"); t.textContent = "The paper is coming to arXiv soon. This button opens it once it is online."; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 4200);
  });

  // ---------- entrance ----------
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$(".section h2, .section .sub, .crew .card, .panel, .tick, .lab, .arch, .gapfig, .runbox").forEach((el) => { el.classList.add("reveal"); io.observe(el); });
})();
