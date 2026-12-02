# ClipSphere

**Creado por Erick Nex · NexTech360** · © 2026 · Todos los derechos reservados (ver `LICENCIA.txt`).

Pegas el link de un video largo y ClipSphere:

1. Lee la información del video.
2. Saca la transcripción con tiempos (subtítulos de la plataforma, o Whisper si no hay).
3. La IA elige los mejores momentos (chisme, polémica, humor, tensión, historias) y escribe
   título, descripción y hashtags. Las historias largas salen como Parte 1, Parte 2…
4. Descarga el video (en paralelo mientras la IA piensa).
5. Monta cada clip en 9:16: fondo desenfocado, video completo, título arriba, subtítulos
   en MAYÚSCULAS y "Fuente: canal" abajo.
6. Deja todo en una carpeta: `c01.mp4`, `c02.mp4`…, portadas `.jpg`, `publicar.txt` y `plan.json`.

## Interfaz (v2.2)

Barra lateral con una sección para cada cosa: **Inicio** (resumen), **Crear clips**, **Directos**, **Editor de clips**, **Inteligencia viral**, **Biblioteca**, **Publicaciones**, **Lanzamientos**, **Historial** y **Ajustes** (13 subsecciones). Arriba: buscador global (tecla `/` o `Ctrl+K`), estado del sistema y notificaciones. En el teléfono la barra lateral es un menú. Cada sección tiene su dirección (`#/biblioteca/favoritos`, `#/editor/<trabajo>/<clip>`…), así que se puede volver con el botón Atrás o guardar el enlace.

## Actualizaciones

ClipSphere revisa solo si hay versión nueva en este repositorio. Cuando la hay, aparece un aviso
arriba con el botón **Actualizar**: baja solo lo que cambió y se reinicia. Tus claves y tu historial
no se tocan.

## Directos (Live Clips)

Arriba, el selector **Videos | Directos | 🚀 Lanzamientos** cambia de sección. Cada una tiene su propio historial.

- Pega el link de un **directo en vivo** (YouTube, Kick, Twitch, TikTok, Facebook…). ClipSphere lo **vigila mientras pasa**: graba sin parar y cada 5 minutos (Ajustes → *Directos: revisar lo nuevo cada*) transcribe lo nuevo y la IA busca momentos con potencial viral para tu público (*Público / países*). Cuando encuentra uno, **el clip sale al momento**, mientras el directo sigue.
- *Vigilar el directo*: hasta que termine (máx. 12 h) o 30 min / 1 h / 2 h / 4 h. **Terminar grabación y sacar clips** corta cuando quieras.
- También acepta la **repetición** de un directo que ya terminó (se procesa completa).
- Aguanta horas: graba en tramos, reconecta si la señal se corta, y si se cierra la app, **Reintentar** sigue desde donde iba sin perder lo grabado ni los clips hechos.

## Motor local de momentos ⚡ (gratis, sin claves)

Desde la v1.7 ClipSphere elige los momentos **sin IA de pago**: todo se calcula en tu PC en menos de un segundo.

```
audio (solo la pista, baja calidad) ─► volumen por segundo ─┐
subtítulos de la plataforma / Whisper local ─► palabras ────┼─► puntaje por segundo ─► ventanas frase-a-frase ─► mejores N sin solapes
video (versión pequeña, 4 fps) ─► cambios de escena ────────┘        (pesos)            (bordes en pausas)
```

- **Volumen:** subidas y golpes bruscos (gritos, risas, aplausos, discusión).
- **Palabras clave:** ganchos, preguntas, énfasis, emoción, polémica, risas, números y jerga dominicana (`lib/local.js` → `LEX`).
- **Ritmo:** palabras por segundo (hablar rápido = emoción).
- **Escenas:** cortes de cámara y cambios bruscos de imagen.
- **Bordes:** cada clip empieza al inicio de una frase y termina en una pausa natural; si la frase anterior es fuerte (lo que inicia el pleito), se incluye.
- **Título, gancho, descripción, hashtags y etiqueta** salen de las frases más fuertes del propio clip.

### 🧠 Un algoritmo para cada video (v1.8)

Antes de elegir, ClipSphere estudia el video (`lib/research.js`) y arma su propio algoritmo:

