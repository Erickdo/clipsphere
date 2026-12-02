// ClipSphere © 2026 NexTech360 (Erick Ramírez). Ajustes en 13 subsecciones. Cada una guarda SOLO sus propios
// campos en /api/config (los mismos de siempre) y tiene sus acciones reales: respaldo, actualizaciones, cookies.txt…
"use strict";
const fld = (name, label, help = "", attrs = "") => `<label class="field">${label}<input class="input" name="${name}" ${attrs}>${help ? `<small>${help}</small>` : ""}</label>`;
const sel = (name, label, opts, help = "") => `<label class="field">${label}<select class="input" name="${name}">${opts.map(([v, t]) => `<option value="${escH(v)}">${escH(t)}</option>`).join("")}</select>${help ? `<small>${help}</small>` : ""}</label>`;
const swt = (name, label, help = "") => `<label class="sw"><span class="t"><b>${label}</b>${help ? `<small>${help}</small>` : ""}</span><input type="checkbox" name="${name}"></label>`;
const SECRET_KEYS = ["deepgramKey", "groqKey", "geminiKey"];

const SETS = [
  ["general", "General", "ti-adjustments", "Lo básico de cada trabajo: idioma, público y duración de los clips.", () => `
    <div class="fields">${sel("language", "Idioma de los videos", [["es", "Español"], ["en", "Inglés"], ["pt", "Portugués"]])}${fld("audience", "Público / países al que apuntan los clips", "Lo usan los textos y las misiones de Lanzamientos.")}</div>
    <div class="fields c4">${fld("minSeconds", "Duración mínima (seg)", "", 'type="number" min="5" max="600"')}${fld("maxSeconds", "Duración máxima (seg)", "", 'type="number" min="10" max="1800"')}${fld("clipLimit", "Máximo de clips por video", "0 = todos los momentos buenos", 'type="number" min="0" max="100"')}${fld("minScore", "Puntuación mínima", "Por debajo, el momento no sale", 'type="number" min="0" max="100"')}</div>`],
  ["motor", "Motor de procesamiento", "ti-cpu", "Cómo elige los momentos el motor local (gratis, en tu PC). Vacío = automático para cada video.", () => `
    <div class="fields c4">${fld("lwAudio", "🔊 Volumen", "gritos, risas", 'type="number" step="0.05" min="0" max="1" placeholder="auto"')}${fld("lwLexico", "💬 Palabras clave", "", 'type="number" step="0.05" min="0" max="1" placeholder="auto"')}${fld("lwRitmo", "⏩ Ritmo al hablar", "", 'type="number" step="0.05" min="0" max="1" placeholder="auto"')}${fld("lwEscenas", "🎬 Cambios de escena", "", 'type="number" step="0.05" min="0" max="1" placeholder="auto"')}</div>
    ${fld("momentTopics", "Temas del momento", "Separados por coma: suben los clips que los mencionan. También sirve un archivo momento.txt junto a ClipSphere.", 'placeholder="ej.: Mundial, elecciones, dembow, apagón"')}
    ${swt("trimSilences", "Quitar pausas muertas", "Recorta los silencios dentro de cada clip, sin tocar silencios con risas o gritos.")}
    <p class="mute small" style="margin:6px 0 -2px"><b>Detección de acontecimientos</b> (gratis, en tu PC). Si se apagan o fallan, ClipSphere sigue con las palabras y el volumen.</p>
    <div class="svc" data-x="aimod"></div>
    ${swt("audioModel", "Detectar sonidos con IA local", "Risas, gritos, aplausos y llanto con un modelo de audio (EfficientAT, 20 MB). La primera vez instala onnxruntime con Python (~1 min).")}
    ${swt("visualScan", "Revisar la imagen de cada clip", "Cuenta las personas en cuadro y los movimientos bruscos (OpenCV). Nunca afirma un beso o un golpe solo por la imagen.")}
    <div class="fields">${fld("liveScanMinutes", "Directos: revisar lo nuevo cada (min)", "", 'type="number" min="2" max="30"')}${fld("liveMinutes", "En vivo pegado en Crear clips: minutos a grabar", "", 'type="number" min="1" max="240"')}</div>`],
  ["ia", "Inteligencia artificial", "ti-sparkles", "Los clips NO usan IA de pago: los elige el motor local. Una IA gratis solo escribe los textos de las misiones 1, 2 y 4 de Lanzamientos.", () => `
    <div class="note info"><i class="ti ti-info-circle"></i><div>Usa <b>Gemini</b> (clave gratis, en <a class="link" href="#/ajustes/conexiones">Conexiones y claves</a>) u <b>Ollama</b> si lo tienes instalado en esta PC.</div></div>
    <div class="fields">${fld("geminiModel", "Modelo de Gemini", "Vacío = el Flash más nuevo disponible", 'placeholder="automático"')}${fld("ollamaModel", "Modelo de Ollama", "Ej.: qwen2.5:7b")}</div>
    ${fld("ollamaUrl", "Dirección de Ollama", "Normalmente http://localhost:11434")}`],
  ["transcripcion", "Transcripción", "ti-text-caption", "Para videos que no traen subtítulos. Primero se usan los de la plataforma; si no hay, Deepgram o Groq (con clave) y si no, Whisper en tu PC.", () => `
    <div class="svc" data-x="trans"></div>
    ${sel("whisperModel", "Modelo de Whisper local", [["base", "base (rápido)"], ["small", "small (recomendado)"], ["medium", "medium (más preciso, lento)"]])}`],
  ["renderizado", "Renderizado", "ti-movie", "Cómo se fabrica cada clip vertical (1080×1920, H.264).", () => `
    <div class="fields">${sel("encoder", "Codificador de video", [["libx264", "CPU (x264, calidad alta)"], ["h264_nvenc", "NVIDIA (NVENC, mucho más rápido)"], ["h264_qsv", "Intel (QuickSync)"], ["h264_amf", "AMD (AMF)"]], "Si tienes tarjeta NVIDIA, NVENC renderiza varias veces más rápido.")}${sel("maxHeight", "Calidad de descarga del original", [["1080", "1080p (mejor calidad)"], ["720", "720p (más rápido)"], ["1440", "1440p"], ["2160", "2160p (4K)"]])}</div>`],
  ["subtitulos", "Subtítulos", "ti-typography", "Los subtítulos van en MAYÚSCULAS, con borde, y las palabras importantes resaltadas en amarillo (estilo karaoke).", () => `
    <div class="svc" data-x="font"></div>
    <div class="fields">${fld("fontName", "Fuente (nombre)", "Como la conoce Windows, p. ej. Arial Black")}${fld("fontFile", "Fuente (archivo)", "Ruta completa al .ttf")}</div>
    <div class="note pend"><i class="ti ti-clock"></i><div>Cambiar colores, tamaño o posición de los subtítulos: <b>pendiente</b>. Hoy el estilo es fijo.</div></div>`],
  ["encuadre", "Encuadre inteligente", "ti-focus-centered", "Cómo se pasa el video horizontal a vertical 9:16.", () => `
    ${sel("framingMode", "Encuadre vertical", [["completo", "Completo: todo el video, sin recortes, con fondo difuminado"], ["inteligente", "Inteligente: sigue al que habla · pantalla dividida en streams (recorta)"]])}
    <div class="note info"><i class="ti ti-info-circle"></i><div><b>Inteligente</b> detecta las caras (YuNet), mira quién mueve la boca y hace cortes secos al que habla; en streams con webcam divide la pantalla (juego arriba, cara abajo). La primera vez instala OpenCV con Python (~1 min). Si algo falla, ese clip sale con el encuadre completo.</div></div>`],
  ["almacenamiento", "Almacenamiento", "ti-database", "Dónde se guardan tus clips y qué se conserva.", () => `
    ${fld("outputRoot", "Carpeta de salida", "Cada trabajo va en su propia subcarpeta (fecha y video).")}
    ${swt("keepSource", "Guardar el video original", "Desactivado ahorra espacio: al terminar se borra el video descargado y quedan los clips.")}`],
  ["respaldos", "Respaldos", "ti-cloud-upload", "Copia tus ajustes, historial y clips a OneDrive o Google Drive. Nunca borra nada del respaldo. Las claves y secretos no se copian.", () => `
    <div class="svc" data-x="bk"></div>
    ${swt("backupEnabled", "Respaldo automático", "Al terminar cada clip, al guardar ajustes y cada 30 minutos.")}
    ${swt("backupClips", "Incluir los videos de los clips", "Recomendado. Si lo apagas, solo se respaldan textos e historial.")}
    ${fld("backupDir", "Carpeta de respaldo", "Vacío = la detecto sola (OneDrive o Google Drive). También sirve una USB o un disco externo.")}
    <div class="row"><button type="button" class="btn" data-x="bkRun"><i class="ti ti-refresh"></i>Respaldar ahora</button><button type="button" class="btn ghost" data-x="bkRestore"><i class="ti ti-download"></i>Recuperar lo que falte</button></div>`],
  ["actualizaciones", "Actualizaciones", "ti-download", "ClipSphere se actualiza desde GitHub: baja solo lo que cambió, verifica cada archivo y, si algo falla, se deshace solo.", () => `
    <div class="svc" data-x="upd"></div>
    <div class="row"><button type="button" class="btn" data-x="updCheck"><i class="ti ti-refresh"></i>Buscar actualizaciones</button><button type="button" class="btn primary" data-x="updApply" hidden><i class="ti ti-download"></i>Actualizar ahora</button><button type="button" class="btn ghost" data-x="updBack"><i class="ti ti-arrow-back-up"></i>Volver a la versión anterior</button></div>`, true],
  ["conexiones", "Conexiones y claves API", "ti-plug-connected", "Claves de servicios opcionales y tu sesión de YouTube. Se guardan solo en esta PC y nunca van al respaldo.", () => `
    ${fld("deepgramKey", "Clave de Deepgram (transcripción)", "Recomendada para videos sin subtítulos: 200 USD gratis en console.deepgram.com", 'autocomplete="off" spellcheck="false"')}
    ${fld("groqKey", "Clave de Groq (transcripción)", "Alternativa gratis con límite por hora", 'autocomplete="off" spellcheck="false" placeholder="gsk_…"')}
    ${fld("geminiKey", "Clave de Gemini (textos de Lanzamientos)", "Gratis en aistudio.google.com", 'autocomplete="off" spellcheck="false" placeholder="AIza…"')}
    <p class="mute small">Las claves guardadas se ven así: ••••1234. Para cambiar una, borra y pega la nueva.</p>
    <div class="card" style="background:var(--bg);gap:12px">
      <h4 style="font-size:15px;display:flex;gap:8px;align-items:center"><i class="ti ti-brand-youtube" style="color:var(--live)"></i>Sesión de YouTube (cookies.txt)</h4>
      <p class="mute small">Para videos con <b>restricción de edad</b> o cuando YouTube pide <b>«confirma que no eres un robot»</b>. Queda solo en esta PC: no lo compartas con nadie.</p>
      <ol class="ck-steps"><li>En Edge o Chrome instala la extensión <b>Get cookies.txt LOCALLY</b>.</li><li>Abre <b>youtube.com</b> con tu cuenta iniciada, toca la extensión y dale a <b>Export</b>.</li><li>Sube aquí el archivo que se descargó.</li></ol>
      <div class="svc" data-x="ck"></div>
      <div class="row"><label class="btn"><i class="ti ti-upload"></i>Subir cookies.txt<input type="file" data-x="ckFile" accept=".txt,text/plain" hidden></label><button type="button" class="btn ghost" data-x="ckDel" hidden><i class="ti ti-trash"></i>Quitar sesión</button></div>
    </div>`],
  ["movil", "Acceso móvil", "ti-device-mobile", "Usa ClipSphere desde el teléfono en el mismo Wi-Fi. El teléfono pide el código una vez y la sesión dura 30 días.", () => `
    <div class="svc" data-x="lan"></div>
    ${fld("accessCode", "Código de acceso (6 dígitos)", "Al cambiarlo se cierran todas las sesiones de los teléfonos.", 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off"')}
    <div class="row"><button type="button" class="btn ghost" data-x="newCode"><i class="ti ti-refresh"></i>Generar un código nuevo</button><button type="button" class="btn ghost" data-x="phone"><i class="ti ti-qrcode"></i>Ver instrucciones</button></div>`],
  ["seguridad", "Seguridad", "ti-shield-lock", "Protecciones activas en este ClipSphere (versión 2.1 en adelante).", () => `
    <div class="svc">
      <div class="s"><span class="dot ok"></span><div class="t">Solo ClipSphere da órdenes al servidor<small>Cada orden lleva un token de esta página; se revisan Host y Origin. Una web abierta en tu navegador no puede cambiar nada.</small></div></div>
      <div class="s"><span class="dot ok"></span><div class="t">Código del móvil con límite de intentos<small>Tras 5 fallos hay que esperar (30 s, 1 min, 2 min… hasta 1 h). Sesiones firmadas que duran 30 días.</small></div></div>
      <div class="s"><span class="dot ok"></span><div class="t">Cabeceras de seguridad HTTP<small>Content-Security-Policy, Permissions-Policy, nosniff y anti-iframe en todas las respuestas.</small></div></div>
      <div class="s"><span class="dot ok"></span><div class="t">Respaldo sin secretos<small>Claves, código del móvil, cookies.txt y el secreto de sesiones nunca van a la nube.</small></div></div>
      <div class="s"><span class="dot ok"></span><div class="t">Actualizador verificado<small>SHA-256 de cada archivo, copia previa y vuelta atrás automática si algo falla.</small></div></div>
      <div class="s"><span class="dot ok"></span><div class="t">Registro de seguridad<small>seguridad.log junto a config.json: accesos fallidos, bloqueos y solicitudes rechazadas. Nunca guarda códigos ni claves.</small></div></div>
    </div>
    <div class="row"><button type="button" class="btn danger" data-x="kick"><i class="ti ti-logout"></i>Cerrar todas las sesiones de los teléfonos</button></div>`, true],
];

