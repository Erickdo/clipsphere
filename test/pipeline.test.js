// Regresión: después de los cambios de seguridad, un video se procesa y se renderiza de punta a punta,
// y un directo (Kick simulado) se graba, se analiza y saca clips. Todo con el servidor real y sin internet.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { startServer, request, pageToken, testMedia, tmpDir, wait } = require("./helpers");

const media = tmpDir("media");
const MP4 = testMedia(media, 150, "mp4");
const TS = testMedia(media, 150, "ts");
let live, S, token;
test.before(async () => {
  // "Kick": sirve el .ts del directo por HTTP, como lo daría la plataforma
  live = http.createServer((req, res) => { res.writeHead(200, { "content-type": "video/mp2t" }); fs.createReadStream(TS).pipe(res); });
  await new Promise((r) => live.listen(0, "127.0.0.1", r));
  S = await startServer({
    config: { minSeconds: 20, maxSeconds: 60, liveScanMinutes: 2, keepSource: false },
    env: { CS_TEST_MEDIA: MP4, CS_TEST_LIVE_URL: `http://127.0.0.1:${live.address().port}/live.ts`, CS_TEST_STATE: path.join(media, "kick-state") },
  });
  token = await pageToken(S.port);
});
test.after(async () => { await S.stop(); live.close(); });

async function runJob(url, options) {
  const r = await request({ port: S.port, method: "POST", path: "/api/jobs", headers: { host: `127.0.0.1:${S.port}`, "content-type": "application/json", "x-cs-token": token }, body: JSON.stringify({ url, options }) });
  assert.equal(r.status, 200, r.text);
  const id = r.json.id;
  const dir = path.join(S.out, id);
  for (let i = 0; i < 240; i++) {
    if (fs.existsSync(path.join(dir, "done.json"))) return { id, dir };
    if (fs.existsSync(path.join(dir, "error.json"))) throw new Error("el trabajo falló: " + fs.readFileSync(path.join(dir, "error.json"), "utf8") + "\n" + S.logs().slice(-2000));
    await wait(1000);
  }
  throw new Error("el trabajo no terminó a tiempo\n" + S.logs().slice(-2000));
}
const dur = (f) => +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString();
const size = (f) => execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f]).toString().trim();

test("14/15 · un video se procesa y sus clips se renderizan en 9:16", async () => {
  const { dir } = await runJob("https://youtu.be/prueba01", { module: "vod", minSeconds: 20, maxSeconds: 60, focus: "reality", language: "es" });
  const plan = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
  const ok = plan.clips.filter((c) => c.status === "ok");
  assert.ok(ok.length >= 1, "hay clips listos");
  for (const c of ok) {
    const f = path.join(dir, c.file);
    assert.ok(fs.existsSync(f), "existe " + c.file);
    assert.equal(size(f), "1080,1920", "vertical 1080x1920");
    assert.ok(dur(f) >= 15 && dur(f) <= 95, "duración razonable: " + dur(f));
    assert.ok(fs.existsSync(f.replace(/\.mp4$/, ".jpg")), "portada");
  }
  assert.match(fs.readFileSync(path.join(dir, "publicar.txt"), "utf8"), /CLIP #001/);
  // el historial lo muestra
  const h = await request({ port: S.port, path: "/api/jobs", headers: { host: `127.0.0.1:${S.port}` } });
  assert.equal(h.status, 200);
  assert.ok(JSON.stringify(h.json).includes("prueba"), "aparece en el historial");
});

test("13 · un directo se graba, se analiza y saca clips", async () => {
  const { id, dir } = await runJob("https://kick.com/canalprueba", { module: "live", minSeconds: 20, maxSeconds: 60, language: "es" });
  // lo grabado y analizado queda anotado (los tramos .ts se borran al terminar si no guardas el original)
  const st = fs.readdirSync(path.join(S.out, "_cache")).filter((d) => d.startsWith("directo-")).map((d) => JSON.parse(fs.readFileSync(path.join(S.out, "_cache", d, "live_state.json"), "utf8")))[0];
  assert.ok(st && st.transcribed >= 140, "se grabó y transcribió el directo completo: " + (st && st.transcribed) + " s");
  const plan = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
  assert.ok(plan.clips.some((c) => c.status === "ok"), "el directo dio clips");
  // SSE: quien se conecta después recibe lo guardado y el aviso de fin
  const ev = await new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: S.port, path: `/api/jobs/${id}/events`, headers: { host: `127.0.0.1:${S.port}` } }, (res) => {
      let buf = ""; res.on("data", (d) => { buf += d; if (/"type":"done"/.test(buf)) { req.destroy(); resolve(buf); } });
      setTimeout(() => { req.destroy(); resolve(buf); }, 5000);
    });
  });
  assert.match(ev, /"type":"done"/, "el SSE entrega el final del directo");
  // acontecimientos del directo: cada uno termina en un estado final (nunca queda «generando clip»)
  assert.ok((plan.events || []).length >= 1, "el directo anotó acontecimientos");
  for (const e of plan.events) assert.ok(["completado", "requiere revisión", "unido a otro clip"].includes(e.status), "estado final: " + e.status);
  assert.match(ev, /"type":"recording","on":true/, "hubo grabación en vivo");
});