1. **Tipo de contenido** (título, descripción, etiquetas, plataforma y lo que se dice): entrevista/chisme ("dando los focos"), gaming/stream, reality, comedia, deporte, música, noticias/política, educativo, motivación o podcast. Cada tipo trae sus pesos y qué buscar (en una entrevista pesan las palabras y hablar de gente; en un juego, el volumen y las escenas).
2. **Investiga en internet, gratis:** «lo más repetido» de YouTube, comentarios con minutos ("12:34 jajaja"), lo que la gente busca en Google del tema y de las personas, y los títulos de los videos más vistos del mismo tema.
3. Con eso arma el perfil (tipo, pesos, palabras que pegan, personas, señal de **audiencia** por segundo) y lo aplica solo a ese video. Se ve en la sección Clips → «🧠 Algoritmo de este video», y se guarda en `algoritmo.json` del trabajo.


**Fase 1 · Perfil estadístico del video (v1.9):** además del tipo y la investigación, mide el propio video:
volumen normal y picos (media, desviación, P50/P75/P90, rango), ritmo (palabras por segundo, pausa típica y larga),
y cortes de imagen por minuto. Con eso ajusta los pesos (una señal plana pesa menos, una con picos pesa más; un video
estático casi no usa escenas) y las reglas de corte (duración ideal según el ritmo, pausa mínima para cortar).
Temas propios con **TF-IDF** (lo que se repite en todo el video es relleno y no cuenta) + **temas del momento**
(⚙️ Ajustes → Temas del momento, o un archivo `momento.txt` junto a ClipSphere, uno por línea).

### 🏠 Reality y puntuación viral (v2.0)

- **Buscar → 🏠 Reality** (La Casa de Alofoke y similares): clips de 20–60 s (hasta 90 s si la historia sigue fuerte al final). Busca peleas y discusiones, indirectas, romances y celos, confesiones, expulsiones y sanciones, reacciones y momentos graciosos.
- **Puntuación de 0 a 100 en 6 factores:** impacto emocional (20), potencial de comentarios (20), retención (20), sorpresa o controversia (15), potencial de compartirse (15), claridad del contexto (10). Niveles: 90+ extraordinario · 80+ muy alto · 70+ alto · 60+ moderado.
- **Reglas:** no confunde una discusión normal con una pelea (pelea = polémica + voces alzadas), no elige un momento solo por los insultos, no repite dos clips casi iguales, se queda con los 10 mejores y los ordena del mayor al menor potencial (c01 = el mejor).
- **Participantes:** nombres que se repiten en la transcripción + personas del título.
- **Quita pausas muertas** dentro del clip (sin tocar silencios con risas o gritos) y **resalta en amarillo** las palabras importantes de los subtítulos. Se apaga con `trimSilences: false` en config.
- **publicar.txt** en formato CLIP #001: participantes, categoría, horas, duración, puntuación y nivel, descripción del momento, motivo, título, gancho, descripción, hashtags, texto de portada, plataforma recomendada, frase para comentarios y textos listos para TikTok, Instagram Reels, Facebook Reels y YouTube Shorts.

**Pesos:** ⚙️ Ajustes → *Motor local · pesos* (vacío = automático según **Buscar**). Por defecto:

| Buscar | Volumen | Palabras | Ritmo | Escenas |
|---|---|---|---|---|
| Todo lo viral | 0.30 | 0.40 | 0.20 | 0.10 |
| Peleas y discusiones | 0.45 | 0.35 | 0.15 | 0.05 |
| Streamers | 0.40 | 0.30 | 0.15 | 0.15 |

Más fino en `lib/local.js` → `TUNING` (peso del gancho, del mejor tramo, castigo por silencios, clips por minuto, exigencia).

**Sin IA de pago (v1.9):** se eliminó Claude. Los clips salen siempre del motor local. Solo las misiones 1, 2 y 4 de 🚀 Lanzamientos escriben textos con una IA **gratis**: Gemini (clave gratis) u Ollama (en tu PC).

## Seguridad 🔒 (v2.1)

