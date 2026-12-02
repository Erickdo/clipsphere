// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
// Trabajos en curso: escucha los eventos SSE del servidor (/api/jobs/<id>/events) y los reparte a las secciones.
"use strict";

const STEPS_TECH = {
  vod: [["info", "Información", "ti-info-circle"], ["subs", "Transcripción", "ti-text-caption"], ["ai", "Momentos", "ti-brain"], ["download", "Descarga", "ti-download"], ["render", "Render 9:16", "ti-movie"]],
  live: [["info", "Información", "ti-info-circle"], ["download", "Grabación", "ti-broadcast"], ["subs", "Transcripción", "ti-text-caption"], ["ai", "Momentos", "ti-brain"], ["render", "Render 9:16", "ti-movie"]],
};

CS.jobs = {
  st: new Map(),
  list: [],
  get(id) { return this.st.get(id); },
  /** Empieza a seguir un trabajo (el servidor repite todo lo que pasó antes de conectarse). */
  track(id) {
    let s = this.st.get(id);
    if (s && (s.es || s.status === "done" || s.status === "error")) return s;
    if (!s) { s = { id, status: "queued", steps: {}, log: [], plan: null, info: null, recording: false, module: null, error: "", position: 0 }; this.st.set(id, s); }
    const es = new EventSource(`/api/jobs/${encodeURIComponent(id)}/events`);
    s.es = es;
    es.onopen = () => { if (s._opened) { s.log = []; s.steps = {}; } s._opened = true; };
    es.onmessage = (m) => { let e; try { e = JSON.parse(m.data); } catch { return; } handle(s, e); };
    return s;
  },
  running() { return this.list.filter((j) => j.status === "running" || j.status === "queued"); },
  /** Revisa qué trabajos hay en curso (también los que se lanzaron desde el móvil). */
  async poll() {
    try { this.list = await api("/api/jobs"); } catch { return this.list; }
    for (const j of this.running()) this.track(j.id);
    const run = this.running();
    $("#actCrear").hidden = !run.some((j) => j.module !== "live");
    $("#actLive").hidden = !run.some((j) => j.module === "live");
    CS.emit("jobs", this.list);
    return this.list;
  },
};

function handle(s, e) {
  const step = (id) => (s.steps[id] = s.steps[id] || { status: "", detail: "", value: 0 });
  switch (e.type) {
    case "gone": s.gone = true; close(s); if (s.status === "running" || s.status === "queued") s.status = "gone"; break;
    case "status": if (e.status === "queued") { s.status = "queued"; s.position = e.position; } break;
    case "info": s.info = e.info; if (s.status === "queued") s.status = "running"; break;
    case "step": { const t = step(e.id); t.status = e.status; if (e.detail) t.detail = e.detail; if (e.status === "ok") t.value = 1; if (s.status === "queued") s.status = "running"; break; }
    case "progress": { const t = step(e.id); t.value = e.value; if (e.id === "render" && e.clip) t.detail = `Creando clip ${e.clip} · ${Math.round(e.value * 100)}%`; break; }
    case "log": s.log.push(e.msg); if (s.log.length > 800) s.log.splice(0, s.log.length - 800); break;
    case "recording": s.recording = !!e.on; break;
    case "module": s.module = e.module; break;
    case "plan": s.plan = e.plan; if (e.plan?.events) s.events = e.plan.events.map((x) => ({ ...x })); break;
    case "event": { // acontecimiento: detectado → en análisis → confirmado → generando clip → completado / requiere revisión
      const ev = e.event || {}; s.events = s.events || [];
      const i = s.events.findIndex((x) => (ev.id && x.id === ev.id) || (ev.clip && x.clip === ev.clip));
      if (ev.drop) { if (i >= 0) s.events.splice(i, 1); } else if (i >= 0) Object.assign(s.events[i], ev); else s.events.push({ ...ev });
      break;
    }
    case "clip": if (s.plan) { const i = s.plan.clips.findIndex((c) => c.id === e.clip.id); const c = { ...e.clip, status: "ok", ready: true }; if (i >= 0) s.plan.clips[i] = c; else s.plan.clips.push(c); } CS.lib.dirty(); break;
    case "done": s.status = "done"; s.recording = false; close(s); finished(s, true); break;
    case "error": s.status = "error"; s.error = e.msg; s.recording = false; close(s); finished(s, false); break;
  }
  CS.emit("job", { s, e });
}
function close(s) { try { s.es?.close(); } catch {} s.es = null; }
function finished(s, ok) {
  CS.lib.dirty();
  const key = `cs_noted_${s.id}_${ok ? "ok" : "err"}`;
  const title = s.plan?.source?.title || s.info?.title || "el video";
  const live = s.module === "live" || s.info?.isLive;
  const href = `#/${live ? "directos" : "crear"}/${encodeURIComponent(s.id)}`;
  if (!CS.ls.get(key)) {
    CS.ls.set(key, "1");
    if (ok) { const n = (s.plan?.clips || []).filter((c) => c.status === "ok").length; CS.notify("ok", n ? `${plural(n, "clip listo", "clips listos")}: ${title}` : `Terminado sin momentos claros: ${title}`, { href }); }
    else CS.notify("err", `Error en ${title}: ${s.error}`, { href, ms: 5000 });
  }
  setTimeout(() => CS.jobs.poll(), 600);
}