test("Rediseño · la biblioteca, los favoritos, los subtítulos y los archivos de la interfaz usan los datos reales", async () => {
  const H = { host: `127.0.0.1:${S.port}` };
  const lib = await request({ port: S.port, path: "/api/library", headers: H });
  assert.equal(lib.status, 200, lib.text);
  const job = lib.json.jobs.find((j) => j.clips.some((c) => c.ready));
  assert.ok(job, "la biblioteca trae un trabajo con clips listos");
  const clip = job.clips.find((c) => c.ready);
  assert.ok(clip.file && clip.title, "cada clip trae sus datos del plan");
  // subtítulos del clip (solo lectura)
  const w = await request({ port: S.port, path: `/api/jobs/${job.id}/clips/${clip.id}/words`, headers: H });
  assert.equal(w.status, 200, w.text);
  assert.ok(w.json.words.length > 0, "trae las palabras del clip");
  assert.ok(w.json.words.every((x) => x.t >= clip.start && x.t <= clip.end), "solo las del tramo del clip");
  // favoritos: con token se marca y se quita; sin token no
  const post = (body, tok = token) => request({ port: S.port, method: "POST", path: "/api/favorites", headers: { ...H, "content-type": "application/json", ...(tok ? { "x-cs-token": tok } : {}) }, body: JSON.stringify(body) });
  const key = `${job.id}/${clip.id}`;
  assert.equal((await post({ key, on: true }, null)).status, 403, "sin token no se puede");
  const on = await post({ key, on: true });
  assert.equal(on.status, 200, on.text);
  assert.deepEqual(on.json, [key]);
  assert.equal((await post({ key: "../../x/y", on: true })).status, 400, "rutas raras no");
  const off = await post({ key, on: false });
  assert.deepEqual(off.json, []);
  // cada clip guarda el porqué del motor (Inteligencia viral) y la biblioteca dice si hay algoritmo.json
  assert.ok(String(clip.angle || "").length > 5, "el clip trae su porqué");
  assert.equal(typeof job.hasAlgo, "boolean");
  // Ajustes: un número vacío no se guarda como 0; el interruptor de pausas se guarda
  const cfgPost = (body) => request({ port: S.port, method: "POST", path: "/api/config", headers: { ...H, "content-type": "application/json", "x-cs-token": token }, body: JSON.stringify(body) });
  const before = (await request({ port: S.port, path: "/api/config", headers: H })).json;
  assert.equal((await cfgPost({ minSeconds: "", maxSeconds: "abc", trimSilences: false })).status, 200);
  const after = (await request({ port: S.port, path: "/api/config", headers: H })).json;
  assert.equal(after.minSeconds, before.minSeconds, "vacío no pisa el valor");
  assert.equal(after.maxSeconds, before.maxSeconds, "texto no pisa el valor");
  assert.equal(after.trimSilences, false);
  await cfgPost({ trimSilences: true });
  // archivos de la interfaz: solo los de la lista
  const css = await request({ port: S.port, path: "/app/app.css", headers: H });
  assert.equal(css.status, 200);
  assert.match(css.headers["content-type"], /text\/css/);
  const js = await request({ port: S.port, path: "/app/js/core.js", headers: H });
  assert.equal(js.status, 200);
  assert.equal((await request({ port: S.port, path: "/app/../server.js", headers: H })).status, 404);
  assert.equal((await request({ port: S.port, path: "/app/js/..%2Fserver.js", headers: H })).status, 404);
});

