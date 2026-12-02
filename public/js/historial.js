// ClipSphere © 2026 NexTech360 (Erick Ramírez). Historial: todos los trabajos (GET /api/jobs) con búsqueda,
// filtros por estado, tipo y fecha, y las mismas acciones de siempre: ver, reintentar, abrir carpeta y eliminar.
"use strict";
const HST = { done: "Terminado", running: "En proceso", queued: "En cola", error: "Con error", interrumpido: "Sin terminar" };
CS.view("historial", {
  title: "Historial", sub: "Todos tus trabajos anteriores",
  mount(el) {
    el.innerHTML = `
      <div class="toolbar">
        <div class="search"><i class="ti ti-search"></i><input class="input" id="hsQ" type="search" placeholder="Buscar por título o canal…" autocomplete="off"></div>
        <select class="input" id="hsSt" aria-label="Estado"><option value="">Todos los estados</option><option value="done">Terminados</option><option value="run">En proceso o en cola</option><option value="error">Con error</option><option value="interrumpido">Sin terminar</option></select>
        <select class="input" id="hsMod" aria-label="Tipo"><option value="">Videos y directos</option><option value="vod">Solo videos</option><option value="live">Solo directos</option></select>
        <select class="input" id="hsDate" aria-label="Fecha"><option value="">Cualquier fecha</option><option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option></select>
        <select class="input" id="hsSort" aria-label="Ordenar"><option value="new">Más recientes</option><option value="old">Más antiguos</option><option value="clips">Más clips</option></select>
      </div>
      <p class="mute small" id="hsCount" style="margin:-6px 0 12px"></p>
      <div id="hsOut"></div>`;
    for (const id of ["hsSt", "hsMod", "hsDate", "hsSort"]) $("#" + id, el).onchange = () => this.render();
    let t; $("#hsQ", el).oninput = () => { clearTimeout(t); t = setTimeout(() => this.render(), 150); };
    $("#hsOut", el).addEventListener("click", (e) => this.onClick(e));
    CS.on("jobs", (l) => { this.list = l; if (!el.hidden) this.render(); });
  },
  async show(params) {
    if (params[0] && HST[params[0]]) $("#hsSt").value = params[0];
    if (!this.list) $("#hsOut").innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Cargando el historial…</div>`;
    this.list = await CS.jobs.poll();
    this.render();
  },
  rows() {
    const q = String($("#hsQ").value || "").trim().toLowerCase(), st = $("#hsSt").value, mod = $("#hsMod").value, days = +$("#hsDate").value;
    let l = [...(this.list || [])];
    if (q) l = l.filter((j) => `${j.title} ${j.creator || ""}`.toLowerCase().includes(q));
    if (st === "run") l = l.filter((j) => j.status === "running" || j.status === "queued"); else if (st) l = l.filter((j) => j.status === st);
    if (mod) l = l.filter((j) => (j.module === "live" ? "live" : "vod") === mod);
    if (days) { const from = days === 1 ? new Date().setHours(0, 0, 0, 0) : Date.now() - days * 864e5; l = l.filter((j) => new Date(j.createdAt) >= from); }
    const s = $("#hsSort").value;
    l.sort(s === "old" ? (a, b) => new Date(a.createdAt) - new Date(b.createdAt) : s === "clips" ? (a, b) => (b.clips || 0) - (a.clips || 0) : (a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return l;
  },
  render() {
    if (!this.list) return;
    const l = this.rows();
    $("#hsCount").textContent = l.length === this.list.length ? plural(l.length, "trabajo", "trabajos") : `${l.length} de ${plural(this.list.length, "trabajo", "trabajos")}`;
    if (!this.list.length) { $("#hsOut").innerHTML = `<div class="card empty"><i class="ti ti-history"></i><b>Todavía no hay trabajos</b><p>Cada video o directo que proceses queda aquí, con sus clips, para verlo, reintentarlo o eliminarlo.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a></div>`; return; }
    if (!l.length) { $("#hsOut").innerHTML = `<div class="card empty"><i class="ti ti-filter-off"></i><b>Ningún trabajo coincide</b><p>Quita algún filtro o cambia la búsqueda.</p></div>`; return; }
    $("#hsOut").innerHTML = `<div class="card" style="padding:0;overflow:hidden"><table class="table"><thead><tr><th>Video</th><th>Tipo</th><th>Fecha</th><th>Clips</th><th>Estado</th><th style="text-align:right">Acciones</th></tr></thead><tbody>${l.map((j) => {
      const live = j.module === "live", run = j.status === "running" || j.status === "queued";
      const href = `#/${live ? "directos" : "crear"}/${encodeURIComponent(j.id)}`;
      return `<tr data-id="${escH(j.id)}">
        <td class="t" data-l="Video"><b><a href="${href}" style="text-decoration:none">${escH(j.title)}</a></b><small>${escH(j.creator || "")}${j.error && j.status !== "done" ? `${j.creator ? " · " : ""}<span style="color:var(--err)">${escH(String(j.error).slice(0, 120))}</span>` : ""}</small></td>
        <td data-l="Tipo">${live ? `<span class="badge${j.onAir ? " live" : ""}"><i class="ti ti-broadcast"></i>${j.onAir ? "EN VIVO" : "Directo"}</span>` : `<span class="badge"><i class="ti ti-video"></i>Video</span>`}</td>
        <td data-l="Fecha" class="mono small">${escH(fdate(j.createdAt, { dateStyle: "short", timeStyle: "short" }))}</td>
        <td data-l="Clips" class="mono">${j.status === "done" ? j.clips || 0 : `${j.ready || 0}/${j.clips || 0}`}</td>
        <td data-l="Estado"><span class="st ${escH(j.status)}">${HST[j.status] || escH(j.status)}</span></td>
        <td><div class="acts row" style="justify-content:flex-end;gap:6px">
          <a class="btn ghost sm" href="${href}" title="Ver resultados"><i class="ti ti-eye"></i>Ver</a>
          ${!run && j.status !== "done" ? `<button class="btn sm" data-a="retry" title="Reintentar"><i class="ti ti-player-play"></i>Reintentar</button>` : ""}
          <button class="icon-btn local-only" data-a="open" title="Abrir carpeta"><i class="ti ti-folder-open"></i></button>
          <button class="icon-btn" data-a="del" title="Eliminar" ${run ? "disabled" : ""}><i class="ti ti-trash"></i></button>
        </div></td></tr>`;
    }).join("")}</tbody></table></div>`;
  },
  async onClick(e) {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const id = b.closest("tr").dataset.id, j = (this.list || []).find((x) => x.id === id); if (!j) return;
    try {
      if (b.dataset.a === "open") { await api(`/api/jobs/${encodeURIComponent(id)}/open`, { method: "POST" }); return toast("Abriendo la carpeta en la laptop"); }
      if (b.dataset.a === "retry") {
        b.disabled = true; b.classList.add("busy");
        const r = await api(`/api/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" });
        CS.jobs.st.delete(r.id); toast("Retomando…");
        return CS.go(`#/${j.module === "live" ? "directos" : "crear"}/${encodeURIComponent(r.id)}`);
      }
      if (b.dataset.a === "del") {
        if (j.status === "running" || j.status === "queued") return toast("Ese trabajo se está procesando. Cancélalo o espera a que termine.", 3500, "err");
        const n = j.clips || 0;
        if (!(await CS.confirm({ title: "¿Eliminar este trabajo?", text: `«${j.title}»${n ? ` y sus ${n} clips` : ""} se borran de esta PC (también otros intentos del mismo video y el video descargado). Si tienes el respaldo activado, queda una copia en la carpeta _papelera del respaldo.` }))) return;
        const out = await api(`/api/jobs/${encodeURIComponent(id)}`, { method: "DELETE" });
        for (const x of out.ids || []) CS.jobs.st.delete(x);
        CS.lib.dirty(); toast("Eliminado"); this.list = await CS.jobs.poll(); this.render();
      }
    } catch (err) { toast(err.message, 4000, "err"); } finally { b.disabled = false; b.classList.remove("busy"); }
  },
});
