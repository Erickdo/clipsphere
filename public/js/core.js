// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
// Núcleo de la interfaz: servidor (api), navegación por secciones, notificaciones, búsqueda y piezas compartidas.
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const CS = (window.CS = { views: {}, cfg: {}, sys: {}, camps: null });
CS.remote = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
if (CS.remote) document.body.classList.add("remote");

// ---------- utilidades ----------
function escH(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function fmt(s) {
  s = Math.max(0, Math.round(+s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
}
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
}
function fdate(iso, o = { dateStyle: "medium", timeStyle: "short" }) { try { return new Date(iso).toLocaleString("es-DO", o); } catch { return ""; } }
function mb(b) { return b > 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB"; }
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
CS.ls = { get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };

let toastT = null;
function toast(t, ms = 2200, kind = "") {
  const el = $("#toast"); el.textContent = t; el.className = "toast show" + (kind ? " " + kind : "");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), ms);
}

// ---------- servidor ----------
// Token de seguridad: viene en la página; si el servidor se reinició (actualización), se pide uno nuevo y se reintenta.
let CS_TOKEN = document.querySelector('meta[name="cs-token"]')?.content || "";
async function api(p, opt = {}, retried = false) {
  const r = await fetch(p, { ...opt, headers: { "content-type": "application/json", "x-cs-token": CS_TOKEN, ...(opt.headers || {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403 && j.code === "csrf" && !retried) {
    const t = await fetch("/api/csrf").then((x) => x.json()).catch(() => ({}));
    if (t.token) { CS_TOKEN = t.token; return api(p, opt, true); }
  }
  if (r.status === 401 && j.code === "auth") { location.reload(); }
  if (!r.ok) throw new Error(j.error || (r.status === 0 ? "Sin conexión con ClipSphere" : r.statusText || "Error del servidor"));
  return j;
}

function copyText(t) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
  // En el móvil (http de la red local) el portapapeles moderno no está permitido: método clásico
  const ta = document.createElement("textarea");
  ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
  try { document.execCommand("copy"); } finally { ta.remove(); }
  return Promise.resolve();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]");
  if (b) { e.preventDefault(); copyText(b.dataset.copy).then(() => toast("Copiado"), () => toast("No se pudo copiar", 2500, "err")); }
  const c = e.target.closest("dialog [data-close]"); if (c) c.closest("dialog").close();
});
const cpBtn = (t, label = "") => `<button class="cpy" data-copy="${escH(t)}" title="Copiar"><i class="ti ti-copy"></i>${label}</button>`;

// Confirmación propia (antes de eliminar o de acciones que no se deshacen)
CS.confirm = ({ title = "¿Seguro?", text = "", ok = "Eliminar", danger = true } = {}) => new Promise((res) => {
  const d = $("#dlgConfirm");
  $("#cfTitle").textContent = title; $("#cfText").textContent = text;
  const b = $("#cfOk"); b.textContent = ok; b.className = "btn " + (danger ? "danger" : "primary");
  const done = (v) => { d.close(); d.onclick = null; d.oncancel = null; res(v); };
  d.onclick = (e) => { const x = e.target.closest("[data-v]"); if (x) done(x.dataset.v === "1"); };
  d.oncancel = () => done(false);
  d.showModal(); b.focus();
});

// ---------- notificaciones (de esta PC/navegador) ----------
CS.notes = (() => { try { return JSON.parse(CS.ls.get("cs_notes", "[]")) || []; } catch { return []; } })();
function saveNotes() { CS.ls.set("cs_notes", JSON.stringify(CS.notes.slice(0, 40))); }
CS.notify = (kind, text, { sub = "", href = "", quiet = false, ms = 3200 } = {}) => {
  CS.notes.unshift({ id: Date.now() + Math.random(), kind, text, sub, href, at: new Date().toISOString(), read: false });
  CS.notes = CS.notes.slice(0, 40); saveNotes(); renderNotes();
  if (!quiet) toast(text, ms, kind === "err" ? "err" : "");
  CS.emit("notes");
};
const NICON = { ok: "ti-circle-check", err: "ti-alert-circle", info: "ti-info-circle", warn: "ti-alert-triangle" };
function renderNotes() {
  const n = CS.notes.filter((x) => !x.read).length;
  const b = $("#bellNum"); b.textContent = n > 9 ? "9+" : n; b.hidden = !n;
  $("#notifList").innerHTML = CS.notes.length ? CS.notes.map((x) => `<a class="nt ${x.kind}${x.read ? "" : " new"}" href="${escH(x.href || "#/inicio")}"><i class="ti ${NICON[x.kind] || NICON.info}"></i><div>${escH(x.text)}<small>${escH(x.sub ? x.sub + " · " : "")}${ago(x.at)}</small></div></a>`).join("")
    : `<div class="nt-empty"><i class="ti ti-bell-off" style="font-size:26px;display:block;margin-bottom:6px"></i>No hay notificaciones todavía.<br>Aquí verás los trabajos terminados, errores y avisos.</div>`;
}
$("#tbBell").onclick = (e) => { e.stopPropagation(); const p = $("#notifPanel"); p.hidden = !p.hidden; if (!p.hidden) renderNotes(); };
$("#notifRead").onclick = () => { CS.notes.forEach((x) => (x.read = true)); saveNotes(); renderNotes(); };
document.addEventListener("click", (e) => { if (!e.target.closest(".notif")) $("#notifPanel").hidden = true; });

// ---------- eventos internos ----------
const BUS = {};
CS.on = (ev, fn) => { (BUS[ev] = BUS[ev] || new Set()).add(fn); return () => BUS[ev].delete(fn); };
CS.emit = (ev, data) => { for (const fn of BUS[ev] || []) try { fn(data); } catch (e) { console.error(e); } };

// ---------- biblioteca (todos los trabajos y clips) ----------
CS.lib = {
  data: null, at: 0, favs: new Set(), _p: null,
  async load(force = false) {
    if (!force && this.data && Date.now() - this.at < 8000) return this.data;
    if (this._p) return this._p;
    this._p = api("/api/library").then((d) => {
      this.data = d.jobs || []; this.favs = new Set(d.favorites || []); this.at = Date.now();
      const n = this.clips().filter((c) => c.ready).length; const el = $("#numLib"); el.textContent = n; el.hidden = !n;
      CS.emit("lib", this.data); return this.data;
    }).finally(() => { this._p = null; });
    return this._p;
  },
  dirty() { this.at = 0; },
  job(id) { return (this.data || []).find((j) => j.id === id); },
  clips() { return (this.data || []).flatMap((j) => (j.clips || []).map((c) => ({ ...c, _job: j }))); },
  isFav(jobId, clipId) { return this.favs.has(`${jobId}/${clipId}`); },
  async toggleFav(jobId, clipId) {
    const key = `${jobId}/${clipId}`, on = !this.favs.has(key);
    const list = await api("/api/favorites", { method: "POST", body: { key, on } });
    this.favs = new Set(list);
    $$(`[data-fav="${CSS.escape(key)}"]`).forEach((b) => { b.classList.toggle("on", on); b.innerHTML = `<i class="ti ti-star${on ? "-filled" : ""}"></i>`; b.title = on ? "Quitar de favoritos" : "Añadir a favoritos"; });
    toast(on ? "Añadido a favoritos" : "Quitado de favoritos");
    CS.emit("favs");
  },
};

// ---------- piezas de clips ----------
const CTXN = { A: "Acción", B: "Gaboche", C: "Relajo", D: "Real talk" };
const FACTORS = [["impactoEmocional", "Impacto emocional", 20], ["comentarios", "Comentarios", 20], ["retencion", "Retención", 20], ["sorpresa", "Sorpresa / controversia", 15], ["compartir", "Compartir", 15], ["contexto", "Claridad del contexto", 10]];
CS.score = (c) => Math.round(+(c?.score?.total ?? c?.score ?? 0) || 0);
CS.scoreCls = (s) => (s >= 90 ? "s90" : s >= 80 ? "s80" : s >= 70 ? "s70" : s >= 60 ? "s60" : "s0");
CS.level = (c) => { const s = CS.score(c); return c.level || (s >= 90 ? "Potencial viral extraordinario" : s >= 80 ? "Potencial viral muy alto" : s >= 70 ? "Potencial viral alto" : s >= 60 ? "Potencial moderado" : "No prioritario"); };
CS.ready = (c) => (c.ready !== undefined ? !!c.ready : c.status === "ok");
CS.dur = (c) => Math.max(0, (c.end || 0) - (c.start || 0));
CS.fileUrl = (jobId, f) => `/files/${encodeURIComponent(jobId)}/${encodeURIComponent(f)}`;
/** Grupo de un momento según lo que ya calcula el motor (categoría y etiqueta). */
CS.group = (c) => {
  const EK = { amenaza: "pelea", enfrentamiento: "pelea", tension: "pelea", discusion: "discusion", grupal: "discusion", polemica: "discusion", risas: "gracioso",
    confesion: "revelacion", emotivo: "revelacion", llanto: "revelacion", romance: "chisme", celebracion: "reaccion", aplausos: "reaccion", sorpresa: "reaccion", incomodo: "reaccion" };
  if (c.eventKey && EK[c.eventKey]) return EK[c.eventKey];
  const cat = String(c.category || "").toLowerCase(), l = c.label || "";
  if (/pelea|enfrentamiento|gaboche/.test(cat)) return "pelea";
  if (/discusi/.test(cat) || l === "polemica") return "discusion";
  if (l === "humor" || /gracios|relajo/.test(cat)) return "gracioso";
  if (l === "revelacion" || l === "emotivo" || /confes|revelaci|real talk|frase/.test(cat)) return "revelacion";
  if (l === "romance" || l === "chisme" || /romance|chisme/.test(cat)) return "chisme";
  return "reaccion";
};
CS.GROUPS = { pelea: ["Peleas y enfrentamientos", "ti-swords"], discusion: ["Discusiones", "ti-messages"], reaccion: ["Reacciones", "ti-mood-surprised"], gracioso: ["Momentos graciosos", "ti-mood-happy"], revelacion: ["Revelaciones y frases", "ti-quote"], chisme: ["Chisme y romance", "ti-heart"] };

/** Acontecimiento (Event Story Detection): confianza, revisión y evidencia. */
CS.conf = (c) => (c?.confidence == null ? null : Math.round(c.confidence * 100));
CS.confBadge = (c) => {
  const p = CS.conf(c); if (p == null) return "";
  return c.needsReview ? `<span class="badge warn" title="Confianza ${p}%: revísalo antes de publicar"><i class="ti ti-eye-check"></i>Revisar · ${p}%</span>`
    : `<span class="badge ok" title="Confianza de la detección">${p}% seguro</span>`;
};
const EVK = { frase: ["ti-quote", "Frase"], sonido: ["ti-wave-sine", "Sonido"], volumen: ["ti-volume", "Volumen"], turnos: ["ti-users", "Voces"], audiencia: ["ti-message-circle", "Audiencia"], visual: ["ti-eye", "Imagen"], silencio: ["ti-volume-off", "Silencio"] };
CS.evidenceList = (c, max = 8) => (c.evidence || []).slice(0, max).map((e) => `<li><i class="ti ${(EVK[e.kind] || ["ti-point"])[0]}"></i><span class="mono">${fmt(e.t)}</span><span>${escH(e.detalle)}</span></li>`).join("");
CS.STORY = [["antes", "Antes"], ["detonante", "Detonante"], ["climax", "Clímax"], ["reaccion", "Reacción"], ["cierre", "Cierre"]];
/** Línea de tiempo de la historia: antes · detonante · clímax · reacción · cierre (con su hora en el video). */
CS.storyLine = (c) => {
  const st = c.story; if (!st) return "";
  const d = Math.max(1, (c.end || 0) - (c.start || 0)), pos = (t) => Math.max(0, Math.min(100, (100 * ((t ?? c.start) - c.start)) / d));
  const at = { antes: st.antes?.t0, detonante: st.detonante?.t, climax: st.climax?.t, reaccion: st.reaccion?.t0, cierre: st.cierre?.t };
  const txt = { antes: st.antes?.resumen, detonante: st.detonante?.texto, climax: "", reaccion: st.reaccion?.que, cierre: "" };
  return `<div class="story"><div class="sbar">${CS.STORY.filter(([k]) => at[k] != null).map(([k, n]) => `<span class="dot ${k}" style="left:${pos(at[k])}%" title="${n} · ${fmt(at[k])}"></span>`).join("")}</div>
    <ol>${CS.STORY.filter(([k]) => at[k] != null).map(([k, n]) => `<li class="${k}"><b>${n}</b><span class="mono">${fmt(at[k])}</span>${txt[k] ? `<span>${escH(txt[k])}</span>` : ""}</li>`).join("")}</ol></div>`;
};

/** Textos por plataforma: los mismos que escribe publicar.txt (lib/pipeline.js → writePublish). */
CS.platformTexts = (c, job) => {
  const desc = String(c.description || "").split("\nFuente:")[0];
  const tags = (n) => (c.hashtags || []).slice(0, n).join(" ");
  const cta = c.cta || "";
  const fuente = `Fuente: ${job?.creator || ""} — ${job?.url || ""}`;
  return {
    tiktok: [c.title, `${cta} ${tags(5)}`.trim()].join("\n"),
    reels: [c.title, "", desc, "", cta, tags(8)].join("\n"),
    facebook: [`${desc} ${cta}`.trim(), tags(3)].join("\n"),
    shorts: [`${String(c.title || "").slice(0, 90)} #shorts`, desc, tags(3), "", fuente].join("\n"),
  };
};
CS.PLATFORMS = [["tiktok", "TikTok", "ti-brand-tiktok"], ["reels", "Instagram Reels", "ti-brand-instagram"], ["facebook", "Facebook Reels", "ti-brand-facebook"], ["shorts", "YouTube Shorts", "ti-brand-youtube"]];

/** Tarjeta de clip (se usa en Crear, Directos, Biblioteca y Lanzamientos). */
CS.clipCard = (c, job, { list = false, fav = true, source = false } = {}) => {
  const ready = CS.ready(c), s = CS.score(c), key = `${job.id}/${c.id}`, isFav = CS.lib.isFav(job.id, c.id);
  const media = ready
    ? `<img src="${CS.fileUrl(job.id, c.cover)}" alt="" loading="lazy"><button class="play" data-act="play" aria-label="Ver clip"><i class="ti ti-player-play-filled"></i></button>`
    : `<div class="ph"><i class="ti ti-loader-2"></i>Renderizando…</div>`;
  const hs = (c.hashtags || []).join(" ");
  const body = `
    <div class="meta"><span class="badge acc">${escH(c.category || c.label || "clip")}</span>${CS.confBadge(c)}<span class="tag">${fmt(CS.dur(c))}</span><span class="tag">${escH((c.startTimestamp || fmt(c.start)).slice(0, 8))}</span>${c.series ? `<span class="tag">Parte ${c.series.part}/${c.series.totalParts}</span>` : ""}${c.context ? `<span class="tag" title="Contexto ${escH(CTXN[c.context] || "")}">${escH(c.context)} · ${escH(CTXN[c.context] || "")}</span>` : ""}</div>
    <h4 title="${escH(c.title)}">${escH(c.title)}</h4>
    ${c.hook ? `<p class="hook">«${escH(c.hook)}»</p>` : ""}
    ${source ? `<p class="src" title="${escH(job.title)}"><i class="ti ti-video"></i> ${escH(job.title)}</p>` : ""}`;
  const acts = `<div class="acts">
      <a href="#/editor/${encodeURIComponent(job.id)}/${encodeURIComponent(c.id)}" title="Abrir en el editor"><i class="ti ti-adjustments-horizontal"></i><span class="lbl">Editor</span></a>
      <a href="#/viral/${encodeURIComponent(job.id)}/${encodeURIComponent(c.id)}" title="Ver el análisis viral"><i class="ti ti-chart-dots-3"></i><span class="lbl">Análisis</span></a>
      ${ready ? `<a href="${CS.fileUrl(job.id, c.file)}" download title="Descargar MP4"><i class="ti ti-download"></i><span class="lbl">MP4</span></a>` : ""}
      <button data-copy="${escH(`${c.title}\n\n${String(c.description || "")}\n\n${hs}`)}" title="Copiar título, descripción y hashtags"><i class="ti ti-copy"></i><span class="lbl">Texto</span></button>
    </div>`;
  return `<article class="clip" data-job="${escH(job.id)}" data-clip="${escH(c.id)}" id="clip_${escH(job.id)}_${escH(c.id)}">
    <div class="media">${media}${s ? `<span class="score scorep ${CS.scoreCls(s)}" title="${escH(CS.level(c))}"><i class="ti ti-flame"></i>${s}</span>` : ""}${fav && ready ? `<button class="fav${isFav ? " on" : ""}" data-fav="${escH(key)}" title="${isFav ? "Quitar de favoritos" : "Añadir a favoritos"}"><i class="ti ti-star${isFav ? "-filled" : ""}"></i></button>` : ""}</div>
    <div class="b">${list ? `<div class="main-t">${body}</div>` : body}${acts}</div></article>`;
};
// acciones de las tarjetas
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-fav]");
  if (f) { e.preventDefault(); const [j, c] = f.dataset.fav.split("/"); return CS.lib.toggleFav(j, c).catch((err) => toast(err.message, 3000, "err")); }
  const p = e.target.closest('[data-act="play"]');
  if (p) { const card = p.closest("[data-job]"); CS.openPlayer(card.dataset.job, card.dataset.clip); }
});

