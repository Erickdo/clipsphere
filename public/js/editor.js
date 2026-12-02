// ClipSphere © 2026 NexTech360 (Erick Ramírez). Editor de clips: reproductor 9:16, línea de tiempo (posición en el
// video original y palabras del subtítulo), datos del clip, subtítulos, estilo, portada y exportación.
// Los textos (título, texto secundario, descripción, hashtags, portada) se editan aquí y el clip se puede volver a
// renderizar con ellos. Lo que todavía no existe (recortar inicio/final) se marca como PENDIENTE.
"use strict";
const PEND = (t) => `<span class="badge pend" title="Todavía no está disponible">Pendiente</span>${t ? ` <span class="mute small">${t}</span>` : ""}`;

CS.view("editor", {
  title: "Editor de clips", sub: "Revisa, reproduce y exporta cada clip",
  mount(el) {
    el.innerHTML = `<div id="edEmpty" hidden></div>
      <div id="edBody">
        <div class="toolbar"><label class="field" style="flex:1 1 320px;margin:0">Video<select class="input" id="edJob"></select></label></div>
        <div class="ed">
          <div class="ed-rail" id="edRail" aria-label="Clips de este video"></div>
          <div class="stack" style="gap:14px;min-width:0">
            <div class="stage">
              <div class="frame" id="edFrame"><video id="edVid" playsinline preload="metadata"></video><div class="ph" id="edPh" hidden></div></div>
              <div class="ctrls">
                <button class="icon-btn" id="edPlay" aria-label="Reproducir"><i class="ti ti-player-play-filled"></i></button>
                <input type="range" id="edSeek" min="0" max="1000" value="0" style="flex:1" aria-label="Posición">
                <span class="tm" id="edTime">0:00 / 0:00</span>
              </div>
              <div class="ctrls">
                <button class="icon-btn" id="edMute" aria-label="Silenciar"><i class="ti ti-volume"></i></button>
                <input type="range" id="edVol" min="0" max="100" value="100" style="width:120px" aria-label="Volumen de la vista previa">
                <select class="input" id="edRate" style="width:auto;padding:6px 8px" aria-label="Velocidad"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
                <span class="sp" style="flex:1"></span>
                <button class="icon-btn" id="edFull" aria-label="Pantalla completa" title="Pantalla completa"><i class="ti ti-maximize"></i></button>
              </div>
            </div>
            <div class="tl">
              <h5>Posición en el video original <span id="edPos"></span></h5>
              <div class="track" id="edTrackSrc" title="Clic en otro tramo para abrir ese clip"></div>
              <div class="tlscale"><span>0:00</span><span id="edSrcEnd"></span></div>
              <h5 style="margin-top:14px">Subtítulos en la línea de tiempo <span id="edWN"></span></h5>
              <div class="track" id="edTrackW" title="Clic para ir a ese punto"><div class="ph" id="edPhW" style="left:0"></div></div>
              <div class="tlscale"><span>0:00</span><span id="edClipEnd"></span></div>
            </div>
          </div>
          <div class="card insp">
            <div class="tabs" id="edTabs">${[["clip", "Clip"], ["textos", "Textos"], ["subs", "Subtítulos"], ["estilo", "Estilo"], ["portada", "Portada"], ["exportar", "Exportar"]].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join("")}</div>
            <div id="edPane"></div>
          </div>
        </div>
      </div>`;
    const v = $("#edVid", el);
    this.v = v;
    $("#edJob", el).onchange = () => CS.go(`#/editor/${encodeURIComponent($("#edJob").value)}`);
    $("#edRail", el).onclick = (e) => { const b = e.target.closest("[data-c]"); if (b) CS.go(`#/editor/${encodeURIComponent(this.job.id)}/${encodeURIComponent(b.dataset.c)}`); };
    $("#edTabs", el).onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) { this.tab = b.dataset.t; CS.ls.set("cs_edtab", this.tab); this.pane(); } };
    $("#edPlay", el).onclick = () => (v.paused ? v.play().catch(() => {}) : v.pause());
    v.onplay = v.onpause = () => { $("#edPlay").innerHTML = `<i class="ti ti-player-${v.paused ? "play" : "pause"}-filled"></i>`; };
    v.ontimeupdate = () => this.tick();
    v.onloadedmetadata = () => this.tick();
    v.onerror = () => { $("#edPh").hidden = false; $("#edPh").textContent = "No pude cargar el video de este clip."; };
    $("#edSeek", el).oninput = (e) => { if (v.duration) v.currentTime = (e.target.value / 1000) * v.duration; };
    $("#edVol", el).oninput = (e) => { v.volume = e.target.value / 100; v.muted = v.volume === 0; this.volIcon(); };
    $("#edMute", el).onclick = () => { v.muted = !v.muted; this.volIcon(); };
    $("#edRate", el).onchange = (e) => { v.playbackRate = +e.target.value; };
    $("#edFull", el).onclick = () => { const f = $("#edFrame"); (f.requestFullscreen ? f.requestFullscreen() : v.webkitEnterFullscreen?.())?.catch?.(() => {}); };
    $("#edTrackW", el).onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); if (v.duration) v.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * v.duration; };
    $("#edTrackSrc", el).onclick = (e) => { const o = e.target.closest("[data-c]"); if (o && o.dataset.c !== this.clip?.id) CS.go(`#/editor/${encodeURIComponent(this.job.id)}/${encodeURIComponent(o.dataset.c)}`); };
    el.addEventListener("input", (e) => { const f = e.target.closest("[data-max]"); if (f) { const n = f.closest(".field")?.querySelector(".cnt"); if (n) n.textContent = `${f.value.length}/${f.dataset.max}`; } });
    el.addEventListener("click", (e) => {
      const w = e.target.closest("[data-wt]"); if (w && v.duration) { v.currentTime = this.toVideo(+w.dataset.wt); v.play().catch(() => {}); }
      const tp = e.target.closest("[data-topt]"); if (tp) { const f = $("#edF_title"); f.value = tp.dataset.topt; f.dispatchEvent(new Event("input")); $$("#edPane .topt").forEach((x) => x.classList.toggle("on", x === tp)); }
      if (e.target.closest("#edSave")) this.saveTexts();
      if (e.target.closest("#edRerender")) this.rerender();
      const o = e.target.closest("#edOpen"); if (o) api(`/api/jobs/${encodeURIComponent(this.job.id)}/open`, { method: "POST" }).then(() => toast("Abriendo la carpeta en la laptop"), (err) => toast(err.message, 3000, "err"));
    });
    document.addEventListener("keydown", (e) => {
      if (el.hidden || /input|textarea|select/i.test(document.activeElement?.tagName || "") || document.querySelector("dialog[open]")) return;
      if (e.key === " ") { e.preventDefault(); v.paused ? v.play().catch(() => {}) : v.pause(); }
      if (e.key === "ArrowRight" && v.duration) v.currentTime = Math.min(v.duration, v.currentTime + 2);
      if (e.key === "ArrowLeft") v.currentTime = Math.max(0, v.currentTime - 2);
    });
    CS.on("lib", () => { if (!el.hidden && this.job) this.fillJobs(); });
  },
  hide() { try { this.v.pause(); } catch {} },
  volIcon() { const v = this.v; $("#edMute").innerHTML = `<i class="ti ti-volume${v.muted || v.volume === 0 ? "-off" : v.volume < 0.5 ? "-2" : ""}"></i>`; },
  fillJobs() {
    const jobs = (CS.lib.data || []).filter((j) => (j.clips || []).some((c) => c.ready));
    $("#edJob").innerHTML = jobs.map((j) => `<option value="${escH(j.id)}">${escH(j.title)} · ${plural(j.clips.filter((c) => c.ready).length, "clip", "clips")}</option>`).join("");
    if (this.job) $("#edJob").value = this.job.id;
    return jobs;
  },
  async show(params) {
    await CS.lib.load().catch(() => {});
    const jobs = this.fillJobs();
    if (!jobs.length) {
      $("#edBody").hidden = true; $("#edEmpty").hidden = false;
      $("#edEmpty").innerHTML = `<div class="card empty"><i class="ti ti-adjustments-horizontal"></i><b>No hay clips para editar</b><p>Cuando ClipSphere termine tus primeros clips, ábrelos aquí para revisarlos, ver sus subtítulos en la línea de tiempo y exportarlos.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a></div>`;
      return;
    }
    $("#edBody").hidden = false; $("#edEmpty").hidden = true;
    const job = jobs.find((j) => j.id === params[0]) || jobs[0];
    const ready = job.clips.filter((c) => c.ready);
    const clip = ready.find((c) => c.id === params[1]) || ready[0];
    const changed = this.job?.id !== job.id || this.clip?.id !== clip.id;
    this.job = job; this.clip = clip; $("#edJob").value = job.id;
    CS.setHead("Editor de clips", clip.title);
    this.tab = this.tab || CS.ls.get("cs_edtab", "clip");
    // rail
    $("#edRail").innerHTML = ready.map((c) => `<button data-c="${escH(c.id)}" class="${c.id === clip.id ? "on" : ""}"><span class="th" style="background-image:url('${CS.fileUrl(job.id, c.cover)}')"></span><span style="min-width:0"><b>${escH(c.title)}</b><small>${fmt(CS.dur(c))}${CS.score(c) ? ` · ${CS.score(c)}/100` : ""}</small></span></button>`).join("");
    $("#edRail .on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (changed) {
      const v = this.v; $("#edPh").hidden = true;
      v.src = CS.fileUrl(job.id, clip.file); v.poster = CS.fileUrl(job.id, clip.cover); v.playbackRate = +$("#edRate").value; v.load();
      this.words = null; this.curW = -1;
      this.srcTrack(); this.wordTrack(); this.pane();
      try { const r = await api(`/api/jobs/${encodeURIComponent(job.id)}/clips/${encodeURIComponent(clip.id)}/words`); if (this.clip.id === clip.id) { this.words = r.words || []; this.wordsNote = r.note || ""; } }
      catch (e) { this.words = []; this.wordsNote = e.message; }
      if (this.clip.id === clip.id) { this.wordTrack(); if (this.tab === "subs") this.pane(); }
    } else this.pane();
  },
  /** Segundo del video original → segundo del clip (aproximado: el clip puede llevar pausas quitadas). */
  toVideo(t) { const c = this.clip, d = this.v.duration || CS.dur(c); return Math.max(0, Math.min(d, ((t - c.start) / Math.max(0.1, CS.dur(c))) * d)); },
  toSource(x) { const c = this.clip, d = this.v.duration || CS.dur(c); return c.start + (x / Math.max(0.1, d)) * CS.dur(c); },
  srcTrack() {
    const j = this.job, c = this.clip;
    const total = Math.max(j.duration || 0, ...j.clips.map((x) => x.end || 0)) || 1;
    $("#edTrackSrc").innerHTML = j.clips.map((x) => `<div class="cs${x.id === c.id ? "" : " other"}" data-c="${x.ready ? escH(x.id) : ""}" title="${escH(x.title)} · ${escH((x.startTimestamp || fmt(x.start)).slice(0, 8))}" style="left:${(100 * x.start) / total}%;width:${Math.max(0.4, (100 * (x.end - x.start)) / total)}%;${x.ready ? "cursor:pointer" : ""}"></div>`).join("");
    $("#edSrcEnd").textContent = fmt(total);
    $("#edPos").textContent = `${(c.startTimestamp || fmt(c.start)).slice(0, 8)} → ${(c.endTimestamp || fmt(c.end)).slice(0, 8)}`;
  },
  wordTrack() {
    const c = this.clip, d = CS.dur(c) || 1, w = this.words || [];
    $("#edTrackW").innerHTML = w.map((x) => `<span class="wd${x.hl ? " hl" : ""}" style="left:${(100 * (x.t - c.start)) / d}%"></span>`).join("") + `<div class="ph" id="edPhW" style="left:0"></div>`;
    $("#edWN").textContent = this.words === null ? "cargando…" : w.length ? `${w.length} palabras · ${w.filter((x) => x.hl).length} resaltadas` : "sin transcripción";
    $("#edClipEnd").textContent = fmt(d);
  },
  tick() {
    const v = this.v, d = v.duration || 0, t = v.currentTime || 0;
    $("#edTime").textContent = `${fmt(t)} / ${fmt(d)}`;
    if (document.activeElement !== $("#edSeek")) $("#edSeek").value = d ? Math.round((t / d) * 1000) : 0;
    const ph = $("#edPhW"); if (ph && d) ph.style.left = `${(100 * t) / d}%`;
    // palabra que suena ahora (aprox.)
    if (this.words?.length && this.tab === "subs") {
      const st = this.toSource(t); let i = -1;
      for (let k = 0; k < this.words.length; k++) { if (this.words[k].t <= st) i = k; else break; }
      if (i !== this.curW) { $("#edWords .cur")?.classList.remove("cur"); const s = $(`#edWords [data-i="${i}"]`); if (s) { s.classList.add("cur"); if (!v.paused) s.scrollIntoView({ block: "nearest" }); } this.curW = i; }
    }
  },
  textsPane(c) {
    const local = !CS.remote, desc = String(c.description || "").split("\nFuente:")[0];
    const F = (id, label, val, max, area) => `<label class="field"><span class="flab">${label}<span class="cnt">${String(val || "").length}/${max}</span></span>${area
      ? `<textarea id="edF_${id}" class="input" data-max="${max}" maxlength="${max}">${escH(val || "")}</textarea>`
      : `<input id="edF_${id}" class="input" data-max="${max}" maxlength="${max}" value="${escH(val || "")}">`}</label>`;
    const opts = (c.titleOptions || []).filter((o) => o.title);
    return `<div class="edform">
      ${c.needsReview ? `<div class="note warn"><i class="ti ti-eye-check"></i><div><b>Revisa este clip antes de publicarlo.</b> La detección tiene poca confianza${CS.conf(c) != null ? ` (${CS.conf(c)}%)` : ""}: confirma que el título describe lo que de verdad pasa.</div></div>` : ""}
      ${F("title", "Título", c.title, 100)}
      ${opts.length > 1 ? `<div class="topts" style="margin-top:-4px"><b>Otras propuestas (toca una para usarla)</b>${opts.map((o) => `<div class="topt pick${o.title === c.title ? " on" : ""}" data-topt="${escH(o.title)}"><span>${escH(o.title)}</span><small>${escH(o.evidencia || "")}</small></div>`).join("")}</div>` : ""}
      ${F("subtitle", "Texto secundario (opcional, va debajo del título)", c.subtitle, 80)}
      ${F("description", "Descripción", desc, 600, true)}
      ${F("hashtags", "Hashtags (separados por espacio)", (c.hashtags || []).join(" "), 300)}
      ${F("coverText", "Texto de la portada", c.coverText, 40)}
      <p class="mute small">El título y el texto secundario van <b>dentro del video</b>: después de cambiarlos, vuelve a renderizar el clip. La descripción, los hashtags y la portada se actualizan al guardar.</p>
      ${c.edited?.videoTitleStale ? `<div class="note warn"><i class="ti ti-refresh-alert"></i><div>El video todavía muestra el título anterior. Dale a <b>Volver a renderizar</b>.</div></div>` : ""}
      <div class="row"><button class="btn primary sm" id="edSave"><i class="ti ti-device-floppy"></i>Guardar textos</button><button class="btn sm" id="edRerender"><i class="ti ti-refresh"></i>Volver a renderizar</button></div>
      ${c.edited?.at ? `<p class="mute small">Editado ${escH(fdate(c.edited.at))}${c.edited.renderedAt ? ` · renderizado ${escH(fdate(c.edited.renderedAt))}` : ""}</p>` : ""}
    </div>`;
  },
  async saveTexts() {
    const j = this.job, c = this.clip, b = $("#edSave"), v = (k) => $(`#edF_${k}`).value;
    if (!v("title").trim()) return toast("El título no puede quedar vacío", 3000, "err");
    b.disabled = true; b.classList.add("busy");
    try {
      const r = await api(`/api/jobs/${encodeURIComponent(j.id)}/clips/${encodeURIComponent(c.id)}`, { method: "PATCH", body: { title: v("title"), subtitle: v("subtitle"), description: v("description"), hashtags: v("hashtags"), coverText: v("coverText") } });
      Object.assign(c, r.clip); CS.lib.dirty();
      toast(r.changed.length ? `Guardado: ${r.changed.join(", ")}` : "No había cambios");
      if (r.changed.includes("texto de portada")) { const im = $("#edPane .cover-img"); if (im) im.src = CS.fileUrl(j.id, c.cover) + "?t=" + Date.now(); }
      CS.setHead("Editor de clips", c.title); this.pane();
    } catch (e) { toast(e.message, 4000, "err"); } finally { b.disabled = false; b.classList.remove("busy"); }
  },
  async rerender() {
    const j = this.job, c = this.clip, b = $("#edRerender");
    if (!(await CS.confirm({ title: "¿Volver a renderizar este clip?", text: "Se crea otra vez el video con el título y los textos guardados. Tarda lo mismo que un clip nuevo y reemplaza el MP4 actual.", ok: "Renderizar", danger: false }))) return;
    b.disabled = true; b.classList.add("busy"); b.innerHTML = `<i class="ti ti-loader-2"></i>Renderizando…`;
    try {
      const r = await api(`/api/jobs/${encodeURIComponent(j.id)}/clips/${encodeURIComponent(c.id)}/rerender`, { method: "POST" });
      Object.assign(c, r.clip); CS.lib.dirty(); toast("Clip renderizado de nuevo");
      if (this.clip.id === c.id) { const vd = this.v; vd.src = CS.fileUrl(j.id, c.file) + "?t=" + Date.now(); vd.poster = CS.fileUrl(j.id, c.cover) + "?t=" + Date.now(); vd.load(); this.pane(); }
    } catch (e) { toast(e.message, 6000, "err"); this.pane(); }
  },
  pane() {
    const j = this.job, c = this.clip, cfg = CS.cfg || {};
    $$("#edTabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === this.tab));
    const hs = (c.hashtags || []).join(" "), desc = String(c.description || "").split("\nFuente:")[0], s = CS.score(c);
    const P = {
      clip: `<dl class="kv">
          <dt>Título</dt><dd style="font-family:var(--sans)">${escH(c.title)}</dd>
          <dt>Inicio</dt><dd>${escH((c.startTimestamp || fmt(c.start)).slice(0, 12))}</dd>
          <dt>Final</dt><dd>${escH((c.endTimestamp || fmt(c.end)).slice(0, 12))}</dd>
          <dt>Duración</dt><dd>${fmt(CS.dur(c))} en el original${this.v.duration ? ` · ${fmt(this.v.duration)} en el clip` : ""}</dd>
          <dt>Categoría</dt><dd style="font-family:var(--sans)">${escH(c.category || c.label || "—")}</dd>
          <dt>Puntuación</dt><dd>${s ? `${s}/100 · ${escH(CS.level(c))}` : "—"}</dd>
          ${c.participants?.length ? `<dt>Participantes</dt><dd style="font-family:var(--sans)">${escH(c.participants.join(", "))}</dd>` : ""}
          ${CS.conf(c) != null ? `<dt>Confianza</dt><dd>${CS.conf(c)}%${c.needsReview ? " · <b style=\"color:var(--warn)\">requiere revisión</b>" : ""}</dd>` : ""}
          ${c.eventTime != null ? `<dt>Momento clave</dt><dd>${fmt(c.eventTime)} del original</dd>` : ""}
        </dl>
        ${c.story ? CS.storyLine(c) : ""}
        ${c.evidence?.length ? `<div class="evbox"><b><i class="ti ti-search"></i>Evidencia</b><ul class="evl">${CS.evidenceList(c)}</ul></div>` : ""}
        ${c.hook ? `<p class="mute" style="font-style:italic;margin-top:12px">«${escH(c.hook)}»</p>` : ""}
        <a class="btn ghost sm" style="margin-top:12px" href="#/viral/${encodeURIComponent(j.id)}/${encodeURIComponent(c.id)}"><i class="ti ti-chart-dots-3"></i>Ver por qué se eligió</a>
        <div class="note pend" style="margin-top:14px"><i class="ti ti-clock"></i><div><b>Recortar inicio y final</b> y volver a renderizar el clip: pendiente para un próximo bloque. Hoy el tramo lo elige el motor.</div></div>`,
      textos: this.textsPane(c),
      subs: `<p class="mute small" style="margin-bottom:10px">Palabras del clip según la transcripción. En <b style="color:var(--acc)">amarillo</b>, las que el clip resalta. Toca una para ir a ese punto (posición aproximada si se quitaron pausas).</p>
        ${this.words === null ? `<div class="loading"><i class="ti ti-loader-2"></i>Cargando subtítulos…</div>` : this.words.length ? `<div class="words" id="edWords">${this.words.map((w, i) => `<span data-i="${i}" data-wt="${w.t}" class="${w.hl ? "hl" : ""}">${escH(w.w)}</span>`).join(" ")}</div>` : `<div class="note warn"><i class="ti ti-alert-triangle"></i><div>${escH(this.wordsNote || "Este clip no tiene palabras guardadas.")}</div></div>`}
        <div class="note pend" style="margin-top:14px"><i class="ti ti-clock"></i><div><b>Corregir palabras sueltas del subtítulo</b>: pendiente. Hoy van tal cual los dijo la persona. El título y los demás textos se editan en <b>Textos</b>.</div></div>`,
      estilo: `<div class="kstat"><div class="t"><b>Texto</b><small>MAYÚSCULAS, con borde, centrado abajo</small></div><span class="badge ok">Activo</span></div>
        <div class="kstat"><div class="t"><b>Fuente</b><small>${escH(cfg.fontName || "—")}</small></div>${CS.remote ? "" : `<a class="btn ghost sm" href="#/ajustes/subtitulos">Cambiar</a>`}</div>
        <div class="kstat"><div class="t"><b>Resaltado de palabras</b><small>Las importantes van en amarillo</small></div><span class="badge ok">Activo</span></div>
        <div class="kstat"><div class="t"><b>Encuadre</b><small>${cfg.framingMode === "inteligente" ? "Inteligente: sigue al que habla (recorta)" : "Completo: video entero con fondo difuminado"}</small></div>${CS.remote ? "" : `<a class="btn ghost sm" href="#/ajustes/encuadre">Cambiar</a>`}</div>
        <div class="kstat"><div class="t"><b>Pausas muertas</b><small>${cfg.trimSilences === false ? "Se dejan" : "Se quitan (sin tocar risas ni gritos)"}</small></div>${CS.remote ? "" : `<a class="btn ghost sm" href="#/ajustes/motor">Cambiar</a>`}</div>
        <div class="note pend" style="margin-top:8px"><i class="ti ti-clock"></i><div>Estos ajustes valen para <b>todos los clips nuevos</b>. Cambiar el estilo, el encuadre o el volumen de <b>un solo clip</b> y volver a renderizarlo: pendiente.</div></div>`,
      portada: `<img class="cover-img" src="${CS.fileUrl(j.id, c.cover)}" alt="Portada del clip" style="margin:0 auto 14px">
        ${c.coverText ? `<div class="txtbox-h">Texto de portada ${cpBtn(c.coverText)}</div><div class="txtbox" style="margin-bottom:12px">${escH(c.coverText)}</div>` : ""}
        <a class="btn sm" href="${CS.fileUrl(j.id, c.cover)}" download><i class="ti ti-photo-down"></i>Descargar portada (JPG)</a>`,
      exportar: `<div class="kstat"><div class="t"><b>Video vertical</b><small>MP4 · 1080×1920 · H.264 · listo para TikTok, Reels y Shorts</small></div><a class="btn primary sm" href="${CS.fileUrl(j.id, c.file)}" download><i class="ti ti-download"></i>MP4</a></div>
        <div class="kstat"><div class="t"><b>Portada</b><small>JPG 1080×1920</small></div><a class="btn sm" href="${CS.fileUrl(j.id, c.cover)}" download><i class="ti ti-download"></i>JPG</a></div>
        <div class="kstat"><div class="t"><b>Título</b><small>${escH(c.title)}</small></div>${cpBtn(c.title, " Copiar")}</div>
        <div class="kstat"><div class="t"><b>Descripción y hashtags</b><small>${escH(hs)}</small></div>${cpBtn(`${desc}\n\n${hs}`, " Copiar")}</div>
        <div class="row" style="margin-top:12px"><a class="btn ghost sm" href="#/publicaciones/${encodeURIComponent(j.id)}"><i class="ti ti-send"></i>Textos por plataforma</a>${CS.remote ? "" : `<button class="btn ghost sm" id="edOpen"><i class="ti ti-folder-open"></i>Abrir carpeta</button>`}</div>`,
    };
    $("#edPane").innerHTML = P[this.tab] || P.clip;
    this.curW = -1; if (this.tab === "subs") this.tick();
  },
});