test("Acontecimientos · evidencia, confianza, textos editables y re-render controlado", async () => {
  const { id, dir } = await runJob("https://youtu.be/prueba02", { module: "vod", minSeconds: 20, maxSeconds: 60, focus: "reality", language: "es" });
  const plan = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
  const ev = plan.clips.filter((c) => c.eventKey);
  assert.ok(ev.length >= 1, "los clips llevan su acontecimiento");
  const c = ev.find((x) => x.start <= 45 && x.end >= 50) || ev[0];
  // la discusión del guion (40–52 s): categoría de choque, con evidencia y confianza
  assert.ok(["enfrentamiento", "discusion", "grupal", "amenaza", "tension", "polemica"].includes(c.eventKey), "categoría: " + c.eventKey);
  assert.ok(Array.isArray(c.evidence) && c.evidence.some((e) => e.kind === "frase"), "evidencia con frase textual");
  assert.ok(c.confidence > 0 && c.confidence <= 1, "confianza 0–1");
  assert.ok(c.story && c.story.detonante && c.story.cierre, "historia con detonante y cierre");
  assert.ok(c.titleOptions.length >= 1 && c.titleOptions.length <= 3, "hasta 3 títulos");
  assert.ok(c.title.length <= 80, "título corto");
  assert.ok(c.start <= 41, "incluye el inicio de la discusión, no solo el final: " + c.start);
  // las citas del título están en lo que se dijo
  for (const q of c.title.match(/«([^»]+)»/g) || []) assert.match("¡Mano tú me robaste! ¡Eso es mentira! ¿Por qué dices eso? ¡Cállate, respeta! jajaja no puede ser".toLowerCase(), new RegExp(q.slice(1, -1).replace(/[¡!¿?…]/g, "").trim().toLowerCase().split(" ").slice(0, 2).join(" ")));
  assert.ok((plan.events || []).every((e) => ["completado", "requiere revisión"].includes(e.status)), "acontecimientos terminados");
  const H = { host: `127.0.0.1:${S.port}`, "content-type": "application/json", "x-cs-token": token };
  // edición de textos
  let r = await request({ port: S.port, method: "PATCH", path: `/api/jobs/${id}/clips/${c.id}`, headers: H, body: JSON.stringify({ title: "Título nuevo de prueba", hashtags: "#uno dos", description: "Texto editado" }) });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.clip.hashtags, ["#uno", "#dos"]);
  assert.match(r.json.clip.description, /^Texto editado\nFuente:/, "se conserva la fuente");
  assert.equal(r.json.clip.edited.videoTitleStale, true, "avisa que el video lleva el título viejo");
  const p2 = JSON.parse(fs.readFileSync(path.join(dir, "plan.json"), "utf8"));
  assert.equal(p2.clips.find((x) => x.id === c.id).title, "Título nuevo de prueba");
  assert.match(fs.readFileSync(path.join(dir, "publicar.txt"), "utf8"), /Título nuevo de prueba/);
  r = await request({ port: S.port, method: "PATCH", path: `/api/jobs/${id}/clips/${c.id}`, headers: H, body: JSON.stringify({ title: "   " }) });
  assert.equal(r.status, 400, "título vacío no");
  r = await request({ port: S.port, method: "PATCH", path: `/api/jobs/${id}/clips/c99`, headers: H, body: JSON.stringify({ title: "x" }) });
  assert.equal(r.status, 404);
  r = await request({ port: S.port, method: "PATCH", path: `/api/jobs/${id}/clips/${c.id}`, headers: { ...H, "x-cs-token": "malo" }, body: JSON.stringify({ title: "x" }) });
  assert.equal(r.status, 403, "sin token no se edita");
  // sin el original guardado, volver a renderizar lo explica en vez de fallar a medias
  r = await request({ port: S.port, method: "POST", path: `/api/jobs/${id}/clips/${c.id}/rerender`, headers: H });
  assert.equal(r.status, 409); assert.match(r.json.error, /original/);
});
