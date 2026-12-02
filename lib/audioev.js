// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
/**
 * Sonidos del audio segundo a segundo (risa, grito, aplausos, llanto, sorpresa, música, habla, silencio)
 * con un modelo LOCAL y gratis: EfficientAT mn10 (AudioSet, MIT) en ONNX → tools/audio_events.py.
 *
 * Opcional: Ajustes → Motor → «Detectar sonidos con IA local» (audioModel). La primera vez instala
 * onnxruntime con pip (~1 min). Si Python, pip o el modelo fallan, ClipSphere sigue igual que antes
 * (volumen + palabras) y lo dice en el registro. Nunca es obligatorio.
 */
const fs = require("node:fs");
const path = require("node:path");
const { run, pythonCmd } = require("./util");

const SCRIPT = path.join(__dirname, "..", "tools", "audio_events.py");
const MODEL = path.join(__dirname, "..", "tools", "audio_mn10.onnx");
let state = null; // null = sin probar · "ok" · "fail"
let failMsg = "";
let installing = null;

/** ¿Está activado en Ajustes? (por defecto sí: es local y gratis). */
const enabled = (cfg = {}) => cfg.audioModel !== false;

async function ensure(log = () => {}) {
  if (state === "ok") return true;
  if (state === "fail") return false;
  if (installing) return installing;
  installing = (async () => {
    if (!fs.existsSync(MODEL) || !fs.existsSync(SCRIPT)) { state = "fail"; failMsg = "falta el modelo de sonidos (actualiza ClipSphere)"; return false; }
    const py = pythonCmd();
    if (!py) { state = "fail"; failMsg = "no encontré Python"; return false; }
    const test = () => run(py[0], [...py.slice(1), "-c", "import onnxruntime,numpy;print(onnxruntime.__version__)"], { allowFail: true });
    let r = await test();
    if (r.code !== 0) {
      log("Sonidos con IA local: instalando onnxruntime (solo la primera vez, ~1 min)…");
      await run(py[0], [...py.slice(1), "-m", "pip", "install", "--user", "-q", "onnxruntime", "numpy"], { allowFail: true });
      r = await test();
    }
    if (r.code !== 0) { state = "fail"; failMsg = "no pude instalar onnxruntime"; return false; }
    state = "ok";
    return true;
  })();
  try { return await installing; } finally { installing = null; }
}

/** Estado para Ajustes / Inicio, sin instalar nada. */
function status() { return { state: state || "sin probar", error: failMsg || null, model: path.basename(MODEL), present: fs.existsSync(MODEL) }; }

/**
 * Analiza `file` (audio o video) desde `start` durante `dur` (0 = todo).
 * Devuelve { groups:[...], p:[[...]], offset } con una fila por segundo, o null si no está disponible.
 * cacheFile (opcional): se guarda y se reutiliza (Reintentar no lo repite).
 */
async function analyze({ ffmpeg, file, start = 0, dur = 0, workDir, cfg = {}, log = () => {}, signal, cacheFile = null }) {
  if (!enabled(cfg)) return null;
  if (cacheFile) { try { const c = JSON.parse(fs.readFileSync(cacheFile, "utf8")); if (c && Array.isArray(c.p)) return c; } catch {} }
  if (!(await ensure(log))) { log(`  Sonidos con IA local no disponibles (${failMsg}); sigo con volumen y palabras.`); return null; }
  const py = pythonCmd();
  const out = path.join(workDir, `ae_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.json`);
  try {
    const r = await run(py[0], [...py.slice(1), SCRIPT, ffmpeg, file, MODEL, out, String(start), String(dur)], { allowFail: true, signal });
    if (r.code !== 0 || !fs.existsSync(out)) {
      const m = /AUDIOEV_ERROR: (.*)/.exec(r.stderr || "");
      log(`  Sonidos con IA local fallaron (${m ? m[1].slice(0, 160) : "código " + r.code}); sigo con volumen y palabras.`);
      return null;
    }
    const res = JSON.parse(fs.readFileSync(out, "utf8"));
    res.offset = start;
    if (cacheFile) try { fs.writeFileSync(cacheFile, JSON.stringify(res)); } catch {}
    return res;
  } catch (e) {
    if (signal?.aborted) throw e;
    log(`  Sonidos con IA local fallaron (${e.message}); sigo con volumen y palabras.`);
    return null;
  } finally { try { fs.unlinkSync(out); } catch {} }
}

/**
 * Convierte el resultado en series por segundo ABSOLUTO: { risa:[], grito:[], ... } (índice = segundo del video).
 * Se pueden juntar varios análisis (directos: uno por tramo).
 */
function toSeries(results) {
  const S = {};
  Object.defineProperty(S, "_thr", { value: null, writable: true, enumerable: false });
  for (const r of [].concat(results || []).filter(Boolean)) {
    const off = Math.floor(r.offset || r.start || 0);
    r.groups.forEach((g, gi) => { S[g] = S[g] || []; r.p.forEach((row, i) => { S[g][off + i] = row[gi]; }); });
  }
  S._thr = calibrate(S);
  return S;
}

/** Umbral mínimo de "se oye" por grupo (las probabilidades de AudioSet son bajas, más aún mezcladas con voz). */
const THRESHOLDS = { risa: 0.08, grito: 0.1, aplausos: 0.08, llanto: 0.1, sorpresa: 0.08, musica: 0.5, silencio: 0.5 };
/**
 * Umbral de cada sonido para ESTE video: tiene que destacar sobre lo normal del video (como el volumen),
 * y nunca por debajo del mínimo. Así una risa mezclada con voz se ve, y un ruido de fondo constante no.
 */
function calibrate(series) {
  const thr = {};
  for (const k of Object.keys(THRESHOLDS)) {
    const v = (series?.[k] || []).filter((x) => x != null).sort((a, b) => a - b);
    const med = v.length ? v[Math.floor(v.length / 2)] : 0, p90 = v.length ? v[Math.floor(v.length * 0.9)] : 0;
    thr[k] = Math.max(THRESHOLDS[k], 3 * med + 0.02, p90 * 1.2);
  }
  return thr;
}

/**
 * Tramos donde un sonido se oye (≥ umbral) al menos minLen segundos seguidos dentro de [a, b).
 * Devuelve [{ kind, t0, t1, peak }].
 */
function spans(series, a, b, kinds = ["risa", "grito", "aplausos", "llanto", "sorpresa"], minLen = 1, thr = null) {
  const out = [];
  thr = thr || series?._thr || THRESHOLDS;
  for (const k of kinds) {
    const s = series?.[k]; if (!s) continue;
    let cur = null;
    for (let t = Math.floor(a); t <= Math.ceil(b); t++) {
      const v = s[t] ?? 0;
      if (v >= thr[k]) { if (!cur) cur = { kind: k, t0: t, t1: t + 1, peak: v }; else { cur.t1 = t + 1; cur.peak = Math.max(cur.peak, v); } }
      else if (cur) { if (cur.t1 - cur.t0 >= minLen) out.push(cur); cur = null; }
    }
    if (cur && cur.t1 - cur.t0 >= minLen) out.push(cur);
  }
  return out.sort((x, y) => x.t0 - y.t0);
}

module.exports = { analyze, ensure, status, enabled, toSeries, spans, calibrate, THRESHOLDS, MODEL };
