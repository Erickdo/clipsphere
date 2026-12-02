// ClipSphere © 2026 NexTech360 (Erick Ramírez). Biblioteca: todos los materiales generados, leídos de los trabajos
// que ya existen (GET /api/library). No copia ni duplica videos: muestra y descarga los mismos archivos.
"use strict";
const LTABS = [["todos", "Todos los clips", "ti-movie"], ["favoritos", "Favoritos", "ti-star"], ["portadas", "Portadas", "ti-photo"], ["originales", "Videos originales", "ti-video"], ["exportados", "Exportados", "ti-package-export"], ["trabajos", "Trabajos anteriores", "ti-folders"]];
const libNorm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

CS.view("biblioteca", {
  title: "Biblioteca", sub: "Todos tus clips, portadas y trabajos",
  mount(el) {
    el.innerHTML = `
      <div class="tabs" id="lbTabs" style="margin-bottom:16px">${LTABS.map(([k, n, i]) => `<a href="#/biblioteca/${k}" data-t="${k}"><i class="ti ${i}"></i>${n}<span class="cnt" data-n="${k}"></span></a>`).join("")}</div>
      <div class="toolbar" id="lbTools">
        <div class="search"><i class="ti ti-search"></i><input class="input" id="lbQ" type="search" placeholder="Buscar por título, gancho, hashtag, persona…" autocomplete="off"></div>
        <select class="input" id="lbMod" aria-label="Origen"><option value="">Videos y directos</option><option value="vod">Solo videos</option><option value="live">Solo directos</option></select>
        <select class="input" id="lbGrp" aria-label="Tipo de momento"><option value="">Todos los momentos</option>${Object.entries(CS.GROUPS).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join("")}</select>
        <select class="input" id="lbMin" aria-label="Puntuación mínima"><option value="0">Cualquier puntuación</option><option value="60">60 o más</option><option value="70">70 o más</option><option value="80">80 o más</option><option value="90">90 o más</option></select>
        <select class="input" id="lbSort" aria-label="Ordenar"><option value="new">Más recientes</option><option value="score">Mayor puntuación</option><option value="dur">Más cortos</option><option value="title">Título (A–Z)</option></select>
        <div class="seg" id="lbView" role="group" aria-label="Vista"><button data-v="grid" title="Cuadrícula"><i class="ti ti-layout-grid"></i></button><button data-v="list" title="Lista"><i class="ti ti-list"></i></button></div>
      </div>
      <p class="mute small" id="lbCount" style="margin:-6px 0 12px"></p>
      <div id="lbOut"></div>`;
    for (const id of ["lbMod", "lbGrp", "lbMin", "lbSort"]) $("#" + id, el).onchange = () => { this.limit = 60; this.render(); };
    let t; $("#lbQ", el).oninput = () => { clearTimeout(t); t = setTimeout(() => { this.limit = 60; this.render(); }, 150); };
    $("#lbView", el).onclick = (e) => { const b = e.target.closest("[data-v]"); if (b) { this.mode = b.dataset.v; CS.ls.set("cs_libview", this.mode); this.render(); } };
    el.addEventListener("click", (e) => { if (e.target.closest("#lbMore")) { this.limit += 60; this.render(); } });
    CS.on("lib", () => { if (!el.hidden) this.render(); });
    CS.on("favs", () => { if (!el.hidden && this.t === "favoritos") this.render(); });
  },
  async show(params) {
    this.t = LTABS.some(([k]) => k === params[0]) ? params[0] : "todos";
    this.mode = this.mode || CS.ls.get("cs_libview", "grid"); this.limit = 60;
    CS.setHead("Biblioteca", LTABS.find(([k]) => k === this.t)[1]);
    $("#lbOut").innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Cargando la biblioteca…</div>`;
    try { await CS.lib.load(true); } catch (e) { $("#lbOut").innerHTML = `<div class="note err"><i class="ti ti-alert-circle"></i><div>${escH(e.message)}</div></div>`; return; }
    this.render();
  },
  filtered() {
    const q = libNorm($("#lbQ").value.trim()), mod = $("#lbMod").value, g = $("#lbGrp").value, min = +$("#lbMin").value;
    let l = CS.lib.clips().filter((c) => c.ready);
    if (this.t === "favoritos") l = l.filter((c) => CS.lib.isFav(c._job.id, c.id));
    if (mod) l = l.filter((c) => (c._job.module === "live" ? "live" : "vod") === mod);
    if (g) l = l.filter((c) => CS.group(c) === g);
    if (min) l = l.filter((c) => CS.score(c) >= min);
    if (q) l = l.filter((c) => libNorm(`${c.title} ${c.hook} ${c.category} ${(c.hashtags || []).join(" ")} ${(c.participants || []).join(" ")} ${c._job.title}`).includes(q));
    const s = $("#lbSort").value;
    l.sort(s === "score" ? (a, b) => CS.score(b) - CS.score(a) : s === "dur" ? (a, b) => CS.dur(a) - CS.dur(b) : s === "title" ? (a, b) => String(a.title).localeCompare(b.title, "es") : (a, b) => new Date(b._job.createdAt) - new Date(a._job.createdAt) || CS.score(b) - CS.score(a));
    return l;
  },
  counts() {
    const all = CS.lib.clips().filter((c) => c.ready), jobs = CS.lib.data || [];
    const n = { todos: all.length, favoritos: all.filter((c) => CS.lib.isFav(c._job.id, c.id)).length, portadas: all.length, originales: jobs.filter((j) => j.sourceKept).length, exportados: "", trabajos: jobs.length };
    $$("#lbTabs [data-n]").forEach((s) => { s.textContent = n[s.dataset.n] === "" ? "" : n[s.dataset.n]; });
    $$("#lbTabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === this.t));
    $$("#lbView button").forEach((b) => b.classList.toggle("on", b.dataset.v === this.mode));
  },
  render() {
    if (!CS.lib.data) return;
    this.counts();
    const clipTabs = ["todos", "favoritos", "portadas"].includes(this.t);
    $("#lbTools").hidden = !clipTabs; $("#lbCount").hidden = !clipTabs;
    const out = $("#lbOut");
    if (this.t === "trabajos") return this.jobsTab(out);
    if (this.t === "originales") return this.originals(out);
    if (this.t === "exportados") return this.exported(out);
    const l = this.filtered(), shown = l.slice(0, this.limit);
    const total = CS.lib.clips().filter((c) => c.ready).length;
    $("#lbCount").textContent = l.length === total ? plural(l.length, "clip", "clips") : `${l.length} de ${plural(total, "clip", "clips")}`;
    if (!l.length) {
      out.innerHTML = this.t === "favoritos" && !$("#lbQ").value ? `<div class="card empty"><i class="ti ti-star"></i><b>Todavía no tienes favoritos</b><p>Toca la estrella de cualquier clip para guardarlo aquí. Se guardan en tu carpeta de ClipSphere (también los ves desde el móvil).</p></div>`
        : total ? `<div class="card empty"><i class="ti ti-filter-off"></i><b>Ningún clip coincide</b><p>Prueba con otra búsqueda o quita filtros.</p></div>`
        : `<div class="card empty"><i class="ti ti-books"></i><b>La biblioteca está vacía</b><p>Aquí se juntan todos los clips que genera ClipSphere, de videos y de directos.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a></div>`;
      return;
    }
    const more = l.length > shown.length ? `<div style="text-align:center;margin-top:16px"><button class="btn" id="lbMore">Ver ${Math.min(60, l.length - shown.length)} más</button></div>` : "";
    if (this.t === "portadas") {
      out.innerHTML = `<div class="cgrid">${shown.map((c) => `<article class="clip" data-job="${escH(c._job.id)}" data-clip="${escH(c.id)}"><div class="media"><img src="${CS.fileUrl(c._job.id, c.cover)}" alt="" loading="lazy"><button class="play" data-act="play" aria-label="Ver clip"><i class="ti ti-player-play-filled"></i></button></div>
        <div class="b"><h4 title="${escH(c.title)}">${escH(c.coverText || c.title)}</h4><p class="src"><i class="ti ti-video"></i> ${escH(c._job.title)}</p>
        <div class="acts"><a href="${CS.fileUrl(c._job.id, c.cover)}" download title="Descargar portada"><i class="ti ti-download"></i><span class="lbl">JPG</span></a>${c.coverText ? `<button data-copy="${escH(c.coverText)}" title="Copiar texto de portada"><i class="ti ti-copy"></i><span class="lbl">Texto</span></button>` : ""}<a href="#/editor/${encodeURIComponent(c._job.id)}/${encodeURIComponent(c.id)}" title="Abrir en el editor"><i class="ti ti-adjustments-horizontal"></i><span class="lbl">Editor</span></a></div></div></article>`).join("")}</div>${more}`;
      return;
    }
    const list = this.mode === "list";
    out.innerHTML = `<div class="${list ? "clist" : "cgrid"}">${shown.map((c) => CS.clipCard(c, c._job, { list, source: true })).join("")}</div>${more}`;
  },
  jobsTab(out) {
    const jobs = CS.lib.data;
    out.innerHTML = jobs.length ? `<div class="card" style="padding:6px 16px"><div class="list">${jobs.map((j) => {
      const r = (j.clips || []).filter((c) => c.ready), c = r[0];
      return `<a class="li" href="#/${j.module === "live" ? "directos" : "crear"}/${encodeURIComponent(j.id)}"><span class="th" style="${c ? `background-image:url('${CS.fileUrl(j.id, c.cover)}')` : ""}">${c ? "" : `<i class="ti ti-${j.module === "live" ? "broadcast" : "video"}"></i>`}</span>
        <div class="t"><b>${escH(j.title)}</b><small>${j.module === "live" ? "Directo · " : ""}${escH(j.creator || "")}${j.creator ? " · " : ""}${r.length}/${(j.clips || []).length} clips · ${fdate(j.createdAt)}${j.campaign ? " · 🚀 campaña" : ""}</small></div><span class="st ${escH(j.status)}">${{ done: "Terminado", running: "En proceso", queued: "En cola", error: "Con error", interrumpido: "Sin terminar" }[j.status] || escH(j.status)}</span></a>`;
    }).join("")}</div></div><p class="mute small" style="margin-top:10px">Para buscar, filtrar, reintentar o eliminar trabajos, ve al <a class="link" href="#/historial">Historial</a>.</p>`
      : `<div class="card empty"><i class="ti ti-folders"></i><b>Todavía no hay trabajos</b></div>`;
  },
  originals(out) {
    const jobs = CS.lib.data, kept = jobs.filter((j) => j.sourceKept), keep = !!CS.cfg.keepSource;
    out.innerHTML = `<div class="note info" style="margin-bottom:14px"><i class="ti ti-info-circle"></i><div>${keep ? "Guardar video original está <b>activado</b>: el video descargado se queda en la carpeta <span class=\"mono\">_cache</span> de tu salida." : "Guardar video original está <b>desactivado</b> (ahorra espacio): al terminar cada trabajo se borra el video descargado y quedan solo los clips."} ${CS.remote ? "" : `<a class="link" href="#/ajustes/almacenamiento">Cambiar</a>`}</div></div>
      <div class="card" style="padding:6px 16px"><div class="list">${jobs.length ? jobs.map((j) => `<div class="li"><span class="ic"><i class="ti ti-${j.module === "live" ? "broadcast" : "video"}"></i></span>
        <div class="t"><b>${escH(j.title)}</b><small>${escH(j.platform || "")}${j.platform ? " · " : ""}${j.duration ? fmt(j.duration) + " · " : ""}${fdate(j.createdAt, { dateStyle: "medium" })}</small></div>
        <span class="badge ${j.sourceKept ? "ok" : ""}">${j.sourceKept ? "Guardado en la PC" : "No guardado"}</span>${j.url ? `<a class="btn ghost sm" href="${escH(j.url)}" target="_blank" rel="noopener"><i class="ti ti-external-link"></i>Original</a>` : ""}</div>`).join("") : `<p class="mute small" style="padding:12px 0">Sin videos todavía.</p>`}</div></div>
      ${kept.length ? `<p class="mute small" style="margin-top:10px">${plural(kept.length, "video original guardado", "videos originales guardados")} en la PC. Se reutilizan si vuelves a procesar el mismo link.</p>` : ""}`;
  },
  exported(out) {
    out.innerHTML = `<div class="card empty"><i class="ti ti-package-export"></i><b>Registro de clips exportados: pendiente</b>
      <p>ClipSphere todavía no anota qué clips descargas o publicas, así que esta sección no muestra nada inventado. Mientras tanto, cada trabajo deja sus clips listos en su carpeta, y los <b>Paquetes del día</b> de Lanzamientos juntan los clips en orden con su publicar.txt.</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/publicaciones"><i class="ti ti-send"></i>Ir a Publicaciones</a><a class="btn ghost" href="#/lanzamientos"><i class="ti ti-rocket"></i>Lanzamientos</a></div></div>`;
  },
});