/** Ventana con el clip y sus datos. */
CS.openPlayer = async (jobId, clipId) => {
  let job = CS.lib.job(jobId);
  if (!job || !job.clips?.some((c) => c.id === clipId)) { await CS.lib.load(true).catch(() => {}); job = CS.lib.job(jobId); }
  let c = job?.clips?.find((x) => x.id === clipId);
  if (!c) { // trabajo todavía en curso: el plan sale del propio trabajo
    try { const plan = await api(`/api/jobs/${encodeURIComponent(jobId)}`); c = plan.clips.find((x) => x.id === clipId); job = { id: jobId, title: plan.source.title, creator: plan.source.creator, url: plan.source.url }; } catch {}
  }
  if (!c) return toast("Ese clip ya no está disponible.", 2500, "err");
  const s = CS.score(c), hs = (c.hashtags || []).join(" ");
  $("#playerBody").innerHTML = `<div class="pv"><video src="${CS.fileUrl(jobId, c.file)}" poster="${CS.fileUrl(jobId, c.cover)}" controls autoplay playsinline></video></div>
    <div class="pi" style="position:relative">
      <button class="icon-btn x" data-close aria-label="Cerrar"><i class="ti ti-x"></i></button>
      <div class="row"><span class="badge acc">${escH(c.category || c.label || "clip")}</span>${CS.confBadge(c)}${s ? `<span class="badge">${s}/100 · ${escH(CS.level(c))}</span>` : ""}</div>
      <h3>${escH(c.title)}</h3>${c.subtitle ? `<p class="small" style="color:var(--tx2);margin-top:-4px">${escH(c.subtitle)}</p>` : ""}
      ${c.hook ? `<p class="mute" style="font-style:italic">«${escH(c.hook)}»</p>` : ""}
      <dl class="kv"><dt>Video</dt><dd>${escH(job?.title || "")}</dd><dt>Tramo</dt><dd>${escH((c.startTimestamp || "").slice(0, 8))} → ${escH((c.endTimestamp || "").slice(0, 8))} (${fmt(CS.dur(c))})</dd>${c.eventTime != null ? `<dt>Momento clave</dt><dd>${fmt(c.eventTime)} del original</dd>` : ""}${c.participants?.length ? `<dt>Participantes</dt><dd>${escH(c.participants.join(", "))}</dd>` : ""}</dl>
      ${c.evidence?.length ? `<details class="dt"><summary>Evidencia (${c.evidence.length})</summary><ul class="evl">${CS.evidenceList(c)}</ul></details>` : ""}
      <div class="txtbox">${escH(String(c.description || "").split("\nFuente:")[0])}\n\n${escH(hs)}</div>
      <div class="row">
        <a class="btn primary sm" href="${CS.fileUrl(jobId, c.file)}" download><i class="ti ti-download"></i>MP4</a>
        <button class="btn sm" data-copy="${escH(c.title)}"><i class="ti ti-copy"></i>Título</button>
        <button class="btn sm" data-copy="${escH(`${String(c.description || "")}\n\n${hs}`)}"><i class="ti ti-copy"></i>Texto</button>
        <a class="btn ghost sm" href="#/editor/${encodeURIComponent(jobId)}/${encodeURIComponent(c.id)}" data-close><i class="ti ti-adjustments-horizontal"></i>Editor</a>
      </div>
    </div>`;
  const d = $("#dlgPlayer");
  d.onclose = () => { const v = $("video", d); if (v) { v.pause(); v.removeAttribute("src"); v.load(); } };
  d.showModal();
};
$("#dlgPlayer").addEventListener("click", (e) => { if (e.target.id === "dlgPlayer") e.target.close(); });

