// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
// Render vertical 1080x1920: fondo desenfocado, video completo, título arriba,
// subtítulos en MAYÚSCULAS y atribución. Todo el texto va en un .ass (libass),
// así no hay que pelear con rutas de fuentes en drawtext en Windows.
const fs = require("node:fs");
const path = require("node:path");
const { run } = require("./util");

function assTime(x) {
  x = Math.max(0, x);
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60;
  return `${h}:${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
}

function esc(s) {
  return String(s).replace(/[{}]/g, "").replace(/\\/g, "／").replace(/\n/g, " ");
}

/** Quita emojis/símbolos que la fuente no tiene (se verían como cuadritos). */
function stripEmoji(s) {
  return String(s).replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
}

function cleanWord(w) {
  return w.replace(/\[\s*_+\s*\]/g, "***");
}

/**
 * Construye el .ass del clip. words = [{t,w}] absolutos del video original.
 * start/end = recorte en segundos del original.
 */
/** Tamaño del título según su largo: los largos bajan de tamaño para no pasar de ~3 renglones ni salirse del lienzo. */
function titleSize(t) { const n = stripEmoji(t).length; return n <= 30 ? 76 : n <= 50 ? 68 : n <= 75 ? 60 : 52; }

function buildAss({ words, start, end, title, subtitle = null, attribution, font, wordsPerCaption = 3, titleY = 610, subMarginV = 430, highlight = null }) {
  const dur = end - start;
  const capWords = words.filter((x) => x.t >= start - 0.05 && x.t < end);
  const ev = [];
  // Título editorial ARRIBA (caja), y debajo el texto secundario opcional, más pequeño. Nunca se mezclan con los subtítulos.
  const sub2 = subtitle ? esc(stripEmoji(subtitle)) : "";
  const tY = sub2 ? titleY - 64 : titleY;
  ev.push(`Dialogue: 1,${assTime(0)},${assTime(dur)},Title,,0,0,0,,{\\an2\\pos(540,${tY})\\fs${titleSize(title)}}${esc(stripEmoji(title).toUpperCase())}`);
  if (sub2) ev.push(`Dialogue: 1,${assTime(0)},${assTime(dur)},Sub2,,0,0,0,,{\\an2\\pos(540,${titleY})}${sub2}`);
  if (attribution) ev.push(`Dialogue: 1,${assTime(0)},${assTime(dur)},Attr,,0,0,0,,${esc(attribution)}`);
  for (let i = 0; i < capWords.length; i += wordsPerCaption) {
    const grp = capWords.slice(i, i + wordsPerCaption);
    const next = capWords[i + wordsPerCaption];
    const s = grp[0].t - start;
    let e = (next ? next.t : end) - start;
    e = Math.min(e, s + 2.5, dur);
    if (e <= s) continue;
    // palabras importantes en amarillo (ganchos, polémica, nombres, cifras…)
    const text = grp.map((x) => { const t = esc(cleanWord(x.w).toUpperCase()); return highlight && highlight(x.w) ? `{\\c&H00E1FF&}${t}{\\c}` : t; }).join(" ");
    ev.push(`Dialogue: 0,${assTime(s)},${assTime(e)},Sub,,0,0,0,,${text}`);
  }
  // Colores ASS en &HAABBGGRR. Amarillo FFE100 → &H0000E1FF
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,${font},76,&H0000E1FF,&H0000E1FF,&H50000000,&H00000000,-1,0,0,0,100,100,0,0,3,16,0,2,90,90,0,1
Style: Sub,${font},62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,2,2,140,140,${subMarginV},1
Style: Sub2,${font},42,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,4,1,2,110,110,0,1
Style: Attr,${font},32,&H30FFFFFF,&H30FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,0,2,60,60,120,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join("\n")}
`;
}

/** Copia la fuente a <jobDir>/fonts para que libass la encuentre sin rutas raras. */
function prepareFont(jobDir, fontFile) {
  const dir = path.join(jobDir, "fonts");
  fs.mkdirSync(dir, { recursive: true });
  if (fontFile && fs.existsSync(fontFile)) {
    const dest = path.join(dir, path.basename(fontFile));
    if (!fs.existsSync(dest)) fs.copyFileSync(fontFile, dest);
  }
}

/** Renderiza un clip. onProgress(0..1). */
/**
 * Pausas muertas a quitar dentro de un clip (segundos relativos al inicio del clip), usando el tiempo de cada palabra.
 * No se quitan silencios con ruido fuerte (risas, gritos, reacciones sin palabras).
 */
