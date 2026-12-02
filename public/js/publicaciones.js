// ClipSphere © 2026 NexTech360 (Erick Ramírez). Publicaciones: PREPARA los textos y archivos de cada clip para
// TikTok, Instagram Reels, Facebook Reels y YouTube Shorts. ClipSphere no se conecta a esas cuentas ni publica solo.
"use strict";
CS.view("publicaciones", {
  title: "Publicaciones", sub: "Textos y archivos listos para cada plataforma",
  mount(el) {
    el.innerHTML = `
      <div class="note info" style="margin-bottom:16px"><i class="ti ti-hand-stop"></i><div><b>ClipSphere prepara, tú publicas.</b> Aquí tienes cada clip con su video, portada y el texto adaptado a cada plataforma, listos para copiar y subir. ClipSphere no se conecta a tus cuentas ni publica nada solo.</div></div>
      <div class="toolbar">
        <label class="field" style="flex:1 1 300px;margin:0">Video<select class="input" id="pbJob"></select></label>
        <div class="field" style="margin:0">Plataforma<div class="seg" id="pbPf">${CS.PLATFORMS.map(([k, n, i]) => `<button data-p="${k}" title="${n}"><i class="ti ${i}"></i><span class="hide-sm">${n.replace("Instagram ", "").replace("Facebook ", "FB ").replace("YouTube ", "")}</span></button>`).join("")}</div></div>
      </div>
      <div class="kpis" id="pbSum" style="margin-bottom:16px"></div>
      <div id="pbList"></div>`;
    $("#pbJob", el).onchange = () => CS.go(`#/publicaciones/${encodeURIComponent($("#pbJob").value)}`);
    $("#pbPf", el).onclick = (e) => { const b = e.target.closest("[data-p]"); if (b) { this.pf = b.dataset.p; CS.ls.set("cs_pf", this.pf); this.render(); } };
    CS.on("lib", () => { if (!el.hidden && this.jobId !== undefined) this.render(); });
  },
  async show(params) {
    this.pf = this.pf || CS.ls.get("cs_pf", "tiktok");
    $("#pbList").innerHTML = `<div class="loading"><i class="ti ti-loader-2"></i>Cargando…</div>`;
    await CS.lib.load().catch(() => {});
    const jobs = (CS.lib.data || []).filter((j) => (j.clips || []).some((c) => c.ready));
    $("#pbJob").innerHTML = `<option value="todos">Todos los clips listos (${CS.lib.clips().filter((c) => c.ready).length})</option>` + jobs.map((j) => `<option value="${escH(j.id)}">${escH(j.title)} · ${plural(j.clips.filter((c) => c.ready).length, "clip", "clips")}</option>`).join("");
    this.jobId = jobs.some((j) => j.id === params[0]) ? params[0] : "todos";
    $("#pbJob").value = this.jobId;
    this.render();
  },
  checks(c) {
    const desc = String(c.description || "").split("\nFuente:")[0].trim(), n = (c.hashtags || []).length;
    return [["Título", !!c.title], ["Descripción", !!desc], [`${n} hashtags`, n >= 3], ["Portada", !!c.cover], ["Video 9:16", CS.ready(c)]];
  },
  render() {
    const pfName = CS.PLATFORMS.find(([k]) => k === this.pf)?.[1] || "";
    $$("#pbPf button").forEach((b) => b.classList.toggle("on", b.dataset.p === this.pf));
    let clips = CS.lib.clips().filter((c) => c.ready);
    const job = this.jobId !== "todos" ? CS.lib.job(this.jobId) : null;
    if (job) clips = clips.filter((c) => c._job.id === job.id).sort((a, b) => CS.score(b) - CS.score(a));
    else clips.sort((a, b) => new Date(b._job.createdAt) - new Date(a._job.createdAt) || CS.score(b) - CS.score(a));
    CS.setHead("Publicaciones", job ? job.title : "Todos los clips listos");
    const ok = clips.filter((c) => this.checks(c).every(([, v]) => v)).length;
    $("#pbSum").innerHTML = [
      ["ti-circle-check", "Listos para publicar", ok, "Con título, descripción, hashtags, portada y video"],
      ["ti-alert-triangle", "Les falta algo", clips.length - ok, clips.length - ok ? "Revisa los avisos en cada clip" : "Nada pendiente"],
      ["ti-file-type-mp4", "Formato de exportación", "9:16", "MP4 1080×1920 · H.264 · vale para las 4 plataformas"],
      ["ti-file-text", "publicar.txt", job ? (job.hasPublish ? "Listo" : "—") : CS.lib.data.filter((j) => j.hasPublish).length, job ? (job.hasPublish ? "Todos los textos de este video en un archivo" : "Este trabajo no lo generó") : "Trabajos con su archivo de textos"],
    ].map(([i, k, v, s]) => `<div class="kpi"><div class="k"><i class="ti ${i}"></i>${k}</div><div class="v">${escH(String(v))}</div><div class="s">${escH(s)}</div></div>`).join("");
    if (!clips.length) {
      $("#pbList").innerHTML = `<div class="card empty"><i class="ti ti-send-off"></i><b>No hay clips listos todavía</b><p>Cuando ClipSphere termine tus clips, aquí tendrás los textos de cada uno para TikTok, Reels, Facebook y Shorts.</p><a class="btn primary" href="#/crear"><i class="ti ti-scissors"></i>Crear clips</a></div>`;
      return;
    }
    const head = job?.hasPublish ? `<div class="row" style="margin-bottom:12px"><a class="btn sm" href="${CS.fileUrl(job.id, "publicar.txt")}" download><i class="ti ti-download"></i>Descargar publicar.txt</a><span class="mute small">Todos los clips de este video, en formato CLIP #001, con los textos de las 4 plataformas.</span></div>` : "";
    $("#pbList").innerHTML = head + clips.slice(0, 80).map((c) => {
      const t = CS.platformTexts(c, c._job)[this.pf], ch = this.checks(c), miss = ch.filter(([, v]) => !v).map(([n]) => n.toLowerCase());
      return `<div class="prow" data-job="${escH(c._job.id)}" data-clip="${escH(c.id)}">
        <button class="th" data-act="play" style="background-image:url('${CS.fileUrl(c._job.id, c.cover)}')" aria-label="Ver clip"></button>
        <div style="min-width:0">
          <h4>${escH(c.title)}</h4>
          <p class="mute small" style="margin-top:4px">${job ? "" : escH(c._job.title) + " · "}${fmt(CS.dur(c))}${CS.score(c) ? ` · ${CS.score(c)}/100` : ""}${c.platform ? ` · mejor en ${escH(c.platform)}` : ""}</p>
          <div class="checks">${ch.map(([n, v]) => `<span class="badge ${v ? "ok" : "warn"}"><i class="ti ti-${v ? "check" : "alert-triangle"}"></i>${escH(n)}</span>`).join("")}</div>
          <p class="small" style="margin-top:8px;color:${miss.length ? "var(--warn)" : "var(--ok)"}">${miss.length ? `Falta: ${escH(miss.join(", "))}` : "Listo para publicar"}</p>
          <div class="row" style="margin-top:10px"><a class="btn sm" href="${CS.fileUrl(c._job.id, c.file)}" download><i class="ti ti-download"></i>MP4</a><a class="btn ghost sm" href="${CS.fileUrl(c._job.id, c.cover)}" download><i class="ti ti-photo-down"></i>Portada</a></div>
        </div>
        <div style="min-width:0"><div class="txtbox-h"><span>Texto para ${escH(pfName)}</span>${cpBtn(t, " Copiar")}</div><div class="txtbox">${escH(t)}</div></div>
      </div>`;
    }).join("") + (clips.length > 80 ? `<p class="mute small" style="margin-top:12px">Se muestran los 80 más recientes. Elige un video arriba para ver todos los suyos.</p>` : "");
  },
});