// ---------- navegación ----------
CS.view = (name, def) => { CS.views[name] = { ...def, name, el: null }; };
let CUR = null;
CS.go = (h) => { if (location.hash === h) route(); else location.hash = h; };
CS.setHead = (title, sub = "") => { $("#tbTitle").textContent = title; $("#tbSub").textContent = sub; document.title = `${title} · ClipSphere`; };
function parseHash() {
  let h = location.hash.replace(/^#\/?/, "");
  if (h === "directos" || h === "lanzamientos") h = h; // enlaces de versiones anteriores (#directos, #lanzamientos)
  const parts = h.split("/").filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  return { name: parts[0] || "inicio", params: parts.slice(1) };
}
async function route() {
  let { name, params } = parseHash();
  let v = CS.views[name];
  if (!v || (v.localOnly && CS.remote)) { name = "inicio"; params = []; v = CS.views.inicio; }
  if (CUR && CUR !== v) { CUR.el.hidden = true; try { CUR.hide?.(); } catch {} }
  if (!v.el) { v.el = document.createElement("section"); v.el.className = "view"; v.el.id = "v-" + name; $("#views").appendChild(v.el); v.mount(v.el); }
  const changed = CUR !== v;
  CUR = v; v.el.hidden = false;
  if (changed) { v.el.style.animation = "none"; void v.el.offsetWidth; v.el.style.animation = ""; window.scrollTo({ top: 0 }); }
  $$("#sbNav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === name));
  CS.setHead(v.title, v.sub || "");
  document.body.classList.remove("sb-open", "search-open");
  try { await v.show(params, v.el); } catch (e) { console.error(e); toast(e.message || "Algo falló al abrir esta sección", 3500, "err"); }
}
window.addEventListener("hashchange", route);
CS.route = route;
$("#sbOpen").onclick = () => document.body.classList.add("sb-open");
$("#sbClose").onclick = $("#sbScrim").onclick = () => document.body.classList.remove("sb-open");

// ---------- búsqueda global ----------
const sIn = $("#tbSearch"), sOut = $("#tbResults");
let sSel = 0, sItems = [];
async function doSearch() {
  const q = sIn.value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!q) { sOut.hidden = true; return; }
  const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  await CS.lib.load().catch(() => {});
  if (!CS.camps) CS.camps = await api("/api/campaigns").catch(() => []);
  const clips = CS.lib.clips().filter((c) => n(`${c.title} ${c.hook} ${c.category} ${(c.hashtags || []).join(" ")} ${(c.participants || []).join(" ")}`).includes(q)).slice(0, 6);
  const jobs = (CS.lib.data || []).filter((j) => n(`${j.title} ${j.creator}`).includes(q)).slice(0, 4);
  const camps = (CS.camps || []).filter((c) => n(c.tema).includes(q)).slice(0, 3);
  sItems = [
    ...clips.map((c) => ({ g: "Clips", h: `#/editor/${encodeURIComponent(c._job.id)}/${encodeURIComponent(c.id)}`, i: "ti-movie", t: c.title, s: `${c._job.title} · ${fmt(CS.dur(c))}` })),
    ...jobs.map((j) => ({ g: "Videos y directos", h: `#/${j.module === "live" ? "directos" : "crear"}/${encodeURIComponent(j.id)}`, i: j.module === "live" ? "ti-broadcast" : "ti-video", t: j.title, s: `${plural(j.clips?.length || 0, "clip", "clips")} · ${fdate(j.createdAt, { dateStyle: "medium" })}` })),
    ...camps.map((c) => ({ g: "Campañas", h: `#/lanzamientos/${encodeURIComponent(c.id)}`, i: "ti-rocket", t: c.tema, s: fdate(c.fecha, { dateStyle: "medium" }) })),
  ];
  sSel = 0;
  let last = "";
  sOut.innerHTML = sItems.length ? sItems.map((x, i) => `${x.g !== last ? `<div class="grp">${(last = x.g)}</div>` : ""}<a href="${escH(x.h)}" class="${i === 0 ? "sel" : ""}"><i class="ti ${x.i}"></i><div><span>${escH(x.t)}</span><small>${escH(x.s)}</small></div></a>`).join("") : `<div class="none">Sin resultados para «${escH(sIn.value.trim())}».</div>`;
  sOut.hidden = false;
}
let sT = null;
sIn.addEventListener("input", () => { clearTimeout(sT); sT = setTimeout(doSearch, 140); });
sIn.addEventListener("focus", () => { if (sIn.value.trim()) doSearch(); });
sIn.addEventListener("keydown", (e) => {
  const links = $$("a", sOut);
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!links.length) return; sSel = (sSel + (e.key === "ArrowDown" ? 1 : links.length - 1)) % links.length; links.forEach((a, i) => a.classList.toggle("sel", i === sSel)); }
  if (e.key === "Enter" && links[sSel]) { e.preventDefault(); location.hash = links[sSel].getAttribute("href"); closeSearch(); }
  if (e.key === "Escape") closeSearch();
});
function closeSearch() { sOut.hidden = true; sIn.blur(); document.body.classList.remove("search-open"); }
sOut.addEventListener("click", (e) => { if (e.target.closest("a")) setTimeout(closeSearch, 0); });
document.addEventListener("click", (e) => { if (!e.target.closest(".tb-search") && !e.target.closest("#tbSearchBtn")) { sOut.hidden = true; document.body.classList.remove("search-open"); } });
$("#tbSearchBtn").onclick = () => { document.body.classList.add("search-open"); setTimeout(() => sIn.focus(), 0); };
document.addEventListener("keydown", (e) => {
  if ((e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName || "")) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); document.body.classList.add("search-open"); sIn.focus(); }
});