- **Solo ClipSphere puede darle órdenes al servidor.** Cada orden (POST/PATCH/DELETE) lleva un token que solo tiene la página de la app; además se revisan `Host` y `Origin`, se exige JSON (`Content-Type: application/json`), con tamaño máximo (256 KB; 3 MB para `cookies.txt`) y JSON válido. Una página web cualquiera abierta en tu navegador ya no puede cambiar ajustes ni lanzar trabajos, aunque esté en tu misma PC.
- **Móvil:** el mismo código de 6 dígitos. Tras 5 fallos seguidos hay que esperar 30 s, luego 1 min, 2 min… (hasta 1 h); si muchas IP fallan a la vez, se bloquean los intentos 10 min. Al entrar, el teléfono recibe una sesión **firmada** (HMAC-SHA256, `HttpOnly`, `SameSite=Lax`) que dura 30 días y se renueva sola mientras la uses. **Cambiar el código cierra todas las sesiones.** Los teléfonos que ya estaban conectados entran solos la primera vez (migración automática).
- **Respaldo sin secretos.** A OneDrive / Google Drive **no** van: claves de Gemini, Groq, Deepgram (y cualquier `…Key`), el código del móvil, tokens, contraseñas, `cookies.txt`, el secreto de sesiones (`.clipsphere-secret`) ni los registros. Sí van: ajustes normales, historial, clips y campañas. Al recuperar, nunca se pisa un `config.json` local ni sus claves.
- **Actualizador:** verifica el SHA-256 de cada archivo; solo retira archivos que la versión anterior instaló, que ya no existen en la nueva y que no modificaste; nunca toca ajustes, claves, clips, campañas, historial ni respaldos. Antes de aplicar guarda una copia en `_update_backup/`; si algo falla a mitad de camino, lo deshace solo. Para volver a la versión anterior a mano: `POST /api/update/rollback` (desde la laptop).
- **Memoria:** cada trabajo guarda como mucho 1.500 mensajes (los primeros y los más recientes); los trabajos terminados salen de la memoria a los 30 min (siguen en disco). Las conexiones en vivo (SSE) tienen latido y límite.
- **Registro de seguridad:** `seguridad.log` junto a `config.json` (accesos fallidos, bloqueos, sesiones inválidas, solicitudes rechazadas, problemas de integridad). Nunca guarda códigos, claves, cookies ni tokens. Máximo 512 KB por archivo, con 2 rotaciones.

**Pruebas:** `node --test test/*.test.js` (23 pruebas: seguridad, respaldo, actualizador, un video y un directo simulados, sin internet; necesita ffmpeg). Las herramientas falsas de `test/fixtures/bin` son scripts de Node para Linux/macOS o Git Bash.

## Acontecimientos: detección por evidencia 🎬 (v2.3)

ClipSphere ya no corta "los segundos con más ruido": busca **acontecimientos completos** (lo que pasó antes, el detonante, el clímax, la reacción y el cierre) y solo les pone categoría si hay **evidencia**.

- **Qué escucha:** las palabras (frases de reproche, advertencias, confesiones, celebraciones…), el volumen (cuando la voz sube de golpe), los silencios después de una pregunta y, con el **modelo de sonidos local** (EfficientAT, gratis, en tu PC), risas, gritos, aplausos y llanto.
- **Qué mira:** cuántas personas hay en cuadro y si hay movimientos bruscos (OpenCV). **Nunca** afirma un beso, un golpe o una pelea solo por la imagen o por un sonido.
- **Categorías:** amenaza verbal, enfrentamiento, discusión (también grupal), confesión, momento emotivo/llanto, romance, celebración, aplausos, risas, momento incómodo, declaración polémica, reacción inesperada, tensión. Si no hay evidencia, queda como *Momento destacado* y **requiere revisión**.
- **Confianza 0–100 %:** cuántas señales distintas coinciden (frase + sonido + volumen + varias voces…). Por debajo de 45 % el clip se marca **Revisar** y no se da por confirmado.
- **Títulos:** hasta 3 propuestas con la cita **textual** que lo justifica; nunca pone en boca de alguien algo que no dijo ni inventa nombres (solo usa nombres a los que se les habla dentro del momento).
- **Ventanas dinámicas:** el clip empieza en la pregunta o provocación que lo explica y termina después de la reacción; dos detecciones del mismo hecho se unen en un solo clip.
- **Directos:** cada acontecimiento pasa por *detectado → en análisis → confirmado → generando clip → completado* (o *requiere revisión*). Nada se publica mientras se procesa.
- **Editor → Textos:** cambia el título (o elige otra propuesta), el texto secundario, la descripción, los hashtags y el texto de la portada; luego **Volver a renderizar** (necesita el video original: Ajustes → Almacenamiento → *Guardar el video original*).
- **Composición:** título arriba, video en el medio (completo, sin recortes), subtítulos abajo, con zonas seguras; el título se achica si es largo. Se respeta el FPS del original (24–60).

