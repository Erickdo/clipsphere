// ClipSphere © 2026 NexTech360 (Erick Ramírez). Crear clips: videos publicados (link → análisis → momentos → clips → videos).
"use strict";
const FOCUS = [
  ["todo", "ti-sparkles", "Todo lo viral", "Lo que más pega: polémica, humor, tensión, historias."],
  ["peleas", "ti-swords", "Peleas y discusiones", "Voces alzadas y enfrentamientos, no discusiones normales."],
  ["reality", "ti-home-heart", "Reality", "La Casa de Alofoke y similares · 20–60 s · top 10."],
  ["gta", "ti-device-gamepad-2", "Streamers", "Kick/Twitch · GTA, salseo, relajo · 25–50 s."],
];
CS.view("crear", {
  title: "Crear clips", sub: "Convierte un video publicado en clips verticales",
  mount(el) {
    el.innerHTML = `
      <div class="card">
        <div class="sec-label" style="margin-top:0"><span class="n">1</span>Enlace del video</div>
        <form id="crForm" class="urlbar" autocomplete="off">
          <i class="ti ti-link"></i>
          <input id="crUrl" type="url" inputmode="url" placeholder="https://youtu.be/…  ·  YouTube, Facebook, TikTok, Instagram, Kick, Twitch…" spellcheck="false" required>
          <button class="btn primary lg" id="crGo"><i class="ti ti-sparkles"></i>Generar clips</button>
        </form>
        <div class="sec-label"><span class="n">2</span>Qué buscar</div>
        <div class="focuses" id="crFocus">${FOCUS.map(([v, i, t, s]) => `<button type="button" class="focus" data-f="${v}"><b><i class="ti ${i}"></i>${t}</b><small>${s}</small></button>`).join("")}</div>
        <div class="sec-label"><span class="n">3</span>Configuración</div>
        <div class="stack" style="gap:10px">
          <details class="dt" id="crDur"><summary>Duración, idioma y calidad <span class="mute small" id="crDurSum"></span></summary><div class="in">
            <div class="opts-row">
              <label class="field">Duración mínima (seg)<input id="o_minSeconds" type="number" min="5" max="600" inputmode="numeric"></label>
              <label class="field">Duración máxima (seg)<input id="o_maxSeconds" type="number" min="10" max="1800" inputmode="numeric"></label>
              <label class="field">Idioma del video<select id="o_language"><option value="es">Español</option><option value="en">Inglés</option><option value="pt">Portugués</option></select></label>
              <label class="field">Calidad de descarga<select id="o_maxHeight"><option value="1080">1080p (mejor calidad)</option><option value="720">720p (más rápido)</option></select></label>
            </div></div></details>
          <details class="dt"><summary>Opciones de procesamiento <span class="mute small">(se aplican a todos los trabajos)</span></summary><div class="in"><div class="svc" id="crProc"></div></div></details>
        </div>
        <div id="crWarn" style="margin-top:14px"></div>
      </div>
      <div id="crJob" style="margin-top:16px"></div>`;
    this.panel = new CS.JobPanel($("#crJob", el), "vod");
    const f = $("#crForm", el);
    $("#crFocus", el).onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) this.setFocus(b.dataset.f, true); };
    for (const k of ["minSeconds", "maxSeconds", "language", "maxHeight"]) $("#o_" + k, el).addEventListener("change", () => this.sum());
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const url = $("#crUrl").value.trim();
      if (!/^https?:\/\//.test(url)) return this.warn("Pega un link válido (https://…)");
      const options = { module: "vod", focus: this.focus };
      for (const k of ["minSeconds", "maxSeconds", "language", "maxHeight"]) options[k] = $("#o_" + k).value;
      if (+options.minSeconds > +options.maxSeconds) return this.warn("La duración mínima no puede ser mayor que la máxima.");
      CS.ls.set("cs_focus_vod", this.focus);
      const b = $("#crGo"); b.disabled = true; b.classList.add("busy");
      try {
        const { id } = await api("/api/jobs", { method: "POST", body: { url, options } });
        $("#crUrl").value = ""; this.warn("");
        toast("Trabajo en marcha"); CS.jobs.st.delete(id);
        CS.go(`#/crear/${encodeURIComponent(id)}`);
      } catch (e) { this.warn(e.message); }
      finally { b.disabled = false; b.classList.remove("busy"); }
    };
    // si el link era un EN VIVO, el trabajo pasa a Directos
    CS.on("job", ({ s, e }) => { if (e?.type === "module" && e.module === "live" && this.panel.id === s.id && !el.hidden) { toast("Es un EN VIVO: lo verás en Directos", 3500); CS.go(`#/directos/${encodeURIComponent(s.id)}`); } });
    CS.on("cfg", () => this.fillCfg());
    CS.on("sys", () => this.checkWarn());
  },
  setFocus(v, user) {
    this.focus = FOCUS.some((x) => x[0] === v) ? v : "todo";
    $$("#crFocus .focus").forEach((b) => b.classList.toggle("on", b.dataset.f === this.focus));
    if (user && this.focus === "gta") { $("#o_minSeconds").value = 25; $("#o_maxSeconds").value = 50; toast("🎮 Streamers: clips de 25 a 50 segundos (puedes cambiarlo)."); }
    if (user && this.focus === "reality") { $("#o_minSeconds").value = 20; $("#o_maxSeconds").value = 60; toast("🏠 Reality: clips de 20 a 60 s (hasta 90 s si la historia lo pide). Los 10 mejores.", 3800); }
    this.sum();
  },
  sum() { $("#crDurSum").textContent = `· ${$("#o_minSeconds").value || "?"}–${$("#o_maxSeconds").value || "?"} s · ${$("#o_language").selectedOptions[0]?.text || ""} · ${$("#o_maxHeight").value}p`; },
  fillCfg() {
    const c = CS.cfg; if (!c || !$("#o_minSeconds")) return;
    if (!this._filled) { for (const k of ["minSeconds", "maxSeconds", "language", "maxHeight"]) if (c[k] !== undefined) $("#o_" + k).value = c[k]; this._filled = true; }
    this.sum();
    const row = (ok, name, sub, href) => `<div class="s"><span class="dot ${ok ? "ok" : ""}"></span><div class="t">${name}<small>${sub}</small></div>${href && !CS.remote ? `<a class="btn ghost sm" href="${href}">Cambiar</a>` : ""}</div>`;
    $("#crProc").innerHTML =
      row(true, "Encuadre vertical", c.framingMode === "inteligente" ? "Inteligente: sigue al que habla, pantalla dividida en streams (recorta)" : "Completo: todo el video sin recortes, con fondo difuminado", "#/ajustes/encuadre") +
      row(c.trimSilences !== false, "Quitar pausas muertas", c.trimSilences === false ? "Desactivado" : "Activado (no toca silencios con risas o gritos)", "") +
      row(true, "Subtítulos", `En MAYÚSCULAS con palabras importantes resaltadas · fuente ${escH(c.fontName || "")}`, "#/ajustes/subtitulos") +
      row(true, "Codificador", { libx264: "CPU (x264, calidad alta)", h264_nvenc: "NVIDIA (NVENC)", h264_qsv: "Intel (QuickSync)", h264_amf: "AMD (AMF)" }[c.encoder] || c.encoder, "#/ajustes/renderizado") +
      row(true, "Motor de momentos", c.localWeights ? "Pesos propios (Ajustes → Motor)" : "Automático: arma un algoritmo para cada video", "#/ajustes/motor");
  },
  warn(msg) { $("#crWarn").innerHTML = msg ? `<div class="note err"><i class="ti ti-alert-circle"></i><div>${escH(msg)}</div></div>` : this.sysWarn || ""; },
  checkWarn() {
    const c = CS.sys.check; if (!c || !$("#crWarn")) return;
    const miss = [!c.tools.ytdlp && "yt-dlp", !c.tools.ffmpeg && "ffmpeg"].filter(Boolean);
    let m = "";
    if (miss.length) m = `<div class="note err"><i class="ti ti-alert-circle"></i><div>Falta instalar <b>${miss.join(", ")}</b>. Cierra ClipSphere y ejecuta <b>instalar.bat</b>.</div></div>`;
    else if (!c.tools.whisper && !c.hasGroq) m = `<div class="note warn"><i class="ti ti-alert-triangle"></i><div>Para videos <b>sin subtítulos</b> falta Whisper: cierra ClipSphere y ejecuta <b>instalar.bat</b>, o pon una clave de Deepgram en Ajustes → Transcripción.</div></div>`;
    this.sysWarn = m; if (!$("#crWarn .note.err")) $("#crWarn").innerHTML = m;
  },
  async show(params) {
    if (!this.focus) this.setFocus(CS.ls.get("cs_focus_vod", "todo"));
    this.fillCfg(); this.checkWarn();
    let id = params[0];
    if (!id) {
      const list = await CS.jobs.poll();
      const r = (list || []).find((j) => (j.status === "running" || j.status === "queued") && j.module !== "live");
      id = r?.id || (this.panel.id && CS.jobs.get(this.panel.id)?.module !== "live" ? this.panel.id : null);
    }
    if (id) { CS.setHead("Crear clips", "Progreso y resultados del trabajo"); if (id !== this.panel.id || !this.panel.m) await this.panel.load(id); }
    else $("#crJob").innerHTML = `<div class="card empty"><i class="ti ti-movie"></i><b>Aquí verás el progreso y los clips</b><p>Pega el link de un video largo arriba. ClipSphere lo analiza, detecta los mejores momentos y genera cada clip en 9:16 con título y subtítulos.</p></div>`;
    if (!params[0]) setTimeout(() => $("#crUrl")?.focus({ preventScroll: true }), 50);
  },
});