// ---------- estado del sistema ----------
CS.refreshSys = async () => {
  try { CS.sys.check = await api("/api/check"); } catch { CS.sys.check = null; }
  const c = CS.sys.check;
  let kind = "ok", txt = "Sistema listo";
  if (!c) { kind = "err"; txt = "Sin conexión"; }
  else if (!c.tools.ytdlp || !c.tools.ffmpeg) { kind = "err"; txt = "Faltan herramientas"; }
  else if (!c.tools.whisper && !c.hasGroq) { kind = "warn"; txt = "Falta Whisper"; }
  else if (!c.fontOk) { kind = "warn"; txt = "Revisa la fuente"; }
  CS.sys.kind = kind; CS.sys.txt = txt;
  $("#tbSys .dot").className = "dot " + kind; $("#tbSysTxt").textContent = txt;
  $("#sbStatus").innerHTML = `<span class="dot ${kind}"></span><span>${escH(kind === "ok" ? "Motor local listo" : txt)}</span>`;
  CS.emit("sys", CS.sys);
  return CS.sys;
};
$("#tbSys").onclick = () => CS.go("#/inicio");

CS.loadCfg = async () => { CS.cfg = await api("/api/config").catch(() => CS.cfg || {}); CS.emit("cfg", CS.cfg); return CS.cfg; };

