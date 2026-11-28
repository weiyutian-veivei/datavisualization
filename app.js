/* A Constellation of Data Visualization — interaction logic
   Design principle: Shneiderman's mantra — overview first, zoom and filter, then details on demand. */
(() => {
  const ERAS = window.ERAS, TYPES = window.LINK_TYPES;
  const eraById = Object.fromEntries(ERAS.map(e => [e.id, e]));
  const typeById = Object.fromEntries(TYPES.map(t => [t.id, t]));
  const nodes = window.PEOPLE.map(d => ({ ...d }));
  const byId = Object.fromEntries(nodes.map(d => [d.id, d]));
  const links = window.LINKS.map(l => ({ ...l, source: byId[l.source], target: byId[l.target] }));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MIN_YEAR = d3.min(nodes, d => d.year), MAX_YEAR = d3.max(nodes, d => d.year);

  // Neighbors + degree (degree drives star size)
  nodes.forEach(n => { n.nbrs = []; });
  links.forEach(l => { l.source.nbrs.push({ node: l.target, link: l }); l.target.nbrs.push({ node: l.source, link: l }); });
  const radius = n => 5 + 2.3 * n.nbrs.length;

  // ---------- State ----------
  const state = {
    eras: new Set(ERAS.map(e => e.id)),
    types: new Set(TYPES.map(t => t.id)),
    maxYear: MAX_YEAR,
    selected: null,
    hovered: null
  };
  const isVisible = n => state.eras.has(n.era) && n.year <= state.maxYear;
  const linkVisible = l => state.types.has(l.type) && isVisible(l.source) && isVisible(l.target);

  // ---------- Layout (computed once so the sky never jitters) ----------
  const W = 1200, H = 760;
  const x = d3.scaleLinear().domain([MIN_YEAR, MAX_YEAR]).range([120, W - 120]);
  const sim = d3.forceSimulation(nodes)
    .force("link", d3.forceLink(links).distance(95).strength(0.35))
    .force("charge", d3.forceManyBody().strength(-280))
    .force("x", d3.forceX(d => x(d.year)).strength(0.35)) // time flows left → right
    .force("y", d3.forceY(H / 2).strength(0.07))
    .force("collide", d3.forceCollide(d => radius(d) + 30))
    .stop();
  for (let i = 0; i < 400; i++) sim.tick();

  // ---------- SVG scaffolding ----------
  const svg = d3.select("#sky");
  const defs = svg.append("defs");
  const glow = defs.append("filter").attr("id", "glow").attr("x", "-100%").attr("y", "-100%").attr("width", "300%").attr("height", "300%");
  glow.append("feGaussianBlur").attr("stdDeviation", 4).attr("result", "b");
  const m = glow.append("feMerge"); m.append("feMergeNode").attr("in", "b"); m.append("feMergeNode").attr("in", "SourceGraphic");

  const root = svg.append("g");
  // decorative background stars (seeded, so they are stable)
  const rnd = d3.randomLcg(42);
  root.append("g").attr("aria-hidden", "true").selectAll("circle")
    .data(d3.range(260)).join("circle").attr("class", "bg-star")
    .attr("cx", () => -400 + rnd() * (W + 800)).attr("cy", () => -300 + rnd() * (H + 600))
    .attr("r", () => rnd() * 1.1 + 0.2).attr("opacity", () => 0.15 + rnd() * 0.45);

  // faint time axis so position has meaning
  const axis = root.append("g").attr("class", "axis").attr("aria-hidden", "true");
  const decades = [1800, 1850, 1900, 1950, 2000];
  const ys = d3.extent(nodes, d => d.y);
  axis.selectAll("line").data(decades).join("line")
    .attr("x1", x).attr("x2", x).attr("y1", ys[0] - 60).attr("y2", ys[1] + 40)
    .attr("stroke", "#ffffff").attr("stroke-opacity", 0.06).attr("stroke-dasharray", "2 6");
  axis.selectAll("text").data(decades).join("text")
    .attr("x", x).attr("y", ys[1] + 60).attr("text-anchor", "middle")
    .attr("fill", "#6f7ba0").attr("font-size", 12).text(d => d);

  const linkG = root.append("g");
  const linkSel = linkG.selectAll("path").data(links).join("path")
    .attr("class", "link-line")
    .attr("stroke", d => typeById[d.type].color)
    .attr("stroke-dasharray", d => typeById[d.type].dash)
    .attr("d", d => {
      // slight curve keeps overlapping lines distinguishable
      const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y, dr = Math.hypot(dx, dy) * 2.2;
      return `M${d.source.x},${d.source.y}A${dr},${dr} 0 0,1 ${d.target.x},${d.target.y}`;
    });

  const starSel = root.append("g").selectAll("g").data(nodes).join("g")
    .attr("class", "star")
    .attr("transform", d => `translate(${d.x},${d.y})`)
    .attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", d => `${d.name}, ${d.work}. ${d.nbrs.length} connections.`);
  starSel.append("circle").attr("class", "halo").attr("r", d => radius(d) + 6).attr("fill", d => eraById[d.era].color).attr("opacity", 0.12);
  starSel.append("circle").attr("class", "core").attr("r", radius).attr("fill", d => eraById[d.era].color).attr("filter", "url(#glow)");
  starSel.append("circle").attr("class", "ring").attr("r", d => radius(d) + 5);
  starSel.append("text").attr("y", d => radius(d) + 14).attr("text-anchor", "middle").text(d => d.name);

  // ---------- Zoom / pan ----------
  const zoom = d3.zoom().scaleExtent([0.35, 4]).on("zoom", e => root.attr("transform", e.transform));
  svg.call(zoom).on("dblclick.zoom", null);
  const dur = reduceMotion ? 0 : 650;

  function fit(list = nodes.filter(isVisible), animate = true) {
    if (!list.length) return;
    const { width, height } = svg.node().getBoundingClientRect();
    const open = document.getElementById("controls").open;
    const padL = (open && width >= 820) ? 330 : 20, padT = open && width < 820 ? 330 : 60; // leave room for the filter card
    const x0 = d3.min(list, d => d.x) - 60, x1 = d3.max(list, d => d.x) + 60;
    const y0 = d3.min(list, d => d.y) - 50, y1 = d3.max(list, d => d.y) + 70;
    const k = Math.min(2.2, (width - padL - 20) / (x1 - x0), (height - padT - 20) / (y1 - y0));
    const t = d3.zoomIdentity.translate(padL + (width - padL - 20 - k * (x1 - x0)) / 2 - k * x0,
                                        padT + (height - padT - 20 - k * (y1 - y0)) / 2 - k * y0).scale(k);
    (animate ? svg.transition().duration(dur) : svg).call(zoom.transform, t);
  }
  function focusOn(n) {
    const group = [n, ...n.nbrs.map(o => o.node)].filter(isVisible);
    if (group.length > 1) fit(group); else {
      const { width, height } = svg.node().getBoundingClientRect();
      svg.transition().duration(dur).call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(1.6).translate(-n.x, -n.y));
    }
  }
  d3.select("#zoom-in").on("click", () => svg.transition().duration(dur / 2).call(zoom.scaleBy, 1.3));
  d3.select("#zoom-out").on("click", () => svg.transition().duration(dur / 2).call(zoom.scaleBy, 1 / 1.3));
  d3.select("#zoom-fit").on("click", () => fit());

  // ---------- Rendering of highlight/filter state ----------
  function render() {
    const focus = state.hovered || state.selected;
    const nb = focus ? new Set([focus.id, ...focus.nbrs.filter(o => linkVisible(o.link)).map(o => o.node.id)]) : null;
    starSel
      .style("display", d => isVisible(d) ? null : "none")
      .classed("dim", d => nb && !nb.has(d.id))
      .classed("hl", d => nb && nb.has(d.id))
      .classed("selected", d => state.selected === d);
    linkSel
      .style("display", d => linkVisible(d) ? null : "none")
      .classed("hl", d => focus && (d.source === focus || d.target === focus))
      .classed("dim", d => focus && d.source !== focus && d.target !== focus);
    d3.select("#empty").attr("hidden", nodes.some(isVisible) ? "" : null);
  }

  // ---------- Tooltip ----------
  const tip = d3.select("#tooltip");
  const stage = document.querySelector(".stage");
  function showTip(event, d) {
    const r = stage.getBoundingClientRect();
    const n = d.nbrs.filter(o => linkVisible(o.link)).length;
    tip.html(`<b>${d.name}</b><span class="meta">${d.year} · ${eraById[d.era].label}</span><div>${d.work}</div>
              <div class="meta">${n} connection${n === 1 ? "" : "s"} shown</div><div class="cta">${state.selected === d ? "Selected" : "Click for the full story →"}</div>`)
      .attr("hidden", null);
    const tw = tip.node().offsetWidth, px = event.clientX - r.left, py = event.clientY - r.top;
    tip.style("left", Math.min(px + 14, r.width - tw - 8) + "px").style("top", (py + 14) + "px");
  }
  const hideTip = () => tip.attr("hidden", "");

  starSel
    .on("mouseenter", (e, d) => { state.hovered = d; render(); showTip(e, d); })
    .on("mousemove", showTip)
    .on("mouseleave", () => { state.hovered = null; render(); hideTip(); })
    .on("click", (e, d) => { e.stopPropagation(); select(d); })
    .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(d); } })
    .on("focus", (e, d) => { state.hovered = d; render(); })
    .on("blur", () => { state.hovered = null; render(); });
  svg.on("click", () => { if (state.selected) select(null); });

  // ---------- Selection + detail panel ----------
  const panel = d3.select("#panel");
  function select(n, { zoomTo = true, announce = "" } = {}) {
    state.selected = n;
    hideTip();
    try { history.replaceState(null, "", n ? "#" + n.id : location.pathname + location.search); } catch (_) {}
    render(); renderPanel(announce);
    if (n && zoomTo) focusOn(n);
  }

  function swatch(color) { return `<span class="sw" style="background:${color}"></span>`; }

  function renderPanel(announce) {
    const n = state.selected;
    if (!n) return renderOverview();
    const era = eraById[n.era];
    const conns = n.nbrs.slice().sort((a, b) => a.node.year - b.node.year);
    const relText = o => {
      const t = o.link.type, out = o.link.source === n;
      if (t === "collaborated") return "Collaborated with";
      if (t === "influenced") return out ? "Influenced" : "Influenced by";
      if (t === "championed") return out ? "Later championed by" : "Championed the work of";
      if (t === "critiqued") return out ? "Critiqued" : "Critiqued by";
    };
    panel.html(`
      <button class="ghost small back" id="back">← All people</button>
      ${announce ? `<p class="meta" role="status">${announce}</p>` : ""}
      <h2>${n.name}</h2>
      <p class="meta">${n.life ? n.life + " · " : ""}key work ${n.year}</p>
      <span class="era-tag">${swatch(era.color)} ${era.label} (${era.range})</span>
      <p class="work">${n.work}</p>
      <p>${n.summary}</p>
      <h3>Connections (${conns.length})</h3>
      ${conns.length ? `<ul class="conn">${conns.map(o => {
        const hidden = !linkVisible(o.link);
        return `<li><button data-id="${o.node.id}" ${hidden ? 'title="Hidden by current filters — click to reveal"' : ""}>
          <span class="rel">${relText(o)}${hidden ? " · hidden by filters" : ""}</span>
          <span class="who">${swatch(eraById[o.node.era].color)}${o.node.name} <small class="meta">${o.node.year}</small></span>
          <span class="note">${o.link.note}</span></button></li>`;
      }).join("")}</ul>` : `<p class="meta">No connections mapped yet — a lone star. Its influence is wide, but we only draw links we can document.</p>`}
    `);
    panel.select("#back").on("click", () => { select(null); fit(); });
    panel.selectAll(".conn button").on("click", function () { goTo(byId[this.dataset.id]); });
  }

  function renderOverview() {
    const vis = nodes.filter(isVisible);
    panel.html(`
      <h2>Who drew the way we see data?</h2>
      <p>Each star is a person whose work shaped data visualization. Stars sit roughly <b>left → right in time</b>; lines show how ideas traveled between them.</p>
      <h3>Legend</h3>
      <div class="chips" style="margin-bottom:8px">${ERAS.map(e => `<span class="chip" style="cursor:default">${swatch(e.color)}${e.label}</span>`).join("")}</div>
      <div class="chips" style="margin-bottom:8px">${TYPES.map(t => `<span class="chip" style="cursor:default"><span class="ln" style="border-color:${t.color};border-top-style:${t.dash ? "dashed" : "solid"}"></span>${t.label}</span>`).join("")}</div>
      <div class="legend-size"><svg width="70" height="26" aria-hidden="true"><circle cx="8" cy="13" r="5"/><circle cx="30" cy="13" r="8"/><circle cx="56" cy="13" r="12"/></svg>Bigger star = more connections</div>
      <h3>Browse everyone (${vis.length} shown)</h3>
      ${ERAS.filter(e => state.eras.has(e.id)).map(e => {
        const ppl = vis.filter(d => d.era === e.id).sort((a, b) => a.year - b.year);
        if (!ppl.length) return "";
        return `<div class="list-era"><div class="meta">${swatch(e.color)} ${e.label}</div><ul>${ppl.map(d =>
          `<li><button data-id="${d.id}">${d.name} <small>${d.year}</small></button></li>`).join("")}</ul></div>`;
      }).join("")}
    `);
    panel.selectAll(".list-era button").on("click", function () { goTo(byId[this.dataset.id]); });
  }

  // Navigate to a person, revealing them if filters hide them (never a dead end)
  function goTo(n) {
    let msg = "";
    if (!isVisible(n)) {
      state.eras.add(n.era);
      if (n.year > state.maxYear) setYear(MAX_YEAR);
      msg = `Filters adjusted so ${n.name} is visible.`;
      syncChips();
    }
    const l = state.selected && state.selected.nbrs.find(o => o.node === n);
    if (l && !state.types.has(l.link.type)) { state.types.add(l.link.type); syncChips(); msg = msg || `Showing “${typeById[l.link.type].label}” links again.`; }
    select(n, { announce: msg });
  }

  // ---------- Filters ----------
  const eraChips = d3.select("#era-chips").selectAll("button").data(ERAS).join("button")
    .attr("class", "chip").attr("aria-pressed", "true")
    .html(d => `${swatch(d.color)}${d.label}`)
    .attr("title", d => d.range)
    .on("click", (e, d) => { toggle(state.eras, d.id); afterFilter(); });
  const linkChips = d3.select("#link-chips").selectAll("button").data(TYPES).join("button")
    .attr("class", "chip").attr("aria-pressed", "true")
    .html(d => `<span class="ln" style="border-color:${d.color};border-top-style:${d.dash ? "dashed" : "solid"}"></span>${d.label}`)
    .on("click", (e, d) => { toggle(state.types, d.id); afterFilter(); });
  function toggle(set, id) { set.has(id) ? set.delete(id) : set.add(id); syncChips(); }
  function syncChips() {
    eraChips.attr("aria-pressed", d => state.eras.has(d.id));
    linkChips.attr("aria-pressed", d => state.types.has(d.id));
  }
  function afterFilter() {
    if (state.selected && !isVisible(state.selected)) state.selected = null;
    render(); renderPanel();
  }

  const yearInput = document.getElementById("year"), yearOut = document.getElementById("year-out");
  yearInput.min = MIN_YEAR; yearInput.max = MAX_YEAR;
  function setYear(y) { state.maxYear = +y; yearInput.value = y; yearOut.textContent = y; }
  yearInput.addEventListener("input", () => { stopPlay(); setYear(yearInput.value); afterFilter(); });

  let playTimer = null;
  const playBtn = document.getElementById("play");
  function stopPlay() { if (playTimer) { playTimer.stop(); playTimer = null; } playBtn.textContent = "▶"; playBtn.setAttribute("aria-label", "Play timeline"); }
  playBtn.addEventListener("click", () => {
    if (playTimer) return stopPlay();
    if (reduceMotion) { setYear(MAX_YEAR); afterFilter(); return; }
    let y = state.maxYear >= MAX_YEAR ? MIN_YEAR : state.maxYear;
    setYear(y); afterFilter();
    playBtn.textContent = "❚❚"; playBtn.setAttribute("aria-label", "Pause timeline");
    playTimer = d3.interval(() => {
      y = Math.min(MAX_YEAR, y + 3); setYear(y); afterFilter();
      if (y >= MAX_YEAR) stopPlay();
    }, 60);
  });

  function resetAll() {
    stopPlay();
    ERAS.forEach(e => state.eras.add(e.id)); TYPES.forEach(t => state.types.add(t.id));
    setYear(MAX_YEAR); syncChips(); select(null, { zoomTo: false }); fit();
  }
  d3.select("#reset").on("click", resetAll);
  d3.select("#empty-reset").on("click", resetAll);

  // ---------- Search (keyboard-first, forgiving) ----------
  const search = document.getElementById("search"), results = document.getElementById("search-results");
  let matches = [], active = 0;
  const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  function runSearch() {
    const q = norm(search.value.trim());
    if (!q) { results.hidden = true; search.setAttribute("aria-expanded", "false"); return; }
    matches = nodes.filter(d => norm(d.name + " " + d.work + " " + d.summary).includes(q))
      .sort((a, b) => (norm(b.name).includes(q)) - (norm(a.name).includes(q)));
    active = 0;
    results.innerHTML = matches.length
      ? matches.map((d, i) => `<li role="option" id="opt-${d.id}" data-id="${d.id}" aria-selected="${i === 0}">${swatch(eraById[d.era].color)}<span>${d.name}</span><small>${d.year}</small></li>`).join("")
      : `<li class="none">No match. Try “map”, “Isotype” or “D3”.</li>`;
    results.hidden = false; search.setAttribute("aria-expanded", "true");
    if (matches.length) search.setAttribute("aria-activedescendant", "opt-" + matches[0].id);
  }
  function pick(n) { search.value = ""; results.hidden = true; search.setAttribute("aria-expanded", "false"); search.blur(); goTo(n); }
  search.addEventListener("input", runSearch);
  search.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!matches.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      results.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", i === active));
      search.setAttribute("aria-activedescendant", "opt-" + matches[active].id);
    } else if (e.key === "Enter" && matches[active] && !results.hidden) { pick(matches[active]); }
    else if (e.key === "Escape") { search.value = ""; runSearch(); search.blur(); }
  });
  results.addEventListener("mousedown", e => { const li = e.target.closest("li[data-id]"); if (li) { e.preventDefault(); pick(byId[li.dataset.id]); } });
  search.addEventListener("blur", () => setTimeout(() => { results.hidden = true; }, 120));

  // ---------- Help / onboarding ----------
  const onboard = document.getElementById("onboard");
  let lastFocus = null;
  function openHelp() { lastFocus = document.activeElement; onboard.hidden = false; document.getElementById("onboard-close").focus(); }
  function closeHelp() { onboard.hidden = true; try { localStorage.setItem("constellation-seen", "1"); } catch (_) {} if (lastFocus) lastFocus.focus(); }
  document.getElementById("help-btn").addEventListener("click", openHelp);
  document.getElementById("onboard-close").addEventListener("click", closeHelp);
  onboard.addEventListener("click", e => { if (e.target === onboard) closeHelp(); });

  document.addEventListener("keydown", e => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (!onboard.hidden && (e.key === "Escape" || e.key === "Enter")) { e.preventDefault(); return closeHelp(); }
    if (typing) return;
    if (e.key === "/") { e.preventDefault(); search.focus(); }
    else if (e.key === "?") openHelp();
    else if (e.key === "Escape" && state.selected) { select(null); fit(); }
  });

  // ---------- Boot ----------
  const controls = document.getElementById("controls");
  if (window.innerWidth < 820) controls.open = false; // keep the sky visible on phones
  controls.addEventListener("toggle", () => fit());
  window.addEventListener("resize", () => fit(undefined, false));
  window.addEventListener("hashchange", () => { const n = byId[location.hash.slice(1)]; if (n && n !== state.selected) goTo(n); });
  setYear(MAX_YEAR); syncChips(); render();
  fit(undefined, false);
  const initial = byId[location.hash.slice(1)];
  if (initial) select(initial); else renderPanel();
  let seen = false; try { seen = localStorage.getItem("constellation-seen") === "1"; } catch (_) {}
  if (!seen && !initial) openHelp();
})();