Se activa o apaga en ⚙️ Ajustes → *Motor de procesamiento*. Si el modelo de sonidos o OpenCV no se pueden instalar, ClipSphere sigue funcionando con las palabras y el volumen. Licencias de los modelos: `tools/LICENCIAS-MODELOS.txt`.

## Encuadre vertical 9:16 🎯

**Por defecto (Completo):** cada clip sale vertical 1080×1920 con **todo el video original visible**, sin recortes ni zoom, centrado sobre el mismo video difuminado.

**Opcional (Inteligente, en ⚙️ Ajustes):** recorta para poner a la persona en grande:

- **Entrevistas y podcasts:** ClipSphere detecta las caras, mira quién mueve la boca (y, con Deepgram, quién dice cada palabra) y hace **cortes secos** al que tiene la palabra, en primer plano medio.
- **Streams con webcam:** si hay una cara pequeña y fija en una esquina, la pantalla se divide: **arriba el juego** (centrado en la acción) y **abajo la cara del streamer**. Los subtítulos van en la línea del medio.
- **Dos personas conversando separadas:** pantalla dividida, una arriba y otra abajo (nunca se deja a una fuera).
- **Si recortar dejaría fuera a alguien importante o la acción ocupa todo el ancho:** ese clip sale **completo** automáticamente.
- **Sin caras:** el recorte sigue el movimiento.
- Si el video original cambia de cámara, el encuadre se recalcula en cada plano.

La primera vez instala OpenCV con Python (~1 min). Si algo falla, ese clip sale con el encuadre clásico. Se elige en ⚙️ Ajustes → *Encuadre vertical*.

## Lanzamientos (Modo Misión) 🚀

Tercera sección del selector: **Videos | Directos | 🚀 Lanzamientos**. Sirve para preparar clips
**antes** de un evento grande (un juego, un estreno, un concierto, un reality) y llegar a ese día
con todo listo. Creas una campaña (tema, fecha y hora del lanzamiento en hora de RD, público e idioma)
y arriba ves la cuenta regresiva. Después corres las misiones:

1. **Lo que busca la gente** — más de 30 consultas al autocompletado de YouTube (el tema, el tema + a…z,
   + cómo / qué / cuándo / dónde / precio). La IA agrupa las frases en temas y elige las 30 más fuertes.
   El ranking es **alta / media / baja**: YouTube no da cifras de búsquedas y ClipSphere no las inventa.
2. **Lo que más peta** — busca con yt-dlp lo más nuevo y lo más visto, calcula vistas por día y muestra
   el top 15 (Short o Largo, con su enlace). La IA saca la fórmula: ganchos, títulos, duración y portadas.
3. **Fuentes y clips** — los videos largos de la misión 2 con el botón **Sacar clips con esta campaña**
   (o pega tu propio link). Van al flujo normal de Videos, pero la IA recibe las frases clave y la fórmula,
   prefiere los momentos que responden a lo que la gente busca y mete esas frases en títulos y hashtags.
   Esos clips se marcan con la campaña y se ven también dentro de ella.
4. **Títulos y portadas** — 20 títulos en MAYÚSCULAS, 3 sets de hashtags (amplio, nicho, local RD/Latam)
   y el texto de portada de cada clip, que también se pone en su `.jpg`. Todo con botón de copiar.
5. **El lanzamiento** — calendario de publicación (D-2, D-1, la hora del lanzamiento y las horas fuertes
   del día). **Paquete del día** arma una carpeta con los clips en orden (`01_`, `02_`…), sus portadas y un
   `publicar.txt` con hora, título, descripción y hashtags. Cuando llega la hora de un clip, la app avisa
   (mensaje y sonido). **ClipSphere nunca publica solo.**

Las campañas se guardan en `_campanas/<campaña>/campana.json` dentro de tu carpeta de salida y entran
en el respaldo automático. Desde el móvil puedes ver y correr misiones; borrar campañas, solo desde la laptop.

## Respaldo automático (no se pierde nada)

ClipSphere copia tus ajustes, claves, historial y clips a **OneDrive** o **Google Drive** (los encuentra solo) cada vez que termina un clip, al guardar ajustes y cada 30 minutos. Solo copia lo nuevo y nunca borra nada del respaldo.