// ---------- actualizaciones ----------
CS.checkUpdate = async (manual = false) => {
  try {
    const u = await api("/api/update/check");
    CS.sys.update = u;
    $("#verLabel").textContent = u.current ? "v" + u.current : "";
    CS.emit("update", u);
    if (!u.available || CS.remote) return u;
    if (!manual && CS.ls.get("cs_skip") === u.latest) return u;
    $("#updText").innerHTML = `Hay una versión nueva de ClipSphere: <b>v${escH(u.latest)}</b>${u.notes?.length ? " — " + u.notes.map(escH).join(" · ") : ""}`;
    $("#updBar").classList.add("show"); $("#updBar").dataset.v = u.latest;
    if (CS.ls.get("cs_upd_noted") !== u.latest) { CS.ls.set("cs_upd_noted", u.latest); CS.notify("info", `Hay una versión nueva: v${u.latest}`, { href: "#/ajustes/actualizaciones", quiet: true }); }
    return u;
  } catch (e) { return { error: e.message }; }
};
$("#btnUpdLater").onclick = () => { CS.ls.set("cs_skip", $("#updBar").dataset.v); $("#updBar").classList.remove("show"); };
CS.applyUpdate = async (btn) => {
  const b = btn || $("#btnUpdate"); b.disabled = true; const old = b.innerHTML; b.textContent = "Actualizando…";
  try {
    const r = await api("/api/update/apply", { method: "POST" });
    $("#updText").textContent = `Listo: versión ${r.version}. Recargando…`; $("#updBar").classList.add("show");
    toast(`Actualizado a la versión ${r.version}. Recargando…`, 4000);
    setTimeout(() => location.reload(), 4000);
  } catch (e) { toast(e.message, 4000, "err"); b.disabled = false; b.innerHTML = old; }
};
$("#btnUpdate").onclick = () => CS.applyUpdate();

