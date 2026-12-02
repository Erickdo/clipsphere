// ClipSphere — © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
// ClipSphere — servidor local sin dependencias. Uso: node server.js  →  http://localhost:3600
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { runJob, tools, newJobDir, findResumableDir, updateYtdlp, rerenderClip, writePublish } = require("./lib/pipeline");
const audioev = require("./lib/audioev");
const { isWin, writeAtomic, slug } = require("./lib/util");
const localEngine = require("./lib/local");
const backup = require("./lib/backup");
const launch = require("./lib/launch");
const render = require("./lib/render");
const updater = require("./lib/updater");
const { createSecurity } = require("./lib/security");
const { keepEvent } = require("./lib/events");
const { createSecLog } = require("./lib/seclog");

const PORT = +process.env.PORT || 3600;
// Con "node --watch" (iniciar.bat) el proceso hijo no ve --watch en execArgv; Node marca esta variable.
const IS_WATCH = process.execArgv.some((a) => a.startsWith("--watch")) || !!process.env.WATCH_REPORT_DEPENDENCIES;

// Registro de errores: si ClipSphere se cierra solo, aquí queda el motivo (errores.log en la carpeta de la app).
const ERR_LOG = path.join(__dirname, "errores.log");
function logErr(kind, e) {
  const line = `[${new Date().toISOString()}] ${kind}: ${e && e.stack ? e.stack : e}\n`;
  try { fs.appendFileSync(ERR_LOG, line); } catch {}
  console.error("  " + line);
}
process.on("unhandledRejection", (e) => logErr("Promesa sin manejar", e));
process.on("uncaughtException", (e) => { logErr("Error inesperado", e); process.exit(1); });
process.on("exit", (code) => { if (code) try { fs.appendFileSync(ERR_LOG, `[${new Date().toISOString()}] Salió con código ${code}\n`); } catch {} });
const ROOT = __dirname;
const CONFIG_FILE = process.env.CLIPSPHERE_CONFIG || path.join(ROOT, "config.json");
// Secreto para firmar las sesiones del móvil: vive junto a config.json, nunca va al respaldo ni a git.
const SECRET_FILE = path.join(path.dirname(CONFIG_FILE), ".clipsphere-secret");
// Registro de seguridad (sin códigos ni claves), con rotación: seguridad.log junto a config.json.
const secLog = createSecLog(path.join(path.dirname(CONFIG_FILE), "seguridad.log"));
const reqInfo = (req, p) => ({ ip: req.socket.remoteAddress || "", metodo: req.method, ruta: p });

const DEFAULTS = {
  provider: "local",               // clips: siempre motor local (gratis). Textos de 🚀 Lanzamientos: Gemini gratis u Ollama
  momentTopics: "",                // temas del momento (coma): suben los clips que los mencionan
  lwAudio: "", lwLexico: "", lwRitmo: "", lwEscenas: "", // pesos del motor local (vacío = automático según el enfoque)
  geminiKey: "",
  groqKey: "",
  deepgramKey: "",
  geminiModel: "",                 // vacío = el Flash más nuevo disponible
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "qwen2.5:7b",
  outputRoot: path.join(os.homedir(), "Videos", "ClipSphere"),
  language: "es",
  clipLimit: 0,                    // 0 = sin límite: todos los momentos buenos
  minScore: 60,
  minSeconds: 90,
  maxSeconds: 200,
  maxHeight: 1080,
  encoder: "libx264",
  trimSilences: true,              // quitar pausas muertas dentro de cada clip (Ajustes → Motor)
  audioModel: true,                // sonidos con IA local (risas, gritos, aplausos, llanto): EfficientAT en ONNX, opcional
  visualScan: true,                // evidencia visual (personas en cuadro, movimiento) con OpenCV, opcional
  framingMode: "completo",         // encuadre: "completo" (video entero en 9:16 con fondo difuminado, sin recortes) o "inteligente"
  cookiesFile: "",                 // ruta a un cookies.txt (vacío = cookies.txt en la carpeta de ClipSphere)              
  keepSource: false,
  fontName: isWin ? "Arial Black" : "DejaVu Sans",
  fontFile: isWin ? "C:\\Windows\\Fonts\\ariblk.ttf" : "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  whisperModel: "small",
  focus: "todo",                    // enfoque de la IA: "todo", "peleas" (peleas y discusiones) o "gta" (streamers: detecta el contexto A–D)
  liveMinutes: 30,                 // en vivo pegado en "Videos": minutos a grabar (en "Directos" se elige en pantalla)
  liveScanMinutes: 5,              // directos: cada cuántos minutos la IA revisa lo nuevo
  audience: "República Dominicana, Latinoamérica y latinos en EE. UU.", // público al que apunta la IA
  accessCode: "",                  // código para entrar desde el móvil (se genera solo)
  backupEnabled: true,             // respaldo automático a OneDrive / Google Drive
  backupDir: "",                   // vacío = se detecta OneDrive o Google Drive solo
  backupClips: true,               // incluir los videos de los clips en el respaldo
};

/** Si pegan un ejemplo de código (curl…) en vez de la clave sola, extrae la clave. */
function cleanKey(k, kind) {
  k = String(k || "").trim();
  const re = kind === "gemini" ? /AIza[0-9A-Za-z_\-]{30,}|AQ\.[0-9A-Za-z_\-.]{30,}/ : kind === "groq" ? /gsk_[A-Za-z0-9]{20,}/ : kind === "deepgram" ? /(?<=Token\s+)[A-Za-z0-9_\-.]{30,}|\b[0-9a-f]{40}\b/i : /sk-ant-[A-Za-z0-9_\-]{20,}/;
  const m = k.match(re);
  return m ? m[0] : k.replace(/\s+/g, "");
}

function readConfigFile() {
  // Si config.json se dañó (corte de luz), se usa la copia anterior para no perder las claves.
  for (const f of [CONFIG_FILE, CONFIG_FILE + ".bak"]) {
    try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch {}
  }
  return null;
}
function loadConfig() {
  const c = { ...DEFAULTS, ...(readConfigFile() || {}) };
  if (!c.localEngineV1) { c.provider = "local"; c.localEngineV1 = true; } // v1.7: el motor local pasa a ser el principal
  { // pesos del motor local (vacío = automático según el enfoque)
    const lw = {}; for (const [k, n] of [["audio", "lwAudio"], ["lexico", "lwLexico"], ["ritmo", "lwRitmo"], ["escenas", "lwEscenas"]]) { const v = parseFloat(c[n]); if (isFinite(v) && v >= 0) lw[k] = Math.min(1, v); }
    c.localWeights = Object.keys(lw).length ? lw : null;
  }
  delete c.anthropicKey; delete c.claudeModel; // v1.9: sin IA de pago (Claude eliminado)
  if (c.provider === "claude") c.provider = "local";
  c.geminiKey = cleanKey(c.geminiKey, "gemini");
  c.groqKey = cleanKey(c.groqKey, "groq");
  c.deepgramKey = cleanKey(c.deepgramKey, "deepgram");
  return c;
}
function saveConfig(c) {
  try { if (readConfigFile()) fs.copyFileSync(CONFIG_FILE, CONFIG_FILE + ".bak"); } catch {}
  writeAtomic(CONFIG_FILE, JSON.stringify(c, null, 2));
  backupSoon();
}
// Respaldo: se pide al guardar ajustes, al terminar cada clip y cada video, y cada 30 min.
function backupSoon(only) { return backup.schedule(loadConfig, CONFIG_FILE, only); }

