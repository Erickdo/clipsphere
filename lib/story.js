// ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
/**
 * EVENT STORY DETECTION — convierte cada momento elegido por el motor local en un ACONTECIMIENTO completo.
 *
 *   momento del motor ──► historia: antes · detonante · clímax · reacción · cierre (con sus horas)
 *                     ──► evidencia: frases exactas, sonidos (IA local), volumen, turnos de palabra, imagen, audiencia
 *                     ──► categoría SOLO si la evidencia la sostiene · confianza 0–1 · ¿requiere revisión?
 *                     ──► 3 propuestas de título (basadas en lo que se dijo de verdad) → la mejor
 *                     ──► texto secundario, descripción, hashtags y puntuación 0–100 con sus razones
 *   y entre momentos: une los que son la misma historia y quita los repetidos.
 *
 * Reglas editoriales (no negociables):
 *   · Nada se afirma por una sola señal. El volumen solo nunca hace "pelea"; un beso, un golpe o una agresión
 *     NO se afirman nunca desde el audio o la imagen: como mucho se cita lo que alguien DIJO.
 *   · Los nombres solo si son confiables (se repiten en lo que se dice o vienen del título/investigación).
 *   · Las citas son textuales: salen de la transcripción, con su hora como evidencia.
 */
const { sentences, lexScore } = require("./local");
const audioev = require("./audioev");

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hms = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---------- pistas en lo que se DICE (además del diccionario de local.js) ----------
const CUES = {
  amenaza: [/\bte (voy|vamos) a (dar|romper|partir|matar|joder|buscar|sacar|explotar|desbaratar)\b/, /\bvas a ver( lo que)?\b/, /\bme las vas a pagar\b/, /\bcuidado conmigo\b/, /\bno me provoques\b/, /\bte lo advierto\b/, /\bte va a pesar\b/, /\bno sabes con quien\b/, /\bte voy a dar una\b/, /\bi'?ll kill you\b/, /\byou'?ll see\b/],
  llanto: [/\bllor(ar|ando|e|o|a|aste|amos)\b/, /\blagrimas?\b/, /\bme duele\b/, /\bperdoname\b/, /\blo siento mucho\b/, /\bno aguanto\b/, /\bme parte el alma\b/, /\bcrying\b/, /\bi'?m sorry\b/],
  celebracion: [/\bfelicidades\b/, /\bfelicitaciones\b/, /\bgan(amos|o|aste|e)\b/, /\bcampeon(a|es)?\b/, /\blo logr(amos|e|aste)\b/, /\bbravo\b/, /\bviva\b/, /\bgo+l+\b/, /\bwe won\b/, /\bcongrat/],
  incomodo: [/\bincomod[oa]\b/, /\bque pena\b/, /\bque verguenza\b/, /\bme da pena\b/, /\bno se que decir\b/, /\bawkward\b/],
  sorpresa: [/\bno puede ser\b/, /\bno lo puedo creer\b/, /\ben serio\b/, /\bque fue eso\b/, /\bdios mio\b/, /\bwow\b/, /\bque\?/, /\bomg\b/, /\bwhat\?/],
  beso: [/\bbes(o|os|o|aron|arse|ame|arla|arlo|aste)\b/, /\ble dio un beso\b/, /\bme beso\b/, /\bkiss(ed)?\b/],
  // choque entre personas: reproche, negación directa, «ya basta»… (lo que el diccionario general no distingue)
  conflicto: [/\bno es verdad\b/, /\b(eso )?es (una )?mentira\b/, /\bmentiros[oa]\b/, /\bya basta\b/, /\bno me (hables|grites|toques|faltes)\b/, /\bestoy hart[oa]\b/, /\bdejame (tranquil|en paz)/, /\bsiempre (haces|dices|estas) (lo mismo|con eso)\b/, /\bcallate\b/, /\bque te pasa\b/, /\brespet(a|ame|eme)\b/, /\bno te metas\b/, /\bpor que (me )?(agarraste|cogiste|dijiste|hiciste|tocaste|tomaste)\b/, /\bshut up\b/, /\bthat'?s a lie\b/],
};
// lo que parece una pista pero no lo es («mándale un beso a tu mamá», «te voy a contar»)
const NOT = {
  beso: [/\b(un|muchos|mandale|manda|dale|le mando|les mando|besos?) (un )?besos? (a|para) (tu|su|mi|todos|todas|ustedes|la familia|el publico)\b/, /\bbesos (a|para) todos\b/, /\bun beso (a|para) (tu|su|mi) (mama|papa|abuela|abuelo|familia|hij[oa]s?|herman[oa]s?)\b/],
};
const has = (txt, k) => { const n = norm(txt); return CUES[k].some((re) => re.test(n)) && !(NOT[k] || []).some((re) => re.test(n)); };

// ---------- categorías: clave → nombre visible, etiqueta (grupos de la interfaz), hashtags ----------
const CAT = {
  amenaza:        ["Amenaza verbal", "tension", ["#tension", "#advertencia"]],
  enfrentamiento: ["Enfrentamiento verbal", "polemica", ["#enfrentamiento", "#discusion"]],
  grupal:         ["Discusión grupal", "polemica", ["#discusion", "#bulla"]],
  discusion:      ["Discusión", "polemica", ["#discusion", "#polemica"]],
  emotivo:        ["Momento emotivo", "emotivo", ["#emotivo", "#sentimientos"]],
  llanto:         ["Momento emotivo · llanto", "emotivo", ["#emotivo", "#lagrimas"]],
  confesion:      ["Confesión", "revelacion", ["#confesion", "#laverdad"]],
  romance:        ["Romance", "romance", ["#romance", "#amor"]],
  celebracion:    ["Celebración", "momento_epico", ["#celebracion", "#felicidad"]],
  aplausos:       ["Aplausos y reacción del público", "momento_epico", ["#aplausos", "#publico"]],
  risas:          ["Risas y bromas", "humor", ["#humor", "#risas"]],
  incomodo:       ["Momento incómodo", "reaccion", ["#incomodo", "#silencio"]],
  polemica:       ["Declaración polémica", "polemica", ["#polemica", "#loquedijo"]],
  sorpresa:       ["Reacción inesperada", "reaccion", ["#reaccion", "#sorpresa"]],
  tension:        ["Situación de tensión", "tension", ["#tension", "#drama"]],
  destacado:      ["Momento destacado", "reaccion", ["#momentos"]],
};

const WEAK_END = new Set("a al de del el la las los lo le les que y o u en con por para sin su sus mi mis tu tus un una unos unas se me te nos es fue muy haber estar ser ir hacer".split(" "));
/**
 * Frase corta y TEXTUAL para citar (2–max palabras), sin muletillas: se elige la cláusula con más fuerza
 * (separada por : ; , . ! ?) y nunca se corta a media idea ni en una palabra suelta como «de» o «lo».
 */
function quoteOf(text, max = 9, prefer = null) {
  let t = String(text || "").replace(/^((eh+|ah+|y|pues|entonces|bueno|o sea|este|mm+)[ ,…]+)+/i, "").replace(/\s+/g, " ").trim();
  t = t.replace(/^((ja|je|ha|js)+[!¡,. ]*)+/i, "").trim();
  const score = (c, i) => { let v = lexScore(c).pts + (/[!?]$/.test(c) ? 1 : 0); if (prefer === "last") v += i * 2; else if (prefer && prefer.some((re) => re.test(norm(c)))) v += 5; const n = c.split(" ").length; if (n > max) v -= 1; if (n < 3) v -= 1; return v; };
  // una exclamación o pregunta («¡…!», «¿…?») es una unidad propia: no se cita el relleno que va pegado delante
  const units = t.split(/(?<=[.!?…])\s+|\s+(?=[¡¿])/).map((x) => x.trim()).filter(Boolean);
  if (units.length > 1) {
    const sc = units.map((u, i) => (u.split(" ").length >= 2 || /^[¡¿]/.test(u) ? score(u, i) + (/^[¡¿]/.test(u) ? 0.5 : 0) : -9));
    const bi = sc.indexOf(Math.max(...sc));
    if (sc[bi] > 0 && (t.split(" ").length > max || units.some((u, i) => i !== bi && sc[i] <= 0))) t = units[bi];
  }
  if (t.split(" ").length <= max) return t.replace(/[,;:]+$/, "").trim();
  const clauses = t.split(/(?<=[:;,.!?])\s+/).map((x) => x.trim()).filter((x) => x.split(" ").length >= 2);
  let best = clauses.map((c, i) => [c, score(c, i)]).sort((a, b) => b[1] - a[1])[0]?.[0] || t;
  let w = best.split(" ");
  if (w.length > max) { w = w.slice(0, max); while (w.length > 3 && WEAK_END.has(norm(w[w.length - 1]).replace(/[^\p{L}]/gu, ""))) w.pop(); best = w.join(" ") + "…"; }
  return best.replace(/^[A-ZÁÉÍÓÚÑa-záéíóúñ]+:\s*/, (m) => (m.length < 12 ? "" : m)).replace(/[,;:]+$/, "").trim();
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const tidyQuote = (q) => { let x = cap(String(q).replace(/^[¡¿]+/, "").replace(/\.$/, "")); if (/!$/.test(x)) x = "¡" + x; else if (/\?$/.test(x)) x = "¿" + x; return x; };
const excl = (s) => (/^¡/.test(s) ? s : "¡" + s.replace(/[!.]+$/, "") + "!");

/**
 * Acontecimientos que el motor NO eligió pero tienen evidencia fuerte (risas, aplausos o llanto que se oyen,
 * una advertencia, una confesión, una celebración, una discusión de varias frases). Se proponen con su contexto.
 */
function proposeExtra({ clips, words, sents, audio, minS, maxS, range, loudAt = () => false }) {
  const covered = (t) => clips.some((c) => t >= c.start - 5 && t <= c.end + 5);
  const seeds = [];
  for (const sp of audioev.spans(audio, range[0], range[1], ["risa", "aplausos", "llanto", "grito"], 2)) seeds.push({ t: sp.t0, why: "sonido:" + sp.kind });
  for (const x of sents) {
    if (x.start < range[0] || x.end > range[1]) continue;
    const n = norm(x.text);
    if (has(n, "amenaza")) seeds.push({ t: x.start, why: "amenaza" });
    else if (lexScore(x.text).hits.confesion) seeds.push({ t: x.start, why: "confesion" });
    else if (has(n, "celebracion") && /!/.test(x.text)) seeds.push({ t: x.start, why: "celebracion" });
    else if (has(n, "beso")) seeds.push({ t: x.start, why: "romance" });
    // pregunta + silencio largo + titubeo o «qué pena»: posible momento incómodo
    else if (/\?\s*$/.test(x.text) && x.pauseAfter >= 2.5) { const nx = sents.find((y) => y.start >= x.end && y.start < x.end + 8); if (nx && (has(nx.text, "incomodo") || /^(eh+|em+|mm+|este)\b/i.test(nx.text.trim()))) seeds.push({ t: x.start, why: "incomodo" }); }
  }
  // choque: 2+ frases de reproche/negación en menos de 15 s, o una con exclamación y la voz alzada
  const conf = sents.filter((x) => has(x.text, "conflicto") && x.start >= range[0] && x.end <= range[1]);
  for (let i = 0; i < conf.length; i++) if ((conf[i + 1] && conf[i + 1].start - conf[i].start <= 15) || (/!/.test(conf[i].text) && loudAt(conf[i].start, conf[i].end))) seeds.push({ t: conf[i].start, why: "discusion" });
  // discusión: 2+ frases polémicas en menos de 20 s
  const pol = sents.filter((x) => (lexScore(x.text).hits.polemica || 0) > 0 && x.start >= range[0] && x.end <= range[1]);
  for (let i = 0; i + 1 < pol.length; i++) if (pol[i + 1].start - pol[i].start <= 20) seeds.push({ t: pol[i].start, why: "discusion" });
  const out = [];
  for (const sd of seeds.sort((a, b) => a.t - b.t)) {
    if (covered(sd.t) || out.some((o) => sd.t >= o.start - 5 && sd.t <= o.end + 5)) continue;
    // ventana: un sonido arranca ~8 s antes (lo que lo provocó); una frase arranca en ella misma (el contexto
    // anterior lo añade después el análisis, solo si sirve). Se extiende hasta la duración mínima, en frases enteras.
    const back = sd.why.startsWith("sonido:") ? 8 : 0.3;
    const i0 = Math.max(0, sents.findIndex((x) => x.end > sd.t - back));
    let a = sents[i0]?.start ?? sd.t, b = a, j = i0, k = i0;
    while (j < sents.length && (b - a < Math.max(minS, sd.t - a + 10)) && sents[j].end - a <= maxS) { b = sents[j].end; j++; }
    while (b - a < minS && k > 0 && b - sents[k - 1].start <= maxS) { k--; a = sents[k].start; } // al final del video: hacia atrás
    if (b - a < minS * 0.85) continue;
    out.push({ start: +a.toFixed(2), end: +b.toFixed(2), title: "", hook: "", description: "", hashtags: [], participants: [], proposedBy: sd.why, score: 0 });
  }
  return out;
}

/** Factores 0–100 para un acontecimiento propuesto por la evidencia (el motor no lo puntuó). */
function baseFactors({ strongText, sndScore, jumps, deton, start, story, people, risas, marks }) {
  return {
    impactoEmocional: Math.round(20 * clamp01(0.45 * clamp01(strongText / 7) + 0.35 * sndScore + 0.2 * (jumps ? 1 : 0))),
    comentarios: Math.round(20 * clamp01(strongText / 8 + (people ? 0.15 : 0))),
    retencion: Math.round(20 * clamp01(0.55 + (deton && deton - start <= 6 ? 0.25 : 0) + (story.reaccion ? 0.15 : 0))),
    sorpresa: Math.round(15 * clamp01(0.3 + (jumps ? 0.3 : 0) + sndScore * 0.4)),
    compartir: Math.round(15 * clamp01(0.3 + (risas ? 0.4 : 0) + (marks ? 0.2 : 0) + clamp01(strongText / 10) * 0.3)),
    contexto: Math.min(10, (story.antes ? 3 : 0) + (story.reaccion ? 3 : 0) + 2 + (people ? 2 : 0)),
  };
}

/**
 * Analiza los momentos elegidos y los convierte en acontecimientos.
 * @returns {{ clips: object[], events: object[] }}
 */
function analyzeStories({ clips = [], words = [], loudness = [], audio = null, cfg = {}, info = {}, profile = null, live = false, log = () => {} }) {
  words = (words || []).filter((w) => w && isFinite(w.t) && w.w).sort((a, b) => a.t - b.t);
  if (!clips.length || words.length < 5) return { clips, events: [] };
  const minS = +cfg.minSeconds || 20, maxS = Math.max(minS + 5, +cfg.maxSeconds || 90);
  const hardMax = maxS <= 60 ? Math.min(90, cfg.hardMaxSeconds || 90) : maxS;
  const sents = sentences(words, 0.9);
  const valid = loudness.filter((x) => x > -70).sort((a, b) => a - b);
  const p50 = valid.length ? valid[Math.floor(valid.length * 0.5)] : -30, p75 = valid.length ? valid[Math.floor(valid.length * 0.75)] : -25;
  const knownPeople = new Set((profile?.people || []).flatMap((p) => String(p).split(/\s+/)));
  const speakerAt = (a, b) => new Set(words.filter((w) => w.t >= a && w.t < b && w.s != null).map((w) => String(w.s).split(":").pop()));
  const jumps = (a, b) => { const out = []; for (let t = Math.floor(a); t < Math.ceil(b); t++) { const db = loudness[t]; if (db == null || db <= -70) continue; const prev = [1, 2, 3].map((k) => loudness[t - k]).filter((x) => x != null && x > -70); if (!prev.length) continue; const j = db - prev.reduce((s, x) => s + x, 0) / prev.length; if (j >= 8 && db >= p75) out.push({ t, db: +j.toFixed(1) }); } return out; };
  const sentIn = (a, b) => sents.filter((s) => s.end > a && s.start < b);
  // acontecimientos con evidencia fuerte que el motor no había elegido
  const range = [Math.min(...clips.map((c) => c.start), words[0].t), Math.max(...clips.map((c) => c.end), words[words.length - 1].t)];
  const loudAt = (a, b) => { for (let t = Math.floor(a); t <= b; t++) if ((loudness[t] ?? -90) >= p75 + 6) return true; return false; };
  const extra = proposeExtra({ clips, words, sents, audio, minS, maxS, range, loudAt });
  if (extra.length) log(`  La evidencia propone ${extra.length} acontecimiento${extra.length === 1 ? "" : "s"} más (${extra.map((e) => e.proposedBy.replace("sonido:", "")).join(", ")}).`);
  clips = [...clips, ...extra];

  const refined = clips.map((c0) => {
    const c = { ...c0 };
    // ---------- 1) contexto: lo que pasó ANTES (pregunta, provocación, frase que lo explica) ----------
    let start = c.start, end = c.end;
    const firstIdx = sents.findIndex((s) => s.end > start - 0.05);
    for (let k = firstIdx - 1, added = 0; k >= 0 && added < 4; k--) {
      const p = sents[k], nx = sents[k + 1];
      if (!nx || nx.start - p.end > 2.2 || end - p.start > hardMax || start - p.start > 25) break;
      const lx = lexScore(p.text);
      const useful = /\?\s*$/.test(p.text) || lx.pts >= 1.5 || (c.participants || []).some((n) => p.text.includes(n));
      if (!useful && added > 0) break;
      if (!useful && nx.start - p.end > 1.2) break;
      start = p.start; added++;
    }
    // ---------- 2) lo que pasó DESPUÉS: reacciones (risas, aplausos, voces alzadas, exclamaciones) ----------
    const reactSpans = audioev.spans(audio, end - 1, end + 15, ["risa", "aplausos", "grito", "llanto", "sorpresa"]).filter((s) => s.t0 <= end + 3);
    let reactEnd = reactSpans.length ? Math.max(...reactSpans.map((s) => s.t1)) : end;
    const after = sents.filter((s) => s.start >= end - 0.05 && s.start < end + 6);
    for (const s of after) { if (/[!?]$/.test(s.text) || lexScore(s.text).hits.emocion || lexScore(s.text).hits.risa || has(s.text, "sorpresa")) reactEnd = Math.max(reactEnd, s.end); else break; }
    if (reactEnd > end) {
      const lastSent = sents.filter((s) => s.start < reactEnd + 0.5).pop();
      const newEnd = Math.min(start + hardMax, Math.max(reactEnd, lastSent ? lastSent.end : reactEnd) + 0.3);
      if (newEnd > end + 0.5) end = +newEnd.toFixed(2);
    }
    if (end - start > hardMax) start = end - hardMax; // nunca más largo de lo permitido: se recorta el antecedente
    // al recortar, empezar al inicio de una frase
    const st0 = sents.find((s) => s.start >= start - 0.05); if (st0 && st0.start < end - minS * 0.5) start = st0.start;

    // ---------- 3) evidencia ----------
    const inS = sentIn(start, end);
    const allText = inS.map((s) => s.text).join(" ");
    const scored = inS.map((s) => ({ s, ...lexScore(s.text) })).sort((x, y) => y.pts - x.pts);
    const evidence = [];
    const hitsAll = {}; for (const x of inS) { const h = lexScore(x.text).hits; for (const k in h) hitsAll[k] = (hitsAll[k] || 0) + h[k]; }
    const meaningful = (x) => Object.keys(x.hits).some((k) => k !== "gancho");
    for (const x of scored.filter(meaningful).slice(0, 3)) if (x.pts >= 2) evidence.push({ t: +x.s.start.toFixed(2), kind: "frase", detalle: `«${quoteOf(x.s.text, 14)}»`, clases: Object.keys(x.hits) });
    const snd = audioev.spans(audio, start, end, ["risa", "grito", "aplausos", "llanto", "sorpresa"], 1);
    const SND = { risa: "Risas", grito: "Voces alzadas / gritos", aplausos: "Aplausos", llanto: "Posible llanto", sorpresa: "Exclamación de sorpresa" };
    for (const s of snd) evidence.push({ t: s.t0, t1: s.t1, kind: "sonido", detalle: `${SND[s.kind]} (${hms(s.t0)}–${hms(s.t1)}, ${Math.round(s.peak * 100)}%)`, sonido: s.kind, prob: s.peak });
    const jp = jumps(start, end);
    if (jp.length) evidence.push({ t: jp[0].t, kind: "volumen", detalle: `La voz sube de golpe (+${Math.max(...jp.map((j) => j.db))} dB) en ${jp.length === 1 ? hms(jp[0].t) : jp.length + " momentos"}` });
    const spk = speakerAt(start, end);
    let turns = 0; { let last = null; for (const w of words) { if (w.t < start || w.t >= end || w.s == null) continue; const s = String(w.s).split(":").pop(); if (last != null && s !== last) turns++; last = s; } }
    if (spk.size >= 2) evidence.push({ t: start, kind: "turnos", detalle: `${spk.size} voces distintas · ${turns} cambios de turno` });
    const marks = (profile?.marks || []).filter((m) => m.t >= start - 3 && m.t <= end);
    if (marks.length) evidence.push({ t: marks[0].t, kind: "audiencia", detalle: `${marks.length} comentario${marks.length === 1 ? "" : "s"} de la gente marca${marks.length === 1 ? "" : "n"} este minuto` });
    const sndKinds = new Set(snd.filter((s) => s.t1 - s.t0 >= 1).map((s) => s.kind));
    const sndLong = (k, n = 2) => snd.some((s) => s.kind === k && s.t1 - s.t0 >= n);

    // ---------- 4) participantes confiables ----------
    const people = [...new Set([...(c.participants || []).filter(Boolean), ...[...knownPeople].filter((n) => n.length > 3 && allText.includes(n))])].slice(0, 3);

    // ---------- 5) categoría: SOLO con evidencia ----------
    const h = (k) => hitsAll[k] || 0;
    const loudSustained = (() => { let run = 0, best = 0; for (let t = Math.floor(start); t < end; t++) { if ((loudness[t] ?? -90) >= p75) { run++; best = Math.max(best, run); } else run = 0; } return best; })();
    const raised = sndKinds.has("grito") || jp.length > 0;
    const pauseAfterQuestion = inS.some((s, i) => /\?\s*$/.test(s.text) && s.pauseAfter >= 2.5 && i < inS.length - 1);
    const conflS = inS.filter((s) => has(s.text, "conflicto"));
    const pol = h("polemica") + conflS.length;                          // frases de choque
    const exclN = inS.filter((s) => /!/.test(s.text)).length;
    const heated = raised || spk.size >= 2 || exclN >= 2;             // el tono lo confirma (no basta la palabra)
    const silQ = inS.find((s, i) => /\?\s*$/.test(s.text) && s.pauseAfter >= 2.5 && i < inS.length - 1);
    let key = "destacado";
    if (silQ && inS.some((s) => s.start > silQ.end && s.start < silQ.end + 8 && (has(s.text, "incomodo") || /^(eh+|em+|mm+|este)\b/i.test(s.text.trim())))) evidence.push({ t: +silQ.end.toFixed(2), kind: "silencio", detalle: `Silencio de ${silQ.pauseAfter.toFixed(1)} s después de la pregunta «${quoteOf(silQ.text, 10)}»` });
    const amenazaS = inS.find((s) => has(s.text, "amenaza"));
    if (amenazaS) key = "amenaza";
    else if (pol >= 2 && raised && (spk.size >= 2 || people.length >= 2 || conflS.length >= 2)) key = "enfrentamiento";
    else if (pol >= 1 && (spk.size >= 3 || people.length >= 3)) key = "grupal";
    else if ((pol >= 2 && heated) || (pol >= 1 && raised) || conflS.length >= 2) key = "discusion";
    else if (h("confesion") >= 1) key = "confesion";
    else if (inS.some((s) => has(s.text, "llanto"))) key = sndLong("llanto", 2) ? "llanto" : "emotivo";
    else if (inS.some((s) => has(s.text, "beso") || (lexScore(s.text).hits.romance && !NOT.beso.some((re) => re.test(norm(s.text)))))) key = "romance";
    else if (inS.some((s) => has(s.text, "celebracion") && /!/.test(s.text))) key = "celebracion";
    else if (sndLong("aplausos", 2)) key = "aplausos";
    else if (sndLong("risa", 2) || h("risa") >= 2) key = "risas";
    else if (pauseAfterQuestion && (inS.some((s) => has(s.text, "incomodo")) || sndKinds.has("risa"))) key = "incomodo";
    else if (h("polemica") >= 2 && h("gente") >= 1) key = "polemica";
    else if (h("gente") >= 1 && h("polemica") >= 1) key = "polemica";
    else if ((jp.length && inS.some((s) => has(s.text, "sorpresa") || /!/.test(s.text))) || sndKinds.has("sorpresa")) key = "sorpresa";
    else if (loudSustained >= 8 && (h("polemica") || h("emocion"))) key = "tension";
    else if (h("polemica") >= 1) key = "polemica";

    // la frase concreta que sostiene la categoría (si la hay)
    const cueOf = { amenaza: "amenaza", celebracion: "celebracion", llanto: "llanto", emotivo: "llanto", romance: "beso", incomodo: "incomodo" }[key];
    const cueS = cueOf ? inS.find((s) => has(s.text, cueOf)) : key === "confesion" ? inS.find((s) => lexScore(s.text).hits.confesion)
      : ["enfrentamiento", "discusion", "grupal"].includes(key) ? (conflS[0] || (heated ? scored.find((x) => x.hits.polemica)?.s : null))
      : key === "polemica" ? scored.find((x) => x.hits.polemica)?.s : null;
    // un sonido claro, largo y muy por encima de lo normal de ESTE video sostiene la categoría tanto como una frase
    const sndCue = { risas: "risa", aplausos: "aplausos", llanto: "llanto" }[key];
    const sndStrong = sndCue && snd.some((s) => s.kind === sndCue && s.t1 - s.t0 >= 3 && s.peak >= 2 * Math.max(0.05, audio?._thr?.[sndCue] || 0.1));
    // ---------- 6) confianza (cuántas señales distintas coinciden) ----------
    const strongText = scored[0]?.pts || 0;
    const support = scored.filter((x) => x.pts >= 2 && Object.keys(x.hits).length).length; // frases que sostienen lo mismo
    const sndRel = snd.length ? Math.max(...snd.map((s) => s.peak / Math.max(0.05, audio?._thr?.[s.kind] || 0.1))) : 0; // cuánto destaca el sonido
    const textCue = !!(amenazaS || cueS) && key !== "polemica";
    const strongEff = Math.max(strongText, textCue ? 4.5 : 0);
    let conf = 0.12 + 0.3 * clamp01(strongEff / 7) + 0.05 * Math.min(3, Math.max(0, support - 1));
    if (textCue) conf += 0.12;                                  // la categoría la sostiene una frase concreta
    if (snd.length) conf += 0.08 + 0.1 * clamp01((sndRel - 1) / 2);
    if (jp.length) conf += 0.06;
    if (sndStrong) conf += 0.12;
    if (cueOf && cueS) { const n = CUES[cueOf].filter((re) => re.test(norm(cueS.text))).length; conf += 0.05 * Math.min(2, n - 1); } // varias pistas en la misma frase
    if (key === "risas" && sndStrong && inS.some((x) => x.words.length >= 5 && x.end <= (snd.find((y) => y.kind === "risa")?.t0 ?? 0) + 0.5)) conf += 0.05; // se oye qué provocó la risa
    if (key === "incomodo" && silQ) conf += 0.08;
    if (spk.size >= 2) conf += 0.07;
    if (marks.length) conf += 0.08;
    if ((textCue || strongText >= 3) && (snd.length || jp.length)) conf += 0.08; // texto + audio coinciden
    if (key === "destacado") conf -= 0.12;
    if (["discusion", "enfrentamiento", "grupal", "polemica"].includes(key) && !heated) conf -= 0.1; // palabras fuertes dichas con calma
    if (!strongEff && !snd.length) conf = Math.min(conf, 0.3); // solo volumen: no basta
    if (cueS && !evidence.some((e) => e.kind === "frase" && Math.abs(e.t - cueS.start) < 0.05)) evidence.push({ t: +cueS.start.toFixed(2), kind: "frase", detalle: `«${quoteOf(cueS.text, 14)}»`, clases: [key] });
    const confidence = +clamp01(conf).toFixed(2);

    // ---------- 7) la historia (fases con su hora) ----------
    let deton = (key === "incomodo" && silQ ? { s: silQ } : cueS ? { s: cueS } : scored[0]) || { s: inS[0] };
    if (key === "risas") {
      const r0 = snd.find((x) => x.kind === "risa")?.t0 ?? inS.find((x) => lexScore(x.text).hits.risa)?.start;
      const setup = r0 != null ? inS.filter((x) => x.end <= r0 + 0.5 && x.words.length >= 5 && !lexScore(x.text).hits.risa).pop() : null;
      if (setup) deton = { s: setup };
    }
    // clímax: el segundo con más intensidad (sonido + golpe de voz + palabras fuertes) a partir del detonante
    let climaxT = deton.s ? deton.s.start : start, climaxV = -1;
    for (let t = Math.floor(deton.s ? deton.s.start : start); t < end; t++) {
      let v = 0;
      for (const k of ["risa", "grito", "aplausos", "llanto", "sorpresa"]) v += audio?.[k]?.[t] || 0;
      const j = jp.find((x) => x.t === t); if (j) v += j.db / 10;
      const s = inS.find((x) => x.start <= t && x.end >= t); if (s) v += lexScore(s.text).pts / 6;
      if (v > climaxV) { climaxV = v; climaxT = t; }
    }
    const reaction = key === "incomodo" && cueS && cueS !== deton.s ? [{ kind: "frase", t0: cueS.start, t1: cueS.end, text: cueS.text }] : snd.filter((s) => s.t0 >= climaxT - 1).concat(sents.filter((s) => s.start > climaxT && s.start < end && s.words.length >= 2 && (/[!?]$/.test(s.text) || has(s.text, "sorpresa"))).slice(0, 1).map((s) => ({ kind: "frase", t0: s.start, t1: s.end, text: s.text })));
    const antes = deton.s && deton.s.start - start >= 2 ? inS.filter((s) => s.end <= deton.s.start + 0.05) : [];
    const story = {
      antes: antes.length ? { t0: +start.toFixed(2), t1: +deton.s.start.toFixed(2), resumen: `«${quoteOf(antes[antes.length - 1].text, 12)}»` } : null,
      detonante: deton.s ? { t: +deton.s.start.toFixed(2), texto: `«${quoteOf(deton.s.text, 14)}»` } : null,
      climax: { t: climaxT },
      reaccion: reaction.length ? { t0: reaction[0].t0, t1: Math.max(...reaction.map((r) => r.t1)), que: reaction.map((r) => (r.kind === "frase" ? `«${quoteOf(r.text, 8)}»` : SND[r.kind])).filter((x, i, a) => a.indexOf(x) === i).join(" · ") } : null,
      cierre: { t: +end.toFixed(2) },
    };

    // ---------- 8) títulos (hasta 3) basados en lo que pasó ----------
    const qPref = key === "risas" ? "last" : cueOf ? CUES[cueOf] : null;
    const q = tidyQuote(quoteOf((deton.s || inS[0]).text, 9, qPref));
    const shorter = (t) => { for (const n of [8, 7, 6, 5]) { const x = t.replace(`«${q}»`, `«${tidyQuote(quoteOf((deton.s || inS[0]).text, n, qPref))}»`); if (x.length <= 78) return x; } return t; };
    const qReact = reaction.find((r) => r.kind === "frase");
    // nombres a los que se les HABLA dentro del acontecimiento («Carla, …» / «…, Ronnie!»): solo eso es dato confiable
    const vocIn = (txt) => people.filter((n) => new RegExp(`(^|[¡¿"«])\\s*${n}\\s*,|,\\s*${n}\\s*[!?.…]*$`, "u").test(String(txt).trim()));
    const keySents = ["enfrentamiento", "discusion", "grupal", "tension"].includes(key) ? inS.filter((x) => x.start >= start - 0.1 && (lexScore(x.text).hits.polemica || /\?/.test(x.text))) : [];
    const pair = [...new Set(keySents.flatMap((x) => vocIn(x.text)))];
    const A = pair[0], B = pair[1];
    const vDet = deton.s ? vocIn(deton.s.text)[0] : null;
    const where = live ? " durante el directo" : "";
    const T = {
      amenaza: [`«${q}»: la frase que encendió el momento`, `¡Momento de tensión tras una fuerte advertencia${where}!`],
      enfrentamiento: [A && B && `¡${A} y ${B} se enfrentan${where}!`, `«${q}»: así empezó el enfrentamiento`, `¡Se arma un fuerte enfrentamiento${where}!`],
      grupal: [`«${q}»: y se arma la discusión entre todos`, `¡La conversación termina en una discusión grupal${where}!`],
      discusion: [A && B && `¡${A} y ${B} terminan discutiendo!`, `«${q}»: así empezó la discusión`, `¡Se arma la discusión${where}!`],
      llanto: [`«${q}»: el momento que terminó en lágrimas`, `¡El momento más emotivo${where}!`],
      emotivo: [`«${q}»: el momento más emotivo${where}`, `¡Un momento muy emotivo${where}!`],
      confesion: [`«${q}»: la confesión que nadie esperaba`, `¡Una confesión sorprende a todos${where}!`],
      romance: [A && B && `¡${A} y ${B}: momento romántico${where}!`, `«${q}»: el momento romántico${where}`],
      celebracion: [`«${q}» y llega la celebración`, vDet && sndLong("aplausos", 2) && `¡Celebración para ${vDet}: llegan los aplausos!`, `¡Aplausos y celebración${where}!`],
      aplausos: [`«${q}» y el público estalla en aplausos`, `¡Llegan los aplausos${where}!`],
      risas: [sndLong("risa", 2) ? `«${q}»: ¡nadie aguantó la risa!` : `«${q}»: el momento más gracioso`, `¡El momento más gracioso${where}!`],
      incomodo: [`Momento incómodo tras la pregunta «${q}»`, `¡El silencio lo dijo todo${where}!`],
      polemica: [`«${q}»: la frase que da de qué hablar`, `¡Una declaración que da de qué hablar${where}!`],
      sorpresa: [`«${q}»: ¡nadie esperaba esta reacción!`, `¡Nadie esperaba esta reacción${where}!`],
      tension: [A && B && `¡Momento de tensión entre ${A} y ${B}!`, `«${q}»: ¡sube la tensión!`, `¡Sube la tensión${where}!`],
      destacado: [`«${q}»`],
    }[key].filter(Boolean).map((t) => t.replace(/\s+/g, " ").replace(/«\s*»/g, "").replace(/([!?…])»!/g, "$1»").replace(/\.»/g, "»").trim()).filter((t) => t.length >= 6)
      .map((t) => (t.length > 78 ? shorter(t) : t)).filter((t) => t.length <= 80);
    const rate = (t) => { let s = 0; if (A && B && t.includes(A) && t.includes(B)) s += 3; if (t.includes("«")) s += 2; if (t.length >= 25 && t.length <= 75) s += 1; if (t.length > 85) s -= 2; if (!t.includes("«") && !(A && t.includes(A))) s -= 2; return s; };
    const titleOptions = [...new Set(T)].slice(0, 3).map((t) => ({ title: t, score: rate(t), evidencia: t.includes("«") && deton.s ? `${hms(deton.s.start)} ${story.detonante.texto}` : A && t.includes(A) ? `A ${A}${B ? ` y a ${B}` : ""} se les habla directamente en la discusión` : `${CAT[key][0]}: ${(evidence[0]?.detalle || "")}` }));
    const best = [...titleOptions].sort((x, y) => y.score - x.score)[0] || { title: c.title };
    // texto secundario: solo si aporta un dato real
    let subtitle = null;
    if (best.title.includes("«")) {
      if (story.reaccion) subtitle = /Risas/.test(story.reaccion.que) ? "Y las risas no se hicieron esperar" : /Aplausos/.test(story.reaccion.que) ? "Y llegaron los aplausos" : /Voces/.test(story.reaccion.que) ? "Y se alzaron las voces" : qReact ? `«${tidyQuote(quoteOf(qReact.text, 7))}»` : null;
      else if (story.antes && /\?\s*$/.test(antes[antes.length - 1].text)) subtitle = `Todo empezó con: «${quoteOf(antes[antes.length - 1].text, 7)}»`;
    } else if (deton.s) subtitle = `«${quoteOf(deton.s.text, 8)}»`;
    if (subtitle && subtitle.length > 62) subtitle = subtitle.slice(0, 60).replace(/\s+\S*$/, "") + "…»";

    // ---------- 9) descripción (lo que pasó, con citas textuales) ----------
    const who = people.length ? people.join(" y ") : "";
    const parts = [];
    if (story.antes && /\?\s*$/.test(antes[antes.length - 1].text)) parts.push(`Todo empieza con la pregunta ${story.antes.resumen}.`);
    if (story.detonante) parts.push(`${A && B ? `Entre ${A} y ${B}: ` : "Se escucha: "}${story.detonante.texto.replace(/\.»$/, "»")}.`);
    if (story.reaccion) {
      const r = story.reaccion.que.replace("Risas", "se escuchan risas").replace("Aplausos", "llegan los aplausos").replace("Voces alzadas / gritos", "se alzan las voces").replace("Exclamación de sorpresa", "hay una exclamación de sorpresa").replace("Posible llanto", "se escucha a alguien quebrarse");
      parts.push(`Después, ${r}.`);
    }
    parts.push(`(${hms(start)} del ${live ? "directo" : "video"}.)`);
    const description = parts.join(" ").replace(/\.\./g, ".");

    // ---------- 10) hashtags del contenido real ----------
    const tag = (s) => "#" + norm(s).replace(/[^a-z0-9]/g, "");
    const own = (profile?.ownTerms || []).filter((t) => norm(allText).includes(norm(t))).slice(0, 2).map(tag);
    const hashtags = [...new Set([...CAT[key][2], ...people.slice(0, 2).map(tag), ...own, ...(live ? ["#envivo"] : []), ...(c.hashtags || []).filter((x) => !/#(clips|viral)$/.test(x)), "#viral"])].filter((x) => x.length > 2).slice(0, 8);

    // ---------- 11) puntuación 0–100 con razones (sin confundir volumen con importancia) ----------
    const f = { ...(c.factors || baseFactors({ strongText: strongEff, sndScore: snd.length ? clamp01(Math.max(...snd.map((x) => x.peak)) / 0.3) : 0, jumps: jp.length, deton: deton.s?.start, start, story, people: people.length, risas: sndLong("risa", 2), marks: marks.length })) };
    const reasons = [];
    if (c.proposedBy) reasons.push({ pts: +1, txt: `Propuesto por la evidencia (${c.proposedBy.replace("sonido:", "se oye ").replace("risa", "risa").replace("aplausos", "aplausos")})` });
    const onlyVolume = !strongText && !snd.length;
    const sndScore = snd.length ? clamp01(sndRel / 3) : 0;
    if (f.impactoEmocional != null) {
      let emo = Math.round(20 * clamp01(0.45 * clamp01(strongText / 7) + 0.35 * sndScore + 0.2 * (jp.length ? 1 : 0)));
      if (onlyVolume) { emo = Math.min(emo, 8); reasons.push({ pts: -4, txt: "Solo hay volumen alto, sin una frase o sonido que lo explique" }); }
      f.impactoEmocional = Math.max(Math.min(f.impactoEmocional, onlyVolume ? 8 : 20), emo);
    }
    if (f.contexto != null) {
      const ctx = (story.antes ? 3 : 0) + (story.reaccion ? 3 : 0) + (inS[0] && Math.abs(inS[0].start - start) < 0.3 ? 2 : 0) + (people.length ? 2 : 0);
      f.contexto = Math.max(f.contexto, Math.min(10, ctx));
    }
    if (f.compartir != null && sndLong("risa", 2)) f.compartir = Math.min(15, f.compartir + 3);
    if (f.sorpresa != null && (key === "sorpresa" || sndKinds.has("sorpresa"))) f.sorpresa = Math.min(15, f.sorpresa + 3);
    if (f.comentarios != null && ["amenaza", "confesion", "enfrentamiento", "polemica"].includes(key)) f.comentarios = Math.min(20, f.comentarios + 2);
    if (strongText >= 3 && deton.s) reasons.push({ pts: +3, txt: `Frase clara y fuerte: ${story.detonante.texto}` });
    for (const s of snd.slice(0, 2)) reasons.push({ pts: +2, txt: `${SND[s.kind]} en ${hms(s.t0)}` });
    if (story.antes) reasons.push({ pts: +2, txt: "Se entiende sin ver el resto: incluye lo que pasó antes" });
    if (story.reaccion) reasons.push({ pts: +2, txt: `Incluye la reacción (${story.reaccion.que})` });
    if (marks.length) reasons.push({ pts: +2, txt: "La gente lo marca en los comentarios" });
    if (key === "destacado") reasons.push({ pts: -2, txt: "No hay evidencia clara de un acontecimiento concreto" });
    const viral = Object.values(f).reduce((s, x) => s + (+x || 0), 0);
    const score = Object.keys(f).length ? Math.round(0.6 * Math.max(0, Math.min(100, viral)) + 0.4 * (+c.score || viral)) : c.score;

    const [catName, label] = CAT[key];
    const needsReview = confidence < 0.45 || key === "destacado";
    return {
      ...c, start: +start.toFixed(2), end: +end.toFixed(2),
      title: best.title, titleOptions, subtitle, description, hashtags,
      category: catName, label, eventKey: key, participants: people.length ? people : c.participants || [],
      confidence, needsReview, evidence: evidence.sort((x, y) => x.t - y.t), story, scoreReasons: reasons, proposedBy: c.proposedBy || undefined,
      factors: Object.keys(f).length ? f : c.factors, score,
      level: score >= 90 ? "Potencial viral extraordinario" : score >= 80 ? "Potencial viral muy alto" : score >= 70 ? "Potencial viral alto" : score >= 60 ? "Potencial moderado" : "No prioritario",
      moment: `${catName}${who ? " · " + who : ""}: ${story.detonante ? story.detonante.texto : ""}`.slice(0, 200),
      coverText: (A && B && ["enfrentamiento", "discusion", "tension"].includes(key) ? `${A} VS ${B}` : (() => { const w = q.replace(/[«»"¡¿!?…]/g, "").split(/\s+/).slice(0, 5); while (w.length > 2 && WEAK_END.has(norm(w[w.length - 1]).replace(/[^\p{L}]/gu, ""))) w.pop(); return w.join(" "); })()).toUpperCase().replace(/[«»"]/g, "").replace(/[.,;:!¡¿?]+$/, "").slice(0, 32),
      eventTime: story.climax.t,
    };
  });

  // ---------- 12) unir la misma historia y quitar repetidos ----------
  // las propuestas de la evidencia solo se quedan si de verdad hay un acontecimiento claro
  for (let i = refined.length - 1; i >= 0; i--) if (refined[i].proposedBy && (refined[i].needsReview || refined[i].eventKey === "destacado")) refined.splice(i, 1);
  // un momento del motor sin NINGUNA evidencia sobra cuando ya hay acontecimientos reales
  if (refined.some((c) => !c.needsReview)) for (let i = refined.length - 1; i >= 0; i--) if (refined[i].eventKey === "destacado" && refined[i].confidence <= 0.15) { log(`  Descarto ${hms(refined[i].start)}: no hay evidencia de un acontecimiento.`); refined.splice(i, 1); }
  refined.sort((a, b) => a.start - b.start);
  const out = [];
  for (const c of refined) {
    const prev = out[out.length - 1];
    if (prev) {
      const gap = c.start - prev.end, overlap = Math.min(prev.end, c.end) - Math.max(prev.start, c.start);
      const sameStory = (prev.eventKey === c.eventKey || (prev.participants || []).some((p) => (c.participants || []).includes(p)));
      if ((overlap > 0 || gap <= 12) && sameStory && Math.max(prev.end, c.end) - Math.min(prev.start, c.start) <= hardMax) {
        // un solo clip: la historia completa, con los textos del momento más fuerte
        const keep = (c.score > prev.score ? c : prev), other = keep === c ? prev : c;
        out[out.length - 1] = { ...keep, start: Math.min(prev.start, c.start), end: Math.max(prev.end, c.end), evidence: [...prev.evidence, ...c.evidence].sort((x, y) => x.t - y.t), mergedWith: (keep.mergedWith || []).concat(other.title), confidence: Math.max(prev.confidence, c.confidence) };
        log(`  Historia unida: «${other.title}» es parte del mismo acontecimiento que «${keep.title}».`);
        continue;
      }
      if (overlap > 0.5 * Math.min(c.end - c.start, prev.end - prev.start)) { // casi el mismo tramo → el de más puntuación
        if (c.score > prev.score) out[out.length - 1] = c;
        log("  Quité un clip repetido del mismo acontecimiento.");
        continue;
      }
    }
    out.push(c);
  }
  // como mucho maxClips (10): los de más puntuación
  const maxClips = Math.max(1, +cfg.maxClips || 10);
  if (out.length > maxClips) { const keep = new Set([...out].sort((a, b) => b.score - a.score).slice(0, maxClips)); for (let i = out.length - 1; i >= 0; i--) if (!keep.has(out[i])) out.splice(i, 1); }
  const events = out.map((c, i) => ({ n: i + 1, t: c.eventTime, timestamp: hms(c.eventTime), category: c.category, confidence: c.confidence, status: c.needsReview ? "requiere revisión" : "confirmado", title: c.title }));
  log(`Acontecimientos: ${out.length} (${out.filter((c) => !c.needsReview).length} confirmados, ${out.filter((c) => c.needsReview).length} para revisar).`);
  return { clips: out.sort((a, b) => b.score - a.score), events };
}

/** Suma la evidencia VISUAL (personas en cuadro, movimiento) sin cambiar los bordes del clip. */
function addVisual(clip, vis) {
  if (!vis || !Array.isArray(vis.faces) || !vis.faces.length) return clip;
  const max = Math.max(...vis.faces), avg = vis.faces.reduce((s, x) => s + x, 0) / vis.faces.length;
  const m = vis.motion || [], mMed = [...m].sort((a, b) => a - b)[Math.floor(m.length / 2)] || 0;
  const spike = m.findIndex((x) => x > Math.max(0.08, mMed * 3));
  const ev = [...(clip.evidence || [])];
  if (max >= 1) ev.push({ t: clip.start, kind: "visual", detalle: max >= 2 ? `${max} personas en cuadro (en promedio ${avg.toFixed(1)})` : "Una persona en cuadro" });
  if (spike >= 0) ev.push({ t: +(clip.start + spike).toFixed(2), kind: "visual", detalle: `Movimiento brusco en la imagen en ${hms(clip.start + spike)}` });
  let confidence = clip.confidence;
  if (confidence != null && ((max >= 2 && ["enfrentamiento", "discusion", "grupal", "romance", "tension"].includes(clip.eventKey)) || spike >= 0)) confidence = +Math.min(1, confidence + 0.05).toFixed(2);
  return { ...clip, evidence: ev.sort((x, y) => x.t - y.t), confidence, needsReview: clip.needsReview && confidence < 0.45, people: max };
}

module.exports = { analyzeStories, addVisual, quoteOf, CAT, CUES };
