// ClipSphere © 2026 NexTech360 (Erick Ramírez). Inteligencia viral: los resultados REALES del motor local
// (puntuación en 6 factores, categoría, por qué, gancho, participantes) y el algoritmo que armó para cada video (algoritmo.json).
"use strict";
const WNAMES = { audiencia: "Audiencia", audio: "Volumen", lexico: "Palabras", ritmo: "Ritmo", escenas: "Escenas" };
/** Texto del porqué: el del motor si lo guardó; si no (clips de versiones anteriores), sus factores más altos. */
function whyOf(c) {
  if (c.angle) return c.angle;
  const f = c.factors || {};
  const top = FACTORS.map(([k, n, max]) => [n, (f[k] || 0) / max]).filter(([, r]) => r >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n.toLowerCase());
  return top.length ? `Destaca en ${top.join(", ")}.` : "";
}
const scoreColor = (s) => (s >= 90 ? "var(--ok)" : s >= 80 ? "var(--acc)" : s >= 70 ? "var(--warn)" : "var(--tx2)");

CS.view("viral", {
  title: "Inteligencia viral", sub: "Por qué cada momento tiene potencial, según el motor local",
  mount(el) {
    el.innerHTML = `<div id="vrEmpty" hidden></div><div id="vrBody">
      <div class="toolbar">
        <label class="field" style="flex:1 1 320px;margin:0">Video analizado<select class="input" id="vrJob"></select></label>
        <label class="field" style="margin:0">Ordenar<select class="input" id="vrSort"><option value="score">Mayor puntuación</option><option value="time">Orden en el video</option></select></label>
      </div>
      <div class="chips" id="vrGroups" style="margin-bottom:16px"></div>
      <div class="split">
        <div id="vrList"></div>
        <div class="stack">
          <div class="card" id="vrAlgo"></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-users"></i>Participantes</h3></div><div class="ppl" id="vrPpl"></div></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-tags"></i>Temas repetidos</h3></div><div id="vrTerms"></div></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-quote"></i>Frases relevantes</h3><span class="sub">ganchos de los clips</span></div><div class="rows" id="vrPhr"></div></div>
        </div>
      </div></div>`;
    $("#vrJob", el).onchange = () => CS.go(`#/viral/${encodeURIComponent($("#vrJob").value)}`);
    $("#vrSort", el).onchange = () => this.list();
    $("#vrGroups", el).onclick = (e) => { const b = e.target.closest("[data-g]"); if (b) { this.g = b.dataset.g; this.list(); } };
    CS.on("lib", () => { if (!el.hidden && this.job) this.fillJobs(); });
  },
  fillJobs() {
    const jobs = (CS.lib.data || []).filter((j) => (j.clips || []).length);
    $("#vrJob").innerHTML = jobs.map((j) => `<option value="${escH(j.id)}">${escH(j.title)} · ${plural(j.clips.length, "clip", "clips")}${j.module === "live" ? " · directo" : ""}</option>`).join("");
    if (this.job) $("#vrJob").value = this.job.id;
    return jobs;
  },
  async show(params) {
    await CS.lib.load().catch(() => {});
    const jobs = this.fillJobs();
    if (!jobs.length) {
      $("#vrBody").hidden = true; $("#vrEmpty").hidden = false;
      $("#vrEmpty").innerHTML = `<div class="card empty"><i class="ti ti-chart-dots-3"></i><b>Todavía no hay análisis</b><p>Cuando ClipSphere procese un video, aquí verás la puntuación viral de cada momento, sus 6 factores y por qué lo eligió.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a></div>`;
      this.job = null; return;
    }
    $("#vrBody").hidden = false; $("#vrEmpty").hidden = true;
    const job = jobs.find((j) => j.id === params[0]) || jobs.find((j) => j.clips.some((c) => CS.score(c) > 0)) || jobs[0];
    const changed = this.job?.id !== job.id;
    this.job = job; $("#vrJob").value = job.id;
    if (changed) this.g = "todos";
    CS.setHead("Inteligencia viral", job.title);
    this.list(); this.side(changed);
    if (params[1]) setTimeout(() => { const c = document.getElementById(`m_${params[1]}`); if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.style.borderColor = "var(--acc-line)"; } }, 80);
  },
  list() {
    const clips = this.job.clips || [];
    const groups = {}; for (const c of clips) (groups[CS.group(c)] = groups[CS.group(c)] || []).push(c);
    $("#vrGroups").innerHTML = [["todos", "Todos los momentos", "ti-sparkles", clips.length], ...Object.entries(CS.GROUPS).filter(([k]) => groups[k]).map(([k, [n, i]]) => [k, n, i, groups[k].length])]
      .map(([k, n, i, cnt]) => `<button class="chip${this.g === k ? " on" : ""}" data-g="${k}"><i class="ti ${i}"></i>${n}<span class="cnt">${cnt}</span></button>`).join("");
    let list = this.g === "todos" ? [...clips] : [...(groups[this.g] || [])];
    list.sort($("#vrSort").value === "time" ? (a, b) => a.start - b.start : (a, b) => CS.score(b) - CS.score(a));
    const j = this.job;
    $("#vrList").innerHTML = list.length ? list.map((c) => {
      const s = CS.score(c), f = c.factors || {}, has = Object.keys(f).length;
      return `<article class="mcard" id="m_${escH(c.id)}" data-job="${escH(j.id)}" data-clip="${escH(c.id)}">
        <div><div class="ring" style="--p:${s};--c:${scoreColor(s)}"><span>${s || "—"}<small>/100</small></span></div></div>
        <div style="min-width:0">
          <div class="row" style="margin-bottom:6px"><span class="lv">${escH(s ? CS.level(c) : "Sin puntuación")}</span><span class="badge">${escH(c.category || c.label || "momento")}</span>${CS.confBadge(c)}${c.context ? `<span class="tag">${escH(c.context)} · ${escH(CTXN[c.context] || "")}</span>` : ""}</div>
          <h4>${escH(c.title)}</h4>
          ${c.moment ? `<p class="why"><b>Qué pasa:</b> ${escH(c.moment)}</p>` : ""}
          ${whyOf(c) && !c.scoreReasons?.length ? `<p class="why"><b>Por qué:</b> ${escH(whyOf(c))}</p>` : ""}
          ${c.story ? CS.storyLine(c) : ""}
          ${c.evidence?.length ? `<div class="evbox"><b><i class="ti ti-search"></i>Evidencia</b><ul class="evl">${CS.evidenceList(c)}</ul></div>` : c.eventKey ? `<p class="mute small">Sin evidencia concreta: el motor lo eligió por su puntuación general.</p>` : ""}
          ${c.scoreReasons?.length ? `<div class="reasons">${c.scoreReasons.map((r) => `<span class="rs ${r.pts > 0 ? "up" : "down"}">${r.pts > 0 ? "+" : ""}${r.pts} · ${escH(r.txt)}</span>`).join("")}</div>` : ""}
          ${c.titleOptions?.length > 1 ? `<div class="topts"><b>Títulos propuestos</b>${c.titleOptions.map((o) => `<div class="topt${o.title === c.title ? " on" : ""}"><span>${escH(o.title)}</span><small>${escH(o.evidencia || "")}</small></div>`).join("")}</div>` : ""}
          ${c.hook ? `<p class="q">«${escH(c.hook)}»</p>` : ""}
          ${has ? `<div class="factors">${FACTORS.map(([k, n, max]) => `<div class="fct"><div class="row"><span>${n}</span><b>${f[k] ?? 0}/${max}</b></div><div class="bar"><i style="width:${Math.round(100 * (f[k] || 0) / max)}%"></i></div></div>`).join("")}</div>`
            : `<p class="mute small" style="margin-top:8px">Este clip es de una versión anterior: no guardó el detalle de los 6 factores.</p>`}
          <div class="row" style="margin-top:12px;font-size:12.5px;color:var(--mute)"><span class="mono">${escH((c.startTimestamp || fmt(c.start)).slice(0, 8))} → ${escH((c.endTimestamp || fmt(c.end)).slice(0, 8))}</span><span>· ${fmt(CS.dur(c))}</span>${c.participants?.length ? `<span>· <i class="ti ti-users"></i> ${escH(c.participants.join(", "))}</span>` : ""}${c.platform ? `<span>· <i class="ti ti-device-mobile"></i> ${escH(c.platform)}</span>` : ""}</div>
          <div class="row" style="margin-top:12px">
            ${CS.ready(c) ? `<button class="btn sm" data-act="play"><i class="ti ti-player-play"></i>Ver clip</button>` : `<span class="badge">sin video</span>`}
            <a class="btn ghost sm" href="#/editor/${encodeURIComponent(j.id)}/${encodeURIComponent(c.id)}"><i class="ti ti-adjustments-horizontal"></i>Editor</a>
            <a class="btn ghost sm" href="#/publicaciones/${encodeURIComponent(j.id)}"><i class="ti ti-send"></i>Publicar</a>
          </div>
        </div></article>`;
    }).join("") : `<div class="card empty"><i class="ti ti-filter-off"></i><b>Nada en este grupo</b></div>`;
  },
  async side(reload) {
    const j = this.job, clips = j.clips || [];
    // participantes: los que el motor detectó en cada clip
    const cnt = {}; for (const c of clips) for (const p of c.participants || []) cnt[p] = (cnt[p] || 0) + 1;
    const ppl = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 10);
    $("#vrPpl").innerHTML = ppl.length ? ppl.map(([p, n]) => `<div class="p"><span class="av">${escH(p.charAt(0).toUpperCase())}</span><span style="flex:1">${escH(p)}</span><span class="mute small">${plural(n, "clip", "clips")}</span></div>`).join("")
      : `<p class="mute small">El motor no detectó nombres que se repitan en este video.</p>`;
    $("#vrPhr").innerHTML = clips.filter((c) => c.hook).sort((a, b) => CS.score(b) - CS.score(a)).slice(0, 8).map((c) => `<div class="rw"><div class="t">«${escH(c.hook)}»<small>${escH(c.title)}</small></div>${cpBtn(c.hook)}</div>`).join("") || `<p class="mute small">Sin frases destacadas.</p>`;
    if (!reload && this.algoFor === j.id) return;
    this.algoFor = j.id;
    $("#vrAlgo").innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Leyendo el algoritmo…</div>`; $("#vrTerms").innerHTML = "";
    let a = null;
    if (j.hasAlgo) try { const r = await fetch(CS.fileUrl(j.id, "algoritmo.json")); if (r.ok) a = await r.json(); } catch {}
    if (this.job.id !== j.id) return;
    if (!a) {
      $("#vrAlgo").innerHTML = `<div class="card-h"><h3><i class="ti ti-brain"></i>Algoritmo de este video</h3></div><p class="mute small">Este trabajo no guardó su algoritmo (es de una versión anterior a la 1.8 o no terminó el análisis).</p>`;
      $("#vrTerms").innerHTML = `<p class="mute small">Sin datos.</p>`; return;
    }
    const W = Object.entries(a.weights || {}).filter(([, v]) => v > 0), tot = W.reduce((x, [, v]) => x + v, 0) || 1;
    const st = a.stats || {};
    $("#vrAlgo").innerHTML = `<div class="card-h"><h3><i class="ti ti-brain"></i>Algoritmo de este video</h3><span class="badge acc">${escH(a.typeLabel || a.type || "")}</span></div>
      <p class="small" style="color:var(--tx2);margin-bottom:12px">${escH(a.focus || "")}${a.why ? ` <span class="mute">(${escH(a.why)})</span>` : ""}</p>
      <div class="wbars">${W.sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="wb"><span>${escH(WNAMES[k] || k)}</span><div class="bar"><i style="width:${Math.round(100 * v / tot)}%"></i></div><b>${Math.round(100 * v / tot)}%</b></div>`).join("")}</div>
      <dl class="kv" style="margin-top:14px">
        <dt>Volumen</dt><dd>${escH(st.acoustic?.estilo || "sin medir")}${st.acoustic ? ` · normal ${st.acoustic.p50} dB · picos ${st.acoustic.p90} dB` : ""}</dd>
        <dt>Habla</dt><dd>${escH(st.pacing?.estilo || "sin medir")}${st.pacing ? ` · ${st.pacing.palabrasPorSegundo} palabras/s` : ""}</dd>
        <dt>Imagen</dt><dd>${escH(st.visual?.estilo || "sin medir")}</dd>
        ${a.rules ? `<dt>Reglas</dt><dd>clips de ~${a.rules.duracionIdeal} s · cortar en pausas ≥ ${a.rules.pausaCorte} s</dd>` : ""}
        <dt>Investigó</dt><dd>${a.sources?.length ? escH(a.sources.join(" · ")) : "sin datos de internet"}</dd>
      </dl>`;
    const own = (a.ownTerms || []).slice(0, 14), kw = Object.keys(a.keywords || {}).slice(0, 14), mom = (a.momentTerms || []).slice(0, 10);
    $("#vrTerms").innerHTML = [
      own.length && `<p class="mute small" style="margin-bottom:6px">Propios del video (TF-IDF)</p><div class="terms">${own.map((t) => `<span class="term hot">${escH(t)}</span>`).join("")}</div>`,
      kw.length && `<p class="mute small" style="margin:12px 0 6px">Palabras que pegan del tema</p><div class="terms">${kw.map((t) => `<span class="term">${escH(t)}</span>`).join("")}</div>`,
      mom.length && `<p class="mute small" style="margin:12px 0 6px">Temas del momento</p><div class="terms">${mom.map((t) => `<span class="term">${escH(t)}</span>`).join("")}</div>`,
    ].filter(Boolean).join("") || `<p class="mute small">Sin temas repetidos.</p>`;
  },
});