function silenceCuts(words, start, end, loudness = [], { minGap = 0.8, keep = 0.15 } = {}) {
  const ws = words.filter((x) => x.t >= start && x.t < end).sort((a, b) => a.t - b.t);
  const db = loudness.filter((x) => x > -70).sort((a, b) => a - b), p50 = db.length ? db[Math.floor(db.length / 2)] : null;
  const cuts = [];
  for (let i = 0; i < ws.length - 1; i++) {
    const estEnd = ws[i].t + Math.min(0.6, 0.07 * String(ws[i].w).length + 0.12);
    const a = estEnd + keep, b = ws[i + 1].t - keep;
    if (ws[i + 1].t - estEnd < minGap || b - a < 0.4) continue;
    if (p50 != null) { // ¿hay reacción en ese "silencio"? entonces se deja
      const seg = []; for (let s2 = Math.floor(a); s2 <= Math.floor(b); s2++) if (loudness[s2] > -70) seg.push(loudness[s2]);
      if (seg.length && Math.max(...seg) > p50 + 4) continue;
    }
    cuts.push([+(a - start).toFixed(2), +(b - start).toFixed(2)]);
  }
  return cuts;
}
/** Mueve las palabras al tiempo del clip ya sin pausas. Devuelve { words, end } en la misma escala que start. */
function squeezeWords(words, start, end, cuts) {
  const removedBefore = (rel) => cuts.reduce((acc, [a, b]) => acc + (rel >= b ? b - a : rel > a ? rel - a : 0), 0);
  const total = cuts.reduce((acc, [a, b]) => acc + (b - a), 0);
  return { words: words.map((x) => (x.t >= start && x.t < end ? { ...x, t: +(x.t - removedBefore(x.t - start)).toFixed(3) } : x)), end: end - total };
}

/** Tamaño y FPS del video original (lee la cabecera con ffmpeg). */
async function probe(ffmpeg, file) {
  const r = await run(ffmpeg, ["-hide_banner", "-i", file], { allowFail: true }).catch(() => ({ stderr: "" }));
  const line = String(r.stderr || "").split("\n").find((l) => /Video:/.test(l)) || "";
  const wh = /\b(\d{2,5})x(\d{2,5})\b/.exec(line), fp = /([\d.]+) fps/.exec(line) || /([\d.]+) tbr/.exec(line);
  return { w: wh ? +wh[1] : 0, h: wh ? +wh[2] : 0, fps: fp ? +fp[1] : 0 };
}
/** FPS de salida: los del original si son normales (24–60), si no 30. */
const outFps = (fps) => (fps >= 23.5 && fps <= 60.5 ? +(Math.round(fps * 1000) / 1000) : 30);

/**
 * FULL FRAME: dónde va el video original completo dentro del lienzo 1080×1920 (sin recortes ni deformación).
 * Franja de título arriba (desde y=300) y de subtítulos abajo (hasta y=1410): el video queda en medio y
 * los textos nunca tapan caras. Devuelve { w, h, x, y, titleY, subMarginV } (titleY = base del título).
 */
function fullFrameLayout(srcW, srcH) {
  if (!srcW || !srcH) return { w: 1080, h: 608, x: 0, y: 656, titleY: 610, subMarginV: 430 };
  const ar = srcW / srcH;
  if (ar < 0.62) return null; // ya es vertical: llena el lienzo (como antes)
  const TOP = 380, BOTTOM = 1410; // arriba queda sitio para un título de hasta 3 renglones + el texto secundario
  let w = 1080, h = Math.round(1080 / ar);
  if (h > BOTTOM - TOP) { h = BOTTOM - TOP; w = Math.round(h * ar); }
  w -= w % 2; h -= h % 2;
  let y = Math.round((1920 - h) / 2);
  if (y + h > BOTTOM) y = BOTTOM - h;
  if (y < TOP) y = TOP;
  y -= y % 2;
  return { w, h, x: Math.round((1080 - w) / 2 / 2) * 2, y, titleY: Math.max(250, y - 46), subMarginV: 430 };
}