/**
 * Panel de un trabajo (lo usan Crear clips y Directos): pasos visuales, detalle técnico, registro,
 * acciones reales (cancelar, reintentar, terminar grabación, seguir vigilando, abrir carpeta) y los clips.
 */
class JobPanel {
  constructor(el, module) {
    this.el = el; this.module = module; this.id = null; this.m = null; this.raf = 0; this.lastClipsSig = "";
    CS.on("job", ({ s, e }) => { if (s.id !== this.id) return; this.m = this.fromState(s); this.schedule(e?.type === "plan" || e?.type === "clip" || e?.type === "event" || e?.type === "done" || e?.type === "error" || e?.type === "gone"); });
    el.addEventListener("click", (ev) => this.onClick(ev));
  }
  fromState(s) {
    return { id: s.id, status: s.status, steps: s.steps, log: s.log, plan: s.plan, events: s.events || s.plan?.events || [], info: s.info, recording: s.recording, error: s.error, position: s.position,
      isLive: !!(s.info?.isLive || this.meta?.live), title: s.plan?.source?.title || s.info?.title || this.meta?.title || "", creator: s.plan?.source?.creator || s.info?.uploader || this.meta?.creator || "", duration: s.info?.duration || 0, url: s.plan?.source?.url || s.info?.url || this.meta?.url || "" };
  }
  async load(id) {
    this.id = id; this.lastClipsSig = "";
    this.el.innerHTML = `<div class="card"><div class="loading"><i class="ti ti-loader-2"></i>Cargando el trabajo…</div></div>`;
    const list = await CS.jobs.poll();
    const meta = (list || []).find((j) => j.id === id) || null;
    this.meta = meta;
    if (id !== this.id) return;
    const s0 = CS.jobs.get(id);
    if ((meta && (meta.status === "running" || meta.status === "queued")) || (s0 && s0.es)) {
      const s = CS.jobs.track(id); this.m = this.fromState(s); this.render(true); return;
    }
    // trabajo terminado o sin terminar: se lee del disco
    let plan = null; try { plan = await api(`/api/jobs/${encodeURIComponent(id)}`); } catch {}
    if (id !== this.id) return;
    if (!meta && !plan) { this.el.innerHTML = `<div class="card empty"><i class="ti ti-folder-off"></i><b>Ese trabajo ya no existe</b><p>Puede que se haya eliminado del historial.</p><a class="btn" href="#/historial"><i class="ti ti-history"></i>Ir al historial</a></div>`; return; }
    const status = meta?.status || (plan ? "done" : "interrumpido");
    const done = status === "done";
    const steps = {}; if (done) for (const [k] of STEPS_TECH.vod) steps[k] = { status: "ok", detail: "", value: 1 };
    this.m = { id, status, steps, log: meta?.error ? ["ERROR: " + meta.error] : [], plan, events: plan?.events || [], info: null, recording: false, error: meta?.error || "", isLive: !!meta?.live,
      title: plan?.source?.title || meta?.title || id, creator: plan?.source?.creator || meta?.creator || "", url: plan?.source?.url || meta?.url || "", static: true };
    this.render(true);
  }
  schedule(full) { this._full = this._full || full; if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; const f = this._full; this._full = false; this.render(f); }); }
  visual() {
    const m = this.m, S = (k) => m.steps[k] || {}, live = this.module === "live";
    const st = (x) => x.status || "";
    let v;
    if (!live) {
      const a = S("info"), b = S("subs"), ai = S("ai"), dl = S("download"), rn = S("render");
      const s2 = [a, b].some((x) => st(x) === "err") ? "err" : st(a) === "ok" && st(b) === "ok" ? "ok" : [a, b].some((x) => st(x)) ? "run" : "";
      const nClips = m.plan?.clips?.length || 0;
      v = [
        ["Introducir enlace", "ok", m.position && m.status === "queued" ? `En cola (posición ${m.position})` : "Enlace recibido"],
        ["Analizar contenido", s2, b.detail || a.detail || (s2 === "ok" ? "Información y transcripción" : "")],
        ["Detectar momentos", st(ai), ai.detail || ""],
        ["Seleccionar clips", m.plan ? "ok" : st(ai) === "err" ? "err" : st(ai) === "ok" ? "run" : "", m.plan ? plural(nClips, "clip elegido", "clips elegidos") : ""],
        ["Generar videos", [dl, rn].some((x) => st(x) === "err") ? "err" : st(rn) === "ok" ? "ok" : [dl, rn].some((x) => st(x)) ? "run" : "", rn.detail || dl.detail || ""],
      ];
    } else {
      const ready = (m.plan?.clips || []).filter((c) => c.status === "ok").length;
      v = [["Fuente", st(S("info")) || "ok", S("info").detail || "Directo recibido"], ["Grabación", st(S("download")), S("download").detail || ""], ["Transcripción", st(S("subs")), S("subs").detail || ""], ["Momentos", st(S("ai")), S("ai").detail || ""],
        ["Clips", st(S("render")) || (ready ? "run" : ""), ready ? plural(ready, "clip listo", "clips listos") : S("render").detail || ""]];
    }
    if (m.status === "done") {
      const ok = (m.plan?.clips || []).filter((c) => c.status === "ok").length;
      v = v.map(([t, , d], i) => [t, "ok", i === v.length - 1 ? (ok ? plural(ok, "clip listo", "clips listos") : "Sin clips") : d]);
    }
    if (m.status === "error") v = v.map(([t, s, d]) => [t, s === "run" ? "err" : s, d]);
    return v;
  }
  render(full) {
    const m = this.m; if (!m) return;
    const running = m.status === "running" || m.status === "queued";
    const live = this.module === "live";
    const stLabel = { running: "En proceso", queued: "En cola", done: "Terminado", error: "Con error", interrumpido: "Sin terminar", gone: "Sin terminar" }[m.status] || m.status;
    const stCls = { running: "acc", queued: "acc", done: "ok", error: "err" }[m.status] || "warn";
    const vis = this.visual();
    const tech = STEPS_TECH[live ? "live" : "vod"];
    const ready = (m.plan?.clips || []).filter((c) => c.status === "ok").length, total = m.plan?.clips?.length || 0;
    if (full || !this.el.querySelector(".jp")) {
      this.el.innerHTML = `<div class="card jp">
        <div class="jobhead">
          <div style="min-width:0;flex:1 1 300px">
            <div class="row" style="margin-bottom:6px" data-r="badges"></div>
            <h3 data-r="title"></h3><small data-r="sub"></small>
          </div>
          <div class="acts" data-r="acts"></div>
        </div>
        <div class="stepper" data-r="stepper"></div>
        <div data-r="err"></div>
        <details class="dt" data-r="det"><summary>Detalle técnico y registro</summary><div class="in"><div class="tech" data-r="tech"></div><pre class="log" data-r="log" style="margin-top:10px"></pre></div></details>
      </div>
      <div class="card" data-r="clipsCard" hidden>
        <div class="card-h"><h3><i class="ti ti-movie"></i>Clips de este ${live ? "directo" : "video"}</h3><div class="row"><span class="sub" data-r="count"></span><a class="btn ghost sm" data-r="toViral"><i class="ti ti-chart-dots-3"></i>Análisis viral</a><a class="btn ghost sm" data-r="toPub"><i class="ti ti-send"></i>Publicar</a></div></div>
        <div class="cgrid" data-r="grid"></div>
      </div>`;
      this.lastClipsSig = "";
    }
    const R = (k) => this.el.querySelector(`[data-r="${k}"]`);
    R("badges").innerHTML = `<span class="badge ${stCls}">${escH(stLabel)}</span>${live && m.recording ? `<span class="badge live">EN VIVO · grabando</span>` : live && m.isLive && !running ? `<span class="badge">Directo finalizado</span>` : ""}${m.duration ? `<span class="tag">${fmt(m.duration)}</span>` : ""}`;
    R("title").textContent = m.title || (m.status === "queued" ? "Preparando…" : "Leyendo el enlace…");
    R("sub").textContent = [m.creator, total ? `${ready}/${total} clips listos` : "", m.status === "queued" && m.position ? `posición ${m.position} en la cola` : ""].filter(Boolean).join(" · ");
    const acts = [];
    if (live && m.recording && running) acts.push(`<button class="btn live sm" data-a="stop"><i class="ti ti-player-stop-filled"></i>Terminar grabación</button>`);
    if (live && m.isLive && !running) acts.push(`<button class="btn primary sm" data-a="resume"><i class="ti ti-broadcast"></i>Seguir vigilando</button>`);
    if (!running && m.status !== "done" && !(live && m.isLive)) acts.push(`<button class="btn primary sm" data-a="retry"><i class="ti ti-player-play"></i>Reintentar</button>`);
    if (running) acts.push(`<button class="btn ghost sm" data-a="cancel"><i class="ti ti-x"></i>Cancelar</button>`);
    acts.push(`<button class="btn ghost sm local-only" data-a="open"><i class="ti ti-folder-open"></i>Carpeta</button>`);
    R("acts").innerHTML = acts.join("");
    R("stepper").innerHTML = vis.map(([t, s, d], i) => `<div class="stp ${s}"><span class="n">${s === "ok" ? '<i class="ti ti-check"></i>' : s === "run" ? '<i class="ti ti-loader-2"></i>' : s === "err" ? '<i class="ti ti-x"></i>' : i + 1}</span><b>${t}</b><small>${escH(d)}</small></div>`).join("");
    R("err").innerHTML = m.status === "error" || m.error ? `<div class="note err" style="margin-bottom:14px"><i class="ti ti-alert-circle"></i><div><b>No se pudo terminar.</b> ${escH(m.error)}</div></div>`
      : m.status === "interrumpido" || m.status === "gone" ? `<div class="note warn" style="margin-bottom:14px"><i class="ti ti-player-pause"></i><div>Este trabajo quedó sin terminar${total ? ` (${ready}/${total} clips listos)` : ""}. ${live && m.isLive ? "Dale a <b>Seguir vigilando</b> para retomarlo." : "Dale a <b>Reintentar</b>: lo ya hecho (descarga, transcripción) no se repite."}</div></div>` : "";
    R("tech").innerHTML = tech.map(([id, t, ic]) => { const x = m.steps[id] || {}; return `<div class="tst ${x.status || ""}"><b><i class="ti ${x.status === "run" ? "ti-loader-2" : x.status === "ok" ? "ti-circle-check" : x.status === "err" ? "ti-alert-circle" : ic}"></i>${t}</b><small>${escH(x.detail || (x.status === "ok" ? "Listo" : "—"))}</small><span class="fill" style="width:${Math.round((x.value || 0) * 100)}%"></span></div>`; }).join("");
    const lg = R("log"); const txt = (m.log || []).join("\n") || (m.static ? "El registro detallado solo se ve mientras el trabajo está en curso." : "Esperando…");
    if (lg.textContent !== txt) { const atEnd = lg.scrollTop + lg.clientHeight >= lg.scrollHeight - 20; lg.textContent = txt; if (atEnd) lg.scrollTop = lg.scrollHeight; }
    if (m.status === "error") R("det").open = true;
    // clips
    const cc = R("clipsCard");
    cc.hidden = !total;
    R("count").textContent = total ? `${ready}/${total} listos` : "";
    R("toViral").href = `#/viral/${encodeURIComponent(m.id)}`; R("toPub").href = `#/publicaciones/${encodeURIComponent(m.id)}`;
    const sig = (m.plan?.clips || []).map((c) => c.id + ":" + c.status).join(",") + "|" + CS.lib.favs.size;
    if (total && sig !== this.lastClipsSig) {
      this.lastClipsSig = sig;
      const job = { id: m.id, title: m.title, creator: m.creator, url: m.url };
      R("grid").innerHTML = m.plan.clips.map((c) => CS.clipCard({ ...c, ready: c.status === "ok" }, job)).join("");
    }
  }
  async onClick(ev) {
    const b = ev.target.closest("[data-a]"); if (!b || !this.id) return;
    const id = this.id, a = b.dataset.a;
    const busy = (on) => { b.disabled = on; b.classList.toggle("busy", on); };
    try {
      if (a === "open") { await api(`/api/jobs/${encodeURIComponent(id)}/open`, { method: "POST" }); return toast("Abriendo la carpeta en la laptop"); }
      if (a === "cancel") {
        if (!(await CS.confirm({ title: "¿Cancelar este trabajo?", text: "Se detiene ahora. Lo ya descargado y transcrito queda guardado: con Reintentar sigue donde se quedó.", ok: "Cancelar trabajo" }))) return;
        busy(true); await api(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: "POST" }); toast("Trabajo cancelado"); return;
      }
      if (a === "stop") {
        if (!(await CS.confirm({ title: "¿Terminar la grabación?", text: "Se deja de grabar el directo y se sacan los clips de lo grabado hasta ahora.", ok: "Terminar grabación", danger: false }))) return;
        busy(true); await api(`/api/jobs/${encodeURIComponent(id)}/stop-recording`, { method: "POST" }); toast("Terminando la grabación…"); return;
      }
      if (a === "retry" || a === "resume") {
        busy(true);
        const r = await api(`/api/jobs/${encodeURIComponent(id)}/${a === "retry" ? "retry" : "resume-live"}`, { method: "POST" });
        CS.jobs.st.delete(r.id); toast(a === "retry" ? "Retomando…" : "Vigilando el directo otra vez…");
        await this.load(r.id); CS.emit("jobstart", r.id); return;
      }
    } catch (e) { toast(e.message, 4000, "err"); } finally { busy(false); }
  }
}
CS.JobPanel = JobPanel;
