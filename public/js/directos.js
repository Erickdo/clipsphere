// ClipSphere © 2026 NexTech360 (Erick Ramírez). Directos: vigilar transmisiones en vivo y sacar clips mientras pasan.
"use strict";
CS.view("directos", {
  title: "Directos", sub: "Vigila transmisiones en vivo y saca clips mientras pasan",
  mount(el) {
    el.innerHTML = `
      <div class="grid2">
        <div class="card">
          <div class="card-h"><h3><i class="ti ti-broadcast"></i>Agregar transmisión</h3><span class="sub">YouTube, Kick, Twitch, TikTok, Facebook…</span></div>
          <form id="lvForm" class="stack" style="gap:12px" autocomplete="off">
            <div class="urlbar"><i class="ti ti-link"></i><input id="lvUrl" type="url" inputmode="url" placeholder="Link del directo (o de la repetición de uno que ya terminó)" spellcheck="false" required></div>
            <div class="fields">
              <label class="field">Vigilar<select id="lvMin"><option value="0">Hasta que termine (máx. 12 h)</option><option value="30">30 min</option><option value="60">1 hora</option><option value="120">2 horas</option><option value="240">4 horas</option></select></label>
              <label class="field">Qué buscar<select id="lvFocus"><option value="todo">Todo lo viral</option><option value="peleas">Peleas y discusiones</option><option value="reality">Reality</option><option value="gta">Streamers (GTA, salseo, relajo)</option></select></label>
            </div>
            <div class="row"><button class="btn primary" id="lvGo"><i class="ti ti-player-record"></i>Vigilar directo</button><button type="button" class="btn ghost" id="lvSave"><i class="ti ti-bookmark-plus"></i>Guardar como fuente</button></div>
            <div id="lvWarn"></div>
          </form>
        </div>
        <div class="stack">
          <div class="card">
            <div class="card-h"><h3><i class="ti ti-bookmarks"></i>Fuentes guardadas</h3><span class="sub">en este navegador</span></div>
            <div class="list" id="lvSources"></div>
          </div>
          <div class="card">
            <div class="card-h"><h3><i class="ti ti-clock-play"></i>Intervalo de análisis</h3></div>
            <div class="row" style="align-items:flex-end">
              <label class="field" style="flex:1 1 200px">Revisar lo nuevo del directo cada<select id="lvScan"><option value="2">2 minutos</option><option value="3">3 minutos</option><option value="5">5 minutos (recomendado)</option><option value="10">10 minutos</option><option value="15">15 minutos</option><option value="30">30 minutos</option></select></label>
              <button class="btn local-only" id="lvScanSave"><i class="ti ti-device-floppy"></i>Guardar</button>
            </div>
            <p class="mute small" style="margin-top:8px">Cada intervalo ClipSphere transcribe lo nuevo y busca momentos; cuando encuentra uno, el clip sale al momento. Un intervalo más corto saca los clips antes pero usa más la PC.</p>
          </div>
        </div>
      </div>
      <div id="lvJob" style="margin-top:16px"></div>
      <div class="card" id="lvMoments" hidden><div class="card-h"><h3><i class="ti ti-target-arrow"></i>Momentos detectados en este directo</h3><span class="sub" id="lvMomN"></span></div><div class="list" id="lvMomList"></div></div>
      <div class="card"><div class="card-h"><h3><i class="ti ti-history"></i>Historial de transmisiones</h3><span class="sub" id="lvHistN"></span></div><div class="list" id="lvHist"></div></div>`;
    this.panel = new CS.JobPanel($("#lvJob", el), "live");
    $("#lvForm", el).onsubmit = (e) => { e.preventDefault(); this.start($("#lvUrl").value.trim()); };
    $("#lvSave", el).onclick = () => this.saveSource($("#lvUrl").value.trim());
    $("#lvSources", el).onclick = (e) => {
      const w = e.target.closest("[data-watch]"); if (w) return this.start(w.dataset.watch);
      const d = e.target.closest("[data-del]"); if (d) { const l = this.sources().filter((x) => x.url !== d.dataset.del); CS.ls.set("cs_sources", JSON.stringify(l)); this.renderSources(); toast("Fuente quitada"); }
    };
    $("#lvScanSave", el).onclick = async () => {
      const b = $("#lvScanSave"); b.disabled = true;
      try { await api("/api/config", { method: "POST", body: { liveScanMinutes: +$("#lvScan").value } }); await CS.loadCfg(); toast("Intervalo guardado: se usa en los próximos directos"); }
      catch (e) { toast(e.message, 3500, "err"); } finally { b.disabled = false; }
    };
    CS.on("jobs", () => { if (!el.hidden) this.hist(); });
    CS.on("job", ({ s, e }) => { if (s.id === this.panel.id && ["plan", "clip", "done"].includes(e?.type)) this.moments(); });
    CS.on("cfg", (c) => { if (c.liveScanMinutes) $("#lvScan").value = [...$("#lvScan").options].some((o) => +o.value === +c.liveScanMinutes) ? String(c.liveScanMinutes) : "5"; });
  },
  sources() { try { return JSON.parse(CS.ls.get("cs_sources", "[]")) || []; } catch { return []; } },
  saveSource(url) {
    if (!/^https?:\/\//.test(url)) return toast("Pega primero el link del canal o del directo", 3000, "err");
    let name = url; try { const u = new URL(url); name = `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`; } catch {}
    const l = this.sources().filter((x) => x.url !== url); l.unshift({ url, name, at: new Date().toISOString() });
    CS.ls.set("cs_sources", JSON.stringify(l.slice(0, 30))); this.renderSources(); toast("Fuente guardada");
  },
  renderSources() {
    const l = this.sources();
    $("#lvSources").innerHTML = l.length ? l.map((s) => `<div class="li"><span class="ic"><i class="ti ti-${/kick/.test(s.url) ? "brand-kick" : /twitch/.test(s.url) ? "brand-twitch" : /tiktok/.test(s.url) ? "brand-tiktok" : /facebook|fb\./.test(s.url) ? "brand-facebook" : /youtu/.test(s.url) ? "brand-youtube" : "broadcast"}"></i></span><div class="t"><b>${escH(s.name)}</b><small>${escH(s.url)}</small></div><button class="btn sm" data-watch="${escH(s.url)}"><i class="ti ti-player-record"></i>Vigilar</button><button class="icon-btn" data-del="${escH(s.url)}" title="Quitar"><i class="ti ti-trash"></i></button></div>`).join("")
      : `<p class="mute small">Guarda los canales que vigilas seguido (por ejemplo kick.com/tu-streamer) para lanzarlos con un clic cuando estén en vivo.</p>`;
  },
  async start(url) {
    if (!/^https?:\/\//.test(url)) return this.warn("Pega un link válido (https://…)");
    const options = { module: "live", liveMinutes: $("#lvMin").value, focus: $("#lvFocus").value, language: CS.cfg.language || "es", minSeconds: CS.cfg.minSeconds, maxSeconds: CS.cfg.maxSeconds, maxHeight: CS.cfg.maxHeight };
    if (options.focus === "gta") { options.minSeconds = 25; options.maxSeconds = 50; }
    if (options.focus === "reality") { options.minSeconds = 20; options.maxSeconds = 60; }
    CS.ls.set("cs_liveMin", options.liveMinutes); CS.ls.set("cs_focus_live", options.focus);
    const b = $("#lvGo"); b.disabled = true; b.classList.add("busy");
    try {
      const { id } = await api("/api/jobs", { method: "POST", body: { url, options } });
      $("#lvUrl").value = ""; this.warn(""); CS.jobs.st.delete(id); toast("Vigilando el directo…");
      CS.go(`#/directos/${encodeURIComponent(id)}`);
    } catch (e) { this.warn(e.message); }
    finally { b.disabled = false; b.classList.remove("busy"); }
  },
  warn(m) { $("#lvWarn").innerHTML = m ? `<div class="note err"><i class="ti ti-alert-circle"></i><div>${escH(m)}</div></div>` : ""; },
  moments() {
    const m = this.panel.m, cl = (m?.plan?.clips || []);
    $("#lvMoments").hidden = !cl.length;
    if (!cl.length) return;
    $("#lvMomN").textContent = plural(cl.length, "momento", "momentos");
    $("#lvMomList").innerHTML = [...cl].sort((a, b) => a.start - b.start).map((c) => `<div class="li" data-job="${escH(m.id)}" data-clip="${escH(c.id)}"><span class="ic mono" style="font-size:12px;width:62px">${escH((c.startTimestamp || fmt(c.start)).slice(0, 8))}</span><div class="t"><b style="white-space:normal">${escH(c.moment || c.hook || c.title)}</b><small>${escH(c.category || c.label || "")} · ${fmt(CS.dur(c))}${CS.score(c) ? ` · ${CS.score(c)}/100` : ""}</small></div>${c.status === "ok" ? `<button class="btn sm" data-act="play"><i class="ti ti-player-play"></i>Ver</button>` : `<span class="badge">renderizando</span>`}</div>`).join("");
  },
  hist() {
    const l = (CS.jobs.list || []).filter((j) => j.module === "live");
    $("#lvHistN").textContent = l.length ? plural(l.length, "transmisión", "transmisiones") : "";
    $("#lvHist").innerHTML = l.length ? l.map((j) => `<a class="li" href="#/directos/${encodeURIComponent(j.id)}"><span class="ic" style="color:${j.onAir ? "var(--live)" : "var(--tx2)"}"><i class="ti ti-broadcast"></i></span><div class="t"><b>${escH(j.title)}</b><small>${fdate(j.createdAt)} · ${plural(j.clips || 0, "clip", "clips")}</small></div>${j.onAir ? '<span class="badge live">EN VIVO</span>' : `<span class="st ${j.status}">${{ done: "Terminado", running: "En proceso", queued: "En cola", error: "Con error", interrumpido: "Sin terminar" }[j.status] || j.status}</span>`}</a>`).join("")
      : `<div class="empty" style="padding:24px"><i class="ti ti-broadcast-off"></i><b>Todavía no has vigilado ningún directo</b><p>Pega el link de un directo en vivo arriba.</p></div>`;
  },
  async show(params) {
    $("#lvMin").value = CS.ls.get("cs_liveMin", "0"); $("#lvFocus").value = CS.ls.get("cs_focus_live", "todo");
    if (CS.cfg.liveScanMinutes) CS.emit("cfg", CS.cfg);
    this.renderSources();
    const list = await CS.jobs.poll(); this.hist();
    let id = params[0];
    if (!id) { const r = (list || []).find((j) => (j.status === "running" || j.status === "queued") && j.module === "live"); id = r?.id || (this.panel.id || null); }
    if (id) { if (id !== this.panel.id || !this.panel.m) await this.panel.load(id); this.moments(); }
    else { $("#lvJob").innerHTML = `<div class="card empty"><i class="ti ti-antenna"></i><b>No hay ningún directo en vigilancia</b><p>Cuando vigiles uno, aquí verás si está EN VIVO, cuánto se ha grabado, los momentos que detecta y los clips que salen.</p></div>`; $("#lvMoments").hidden = true; }
  },
});