// ---- Acceso desde el móvil (misma red Wi-Fi) ----
function accessCode() {
  const c = loadConfig();
  if (!c.accessCode) { c.accessCode = String(Math.floor(100000 + Math.random() * 900000)); saveConfig(c); }
  return c.accessCode;
}
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === "IPv4" && !a.internal && !/^169\.254\./.test(a.address)) out.push(`http://${a.address}:${PORT}`);
  }
  return out;
}
const sec = createSecurity({ secretFile: SECRET_FILE, getCode: () => accessCode(), port: PORT });
function isLocal(req) {
  const ip = req.socket.remoteAddress || "";
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}
function cookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(/;\s*/).filter(Boolean).map((p) => { const i = p.indexOf("="); return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))]; }));
}
const PIN_PAGE = (err) => `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ClipSphere</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0d0f;color:#f2ede4;font-family:system-ui,sans-serif">
<form method="GET" action="/" style="width:min(340px,90vw);text-align:center">
<h1 style="font-size:34px;margin:0 0 6px">Clip<span style="color:#ffe100">Sphere</span></h1>
<p style="color:#8d8a84;margin:0 0 22px">Escribe el código que aparece en la laptop (⚙️ Ajustes → Abrir en el móvil)</p>
<input name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" autofocus placeholder="000000"
 style="width:100%;box-sizing:border-box;font-size:32px;letter-spacing:10px;text-align:center;padding:14px;border-radius:14px;border:1px solid #2c2c34;background:#16161a;color:#f2ede4">
${err ? `<p style="color:#ff8a70">${String(err).replace(/[<>&]/g, "")}</p>` : ""}
<button style="margin-top:16px;width:100%;padding:16px;border:0;border-radius:14px;background:#ffe100;color:#0d0d0f;font-size:18px;font-weight:800">Entrar</button>
</form></body></html>`;

// ---- Trabajos (uno a la vez, en cola) ----
const jobs = new Map(); // id → {id, url, dir, status, events:[], clients:Set, abort}
const queue = [];
let running = null;

function emit(job, ev) {
  ev.at = Date.now();
  keepEvent(job.events, ev); // memoria acotada (lib/events.js)
  if (ev.type === "done") { job.status = "done"; job.finishedAt = Date.now(); }
  if (ev.type === "error") { job.status = "error"; job.finishedAt = Date.now(); }
  if (ev.type === "recording") job.recording = !!ev.on;
  if ((ev.type === "clip" && ev.clip?.status === "ok") || ev.type === "done" || ev.type === "plan") backupSoon(job.id);
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const res of job.clients) res.write(data);
}

// Conexiones SSE: un latido cada 25 s detecta pestañas muertas; como mucho 20 por trabajo; nada queda colgado.
const SSE_MAX = 20;
function sseAttach(set, res, req) {
  if (set.size >= SSE_MAX) { const oldest = set.values().next().value; set.delete(oldest); try { oldest.end(); } catch {} }
  set.add(res);
  const beat = setInterval(() => { try { res.write(": latido\n\n"); } catch { drop(); } }, 25000);
  beat.unref();
  const drop = () => { clearInterval(beat); set.delete(res); };
  req.on("close", drop); res.on("error", drop); res.on("close", drop);
}
// Al terminar un trabajo: se cierran sus conexiones a los 2 min y se libera de la memoria a los 30 min
// (todo sigue en disco: el historial y los clips se abren igual). Como mucho 30 terminados en memoria.
function sweepJobs() {
  const t = Date.now();
  const finished = [...jobs.values()].filter((j) => j.status === "done" || j.status === "error").sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
  finished.forEach((j, i) => {
    if (!j.finishedAt) j.finishedAt = t;
    if (t - j.finishedAt > 2 * 60e3) for (const c of j.clients) { try { c.end(); } catch {} j.clients.delete(c); }
    if (i >= 30 || t - j.finishedAt > 30 * 60e3) jobs.delete(j.id);
  });
}
setInterval(sweepJobs, 60e3).unref();

async function pump() {
  if (running || !queue.length) return;
  const job = queue.shift();
  running = job;
  job.status = "running";
  try { fs.unlinkSync(path.join(job.dir, "error.json")); } catch {}
  emit(job, { type: "status", status: "running" });
  const cfg = { ...loadConfig(), ...job.options };
  // Si se cancela, se suelta enseguida aunque el paso actual (esperas, IA) no haya terminado.
  const cancelled = new Promise((_, rej) => job.abort.signal.addEventListener("abort", () => rej(new Error("Cancelado"))));
  try {
    await Promise.race([
      runJob({ url: job.url, cfg, jobDir: job.dir, emit: (e) => job.status !== "error" && emit(job, e), signal: job.abort.signal, recStop: job.recStop.signal }),
      cancelled,
    ]);
  } catch (e) {
    const msg = e.message === "Cancelado" ? "Cancelado por ti." : e.message;
    if (job.status !== "error") emit(job, { type: "error", msg });
    // Se guarda el motivo para verlo después en el historial (aunque se cierre la app).
    try { fs.mkdirSync(job.dir, { recursive: true }); writeAtomic(path.join(job.dir, "error.json"), JSON.stringify({ at: new Date().toISOString(), msg, url: job.url })); } catch {}
  } finally {
    running = null;
    backupSoon(job.id);
    pump();
  }
}

