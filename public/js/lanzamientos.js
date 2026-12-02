// ClipSphere © 2026 NexTech360 (Erick Ramírez). 🚀 Lanzamientos (Modo Misión): campañas, misiones 1–5,
// cuenta regresiva, referencias, búsquedas, títulos y portadas, calendario y paquetes. Mismas funciones que antes,
// mejor organizadas: una campaña a la vez y una misión a la vez.
"use strict";
const MST = { pendiente: "Pendiente", corriendo: "Corriendo…", lista: "Lista", error: "Con error" };
const MHELP = {
  1: "Le pregunta al buscador de YouTube qué escribe la gente sobre el tema (más de 30 búsquedas) y la IA gratis lo agrupa en temas y elige las 30 frases más fuertes.",
  2: "Busca en YouTube lo más nuevo y lo más visto del tema, ordena por vistas al día y la IA saca la fórmula: ganchos, títulos, duración y portadas.",
  3: "Los videos largos de la Misión 2 (o el link que pegues) se procesan como en Crear clips, pero el motor recibe las frases clave y la fórmula de la campaña.",
  4: "20 títulos en MAYÚSCULAS con la fórmula y las frases clave, 3 sets de hashtags y el texto de portada de cada clip (también se pone en su .jpg).",
  5: "Arma el calendario de publicación: expectativa y teorías los días antes; el día del lanzamiento, lo que la gente buscará. Después, el «Paquete del día» y avisos a la hora de publicar.",
};
const rdt = (iso, o = { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) => { try { return new Date(iso).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", ...o }); } catch { return ""; } };
const nfmt = (n) => (n == null ? "—" : Number(n).toLocaleString("es-DO"));

CS.view("lanzamientos", {
  title: "Lanzamientos", sub: "Prepara los clips antes de un estreno",
  mount(el) {
    el.innerHTML = `
      <div class="lgrid">
        <div class="stack">
          <div class="card">
            <details class="dt" id="lnNew"><summary><i class="ti ti-plus"></i> Nueva campaña</summary><div class="in">
              <form id="lnForm" class="stack" style="gap:10px" autocomplete="off">
                <label class="field">Tema<input id="ln_tema" placeholder="GTA 6" required maxlength="80"></label>
                <label class="field">Lanzamiento (hora de RD)<input id="ln_fecha" type="datetime-local" required></label>
                <label class="field">Público<input id="ln_publico" placeholder="República Dominicana, Latinoamérica…"></label>
                <label class="field">Idioma<select id="ln_idioma"><option value="es">Español</option><option value="en">Inglés</option><option value="pt">Portugués</option></select></label>
                <button class="btn primary" id="lnCreate"><i class="ti ti-rocket"></i>Crear campaña</button>
              </form></div></details>
          </div>
          <div class="card" style="padding:10px">
            <div class="card-h" style="padding:4px 6px 0"><h3><i class="ti ti-list"></i>Campañas</h3><span class="sub" id="lnN"></span></div>
            <div id="lnList"></div>
          </div>
        </div>
        <div id="lnCamp"></div>
      </div>`;
    $("#lnForm", el).onsubmit = async (e) => {
      e.preventDefault();
      const b = $("#lnCreate"); b.disabled = true; b.classList.add("busy");
      try {
        const c = await api("/api/campaigns", { method: "POST", body: { tema: $("#ln_tema").value, fecha: $("#ln_fecha").value, publico: $("#ln_publico").value, idioma: $("#ln_idioma").value } });
        $("#ln_tema").value = ""; $("#lnNew").open = false; toast("Campaña creada 🚀"); CS.go(`#/lanzamientos/${encodeURIComponent(c.id)}`);
      } catch (err) { toast(err.message, 4000, "err"); }
      finally { b.disabled = false; b.classList.remove("busy"); }
    };
    $("#lnCamp", el).addEventListener("click", (e) => this.onClick(e));
    this.cdT = setInterval(() => { if (!el.hidden) this.countdown(); }, 1000);
  },
  hide() {},
  async show(params) {
    const list = await this.loadList();
    const id = params[0] || (list.some((c) => c.id === CS.ls.get("cs_camp")) ? CS.ls.get("cs_camp") : list[0]?.id);
    if (!list.length) { $("#lnNew").open = true; this.camp = null; this.closeES(); $("#lnCamp").innerHTML = `<div class="card empty"><i class="ti ti-rocket"></i><b>Prepara los clips antes del estreno</b><p>Un juego, una película, un concierto o un reality: crea una campaña con el tema y la fecha, averigua qué va a buscar la gente, saca los clips con esas palabras y llega al día del lanzamiento con todo listo.</p></div>`; return; }
    if (id) await this.open(id);
  },
  async loadList() {
    let list = []; try { list = await api("/api/campaigns"); } catch (e) { toast(e.message, 3000, "err"); }
    CS.camps = list;
    $("#lnN").textContent = list.length ? list.length : "";
    $("#lnList").innerHTML = list.length ? list.map((c) => {
      const done = Object.values(c.missions || {}).filter((m) => m.status === "lista").length, past = new Date(c.fecha) < Date.now();
      return `<a class="camp-li${this.camp?.id === c.id ? " on" : ""}" href="#/lanzamientos/${encodeURIComponent(c.id)}" style="text-decoration:none"><b>${escH(c.tema)}</b><small><i class="ti ti-calendar"></i>${escH(rdt(c.fecha))} · ${done}/5 misiones${c.running ? ' <span class="badge acc">corriendo</span>' : past ? ' <span class="badge">ya salió</span>' : ""}</small></a>`;
    }).join("") : `<p class="mute small" style="padding:6px">Todavía no hay campañas.</p>`;
    return list;
  },
  closeES() { try { this.es?.close(); } catch {} this.es = null; },
  async open(id) {
    let c; try { c = await api(`/api/campaigns/${encodeURIComponent(id)}`); }
    catch (e) { toast(e.message, 3000, "err"); CS.ls.del("cs_camp"); return; }
    const changed = this.camp?.id !== c.id;
    this.camp = c; CS.ls.set("cs_camp", c.id);
    if (changed) { this.mt = Object.keys(c.missionNames).find((n) => c.missions[n]?.status !== "lista") || "1"; this.logTxt = ""; }
    CS.setHead("Lanzamientos", c.tema);
    $$("#lnList .camp-li").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === `#/lanzamientos/${encodeURIComponent(c.id)}`));
    this.render();
    if (!changed && this.es) return;
    this.closeES();
    const es = new EventSource(`/api/campaigns/${encodeURIComponent(c.id)}/events`); this.es = es;
    es.onmessage = (m) => {
      let e; try { e = JSON.parse(m.data); } catch { return; }
      if (this.camp?.id !== c.id) return;
      if (e.type === "log") { this.logTxt = (this.logTxt + e.msg + "\n").slice(-20000); const p = $("#lnLog pre"); if (p) { p.textContent = this.logTxt; p.scrollTop = p.scrollHeight; } }
      if (e.type === "mission") {
        this.camp.missions[e.n] = { status: e.status, error: e.error };
        if (e.status === "corriendo") { this.camp.running = e.n; this.tabs(); }
        else if (e.at > Date.now() - 5000) { this.refresh(); if (e.status === "lista") CS.notify("ok", `🚀 ${this.camp.tema}: misión ${e.n} lista`, { href: `#/lanzamientos/${c.id}`, quiet: true }); }
      }
      if (e.type === "campaign" && e.at > Date.now() - 5000) { this.refresh(); this.loadList(); }
    };
  },
  async refresh() { if (!this.camp) return; try { this.camp = await api(`/api/campaigns/${encodeURIComponent(this.camp.id)}`); } catch { return; } this.render(); this.loadList(); },
  countdown() {
    const el = $("#lnCd"); if (!el || !this.camp) return;
    let ms = new Date(this.camp.fecha) - Date.now();
    if (ms <= 0) { el.innerHTML = `<span style="min-width:auto;padding:8px 14px;font-size:16px">🚀 ¡YA SALIÓ!</span>`; return; }
    const d = Math.floor(ms / 864e5); ms -= d * 864e5; const h = Math.floor(ms / 36e5); ms -= h * 36e5; const m = Math.floor(ms / 6e4); const s = Math.floor((ms - m * 6e4) / 1000);
    el.innerHTML = [[d, "DÍAS"], [h, "HORAS"], [m, "MIN"], [s, "SEG"]].map(([v, l]) => `<span>${String(v).padStart(2, "0")}<i>${l}</i></span>`).join("");
  },
  tabs() {
    const c = this.camp; if (!$("#lnTabs")) return;
    $("#lnTabs").innerHTML = Object.entries(c.missionNames).map(([n, name]) => { const st = c.missions[n]?.status || "pendiente"; return `<button class="mtab${this.mt === n ? " on" : ""}" data-mt="${n}"><span class="n">${n === "5" ? "FINAL" : "MISIÓN " + n}</span><b>${escH(name)}</b><span class="s ${st}">${st === "lista" ? '<i class="ti ti-check"></i> ' : ""}${MST[st] || st}</span></button>`; }).join("");
    const b = $("[data-run]"); if (b) { const st = c.missions[this.mt]?.status; b.disabled = !!c.running || st === "corriendo"; }
  },
  render() {
    const c = this.camp; if (!c) return;
    const open = $("#lnLog")?.open;
    $("#lnCamp").innerHTML = `<div class="card">
      <div class="chead"><div><h3>🚀 ${escH(c.tema)}</h3><small>Lanzamiento: ${escH(rdt(c.fecha, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }))} (hora de RD)${c.publico ? " · " + escH(c.publico) : ""}</small>
        <div class="row" style="margin-top:10px"><button class="btn ghost sm" id="lnEditDate"><i class="ti ti-calendar-cog"></i>Cambiar fecha</button><span id="lnDateBox" hidden class="row"><input class="input" type="datetime-local" id="lnNewDate" value="${escH(String(c.fecha).slice(0, 16))}" style="width:auto"><button class="btn sm primary" id="lnSaveDate">Guardar</button></span><button class="btn ghost sm local-only" id="lnDel"><i class="ti ti-trash"></i>Eliminar</button></div></div>
        <div class="cd" id="lnCd"></div></div>
      <div class="mtabs" id="lnTabs"></div>
      <div id="lnMis"></div>
      <details class="dt" id="lnLog" style="margin-top:16px"><summary>Registro de misiones</summary><div class="in"><pre class="log"></pre></div></details>
    </div>`;
    $("#lnLog pre").textContent = this.logTxt || "Aquí se ve lo que hace cada misión mientras corre.";
    if (open || c.running) $("#lnLog").open = true;
    this.tabs(); this.countdown(); this.mission();
  },
  mission() {
    const c = this.camp, n = this.mt, st = c.missions[n]?.status || "pendiente";
    const runLabel = { 3: "Preparar fuentes", 5: "Armar calendario" }[n] || "Correr misión";
    const err = st === "error" && c.missions[n]?.error ? `<div class="note err"><i class="ti ti-alert-circle"></i><div>${escH(c.missions[n].error)}</div></div>` : "";
    const has = { 1: c.m1, 2: c.m2, 3: c.m3 || c.m2, 4: c.m4, 5: c.m5 }[n];
    $("#lnMis").innerHTML = `<div class="mis-b">
      <div class="row" style="justify-content:space-between"><div><h4 style="font-size:16px">${escH(c.missionNames[n])}</h4><p class="mute small" style="max-width:640px;margin-top:4px">${MHELP[n]}</p></div>
        <button class="btn primary" data-run="${n}" ${c.running || st === "corriendo" ? "disabled" : ""}><i class="ti ti-player-play"></i>${st === "lista" ? "Volver a correr" : runLabel}</button></div>
      ${err}${has || n === "3" ? this["m" + n](c) : `<div class="empty" style="padding:26px"><i class="ti ti-rocket"></i><b>Misión sin correr</b><p>Dale a <b>${runLabel}</b>. Verás el avance en el registro de abajo.</p></div>`}</div>`;
  },
  m1(c) {
    const m = c.m1;
    return `<div class="note info"><i class="ti ti-info-circle"></i><div>${m.total} frases reales del autocompletado de YouTube. El nivel es relativo (alta / media / baja): YouTube no da números de búsquedas y aquí no se inventan.</div></div>
      ${(m.grupos || []).map((g) => `<div class="grp"><b>${escH((g.emoji ? g.emoji + " " : "") + g.tema)}</b>${g.frases.map((f) => `<span class="pill" data-copy="${escH(f.frase)}" title="Copiar">${escH(f.frase)} <span class="lvl ${escH(f.nivel)}">${escH(f.nivel)}</span></span>`).join("")}</div>`).join("")}
      <div class="fbox"><h4>Las ${m.clave.length} frases clave ${cpBtn(m.clave.map((f) => f.frase).join("\n"), " Copiar todas")}</h4><div class="rows">${m.clave.map((f, i) => `<div class="rw"><span class="k">${i + 1}</span><div class="t">${escH(f.frase)}</div><span class="lvl ${escH(f.nivel)}">${escH(f.nivel)}</span>${cpBtn(f.frase)}</div>`).join("")}</div></div>`;
  },
  m2(c) {
    const m = c.m2, f = m.formula;
    return `${f ? `<div class="f2">
        <div class="fbox"><h4>Ganchos que funcionan</h4><ul>${(f.ganchos || []).map((g) => `<li>${escH(g)}</li>`).join("")}</ul></div>
        <div class="fbox"><h4>Cómo son los títulos</h4><ul>${["palabras", "mayusculas", "emojis", "numeros"].filter((k) => f.titulos?.[k]).map((k) => `<li>${escH(f.titulos[k])}</li>`).join("")}</ul>${(f.titulos?.ejemplos || []).length ? `<div class="mute small" style="margin-top:6px">Ej.: ${f.titulos.ejemplos.map(escH).join(" · ")}</div>` : ""}</div>
        <div class="fbox"><h4>Duración ideal</h4>${f.duracion?.shorts ? `<div><b>Shorts:</b> ${escH(f.duracion.shorts)}</div>` : ""}${f.duracion?.largos ? `<div><b>Largos:</b> ${escH(f.duracion.largos)}</div>` : ""}</div>
        <div class="fbox"><h4>Texto de portadas</h4><ul>${(f.portadas || []).map((g) => `<li>${escH(g)}</li>`).join("")}</ul></div>
      </div>${f.resumen ? `<div class="fbox"><h4>La fórmula en una frase</h4>${escH(f.resumen)}</div>` : ""}` : ""}
      <div class="fbox"><h4>Referencias · top ${m.top.length} por vistas al día</h4><div class="rows">${m.top.map((v, i) => `<div class="rw"><span class="k">${i + 1}</span><div class="t"><a href="${escH(v.url)}" target="_blank" rel="noopener">${escH(v.title)}</a><small>${escH(v.channel)} · ${nfmt(v.views)} vistas · ${v.perDay != null ? nfmt(v.perDay) + "/día" : "fecha ?"} · ${fmt(v.duration || 0)}</small></div><span class="badge2 ${v.short ? "short" : ""}">${v.short ? "Short" : "Largo"}</span></div>`).join("")}</div></div>`;
  },
  m3(c) {
    const fuentes = c.m3?.fuentes || (c.m2 ? (c.m2.videos || []).filter((v) => !v.short && v.duration >= 90).slice(0, 20) : []);
    const ready = (c.clips || []).filter((x) => x.ready);
    return `${fuentes.length ? `<div class="fbox"><h4>Videos largos para sacar clips</h4><div class="rows">${fuentes.map((v) => `<div class="rw"><div class="t"><a href="${escH(v.url)}" target="_blank" rel="noopener">${escH(v.title)}</a><small>${escH(v.channel)} · ${fmt(v.duration || 0)} · ${nfmt(v.views)} vistas</small></div><button class="btn sm" data-src="${escH(v.url)}" data-title="${escH(v.title)}"><i class="ti ti-scissors"></i><span class="hide-sm">Sacar clips</span></button></div>`).join("")}</div></div>`
        : `<div class="note"><i class="ti ti-info-circle"></i><div>${c.m2 ? "La búsqueda no trajo videos largos." : "Corre primero la Misión 2: de ahí salen los tráilers, análisis y directos para sacar clips."} También puedes pegar tu propio link.</div></div>`}
      <div class="urlbar"><i class="ti ti-link"></i><input id="lnSrc" type="url" placeholder="…o pega otro link (tráiler, podcast, directo grabado)" spellcheck="false"><button class="btn" id="lnSrcGo"><i class="ti ti-scissors"></i>Sacar clips</button></div>
      ${(c.jobs || []).length ? `<p class="mute small">${plural(c.jobs.length, "video enviado", "videos enviados")} con esta campaña · ${plural(ready.length, "clip listo", "clips listos")}.</p>` : ""}
      ${(c.clips || []).length ? `<div class="cgrid">${c.clips.map((x) => CS.clipCard(x, { id: x.jobId, title: x.source }, { source: true })).join("")}</div>` : ""}`;
  },
  m4(c) {
    const m = c.m4;
    return `<div class="fbox"><h4>${m.titulos.length} títulos listos ${cpBtn(m.titulos.join("\n"), " Copiar todos")}</h4><div class="rows">${m.titulos.map((t, i) => `<div class="rw"><span class="k">${i + 1}</span><div class="t">${escH(t)}</div>${cpBtn(t)}</div>`).join("")}</div></div>
      <div class="f2">${[["amplio", "Amplio"], ["nicho", "Nicho"], ["local", "Local RD / Latam"]].map(([k, l]) => `<div class="fbox"><h4>Hashtags · ${l} ${cpBtn((m.hashtags[k] || []).join(" "), " Copiar")}</h4>${escH((m.hashtags[k] || []).join(" "))}</div>`).join("")}</div>
      ${m.portadas.length ? `<div class="fbox"><h4>Texto de portada de cada clip (ya va en su .jpg)</h4><div class="rows">${m.portadas.map((p) => `<div class="rw"><div class="t">${escH(p.texto)}<small>${escH(p.title)}</small></div>${cpBtn(p.texto)}</div>`).join("")}</div></div>` : `<div class="note"><i class="ti ti-info-circle"></i><div>Cuando haya clips de la campaña, vuelve a correr esta misión para ponerles su portada.</div></div>`}`;
  },
  m5(c) {
    const m = c.m5, days = [...new Set((m.calendario || []).map((i) => i.at.slice(0, 10)))];
    return `<div class="fbox"><h4>Calendario de publicación (hora de RD)</h4><div class="rows">${m.calendario.map((i) => `<div class="rw"><div class="t"><b>${escH(i.label)}</b> · ${escH(i.slot)}<small>${escH(i.title)}${i.tipo ? " · " + escH(i.tipo) : ""}</small></div>${new Date(i.at) < Date.now() ? '<span class="badge2">pasó</span>' : ""}</div>`).join("")}</div></div>
      <div class="row"><select class="input" id="lnDay" style="width:auto">${days.map((d) => `<option value="${d}">${escH(rdt(d + "T12:00:00-04:00", { weekday: "long", day: "numeric", month: "long" }))}</option>`).join("")}</select>
        <button class="btn primary" id="lnPkg"><i class="ti ti-package"></i>Paquete del día</button><button class="btn ghost local-only" id="lnOpen"><i class="ti ti-folder-open"></i>Abrir carpeta</button></div>
      <p class="mute small" id="lnPkgMsg">El paquete es una carpeta con los clips en orden (01_, 02_…), sus portadas y un publicar.txt con la hora, el título, la descripción y los hashtags. Cuando llegue la hora de cada clip, ClipSphere te avisa (con la app abierta). Nunca publica solo.</p>`;
  },
  async clipsFor(url, title) {
    const c = this.camp, cfg = CS.cfg || {};
    const options = { module: "vod", campaign: c.id, language: c.idioma || cfg.language || "es", focus: "todo", minSeconds: cfg.minSeconds, maxSeconds: cfg.maxSeconds, maxHeight: cfg.maxHeight };
    try {
      const { id } = await api("/api/jobs", { method: "POST", body: { url, title, options } });
      toast("Sacando clips para la campaña 🚀", 2500); CS.jobs.st.delete(id);
      CS.go(`#/crear/${encodeURIComponent(id)}`);
    } catch (err) { toast(err.message, 4000, "err"); }
  },
  async onClick(e) {
    const c = this.camp; if (!c) return;
    const t = e.target.closest("[data-mt]"); if (t) { this.mt = t.dataset.mt; this.tabs(); this.mission(); return; }
    const r = e.target.closest("[data-run]");
    if (r) {
      r.disabled = true; $("#lnLog").open = true;
      try { await api(`/api/campaigns/${encodeURIComponent(c.id)}/mission/${r.dataset.run}`, { method: "POST" }); c.running = r.dataset.run; c.missions[r.dataset.run] = { status: "corriendo" }; this.tabs(); toast("Misión en marcha 🚀"); }
      catch (err) { r.disabled = false; toast(err.message, 4000, "err"); }
      return;
    }
    const src = e.target.closest("[data-src]"); if (src) return this.clipsFor(src.dataset.src, src.dataset.title);
    if (e.target.closest("#lnSrcGo")) { const u = $("#lnSrc").value.trim(); if (!/^https?:\/\//.test(u)) return toast("Pega un link válido (https://…)", 2500, "err"); return this.clipsFor(u, u); }
    if (e.target.closest("#lnPkg")) {
      const b = $("#lnPkg"); b.disabled = true; b.classList.add("busy"); $("#lnPkgMsg").textContent = "Armando el paquete…";
      try { const p = await api(`/api/campaigns/${encodeURIComponent(c.id)}/package`, { method: "POST", body: { day: $("#lnDay").value } }); $("#lnPkgMsg").innerHTML = `✅ Paquete del ${escH(p.day)}: <b>${p.clips} clips</b> en orden, con portadas y publicar.txt.${p.folder ? `<br><span class="mono small">${escH(p.folder)}</span>` : " Ábrelo en la laptop (carpeta _campanas)."}`; toast("Paquete listo 📦"); }
      catch (err) { $("#lnPkgMsg").textContent = err.message; }
      finally { b.disabled = false; b.classList.remove("busy"); }
      return;
    }
    if (e.target.closest("#lnOpen")) return api(`/api/campaigns/${encodeURIComponent(c.id)}/open`, { method: "POST", body: { day: $("#lnDay")?.value } }).then(() => toast("Abriendo la carpeta en la laptop"), (err) => toast(err.message, 3000, "err"));
    if (e.target.closest("#lnEditDate")) { $("#lnDateBox").hidden = !$("#lnDateBox").hidden; return; }
    if (e.target.closest("#lnSaveDate")) {
      try { this.camp = await api(`/api/campaigns/${encodeURIComponent(c.id)}`, { method: "PATCH", body: { fecha: $("#lnNewDate").value } }); this.render(); this.loadList(); toast("Fecha cambiada. Si ya tenías calendario, vuelve a correr la Misión final.", 4000); }
      catch (err) { toast(err.message, 4000, "err"); }
      return;
    }
    if (e.target.closest("#lnDel")) {
      if (!(await CS.confirm({ title: `¿Eliminar la campaña «${c.tema}»?`, text: "Se borran sus misiones, el calendario y los paquetes. Los clips siguen en tu biblioteca y en el historial." }))) return;
      try { await api(`/api/campaigns/${encodeURIComponent(c.id)}`, { method: "DELETE" }); this.closeES(); this.camp = null; CS.ls.del("cs_camp"); toast("Campaña eliminada"); CS.go("#/lanzamientos"); }
      catch (err) { toast(err.message, 4000, "err"); }
    }
  },
});