async function renderClip({ ffmpeg, jobDir, source, clip, assName, outName, encoder = "libx264", onProgress, signal, framing = null, cuts = [], srcInfo = null }) {
  const dur = clip.end - clip.start;
  const outDur = dur - cuts.reduce((acc, [a, b]) => acc + (b - a), 0);
  const info = srcInfo || (await probe(ffmpeg, source));
  const FPS = outFps(info.fps);
  // quitar pausas muertas: se seleccionan solo los tramos con habla (video y audio a la vez)
  const keepExpr = cuts.length ? `not(${cuts.map(([a, b]) => `between(t,${a},${b})`).join("+")})` : null;
  const pre = keepExpr ? `[0:v]fps=${FPS},select='${keepExpr}',setpts=N/${FPS}/TB[v0];[0:a:0]aselect='${keepExpr}',asetpts=N/SR/TB[aout];` : "";
  const V = keepExpr ? "[v0]" : "[0:v]";
  const L = fullFrameLayout(info.w, info.h);
  const fg = L ? `[b]scale=${L.w}:${L.h}:flags=lanczos,setsar=1[fg];[bg][fg]overlay=${L.x}:${L.y}` : "[b]scale=1080:1920:force_original_aspect_ratio=decrease:flags=lanczos,setsar=1[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2";
  const vf = pre + (framing ? `${framing.replace(/\[0:v\]/g, V)};[rv]ass=${assName}:fontsdir=fonts[v]` :
    `${V}split[a][b];` +
    "[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=10:2,scale=1080:1920,eq=brightness=-0.25,setsar=1[bg];" +
    `${fg},ass=${assName}:fontsdir=fonts[v]`);
  // Calidad alta: casi sin pérdida visible respecto al original
  const enc = {
    libx264: ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-profile:v", "high"],
    h264_nvenc: ["-c:v", "h264_nvenc", "-preset", "p6", "-rc", "vbr", "-cq", "19", "-b:v", "0"],
    h264_qsv: ["-c:v", "h264_qsv", "-global_quality", "19"],
    h264_amf: ["-c:v", "h264_amf", "-quality", "quality", "-rc", "cqp", "-qp_i", "18", "-qp_p", "20"],
  }[encoder] || ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-profile:v", "high"];
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-nostats",
    // -t ANTES de -i: limita lo que se lee del original (si se quitan pausas, el clip sale más corto en vez de leer de más)
    "-ss", clip.start.toFixed(3), "-t", dur.toFixed(3), "-i", source,
    "-filter_complex", vf, "-map", "[v]", "-map", keepExpr ? "[aout]" : "0:a:0?",
    ...enc, "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outName,
  ];
  let last = -1;
  await run(ffmpeg, args, {
    cwd: jobDir,
    signal,
    onLine: (l) => {
      const m = /^out_time_us=(\d+)/.exec(l);
      if (!m || !onProgress) return;
      const p = Math.min(1, +m[1] / 1e6 / outDur);
      if (p - last >= 0.05 || p >= 1) { last = p; onProgress(p); }
    },
  });
}

/** Parte el texto de portada en renglones cortos para que se lea de lejos. */
function coverLines(text, max = 12) {
  const words = stripEmoji(String(text)).toUpperCase().split(/\s+/).filter(Boolean);
  const lines = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= max) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  // Un número o palabra suelta al final ("GTA / 6") se queda con la anterior.
  for (let i = lines.length - 1; i > 0; i--) if (lines[i].length <= 3 && (lines[i - 1] + " " + lines[i]).length <= max + 4) { lines[i - 1] += " " + lines[i]; lines.splice(i, 1); }
  return lines.slice(0, 4);
}

/**
 * Portada .jpg del clip. Con `text` (🚀 Lanzamientos) lleva el texto de portada encima, en amarillo.
 * Si el texto falla (fuente rara, ffmpeg viejo), queda la portada normal.
 */
async function thumbnail({ ffmpeg, jobDir, video, outName, at = 1.5, text = "", fontFile = "" }) {
  const plain = () => run(ffmpeg, ["-y", "-v", "error", "-ss", String(at), "-i", video, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", outName], { cwd: jobDir, allowFail: true });
  const lines = text ? coverLines(text) : [];
  if (!lines.length || !fontFile || !fs.existsSync(fontFile)) return plain();
  // Rutas relativas a la carpeta del trabajo: así no hay "C:" que escapar en drawtext (Windows).
  const tfRel = outName + ".txt", tf = path.join(jobDir, tfRel);
  fs.writeFileSync(tf, lines.join("\n"), "utf8");
  const fontRel = path.join("fonts", path.basename(fontFile));
  try { if (!fs.existsSync(path.join(jobDir, fontRel))) { fs.mkdirSync(path.join(jobDir, "fonts"), { recursive: true }); fs.copyFileSync(fontFile, path.join(jobDir, fontRel)); } } catch { return plain(); }
  const esc = (p) => "'" + p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "") + "'";
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.min(lines.length > 2 ? 54 : 64, Math.floor(500 / (longest * 0.72))); // que quepa a lo ancho
  const draw = (align) => `scale=540:-2,drawbox=y=ih*0.62:w=iw:h=ih*0.25:color=black@0.92:t=fill,drawtext=fontfile=${esc(fontRel)}:textfile=${esc(tfRel)}:fontsize=${size}:fontcolor=0xffe100:borderw=5:bordercolor=black:line_spacing=6${align}:x=(w-text_w)/2:y=h*0.745-text_h/2`;
  let r = await run(ffmpeg, ["-y", "-v", "error", "-ss", String(at), "-i", video, "-frames:v", "1", "-vf", draw(":text_align=C"), "-q:v", "3", outName], { cwd: jobDir, allowFail: true }).catch(() => ({ code: 1 }));
  if (r?.code) r = await run(ffmpeg, ["-y", "-v", "error", "-ss", String(at), "-i", video, "-frames:v", "1", "-vf", draw(""), "-q:v", "3", outName], { cwd: jobDir, allowFail: true }).catch(() => ({ code: 1 }));
  try { fs.unlinkSync(tf); } catch {}
  if (r?.code) return plain();
}

module.exports = { silenceCuts, squeezeWords, buildAss, renderClip, prepareFont, thumbnail, stripEmoji, coverLines, probe, outFps, fullFrameLayout, titleSize };