// ---- Historial desde disco ----
function listHistory(module) {
  const root = loadConfig().outputRoot;
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_") && d.name !== "clips" && d.name !== "crudos").map((d) => d.name); } catch {}
  const all = [];
  for (const d of dirs) {
    const dir = path.join(root, d);
    const plan = readJsonSafe(path.join(dir, "plan.json"));
    const info = readJsonSafe(path.join(dir, "info.json"));
    if (!plan && !info && !fs.existsSync(path.join(dir, "error.json"))) continue;
    const live = jobs.get(d);
    const errFile = readJsonSafe(path.join(dir, "error.json"));
    const jobFile = readJsonSafe(path.join(dir, "job.json"));
    const mod = jobFile?.module === "live" || info?.isLive || plan?.source?.mode === "live" ? "live" : "vod";
    if (module && mod !== module) continue;
    const ready = plan ? plan.clips.filter((c) => c.status === "ok" && fs.existsSync(path.join(dir, c.file))).length : 0;
    const allReady = plan && plan.clips.length > 0 && ready === plan.clips.length;
    const done = fs.existsSync(path.join(dir, "done.json")) || allReady;
    const status = live && (live.status === "running" || live.status === "queued") ? live.status : done ? "done" : live?.status === "error" || errFile ? "error" : "interrumpido";
    const vid = d.replace(/^\d{8}-\d{4}-/, "");
    all.push({ id: d, vid, title: plan?.source.title || info?.title || errFile?.url || d, creator: plan?.source.creator || info?.uploader, url: info?.url || plan?.source.url,
      createdAt: plan?.createdAt || new Date(fs.statSync(dir).mtimeMs).toISOString(), clips: plan?.clips.length || 0, ready, status,
      error: status === "error" ? errFile?.msg || "" : "", live: !!info?.isLive,
      onAir: !!info?.isLive && !!live?.recording && live.status === "running", module: mod });
  }
  for (const j of jobs.values()) if (!all.find((o) => o.id === j.id) && (!module || (j.options?.module === "live" ? "live" : "vod") === module)) all.push({ id: j.id, vid: j.id.replace(/^\d{8}-\d{4}-/, ""), title: j.url, url: j.url, status: j.status, createdAt: new Date(j.created).toISOString(), clips: 0, ready: 0 });
  all.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  // Un solo renglón por video: los terminados con clips siempre; de los intentos fallidos, solo el más reciente.
  const out = [], seenPending = new Set();
  for (const j of all) {
    if (j.status === "done" && j.clips > 0) { out.push(j); continue; }
    if (seenPending.has(j.vid)) continue;
    if (all.some((o) => o.vid === j.vid && o.status === "done" && o.clips > 0) && j.status !== "running" && j.status !== "queued") continue;
    seenPending.add(j.vid);
    out.push(j);
  }
  return out;
}
async function deleteVideo(id) {
  const cfg = loadConfig(), root = cfg.outputRoot;
  if (!/^[\w-][\w.-]{0,150}$/.test(id) || id.includes("..")) throw Object.assign(new Error("Trabajo no válido."), { status: 400 });
  const vid = id.replace(/^\d{8}-\d{4}-/, "");
  const busy = [...jobs.values()].some((j) => j.id.replace(/^\d{8}-\d{4}-/, "") === vid && (j.status === "running" || j.status === "queued"));
  if (busy) throw Object.assign(new Error("Ese video se está procesando. Cancélalo o espera a que termine para eliminarlo."), { status: 409 });
  let names = [];
  try { names = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_") && (d.name === id || d.name.replace(/^\d{8}-\d{4}-/, "") === vid)).map((d) => d.name); } catch {}
  if (!names.length) throw Object.assign(new Error("Ese video ya no está en esta PC."), { status: 404 });
  const rmOpts = { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }; // Windows a veces tiene el archivo abierto un instante
  for (const n of names) { fs.rmSync(path.join(root, n), rmOpts); jobs.delete(n); }
  if (vid && vid !== id && /^[\w-][\w.-]*$/.test(vid) && !vid.includes("..")) try { fs.rmSync(safeJoin(root, "_cache", vid), rmOpts); } catch {}
  const trashed = await backup.trash(cfg, names).catch(() => 0);
  console.log(`  Eliminado del historial: ${names.join(", ")}${trashed ? " (copia del respaldo movida a _papelera)" : ""}`);
  return { deleted: names.length, ids: names, trashed };
}
const rerendering = new Set();
function readJsonSafe(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } }
function readFavs(root) { const f = readJsonSafe(path.join(root, "_favoritos.json")); return Array.isArray(f) ? f.filter((k) => typeof k === "string") : []; }

function startJob({ url, dir, opts }) {
  const id = path.basename(dir);
  const prev = jobs.get(id);
  if (prev && (prev.status === "running" || prev.status === "queued")) return prev;
  // job.json: sección (videos/directos), link y opciones; así "Reintentar" funciona aunque se haya cerrado la app.
  const jf = path.join(dir, "job.json"), saved = readJsonSafe(jf) || {};
  const options = opts || prev?.options || saved.options || {};
  const module = saved.module === "live" ? "live" : options.module === "live" ? "live" : "vod";
  try { fs.mkdirSync(dir, { recursive: true }); writeAtomic(jf, JSON.stringify({ ...saved, url, module, options })); } catch {}
  const job = { id, url, dir, status: "queued", events: [], clients: prev ? prev.clients : new Set(), abort: new AbortController(), recStop: new AbortController(), options, created: Date.now() };
  jobs.set(id, job);
  queue.push(job);
  emit(job, { type: "status", status: "queued", position: queue.length });
  pump();
  return job;
}

// ---- HTTP ----
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".mp4": "video/mp4", ".jpg": "image/jpeg", ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml" };

