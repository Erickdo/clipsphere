// ClipSphere © 2026 NexTech360 (Erick Ramírez). Arranque: ajustes, estado, trabajos en curso, avisos y la primera sección.
"use strict";
(async () => {
  CS.route(); // la sección se pinta enseguida; los datos llegan detrás
  await CS.loadCfg().catch(() => {});
  CS.refreshSys();
  CS.jobs.poll();
  CS.lib.load().catch(() => {});
  CS.checkReminders();
  if (!CS.remote) CS.checkUpdate();
  renderNotes();
  // trabajos lanzados desde otro sitio (el móvil, otra pestaña): se descubren solos
  setInterval(() => { if (!document.hidden) CS.jobs.poll(); }, 8000);
  setInterval(() => CS.checkReminders(), 30000);
  setInterval(() => { if (!CS.remote) CS.checkUpdate(); }, 30 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { CS.jobs.poll(); CS.refreshSys(); } });
})();