- **PC dañada o nueva:** instala ClipSphere, inicia sesión en el mismo OneDrive / Google Drive y abre la app: recupera sola ajustes, claves e historial.
- Ajustes → *Respaldo automático* muestra cuándo fue el último respaldo, y tiene **Respaldar ahora** y **Recuperar lo que falte**.
- Si no tienes OneDrive ni Google Drive, escribe otra carpeta (una USB o disco externo).
- Los ajustes se guardan de forma segura: si se va la luz mientras se guardan, se usa la copia anterior.

## Primera vez

1. Doble clic en **instalar.bat** (instala Node.js, yt-dlp y ffmpeg con winget).
2. Doble clic en **iniciar.bat**: se abre `http://localhost:3600` en tu navegador.
3. No hace falta ninguna clave: los clips los elige el motor local. (Opcional: clave gratis de Gemini para los textos de 🚀 Lanzamientos.)
   Alternativa gratis: elige **Ollama** si tienes un modelo instalado (`ollama pull qwen2.5:7b`);
   la calidad de los momentos es menor.

## Uso diario

Abre **iniciar.bat**, pega el link, dale a **Generar clips**. Mientras trabaja puedes ver el
progreso; los clips aparecen a medida que se renderizan. Cada tarjeta tiene botones para copiar
el título y el texto con hashtags. Los trabajos anteriores quedan abajo en el historial.

Carpeta de salida por defecto: `Vídeos\ClipSphere\<fecha>-<id del video>`.

## Ajustes útiles

- **Codificador**: si tienes tarjeta NVIDIA elige NVENC; renderiza varias veces más rápido.
- **Guardar video original**: por defecto se borra al terminar para ahorrar espacio.
- **Clips / Mín. seg / Máx. seg**: arriba del campo del link, para cada trabajo.

## Costos

**Cero.** Elegir los clips corre en tu PC con el motor local. Solo cuesta lo que uses de servicios opcionales de transcripción (Deepgram/Groq tienen nivel gratis; Whisper en tu PC es gratis).

## Derechos de autor

Poner la fuente es buena práctica pero **no evita reclamos ni strikes**. Pide permiso al
creador o añade comentario propio antes de publicar.

## Archivos

| Archivo | Qué hace |
|---|---|
| `server.js` | Servidor local y API (sin dependencias de npm) |
| `lib/pipeline.js` | El flujo completo de un trabajo |
| `lib/local.js` | Motor local: puntaje por segundo, ventanas por frase, textos del clip |
| `lib/research.js` | Algoritmo de cada video: tipo, estadísticas, TF-IDF, temas del momento, investigación gratis |
| `lib/llm.js` | IA gratis (Gemini / Ollama) solo para textos de 🚀 Lanzamientos |
| `lib/subs.js` | Subtítulos y transcripción |
| `lib/render.js` | Montaje vertical con ffmpeg + libass |
| `lib/story.js` | Acontecimientos: historia (antes · detonante · clímax · reacción · cierre), categoría por evidencia, confianza, títulos y descripción |
| `lib/audioev.js` + `tools/audio_events.py` + `tools/audio_mn10.onnx` | Sonidos con IA local (risas, gritos, aplausos, llanto), opcional y con respaldo |
| `lib/visual.js` + `tools/visual_scan.py` | Evidencia visual: personas en cuadro y movimiento (OpenCV), opcional |
| `tools/reframe.py` | Encuadre inteligente (caras con YuNet), pantalla dividida y vuelta al encuadre completo cuando recortar pierde información |
| `prompts/campana.md` | Instrucciones para la IA gratis de 🚀 Lanzamientos |
| `public/index.html` | Esqueleto de la interfaz: barra lateral, barra superior y ventanas |
| `public/app.css` | Estilos de toda la interfaz (tema oscuro, escritorio y móvil) |
| `public/js/*.js` | Una sección por archivo: `core` (servidor, navegación, búsqueda, notificaciones), `jobs` (trabajos en vivo por SSE), `inicio`, `crear`, `directos`, `viral`, `editor`, `biblioteca`, `publicaciones`, `lanzamientos`, `historial`, `ajustes`, `main` (arranque) |
| `config.json` | Tus ajustes (se crea solo) |