// Cabeceras de seguridad para TODAS las respuestas (se ponen al inicio de cada solicitud con applySecHeaders).
// CSP: la interfaz está en un solo index.html con <script> y estilos en línea, por eso 'unsafe-inline';
// fuentes de Google Fonts y los íconos de jsDelivr; videos y portadas salen de /files (mismo origen).
// Sin "upgrade-insecure-requests": ClipSphere se usa por http:// en la PC y en el teléfono.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");
const SEC_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "content-security-policy": CSP,
};
// HSTS SOLO si la conexión llegó por HTTPS (hoy nunca: ClipSphere es http://localhost:3600 y http://<IP>:3600 en el Wi-Fi).
// Enviarla por http no sirve (los navegadores la ignoran) y, si algún día se pusiera detrás de HTTPS en el mismo
// nombre, obligaría a ese nombre a usar HTTPS por un año y el teléfono ya no entraría por http://. Por eso va condicionada.
const HSTS = "max-age=31536000; includeSubDomains";
function isHttps(req) {
  return !!req.socket.encrypted || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
}
function applySecHeaders(req, res) {
  for (const [k, v] of Object.entries(SEC_HEADERS)) res.setHeader(k, v);
  if (isHttps(req)) res.setHeader("strict-transport-security", HSTS);
}
function send(res, code, body, type = "application/json") {
  if (res.headersSent) { try { res.end(); } catch {} return; }
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", ...SEC_HEADERS, "x-created-by": "ClipSphere by Erick Nex - NexTech360" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

/** JSON estricto: Content-Type, tamaño máximo y JSON válido (si no, 415 / 413 / 400). */
function readBody(req, limit) { return sec.readJson(req, limit); }

function serveFile(req, res, file) {
  let st;
  try { st = fs.statSync(file); } catch { return send(res, 404, { error: "no existe" }); }
  const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range;
  if (range) {
    const [a, b] = range.replace("bytes=", "").split("-");
    const start = +a, end = b ? +b : st.size - 1;
    res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${st.size}`, "accept-ranges": "bytes", "content-length": end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "content-type": type, "content-length": st.size, "accept-ranges": "bytes" });
    fs.createReadStream(file).pipe(res);
  }
}

function safeJoin(base, ...parts) {
  const p = path.resolve(base, ...parts);
  if (!p.startsWith(path.resolve(base))) throw new Error("ruta inválida");
  return p;
}

const server = http.createServer(async (req, res) => {
  applySecHeaders(req, res); // cabeceras de seguridad en todas las respuestas (archivos, SSE, errores incluidos)
  try {
    const u = new URL(req.url, "http://x");
    const p = u.pathname;

    // 1) Host, Origin y token: ninguna página externa puede mandar órdenes (tampoco "desde localhost")
    try { sec.guardRequest(req); }
    catch (e) { secLog.log("solicitud-rechazada", { ...reqInfo(req, p), detalle: `${e.code}: host=${String(req.headers.host || "").slice(0, 60)} origin=${String(req.headers.origin || "-").slice(0, 80)}` }); throw e; }

    // 2) Desde otro aparato (móvil) hace falta una sesión firmada, que se gana con el código de 6 dígitos
    if (!isLocal(req)) {
      const ip = req.socket.remoteAddress || "?";
      const ck = cookies(req);
      let sess = sec.verifySession(ck.cs_s);
      const given = u.searchParams.get("c");
      const setCookies = [];
      // Comodidad: el teléfono que ya tenía la cookie vieja (v2.0 y antes) entra sin volver a escribir el código
      if (!sess && given === null && ck.cs_code && sec.safeEqual(ck.cs_code, accessCode())) {
        const tok = sec.issueSession();
        sess = sec.verifySession(tok);
        setCookies.push(sec.cookieHeader(tok), "cs_code=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
      }
      if (!sess && ck.cs_s) secLog.log("sesion-invalida", { ...reqInfo(req, p), detalle: "cookie con firma incorrecta, vencida o de un código anterior" });
      if (given !== null) {
        const r = sec.tryCode(ip, given);
        if (!r.ok) secLog.log(r.locked ? "bloqueo-temporal" : "acceso-fallido", { ...reqInfo(req, p), detalle: r.locked ? `espera ${Math.ceil(r.wait / 1000)} s` : `quedan ${r.left} intentos` });
        else secLog.log("acceso-correcto", reqInfo(req, p));
        if (r.ok) {
          res.writeHead(302, { "set-cookie": [sec.cookieHeader(sec.issueSession()), "cs_code=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"], location: "/", ...SEC_HEADERS });
          return res.end();
        }
        const msg = r.locked ? `Demasiados intentos. Espera ${Math.ceil(r.wait / 1000)} segundos.` : `Código incorrecto${r.left ? ` (te quedan ${r.left} intento${r.left === 1 ? "" : "s"} antes de esperar)` : ""}`;
        return send(res, r.locked ? 429 : 401, PIN_PAGE(msg), "text/html; charset=utf-8");
      }
      if (!sess) {
        if (p.startsWith("/api/") || p.startsWith("/files/")) { secLog.log("sin-autorizacion", reqInfo(req, p)); return send(res, 401, { error: "Falta el código de acceso", code: "auth" }); }
        const li = sec.lockInfo(ip);
        return send(res, 200, PIN_PAGE(li.locked ? `Demasiados intentos. Espera ${Math.ceil(li.wait / 1000)} segundos.` : ""), "text/html; charset=utf-8");
      }
      if (sec.needsRenew(sess)) setCookies.push(sec.cookieHeader(sec.issueSession())); // la sesión se renueva sola mientras la uses
      if (setCookies.length) res.setHeader("set-cookie", setCookies);
      if (p === "/api/config" && req.method === "POST") return send(res, 403, { error: "Los ajustes solo se cambian desde la laptop." });
      if (/\/open$/.test(p)) return send(res, 200, { ok: true, note: "La carpeta se abre en la laptop" });
    }

    // Token para la página (por si el servidor se reinició y la página tiene uno viejo)
    if (p === "/api/csrf" && req.method === "GET") return send(res, 200, { token: sec.csrf });

    // ---- Actualizaciones (solo desde la laptop) ----
    if (p === "/api/update/check") {
      try { return send(res, 200, await updater.check()); }
      catch (e) { return send(res, 200, { current: updater.localManifest().version, available: false, error: e.message }); }
    }
    if (p === "/api/update/rollback" && req.method === "POST") { // deshacer la última actualización (copia en _update_backup)
      if (!isLocal(req)) return send(res, 403, { error: "Esto se hace desde la laptop." });
      if (running || queue.length) return send(res, 409, { error: "Hay un trabajo en curso. Espera a que termine." });
      try { const r = updater.rollback((m) => console.log("  " + m)); send(res, 200, r); if (!IS_WATCH) setTimeout(() => process.exit(0), 800); return; }
      catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (p === "/api/update/apply" && req.method === "POST") {
      if (!isLocal(req)) return send(res, 403, { error: "La actualización se hace desde la laptop." });
      if (running || queue.length) return send(res, 409, { error: "Hay un trabajo en curso. Espera a que termine para actualizar." });
      try {
        const r = await updater.apply((m) => { console.log("  " + m); if (/dañado|falló|no es válido/.test(m)) secLog.log("actualizacion-integridad", { detalle: m }); });
        console.log(`\n  ClipSphere actualizado a la versión ${r.version} (${r.changed.length} archivos). Reiniciando…\n`);
        send(res, 200, r);
        // Si iniciar.bat usa --watch se reinicia solo; si no, salimos y el .bat lo vuelve a abrir.
        if (!IS_WATCH) setTimeout(() => process.exit(0), 800);
        return;
      } catch (e) { if (/dañado|falló|no es válido|ruta no permitida/.test(e.message)) secLog.log("actualizacion-integridad", { detalle: e.message }); return send(res, e.status || 500, { error: e.message }); }
    }

    // ---- Respaldo (solo desde la laptop) ----
    if (p.startsWith("/api/backup")) {
      if (!isLocal(req)) return send(res, 403, { error: "El respaldo se maneja desde la laptop." });
      if (p === "/api/backup") return send(res, 200, backup.status(loadConfig()));
      if (p === "/api/backup/run" && req.method === "POST") {
        const r = await backup.schedule(loadConfig, CONFIG_FILE);
        const st = backup.status(loadConfig());
        if (!r && st.error) return send(res, 500, { error: st.error });
        return send(res, 200, st);
      }
      if (p === "/api/backup/restore" && req.method === "POST") {
        try { return send(res, 200, await backup.restore(loadConfig(), CONFIG_FILE)); }
        catch (e) { return send(res, e.status || 500, { error: e.message }); }
      }
    }

    if (p === "/api/whoami") return send(res, 200, { local: isLocal(req) });

    if (p === "/api/cookies") { // sesión de YouTube (cookies.txt): se guarda solo en esta PC y nunca se devuelve
      if (!isLocal(req)) return send(res, 403, { error: "La sesión se pone desde la laptop." });
      const cf = path.join(ROOT, "cookies.txt");
      if (req.method === "GET") {
        let st = null; try { st = fs.statSync(cf); } catch {}
        const txt = st ? fs.readFileSync(cf, "utf8") : "";
        const n = (txt.match(/^[^#\n][^\t\n]*\t/gm) || []).length;
        return send(res, 200, { has: !!st, date: st ? st.mtimeMs : 0, youtube: /youtube\.com/.test(txt), count: n });
      }
      if (req.method === "DELETE") { try { fs.unlinkSync(cf); } catch {} return send(res, 200, { ok: true }); }
      if (req.method === "POST") {
        const body = await readBody(req, 3 * 1024 * 1024); // un cookies.txt puede pesar más
        const t = String(body.text || "").replace(/\r\n/g, "\n");
        const lines = t.split("\n").filter((l) => l && !l.startsWith("#") && l.split("\t").length >= 7);
        if (!lines.length) return send(res, 400, { error: "Ese archivo no es un cookies.txt válido (formato Netscape). Expórtalo con la extensión «Get cookies.txt LOCALLY»." });
        if (!lines.some((l) => /youtube\.com|google\.com/.test(l.split("\t")[0]))) return send(res, 400, { error: "Ese cookies.txt no tiene la sesión de YouTube. Expórtalo estando en youtube.com con tu cuenta iniciada." });
        writeAtomic(cf, "# Netscape HTTP Cookie File\n" + lines.join("\n") + "\n");
        return send(res, 200, { ok: true, count: lines.length });
      }
    }

    if (p === "/api/lan") {
      if (!isLocal(req)) return send(res, 403, { error: "solo desde la laptop" });
      return send(res, 200, { urls: lanUrls(), code: accessCode() });
    }

    if (p === "/favicon.ico") {
      res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "max-age=86400" });
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#ffe100"/><path d="M12 9l12 7-12 7z" fill="#0d0d0f"/></svg>');
    }
    // Archivos de la interfaz (estilos y secciones). Lista cerrada: solo app.css y public/js/<nombre>.js
    let ma;
    if ((ma = /^\/app\/(app\.css|js\/[a-z]+\.js)$/.exec(p)) && req.method === "GET") {
      try { return send(res, 200, fs.readFileSync(path.join(ROOT, "public", ma[1])), MIME[path.extname(ma[1])] + "; charset=utf-8"); }
      catch { return send(res, 404, { error: "no encontrado" }); }
    }
    if (p === "/" || p === "/index.html") {
      // la página lleva el token de seguridad: solo ella puede mandar órdenes al servidor
      const html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8").replace("</head>", `<meta name="cs-token" content="${sec.csrf}">\n</head>`);
      return send(res, 200, html, "text/html; charset=utf-8");
    }

    if (p === "/api/check") {
      const t = tools();
      const c = loadConfig();
      let ollama = false;
      if (c.provider === "ollama") { try { ollama = (await fetch(c.ollamaUrl + "/api/tags")).ok; } catch {} }
      const hasKey = true; // los clips no necesitan clave
      return send(res, 200, { tools: t, hasKey, hasGroq: !!(c.groqKey || c.deepgramKey), provider: c.provider, ollama, fontOk: fs.existsSync(c.fontFile), audioModel: { enabled: c.audioModel !== false, ...audioev.status() } });
    }

    if (p === "/api/config" && req.method === "GET") {
      const c = loadConfig();
      const mask = (k) => (k ? "••••" + k.slice(-4) : "");
      // el código del móvil solo se muestra en la laptop
      return send(res, 200, { ...c, geminiKey: mask(c.geminiKey), groqKey: mask(c.groqKey), deepgramKey: mask(c.deepgramKey), ...(isLocal(req) ? {} : { accessCode: undefined }) });
    }
    if (p === "/api/config" && req.method === "POST") {
      const body = await readBody(req);
      const c = loadConfig();
      for (const k of Object.keys(DEFAULTS)) {
        if (!(k in body)) continue;
        if (/Key$/.test(k) && (!body[k] || String(body[k]).startsWith("••••"))) continue;
        if (typeof DEFAULTS[k] === "number" && (String(body[k]).trim() === "" || !Number.isFinite(+body[k]))) continue; // vacío o inválido: no se guarda como 0
        c[k] = typeof DEFAULTS[k] === "number" ? +body[k] : typeof DEFAULTS[k] === "boolean" ? !!body[k] : String(body[k]).trim();
        if (k === "geminiKey") c[k] = cleanKey(c[k], "gemini");
        if (k === "groqKey") c[k] = cleanKey(c[k], "groq");
        if (k === "deepgramKey") c[k] = cleanKey(c[k], "deepgram");
      }
      saveConfig(c);
      return send(res, 200, { ok: true });
    }

    // Biblioteca: todos los trabajos con sus clips (lee los plan.json que ya existen; no copia ni mueve nada).
    if (p === "/api/library" && req.method === "GET") {
      const root = loadConfig().outputRoot;
      const out = [];
      for (const j of listHistory(null)) {
        let dir; try { dir = safeJoin(root, j.id); } catch { continue; }
        const plan = readJsonSafe(path.join(dir, "plan.json")), info = readJsonSafe(path.join(dir, "info.json"));
        let source = false; try { source = fs.readdirSync(path.join(root, "_cache", slug(info?.id || ""))).some((f) => /^video_/.test(f)); } catch {}
        out.push({ ...j, duration: info?.duration || 0, platform: plan?.source?.platform || "", campaign: plan?.campaign || null, sourceKept: source,
          hasPublish: fs.existsSync(path.join(dir, "publicar.txt")), hasAlgo: fs.existsSync(path.join(dir, "algoritmo.json")),
          clips: (plan?.clips || []).map((c) => ({ ...c, ready: c.status === "ok" && fs.existsSync(path.join(dir, c.file)) })) });
      }
      return send(res, 200, { jobs: out, favorites: readFavs(root) });
    }
    // Favoritos de la biblioteca (lista "trabajo/clip" en _favoritos.json de la carpeta de salida)
    if (p === "/api/favorites") {
      const root = loadConfig().outputRoot;
      if (req.method === "GET") return send(res, 200, readFavs(root));
      if (req.method === "POST") {
        const body = await readBody(req);
        const key = String(body.key || "");
        if (!/^[\w-][\w.-]{0,150}\/[\w.-]{1,40}$/.test(key) || key.includes("..")) return send(res, 400, { error: "Clip no válido." });
        const favs = readFavs(root).filter((k) => k !== key);
        if (body.on) favs.unshift(key);
        writeAtomic(path.join(root, "_favoritos.json"), JSON.stringify(favs.slice(0, 5000)));
        return send(res, 200, favs);
      }
    }
    // Subtítulos de un clip (solo lectura): palabras de la transcripción entre su inicio y su final, con las resaltadas.
    let mw;
    if ((mw = /^\/api\/jobs\/([\w-]+)\/clips\/([\w-]+)\/words$/.exec(p)) && req.method === "GET") {
      const root = loadConfig().outputRoot, dir = safeJoin(root, mw[1]);
      const plan = readJsonSafe(path.join(dir, "plan.json")), info = readJsonSafe(path.join(dir, "info.json"));
      const clip = plan?.clips.find((c) => c.id === mw[2]);
      if (!clip) return send(res, 404, { error: "Ese clip no existe." });
      const words = readJsonSafe(path.join(root, "_cache", slug(info?.id || ""), "words.json"));
      if (!Array.isArray(words)) return send(res, 200, { words: [], note: "La transcripción de este video ya no está en la PC." });
      const a = readJsonSafe(path.join(dir, "algoritmo.json")) || {};
      const extra = new Set([...Object.keys(a.keywords || {}).slice(0, 25), ...(a.people || []).flatMap((x) => String(x).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/))]);
      return send(res, 200, { words: words.filter((w) => w.t >= clip.start && w.t <= clip.end).slice(0, 3000).map((w) => ({ t: w.t, w: w.w, hl: localEngine.importantWord(w.w, extra) })) });
    }

    // Editar a mano los textos de un clip (título, texto secundario, descripción, hashtags, texto de portada)
    let me;
    if ((me = /^\/api\/jobs\/([\w-]+)\/clips\/([\w-]+)$/.exec(p)) && req.method === "PATCH") {
      const dir = safeJoin(loadConfig().outputRoot, me[1]);
      const plan = readJsonSafe(path.join(dir, "plan.json")), info = readJsonSafe(path.join(dir, "info.json"));
      const c = plan?.clips.find((x) => x.id === me[2]);
      if (!c) return send(res, 404, { error: "Ese clip no existe." });
      const body = await readBody(req);
      const txt = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n);
      const changed = [];
      if (body.title !== undefined) { const t = txt(body.title, 100); if (!t) return send(res, 400, { error: "El título no puede quedar vacío." }); if (t !== c.title) { c.title = t; changed.push("título"); } }
      if (body.subtitle !== undefined) { const t = txt(body.subtitle, 80) || null; if (t !== (c.subtitle || null)) { c.subtitle = t; changed.push("texto secundario"); } }
      if (body.description !== undefined) { const fuente = String(c.description || "").includes("\nFuente:") ? "\nFuente:" + String(c.description).split("\nFuente:")[1] : ""; const t = txt(body.description, 600); if (t + fuente !== c.description) { c.description = t + fuente; changed.push("descripción"); } }
      if (body.hashtags !== undefined) { const list = (Array.isArray(body.hashtags) ? body.hashtags : String(body.hashtags).split(/[\s,]+/)).map((x) => txt(x, 40).replace(/^#?/, "#").replace(/[^#\p{L}\p{N}_]/gu, "")).filter((x) => x.length > 1).slice(0, 12); if (list.join(" ") !== (c.hashtags || []).join(" ")) { c.hashtags = list; changed.push("hashtags"); } }
      let cover = false;
      if (body.coverText !== undefined) { const t = txt(body.coverText, 40); if (t !== (c.coverText || "")) { c.coverText = t; changed.push("texto de portada"); cover = true; } }
      if (changed.length) {
        c.edited = { ...(c.edited || {}), at: new Date().toISOString(), fields: [...new Set([...(c.edited?.fields || []), ...changed])], videoTitleStale: c.edited?.videoTitleStale || changed.includes("título") || changed.includes("texto secundario") };
        const ev = (plan.events || []).find((e) => e.clip === c.id); if (ev) ev.title = c.title;
        writeAtomic(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2));
        if (info) try { writePublish(dir, info, plan); } catch {}
        if (cover && fs.existsSync(path.join(dir, c.file))) await render.thumbnail({ ffmpeg: tools().ffmpeg, jobDir: dir, video: c.file, outName: c.cover, text: c.coverText || "", fontFile: loadConfig().fontFile }).catch(() => {});
        backupSoon();
      }
      return send(res, 200, { clip: c, changed });
    }
    // Volver a renderizar un clip con sus textos actuales (solo si el original sigue en la PC)
    if ((me = /^\/api\/jobs\/([\w-]+)\/clips\/([\w-]+)\/rerender$/.exec(p)) && req.method === "POST") {
      const live = jobs.get(me[1]);
      if (live && (live.status === "running" || live.status === "queued")) return send(res, 409, { error: "Ese trabajo todavía se está procesando. Espera a que termine." });
      if (rerendering.has(me[1] + "/" + me[2])) return send(res, 409, { error: "Ya se está renderizando ese clip." });
      rerendering.add(me[1] + "/" + me[2]);
      try {
        const cfg = loadConfig();
        const c = await rerenderClip({ cfg, jobDir: safeJoin(cfg.outputRoot, me[1]), clipId: me[2], log: (m) => console.log("  " + m) });
        if (c.edited) { c.edited.videoTitleStale = false; const dir = safeJoin(cfg.outputRoot, me[1]); const plan = readJsonSafe(path.join(dir, "plan.json")); const cc = plan?.clips.find((x) => x.id === me[2]); if (cc?.edited) { cc.edited.videoTitleStale = false; writeAtomic(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2)); } }
        backupSoon();
        return send(res, 200, { clip: c });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
      finally { rerendering.delete(me[1] + "/" + me[2]); }
    }

    if (p === "/api/jobs" && req.method === "GET") return send(res, 200, listHistory(["live", "vod"].includes(u.searchParams.get("module")) ? u.searchParams.get("module") : null));
    // Eliminar un video del historial: todos sus intentos, sus clips y el video descargado.
    const mDel = p.match(/^\/api\/jobs\/([^/]+)$/);
    if (mDel && req.method === "DELETE") {
      try { return send(res, 200, await deleteVideo(decodeURIComponent(mDel[1]))); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }

    if (p === "/api/jobs" && req.method === "POST") {
      const body = await readBody(req);
      const url = String(body.url || "").trim();
      // link real: http(s), sin espacios ni caracteres de control, tamaño razonable
      let okUrl = false; try { const uu = new URL(url); okUrl = /^https?:$/.test(uu.protocol) && !!uu.hostname; } catch {}
      if (!/^https?:\/\//.test(url) || !okUrl || url.length > 2048 || /[\s\x00-\x1f]/.test(url)) return send(res, 400, { error: "Pega un link válido (https://…)" });
      const cfg = loadConfig();
      // los clips los elige el motor local: no hace falta ninguna clave
      let dir = findResumableDir(cfg.outputRoot, url);
      const wantMod = body.options?.module === "live" ? "live" : "vod";
      const oldJob = dir && readJsonSafe(path.join(dir, "job.json"));
      if (dir && oldJob?.module && oldJob.module !== wantMod && !readJsonSafe(path.join(dir, "info.json"))?.isLive) dir = null; // cada sección con sus trabajos
      // Un en vivo de hace horas ya es otra transmisión: se empieza una grabación nueva.
      const oldInfo = dir && readJsonSafe(path.join(dir, "info.json"));
      if (oldInfo?.isLive && Date.now() - fs.statSync(path.join(dir, "info.json")).mtimeMs > 6 * 3600e3) dir = null;
      dir = dir || newJobDir(cfg.outputRoot, url);
      const opts = {};
      for (const k of ["minSeconds", "maxSeconds", "language", "maxHeight", "provider", "module", "liveMinutes", "focus", "campaign"]) if (body.options?.[k] !== undefined && body.options[k] !== "") opts[k] = typeof DEFAULTS[k] === "number" ? +body.options[k] : body.options[k];
      if (opts.focus !== undefined) opts.focus = ["peleas", "gta", "reality"].includes(opts.focus) ? opts.focus : "todo";
      // valores dentro de rangos sensatos (nada raro llega al pipeline)
      const clamp = (v, lo, hi, def) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
      if (opts.minSeconds !== undefined) opts.minSeconds = clamp(opts.minSeconds, 5, 600, DEFAULTS.minSeconds);
      if (opts.maxSeconds !== undefined) opts.maxSeconds = clamp(opts.maxSeconds, Math.max(10, opts.minSeconds || 5), 1800, DEFAULTS.maxSeconds);
      if (opts.liveMinutes !== undefined) opts.liveMinutes = clamp(opts.liveMinutes, 0, 720, DEFAULTS.liveMinutes);
      if (opts.maxHeight !== undefined) opts.maxHeight = [360, 480, 720, 1080, 1440, 2160].includes(opts.maxHeight) ? opts.maxHeight : DEFAULTS.maxHeight;
      if (opts.language !== undefined && !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$|^auto$/.test(String(opts.language))) delete opts.language;
      if (opts.module !== undefined) opts.module = opts.module === "live" ? "live" : "vod";
      if (opts.provider !== undefined) delete opts.provider; // los clips siempre usan el motor local
      if (opts.campaign !== undefined && !/^[a-z0-9-]{1,80}$/.test(String(opts.campaign))) return send(res, 400, { error: "Campaña no válida." });
      // 🚀 Lanzamientos: el trabajo lleva la campaña; si este video ya se procesó SIN ella, se hace aparte.
      let camp = null;
      if (opts.campaign) {
        try { camp = launch.readCampaign(cfg, String(opts.campaign)); } catch (e) { return send(res, e.status || 400, { error: e.message }); }
        opts.campaign = camp.id; opts.module = "vod";
        const oldPlan = readJsonSafe(path.join(dir, "plan.json"));
        if (oldPlan && oldPlan.campaign !== camp.id) dir = newJobDir(cfg.outputRoot, url);
      }
      const job = startJob({ url, dir, opts });
      if (camp) {
        const c = launch.readCampaign(cfg, camp.id);
        c.jobs = [...(c.jobs || []).filter((j) => j.jobId !== job.id), { jobId: job.id, url, title: String(body.title || url).slice(0, 200), at: new Date().toISOString() }];
        launch.saveCampaign(cfg, c);
      }
      return send(res, 200, { id: job.id });
    }

    // ---- 🚀 Lanzamientos (campañas) ----
    if (p.startsWith("/api/campaigns")) {
      const cfg = loadConfig();
      const deps = { tools, render, backupSoon: () => backupSoon() };
      try {
        if (p === "/api/campaigns" && req.method === "GET") {
          return send(res, 200, launch.listCampaigns(cfg).map((c) => ({
            id: c.id, tema: c.tema, fecha: c.fecha, missions: c.missions, running: launch.isRunning(c.id),
            calendario: (c.m5?.calendario || []).map((i) => ({ at: i.at, title: i.title, slot: i.slot })),
          })));
        }
        if (p === "/api/campaigns" && req.method === "POST") {
          const c = launch.createCampaign(cfg, await readBody(req));
          backupSoon();
          return send(res, 200, c);
        }
        let mm;
        if ((mm = /^\/api\/campaigns\/([a-z0-9-]+)\/events$/.exec(p))) return launch.subscribe(mm[1], res, req);
        if ((mm = /^\/api\/campaigns\/([a-z0-9-]+)$/.exec(p))) {
          if (req.method === "GET") return send(res, 200, launch.viewCampaign(cfg, mm[1]));
          if (req.method === "PATCH") { launch.updateCampaign(cfg, mm[1], await readBody(req)); backupSoon(); return send(res, 200, launch.viewCampaign(cfg, mm[1])); }
          if (req.method === "DELETE") {
            if (!isLocal(req)) return send(res, 403, { error: "Las campañas se borran desde la laptop." });
            if (launch.isRunning(mm[1])) return send(res, 409, { error: "Hay una misión corriendo. Espera a que termine." });
            launch.readCampaign(cfg, mm[1]);
            return send(res, 200, launch.deleteCampaign(cfg, mm[1]));
          }
        }
        if ((mm = /^\/api\/campaigns\/([a-z0-9-]+)\/mission\/(\d)$/.exec(p)) && req.method === "POST")
          return send(res, 200, launch.runMission(cfg, mm[1], mm[2], deps));
        if ((mm = /^\/api\/campaigns\/([a-z0-9-]+)\/package$/.exec(p)) && req.method === "POST") {
          const body = await readBody(req);
          const r = await launch.buildPackage(cfg, mm[1], body.day);
          backupSoon();
          return send(res, 200, { ...r, folder: isLocal(req) ? r.folder : undefined });
        }
        if ((mm = /^\/api\/campaigns\/([a-z0-9-]+)\/open$/.exec(p)) && req.method === "POST") {
          if (!isLocal(req)) return send(res, 403, { error: "La carpeta se abre en la laptop." });
          const body = await readBody(req);
          let dir = launch.campDir(cfg, mm[1]);
          if (/^\d{4}-\d{2}-\d{2}$/.test(body.day || "") && fs.existsSync(path.join(dir, "paquetes", body.day))) dir = path.join(dir, "paquetes", body.day);
          const cmd = isWin ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
          spawn(cmd, [dir], { detached: true, stdio: "ignore" }).unref();
          return send(res, 200, { ok: true });
        }
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
      return send(res, 404, { error: "no encontrado" });
    }

    let m;
    if ((m = /^\/api\/jobs\/([\w-]+)\/events$/.exec(p))) {
      const job = jobs.get(m[1]);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      if (!job) { res.write(`data: ${JSON.stringify({ type: "gone" })}\n\n`); return res.end(); }
      for (const ev of job.events) res.write(`data: ${JSON.stringify(ev)}\n\n`);
      sseAttach(job.clients, res, req);
      return;
    }
    if ((m = /^\/api\/jobs\/([\w-]+)$/.exec(p)) && req.method === "GET") {
      const dir = safeJoin(loadConfig().outputRoot, m[1]);
      try { return send(res, 200, JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"))); } catch { return send(res, 404, { error: "sin plan todavía" }); }
    }
    if ((m = /^\/api\/jobs\/([\w-]+)\/cancel$/.exec(p)) && req.method === "POST") {
      const job = jobs.get(m[1]);
      if (job && job.status !== "done" && job.status !== "error") {
        const qi = queue.indexOf(job);
        if (qi >= 0) queue.splice(qi, 1);
        emit(job, { type: "error", msg: "Cancelado por ti." });
        job.abort.abort();
      }
      return send(res, 200, { ok: true });
    }
    // Directos: seguir vigilando un directo que se cerró (con «Terminar grabación», o porque se cortó).
    if ((m = /^\/api\/jobs\/([\w-]+)\/resume-live$/.exec(p)) && req.method === "POST") {
      const dir = safeJoin(loadConfig().outputRoot, m[1]);
      const info = readJsonSafe(path.join(dir, "info.json"));
      if (!info?.isLive) return send(res, 400, { error: "Ese trabajo no es de un directo en vivo." });
      const live = jobs.get(m[1]);
      if (live && (live.status === "running" || live.status === "queued")) return send(res, 200, { id: live.id });
      try { fs.unlinkSync(path.join(dir, "done.json")); } catch {}
      const saved = readJsonSafe(path.join(dir, "job.json")) || {};
      // "Seguir vigilando" = hasta que el directo termine (o hasta que lo pares tú).
      const job = startJob({ url: info.url, dir, opts: { ...(saved.options || {}), module: "live", liveMinutes: 0 } });
      return send(res, 200, { id: job.id });
    }
    if ((m = /^\/api\/jobs\/([\w-]+)\/stop-recording$/.exec(p)) && req.method === "POST") {
      const job = jobs.get(m[1]);
      if (!job || job.status !== "running") return send(res, 400, { error: "Ese trabajo no está grabando." });
      job.recStop.abort();
      emit(job, { type: "log", msg: "Terminando la grabación: ahora saco los clips de lo grabado…" });
      return send(res, 200, { ok: true });
    }
    if ((m = /^\/api\/jobs\/([\w-]+)\/retry$/.exec(p)) && req.method === "POST") {
      const dir = safeJoin(loadConfig().outputRoot, m[1]);
      const info = readJsonSafe(path.join(dir, "info.json"));
      const url = info?.url || jobs.get(m[1])?.url || readJsonSafe(path.join(dir, "job.json"))?.url || readJsonSafe(path.join(dir, "error.json"))?.url;
      if (!url) return send(res, 400, { error: "No sé qué video era este trabajo; pega el link otra vez." });
      const job = startJob({ url, dir });
      return send(res, 200, { id: job.id });
    }
    if ((m = /^\/api\/jobs\/([\w-]+)\/open$/.exec(p)) && req.method === "POST") {
      const dir = safeJoin(loadConfig().outputRoot, m[1]);
      const cmd = isWin ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
      spawn(cmd, [dir], { detached: true, stdio: "ignore" }).unref();
      return send(res, 200, { ok: true });
    }
    if ((m = /^\/files\/([\w-]+)\/([\w.-]+)$/.exec(p))) {
      return serveFile(req, res, safeJoin(loadConfig().outputRoot, m[1], m[2]));
    }
    send(res, 404, { error: "no encontrado" });
  } catch (e) {
    if (["content-type", "too-large", "bad-json"].includes(e.code)) secLog.log("solicitud-invalida", { ...reqInfo(req, new URL(req.url, "http://x").pathname), detalle: e.code });
    send(res, e.status || 500, { error: e.message, ...(e.code ? { code: e.code } : {}) });
  }
});

const URL_APP = `http://localhost:${PORT}`;
function openBrowser() {
  if (!process.argv.includes("--open")) return;
  // Con "node --watch" el servidor se reinicia solo al actualizarse; abrir el navegador solo la primera vez.
  const mark = path.join(os.tmpdir(), "clipsphere-opened.txt");
  try { if (fs.readFileSync(mark, "utf8") === String(process.ppid)) return; } catch {}
  try { fs.writeFileSync(mark, String(process.ppid)); } catch {}
  const cmd = isWin ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
  const args = isWin ? ["/c", "start", "", URL_APP] : [URL_APP];
  spawn(cmd, args, { detached: true, stdio: "ignore" }).unref();
}

// PC nueva o reinstalada: si no hay ajustes pero sí respaldo, se recupera todo antes de arrancar.
async function restoreIfFresh() {
  if (readConfigFile()) return;
  try {
    const r = await backup.restore({ ...DEFAULTS }, CONFIG_FILE);
    if (r.config || r.restored) console.log(`\n  Respaldo recuperado: ${r.config ? "ajustes y claves, " : ""}${r.restored} archivos del historial.`);
  } catch {}
}

function startBackups() {
  const st = backup.status(loadConfig());
  if (st.enabled) console.log(st.dir ? `  Respaldo automático en: ${st.dir}\n` : "  Respaldo: no encontré OneDrive ni Google Drive. Elige una carpeta en Ajustes.\n");
  setTimeout(() => backupSoon(), 15000);
  setInterval(() => backupSoon(), 30 * 60 * 1000).unref();
}

server.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.log(`\n  ClipSphere ya está abierto en otra ventana. Abriendo ${URL_APP} …\n`);
    openBrowser();
    setTimeout(() => process.exit(0), 500);
  } else {
    console.error(e);
    process.exit(1);
  }
});

restoreIfFresh().then(() => server.listen(PORT, "0.0.0.0", () => {
  // Al abrir, pongo al día el descargador de videos sin hacer esperar a nadie.
  setTimeout(() => { try { const T = tools(); if (T.ytdlp && !running) updateYtdlp(T, (m) => console.log(m.trim())); } catch {} }, 5000);
  console.log(`\n  ClipSphere v${updater.localManifest().version} © 2026 · Creado por Erick Nex · NexTech360`);
  console.log(`\n  ClipSphere listo en ${URL_APP}\n  (deja esta ventana abierta mientras lo usas)\n`);
  const lan = lanUrls();
  if (lan.length) console.log(`  En el móvil (mismo Wi-Fi): ${lan[0]}   código: ${accessCode()}\n`);
  openBrowser();
  startBackups();
}));