CS.view("ajustes", {
  title: "Ajustes", sub: "Configuración de ClipSphere", localOnly: true,
  mount(el) {
    el.innerHTML = `<div class="set">
      <nav class="set-nav" id="stNav">${SETS.map(([k, n, i]) => `<a href="#/ajustes/${k}" data-k="${k}"><i class="ti ${i}"></i>${n}</a>`).join("")}</nav>
      <div class="set-pane">${SETS.map(([k, n, , d, body, noSave]) => `<form class="st-p" data-k="${k}" hidden autocomplete="off" novalidate><h3>${n}</h3><p>${d}</p><div class="card">${body()}</div>${noSave ? "" : `<div class="savebar"><span>Sin cambios</span><button type="button" class="btn ghost" data-x="undo" disabled>Descartar</button><button class="btn primary" data-x="save" disabled><i class="ti ti-device-floppy"></i>Guardar</button></div>`}</form>`).join("")}</div>
    </div>`;
    for (const f of $$(".st-p", el)) {
      f.addEventListener("input", () => this.dirty(f));
      f.addEventListener("change", () => this.dirty(f));
      f.onsubmit = (e) => { e.preventDefault(); this.save(f); };
    }
    el.addEventListener("click", (e) => this.onClick(e));
    el.addEventListener("change", (e) => { if (e.target.matches('[data-x="ckFile"]')) this.ckUpload(e.target); });
    // se rellenan con lo guardado, salvo los que tienen cambios del usuario sin guardar
    CS.on("cfg", () => { for (const f of $$(".st-p", el)) if (!f.dataset.filled || !this.isDirty(f)) this.fill(f); });
  },
  async show(params) {
    this.k = SETS.some(([k]) => k === params[0]) ? params[0] : "general";
    const name = SETS.find(([k]) => k === this.k)[1];
    CS.setHead("Ajustes", name);
    $$("#stNav a").forEach((a) => a.classList.toggle("on", a.dataset.k === this.k));
    $("#stNav a.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    $$(".st-p").forEach((f) => (f.hidden = f.dataset.k !== this.k));
    const f = $(`.st-p[data-k="${this.k}"]`);
    if (!this.loaded) { await CS.loadCfg(); this.loaded = true; }
    if (!f.dataset.filled || !this.isDirty(f)) this.fill(f);
    this.extra(this.k);
  },
  val(cfg, k) { return cfg[k] ?? ""; },
  fill(f) {
    const c = CS.cfg || {};
    for (const i of $$("[name]", f)) {
      if (i.type === "checkbox") i.checked = !!c[i.name];
      else i.value = c[i.name] ?? "";
    }
    if (Object.keys(c).length) f.dataset.filled = "1";
    this.dirty(f);
  },
  changes(f) {
    const c = CS.cfg || {}, out = {};
    for (const i of $$("[name]", f)) {
      const v = i.type === "checkbox" ? i.checked : i.value.trim();
      const cur = i.type === "checkbox" ? !!c[i.name] : String(c[i.name] ?? "");
      if (v !== cur) out[i.name] = v;
    }
    return out;
  },
  isDirty(f) { return !!f.dataset.filled && !!f.querySelector(".savebar") && Object.keys(this.changes(f)).length > 0; },
  dirty(f) {
    const bar = f.querySelector(".savebar"); if (!bar) return;
    const n = Object.keys(this.changes(f)).length;
    bar.classList.toggle("dirty", !!n);
    bar.querySelector("span").textContent = n ? `${plural(n, "cambio sin guardar", "cambios sin guardar")}` : "Sin cambios";
    for (const b of $$("button", bar)) b.disabled = !n;
  },
  async save(f) {
    const body = this.changes(f);
    if (!Object.keys(body).length) return;
    // un número obligatorio vacío se guardaría como 0: no se deja (los pesos del motor sí pueden ir vacíos = automático)
    const empty = $$('input[type="number"]', f).find((i) => i.name in body && body[i.name] === "" && i.placeholder !== "auto");
    if (empty) { empty.focus(); return toast("Completa ese campo: no puede quedar vacío.", 3500, "err"); }
    if ("accessCode" in body && !/^\d{6}$/.test(body.accessCode)) return toast("El código del móvil tiene que ser de 6 números.", 3500, "err");
    if ("minSeconds" in body || "maxSeconds" in body) { const mn = +$('[name="minSeconds"]', f).value, mx = +$('[name="maxSeconds"]', f).value; if (mn > mx) return toast("La duración mínima no puede ser mayor que la máxima.", 3500, "err"); }
    for (const k of SECRET_KEYS) if (k in body && !body[k]) delete body[k]; // vacío = no tocar la clave guardada
    if ("accessCode" in body && !(await CS.confirm({ title: "¿Cambiar el código del móvil?", text: "Todos los teléfonos conectados tendrán que poner el código nuevo.", ok: "Cambiar código", danger: false }))) return;
    const b = $('[data-x="save"]', f); b.disabled = true; b.classList.add("busy");
    try {
      await api("/api/config", { method: "POST", body });
      await CS.loadCfg(); this.fill(f); toast("Ajustes guardados");
      CS.refreshSys(); if (f.dataset.k === "respaldos") this.extra("respaldos");
      if (["conexiones", "transcripcion", "motor"].includes(f.dataset.k)) this.extra(f.dataset.k);
    } catch (e) { toast(e.message, 4000, "err"); }
    finally { b.classList.remove("busy"); this.dirty(f); }
  },
  row: (kind, name, sub, btn = "") => `<div class="s"><span class="dot ${kind}"></span><div class="t">${name}<small>${sub}</small></div>${btn}</div>`,
  async extra(k) {
    const box = (x) => $(`.st-p[data-k="${k}"] [data-x="${x}"]`);
    if (k === "motor") {
      const c = (await CS.refreshSys()).check, a = c?.audioModel || {};
      const st = !a.enabled ? ["", "Apagado"] : a.state === "ok" ? ["ok", "Instalado y funcionando"] : a.state === "fail" ? ["warn", `No se pudo instalar: ${escH(a.error || "error")}. Se sigue sin él.`] : !a.present ? ["warn", "Falta el archivo del modelo (tools/audio_mn10.onnx)"] : ["", "Se instala solo la primera vez que procese un video"];
      box("aimod").innerHTML = this.row(st[0], "Modelo de sonidos", st[1]);
      return;
    }
    if (k === "transcripcion") {
      const c = (await CS.refreshSys()).check, cfg = CS.cfg;
      box("trans").innerHTML = [
        this.row("ok", "Subtítulos de la plataforma", "Si el video los trae, se usan primero (lo más rápido)."),
        this.row(cfg.deepgramKey ? "ok" : "", "Deepgram", cfg.deepgramKey ? `Clave guardada (${escH(cfg.deepgramKey)}) · también sabe quién habla` : "Sin clave", `<a class="btn ghost sm" href="#/ajustes/conexiones">Claves</a>`),
        this.row(cfg.groqKey ? "ok" : "", "Groq Whisper", cfg.groqKey ? `Clave guardada (${escH(cfg.groqKey)})` : "Sin clave"),
        this.row(c?.tools?.whisper ? "ok" : "warn", "Whisper en tu PC", c?.tools?.whisper ? "Instalado (gratis, más lento)" : "No instalado: ejecuta instalar.bat"),
      ].join("");
    }
    if (k === "subtitulos") { const c = (await CS.refreshSys()).check; box("font").innerHTML = this.row(c?.fontOk ? "ok" : "warn", "Archivo de la fuente", c?.fontOk ? "Encontrado" : "No lo encuentro: revisa la ruta del archivo"); }
    if (k === "respaldos") {
      const el = box("bk"); el.innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Comprobando…</div>`;
      try {
        const b = await api("/api/backup");
        $('.st-p[data-k="respaldos"] [name="backupDir"]').placeholder = b.detected || "Ej.: C:\\Users\\tu-usuario\\OneDrive\\ClipSphere-respaldo";
        el.innerHTML = !b.enabled ? this.row("warn", "Desactivado", "No se está respaldando nada.")
          : !b.dir ? this.row("warn", "Sin carpeta de respaldo", "No encontré OneDrive ni Google Drive. Escribe una carpeta abajo (USB o disco externo).")
          : this.row(b.running ? "" : b.error ? "err" : b.last ? "ok" : "warn", b.running ? "Respaldando ahora…" : b.error ? "El último intento falló" : b.last ? `Respaldado ${ago(b.last.at)}` : "Pendiente del primer respaldo", `${escH(b.dir)}${b.error ? " · " + escH(b.error) : b.last ? ` · ${b.last.videos} videos en el respaldo` : ""}`);
      } catch (e) { el.innerHTML = this.row("err", "No pude leer el estado", escH(e.message)); }
    }
    if (k === "actualizaciones") {
      const el = box("upd"); el.innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Buscando…</div>`;
      const u = await CS.checkUpdate(true);
      el.innerHTML = u.error ? this.row("warn", `Versión instalada: v${escH(CS.sys.update?.current || "?")}`, `No pude revisar GitHub: ${escH(u.error)}`)
        : this.row(u.available ? "warn" : "ok", u.available ? `Hay una versión nueva: v${escH(u.latest)}` : `Estás al día · v${escH(u.current)}`, u.available ? (u.notes || []).map(escH).join(" · ") || "Lista para instalar" : "Instalada y verificada");
      box("updApply").hidden = !u.available;
    }
    if (k === "conexiones") {
      try {
        const r = await api("/api/cookies");
        box("ck").innerHTML = this.row(r.has ? "ok" : "", r.has ? "Sesión guardada" : "Sin sesión guardada", r.has ? `${r.count} cookies${r.youtube ? ", con YouTube" : ""} · ${new Date(r.date).toLocaleDateString("es-DO")}. Si YouTube vuelve a pedirla, expórtala de nuevo.` : "Solo hace falta si YouTube te bloquea.");
        box("ckDel").hidden = !r.has;
      } catch (e) { box("ck").innerHTML = this.row("err", "No disponible", escH(e.message)); }
    }
    if (k === "movil") {
      try { const r = await api("/api/lan"); box("lan").innerHTML = r.urls?.length ? r.urls.map((u) => this.row("ok", `<span class="mono" style="color:var(--acc)">${escH(u)}</span>`, "Ábrela en el navegador del teléfono (mismo Wi-Fi)")).join("") : this.row("warn", "Sin red Wi-Fi", "Conecta la laptop a una red Wi-Fi para usar el móvil."); }
      catch (e) { box("lan").innerHTML = this.row("err", "No disponible", escH(e.message)); }
    }
  },
  async onClick(e) {
    const b = e.target.closest("[data-x]"); if (!b || b.tagName === "INPUT") return;
    const f = b.closest(".st-p"), x = b.dataset.x;
    const busy = async (fn) => { b.disabled = true; b.classList.add("busy"); try { await fn(); } catch (err) { toast(err.message, 4000, "err"); } finally { b.disabled = false; b.classList.remove("busy"); } };
    if (x === "undo") { this.fill(f); return toast("Cambios descartados"); }
    if (x === "bkRun") return busy(async () => { stBox(f, "bk").innerHTML = this.row("", "Respaldando…", "La primera vez puede tardar si hay muchos clips."); await api("/api/backup/run", { method: "POST" }); toast("Respaldo al día"); await this.extra("respaldos"); });
    if (x === "bkRestore") return busy(async () => { const r = await api("/api/backup/restore", { method: "POST" }); toast(r.restored ? `Recuperados ${r.restored} archivos` : "No faltaba nada"); CS.lib.dirty(); });
    if (x === "updCheck") return busy(() => this.extra("actualizaciones"));
    if (x === "updApply") return CS.applyUpdate(b);
    if (x === "updBack") {
      if (!(await CS.confirm({ title: "¿Volver a la versión anterior?", text: "Se restauran los archivos de antes de la última actualización (tus ajustes, clips e historial no se tocan) y ClipSphere se reinicia.", ok: "Volver atrás", danger: false }))) return;
      return busy(async () => { const r = await api("/api/update/rollback", { method: "POST" }); toast(`Listo: volviste a la v${r.version} (${plural(r.files, "archivo", "archivos")}). Recargando…`, 4000); setTimeout(() => location.reload(), 4000); });
    }
    if (x === "ckDel") {
      if (!(await CS.confirm({ title: "¿Quitar la sesión de YouTube?", text: "Se borra el cookies.txt guardado en esta PC.", ok: "Quitar" }))) return;
      return busy(async () => { await api("/api/cookies", { method: "DELETE" }); toast("Sesión quitada"); await this.extra("conexiones"); });
    }
    if (x === "newCode" || x === "kick") {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (x === "kick" && !(await CS.confirm({ title: "¿Cerrar todas las sesiones?", text: `Se pone un código nuevo (${code}) y todos los teléfonos tendrán que escribirlo otra vez.`, ok: "Cerrar sesiones" }))) return;
      if (x === "newCode") { const i = $('.st-p[data-k="movil"] [name="accessCode"]'); i.value = code; this.dirty(i.form); return toast("Código nuevo listo: dale a Guardar"); }
      return busy(async () => { await api("/api/config", { method: "POST", body: { accessCode: code } }); await CS.loadCfg(); toast(`Sesiones cerradas. Código nuevo: ${code}`, 5000); });
    }
    if (x === "phone") return CS.openPhone();
  },
  async ckUpload(input) {
    const file = input.files[0]; input.value = "";
    if (!file) return;
    if (file.size > 2e6) return toast("Ese archivo es muy grande para ser un cookies.txt.", 3500, "err");
    try { const r = await api("/api/cookies", { method: "POST", body: { text: await file.text() } }); toast(`Sesión guardada (${r.count} cookies). Dale a Reintentar en el trabajo.`, 4000); }
    catch (err) { toast(err.message || "No se pudo guardar.", 7000, "err"); }
    this.extra("conexiones");
  },
});
function stBox(f, x) { return f.querySelector(`[data-x="${x}"]`); }