// ---------- abrir en el móvil ----------
CS.openPhone = async () => {
  try {
    const r = await api("/api/lan");
    $("#phoneUrls").innerHTML = r.urls.length ? r.urls.map((u) => `${escH(u)}<br>`).join("") : "No encontré la red Wi-Fi de la laptop.";
    $("#phoneCode").textContent = r.code;
    $("#dlgPhone").showModal();
  } catch { toast("Esto se ve desde la laptop"); }
};
$("#tbPhone").onclick = CS.openPhone;

// ---------- avisos de 🚀 Lanzamientos a la hora de publicar (con la app abierta; nunca publica solo) ----------
function beep() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18, 0.36].forEach((t, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = [880, 1175, 1568][i]; g.gain.setValueAtTime(0.0001, a.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + 0.16); o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.17); });
  } catch {}
}
CS.checkReminders = async () => {
  let list; try { list = await api("/api/campaigns"); } catch { return; }
  CS.camps = list;
  $("#actLaunch").hidden = !list.some((c) => c.running);
  const now = Date.now();
  for (const c of list) for (const it of c.calendario || []) {
    const t = new Date(it.at).getTime(), key = `cs_rem_${c.id}_${it.at}`;
    if (t <= now && now - t < 30 * 60e3 && !CS.ls.get(key)) {
      CS.ls.set(key, "1");
      CS.notify("warn", `🚀 ${c.tema} · ${it.slot}: hora de publicar «${it.title}»`, { sub: "Está en el Paquete del día", href: `#/lanzamientos/${c.id}`, ms: 12000 });
      beep();
    }
  }
};
