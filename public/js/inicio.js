// ClipSphere © 2026 NexTech360 (Erick Ramírez). Inicio: centro de control con datos reales (sin herramientas aquí).
"use strict";
CS.view("inicio", {
  title: "Inicio", sub: "Resumen general de ClipSphere",
  mount(el) {
    el.innerHTML = `
      <div class="vhead">
        <div><h2 id="inHello">Bienvenido a ClipSphere</h2><p id="inDate"></p></div>
        <div class="acts">
          <a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a>
          <a class="btn" href="#/directos"><i class="ti ti-broadcast"></i>Vigilar un directo</a>
          <a class="btn ghost hide-sm" href="#/lanzamientos"><i class="ti ti-rocket"></i>Campaña</a>
        </div>
      </div>
      <div class="kpis" id="inKpis">${'<div class="kpi"><div class="skel" style="width:60%"></div><div class="skel" style="height:28px;margin-top:10px;width:40%"></div></div>'.repeat(4)}</div>
      <div class="split">
        <div class="stack">
          <div class="card"><div class="card-h"><h3><i class="ti ti-activity"></i>Trabajos activos</h3><a class="link" href="#/historial">Historial</a></div><div id="inActive"></div></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-video"></i>Últimos videos procesados</h3><a class="link" href="#/biblioteca/trabajos">Ver todos</a></div><div class="list" id="inRecent"><div class="loading"><i class="ti ti-loader-2"></i>Cargando…</div></div></div>
        </div>
        <div class="stack">
          <div class="card"><div class="card-h"><h3><i class="ti ti-heartbeat"></i>Estado de los servicios</h3><button class="link" id="inSysRe">Comprobar</button></div><div class="svc" id="inSvc"><div class="loading"><i class="ti ti-loader-2"></i>Comprobando…</div></div></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-bell"></i>Actividad reciente</h3></div><div class="list" id="inAct"></div></div>
          <div class="card"><div class="card-h"><h3><i class="ti ti-bolt"></i>Accesos rápidos</h3></div>
            <div class="list">
              <a class="li" href="#/biblioteca"><span class="ic"><i class="ti ti-books"></i></span><div class="t"><b>Biblioteca</b><small>Todos tus clips, portadas y favoritos</small></div><i class="ti ti-chevron-right mute"></i></a>
              <a class="li" href="#/viral"><span class="ic"><i class="ti ti-chart-dots-3"></i></span><div class="t"><b>Inteligencia viral</b><small>Por qué cada momento tiene potencial</small></div><i class="ti ti-chevron-right mute"></i></a>
              <a class="li" href="#/publicaciones"><span class="ic"><i class="ti ti-send"></i></span><div class="t"><b>Publicaciones</b><small>Textos listos por plataforma</small></div><i class="ti ti-chevron-right mute"></i></a>
              <a class="li local-only" href="#/ajustes"><span class="ic"><i class="ti ti-settings"></i></span><div class="t"><b>Ajustes</b><small>Transcripción, render, respaldos…</small></div><i class="ti ti-chevron-right mute"></i></a>
            </div></div>
        </div>
      </div>`;
    el.querySelector("#inSysRe").onclick = () => { this.svc(true); };
    CS.on("jobs", () => { if (!el.hidden) this.active(); });
    CS.on("job", ({ e }) => { if (!el.hidden && ["step", "plan", "clip", "done", "error", "info", "recording"].includes(e?.type)) this.activeSoon(); });
    CS.on("notes", () => { if (!el.hidden) this.acts(); });
    CS.on("lib", () => { if (!el.hidden) { this.kpis(); this.recent(); } });
  },
  async show() {
    const h = new Date().getHours();
    $("#inHello").textContent = `${h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"} 👋`;
    $("#inDate").textContent = `${new Date().toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · Esto es lo que está pasando en ClipSphere.`;
    this.active(); this.acts(); this.svc();
    await CS.lib.load(true).catch((e) => { $("#inRecent").innerHTML = `<div class="note err"><i class="ti ti-alert-circle"></i>${escH(e.message)}</div>`; });
    this.kpis(); this.recent();
  },
  kpis() {
    const jobs = CS.lib.data || [], clips = CS.lib.clips().filter((c) => c.ready);
    const vids = jobs.filter((j) => j.module !== "live" && j.status === "done").length, lives = jobs.filter((j) => j.module === "live").length;
    const scored = clips.filter((c) => CS.score(c) > 0);
    const avg = scored.length ? Math.round(scored.reduce((a, c) => a + CS.score(c), 0) / scored.length) : 0;
    const top = scored.filter((c) => CS.score(c) >= 80).length;
    const week = clips.filter((c) => Date.now() - new Date(c._job.createdAt) < 7 * 864e5).length;
    $("#inKpis").innerHTML = [
      ["ti-movie", "Clips generados", clips.length, week ? `${week} esta semana` : "Ninguno esta semana"],
      ["ti-video", "Videos procesados", vids, `${plural(jobs.filter((j) => j.module !== "live").length, "trabajo", "trabajos")} en total`],
      ["ti-broadcast", "Directos vigilados", lives, lives ? `${plural(jobs.filter((j) => j.module === "live").reduce((a, j) => a + (j.clips?.length || 0), 0), "clip", "clips")} de directos` : "Todavía ninguno"],
      ["ti-flame", "Puntuación media", avg ? `${avg}/100` : "—", top ? `${plural(top, "clip", "clips")} con 80 o más` : "Sin clips puntuados todavía"],
    ].map(([i, k, v, s]) => `<div class="kpi"><div class="k"><i class="ti ${i}"></i>${k}</div><div class="v">${v}</div><div class="s">${escH(s)}</div></div>`).join("");
  },
  recent() {
    const jobs = (CS.lib.data || []).slice(0, 6);
    $("#inRecent").innerHTML = jobs.length ? jobs.map((j) => {
      const c = (j.clips || []).find((x) => x.ready);
      const st = { done: ["ok", "Terminado"], running: ["acc", "En proceso"], queued: ["acc", "En cola"], error: ["err", "Con error"], interrumpido: ["warn", "Sin terminar"] }[j.status] || ["", j.status];
      return `<a class="li" href="#/${j.module === "live" ? "directos" : "crear"}/${encodeURIComponent(j.id)}"><span class="th" style="${c ? `background-image:url('${CS.fileUrl(j.id, c.cover)}')` : ""}">${c ? "" : `<i class="ti ti-${j.module === "live" ? "broadcast" : "video"}"></i>`}</span>
        <div class="t"><b>${escH(j.title)}</b><small>${j.module === "live" ? "Directo · " : ""}${plural(j.clips?.length || 0, "clip", "clips")} · ${ago(j.createdAt)}</small></div><span class="badge ${st[0]}">${st[1]}</span></a>`;
    }).join("") : `<div class="empty"><i class="ti ti-video-plus"></i><b>Todavía no hay videos</b><p>Pega el link de un video largo y ClipSphere saca los mejores momentos en 9:16.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear los primeros clips</a></div>`;
  },
  activeSoon() { clearTimeout(this._t); this._t = setTimeout(() => this.active(), 400); },
  active() {
    const run = CS.jobs.running();
    $("#inActive").innerHTML = run.length ? run.map((j) => {
      const s = CS.jobs.get(j.id) || {}, live = j.module === "live";
      const cur = ["render", "download", "ai", "subs", "info"].map((k) => [k, s.steps?.[k]]).find(([, x]) => x?.status === "run");
      const lbl = { info: "Leyendo el enlace", subs: "Transcribiendo", ai: "Detectando momentos", download: live ? "Grabando" : "Descargando", render: "Generando videos" };
      const ready = (s.plan?.clips || []).filter((c) => c.status === "ok").length, total = s.plan?.clips?.length || 0;
      const pct = cur ? Math.round((cur[1].value || 0) * 100) : 0;
      return `<a class="li" href="#/${live ? "directos" : "crear"}/${encodeURIComponent(j.id)}"><span class="ic" style="color:${live ? "var(--live)" : "var(--acc)"}"><i class="ti ti-${live ? "broadcast" : "loader-2"}" ${live ? "" : 'style="animation:spin 1.2s linear infinite"'}></i></span>
        <div class="t"><b>${escH(s.info?.title || j.title)}</b><small>${j.status === "queued" ? "En cola" : cur ? `${lbl[cur[0]]}${cur[1].detail ? " · " + escH(cur[1].detail) : ""}` : "En proceso"}${total ? ` · ${ready}/${total} clips` : ""}</small>${cur && pct ? `<div class="bar" style="margin-top:7px"><i style="width:${pct}%"></i></div>` : ""}</div>${live && s.recording ? '<span class="badge live">EN VIVO</span>' : ""}</a>`;
    }).join("") : `<div class="row" style="padding:6px 2px;color:var(--mute);font-size:14px"><i class="ti ti-circle-check" style="color:var(--ok);font-size:18px"></i>No hay trabajos en curso. <a class="link" href="#/crear">Crear clips</a></div>`;
  },
  acts() {
    const list = CS.notes.slice(0, 6);
    $("#inAct").innerHTML = list.length ? list.map((x) => `<a class="li" href="${escH(x.href || "#/inicio")}"><span class="ic"><i class="ti ${NICON[x.kind] || NICON.info}" style="color:var(--${x.kind === "err" ? "err" : x.kind === "ok" ? "ok" : x.kind === "warn" ? "warn" : "info"})"></i></span><div class="t"><b style="white-space:normal">${escH(x.text)}</b><small>${ago(x.at)}</small></div></a>`).join("")
      : `<p class="mute small" style="padding:4px 2px">Aquí aparecen los trabajos que terminan, los errores y los avisos de tus campañas (en este navegador).</p>`;
  },
  async svc(force) {
    const box = $("#inSvc");
    if (force) box.innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Comprobando…</div>`;
    const [sys, bk, up, lan] = await Promise.all([CS.refreshSys(), CS.remote ? null : api("/api/backup").catch(() => null), force || !CS.sys.update ? CS.checkUpdate() : CS.sys.update, CS.remote ? null : api("/api/lan").catch(() => null)]);
    const c = sys.check, row = (kind, name, sub) => `<div class="s"><span class="dot ${kind}"></span><div class="t">${name}<small>${sub}</small></div></div>`;
    const rows = [];
    if (!c) rows.push(row("err", "Servidor de ClipSphere", "No responde. ¿Sigue abierta la ventana negra?"));
    else {
      rows.push(row("ok", "Motor local de momentos", "Gratis, sin claves: elige los clips en tu PC"));
      rows.push(row(c.tools.ytdlp ? "ok" : "err", "Descargador (yt-dlp)", c.tools.ytdlp ? "Instalado · se actualiza solo al abrir" : "Falta: cierra ClipSphere y ejecuta instalar.bat"));
      rows.push(row(c.tools.ffmpeg ? "ok" : "err", "Video y audio (ffmpeg)", c.tools.ffmpeg ? "Instalado" : "Falta: cierra ClipSphere y ejecuta instalar.bat"));
      rows.push(row(c.hasGroq ? "ok" : c.tools.whisper ? "ok" : "warn", "Transcripción", c.hasGroq ? "Con clave en la nube (Deepgram o Groq)" : c.tools.whisper ? "Whisper en tu PC (gratis, más lento)" : "Para videos sin subtítulos falta Whisper: ejecuta instalar.bat"));
      { const am = c.audioModel || {}; rows.push(row(!am.enabled ? "" : am.state === "fail" ? "warn" : "ok", "Sonidos con IA local", !am.enabled ? "Apagado (Ajustes → Motor)" : am.state === "fail" ? `No disponible: ${escH(am.error || "")}. Se sigue sin él.` : am.state === "ok" ? "Risas, gritos, aplausos y llanto · funcionando" : "Se prepara solo con el primer video")); }
      if (!c.fontOk) rows.push(row("warn", "Fuente de los subtítulos", "No encuentro el archivo: revisa Ajustes → Subtítulos"));
    }
    if (bk) rows.push(row(!bk.enabled || !bk.dir || bk.error ? "warn" : "ok", "Respaldo automático", !bk.enabled ? "Desactivado" : !bk.dir ? "No encontré OneDrive ni Google Drive" : bk.error ? "Último intento falló" : bk.last ? `Al día · ${ago(bk.last.at)}` : "Pendiente del primer respaldo"));
    if (up && !up.error) rows.push(row(up.available ? "warn" : "ok", "Actualizaciones", up.available ? `Hay versión nueva: v${escH(up.latest)}` : `Al día · v${escH(up.current || "")}`));
    else if (up?.error) rows.push(row("", "Actualizaciones", "No pude revisar (¿sin internet?)"));
    if (lan) rows.push(row(lan.urls?.length ? "ok" : "warn", "Acceso desde el móvil", lan.urls?.length ? `${escH(lan.urls[0])} · código ${escH(lan.code)}` : "Sin red Wi-Fi detectada"));
    box.innerHTML = rows.join("");
  },
});
