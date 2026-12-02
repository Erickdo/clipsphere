// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
/**
 * Lo que se VE en el tramo de un acontecimiento (opcional): personas en cuadro, movimiento y cortes de plano.
 * Usa el mismo detector de caras que el encuadre inteligente (OpenCV + YuNet, tools/visual_scan.py).
 * Solo aporta evidencia observable; nunca se usa para afirmar un beso, un golpe o una pelea.
 */
const fs = require("node:fs");
const path = require("node:path");
const { run, pythonCmd } = require("./util");
const reframe = require("./reframe");

const SCRIPT = path.join(__dirname, "..", "tools", "visual_scan.py");
const enabled = (cfg = {}) => cfg.visualScan !== false;

/** { start, faces:[n por seg], faceSize:[], motion:[], cuts:[seg relativos] } o null. */
async function scan({ ffmpeg, source, start, dur, workDir, cfg = {}, log = () => {}, signal }) {
  if (!enabled(cfg) || !source || !fs.existsSync(source)) return null;
  if (!(await reframe.ensure(log))) return null;
  const py = pythonCmd();
  const out = path.join(workDir, `vs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.json`);
  try {
    const r = await run(py[0], [...py.slice(1), SCRIPT, ffmpeg, source, Math.max(0, start).toFixed(3), Math.max(1, dur).toFixed(3), out], { allowFail: true, signal });
    if (r.code !== 0 || !fs.existsSync(out)) return null;
    return JSON.parse(fs.readFileSync(out, "utf8"));
  } catch (e) { if (signal?.aborted) throw e; return null; }
  finally { try { fs.unlinkSync(out); } catch {} }
}

module.exports = { scan, enabled };
