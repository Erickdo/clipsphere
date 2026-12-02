# CLIPSPHERE-INFO — Documento técnico

> Versión documentada: **ClipSphere 2.2.0** (rama `main` del repositorio `Erickdo/clipsphere`).
> Creado por Erick Nex · NexTech360. Este documento solo describe el proyecto; no cambia nada del código.

---

## 1. Resumen

ClipSphere es una aplicación **local** (corre en tu propia PC y se usa desde el navegador) que convierte videos largos en **clips verticales 9:16** listos para TikTok, Instagram Reels, Facebook Reels y YouTube Shorts.

Le pegas el link de un video (YouTube, Kick, Twitch, Facebook, TikTok, Instagram…) o de un **directo en vivo**, y la aplicación:

1. Lee la información del video y saca la transcripción con tiempos (subtítulos del sitio, o Whisper / Deepgram / Groq si no hay).
2. Analiza el video con un **motor propio, gratis y sin IA de pago**: volumen, palabras clave, ritmo, cambios de escena y lo que comenta la gente. Arma un "algoritmo" distinto para cada video.
3. Elige los mejores momentos y les da una puntuación viral de 0 a 100.
4. Monta cada clip en 1080×1920 con fondo difuminado, título, subtítulos con palabras resaltadas y la fuente.
5. Deja una carpeta con `c01.mp4`, `c02.mp4`…, portadas `.jpg`, `publicar.txt` (títulos, descripciones y hashtags por plataforma) y `plan.json`.

Además tiene una sección de **Directos** (vigila un en vivo y saca clips mientras pasa) y otra de **🚀 Lanzamientos** (prepara campañas de clips antes de un evento). Se puede usar desde el teléfono en el mismo Wi-Fi, se actualiza sola desde GitHub y respalda los datos en OneDrive o Google Drive.

---

## 2. Stack y tecnologías

ClipSphere es deliberadamente simple: **no usa frameworks, no usa npm, no usa base de datos y no usa Docker.**

| Parte | Tecnología | Versión | Comentario |
|---|---|---|---|
| Backend | **Node.js** (JavaScript, CommonJS) | 20 LTS o superior (probado con 22) | Solo módulos internos de Node (`http`, `fs`, `crypto`, `child_process`…). Usa `fetch`, `FormData` y `node --watch`, que exigen Node moderno. **No hay `package.json` ni `node_modules`.** |
| Frontend | HTML + CSS + JavaScript puro | — | `public/index.html` + `public/app.css` + `public/js/` (una sección por archivo). Sin React, sin build, sin npm. |
| Comunicación en vivo | Server-Sent Events (SSE) | — | El progreso de cada trabajo llega al navegador en tiempo real. |
| Base de datos | **Ninguna** | — | Todo se guarda en archivos JSON: `config.json`, `plan.json`, `campana.json`, etc. |
| Descarga de videos | **yt-dlp** | la más reciente (se actualiza sola al arrancar) | Programa externo. |
| Video y audio | **ffmpeg** (con libx264 y libass) | 6 o superior recomendado | Programa externo: corta, mide volumen, detecta escenas, monta subtítulos ASS y codifica H.264. |
| Transcripción local | **whisper-ctranslate2** (Python) | la que instale `pip` | Opcional. Solo se usa si el video no trae subtítulos y no hay claves de Deepgram o Groq. |
| Encuadre inteligente | **Python 3 + OpenCV** (`opencv-python-headless`, `numpy`) y el modelo de caras **YuNet** (`tools/face_yunet.onnx`) | Python 3.10+ (el instalador pone 3.12) | Opcional. Solo si eliges *Encuadre: Inteligente*. OpenCV se instala solo la primera vez. |
| Detección de acontecimientos | **Python 3 + onnxruntime + numpy** y el modelo de sonidos **EfficientAT mn10** (`tools/audio_mn10.onnx`); OpenCV para la evidencia visual | Python 3.10+ | Opcional (Ajustes → Motor: *Detectar sonidos con IA local* y *Revisar la imagen de cada clip*). Se instala solo la primera vez; si falla, sigue con palabras y volumen. |
| Servicios en la nube (opcionales) | Deepgram, Groq (transcripción), Google Gemini u Ollama local (textos de 🚀 Lanzamientos) | — | Todos opcionales. Elegir los clips **nunca** depende de ellos. |
| Pruebas | `node:test` (incluido en Node) | — | 23 pruebas en `test/`. |
| Sistema operativo | Windows 10/11 (principal) | — | También funciona en Linux/macOS, pero los `.bat` solo sirven en Windows. |

---

## 3. Estructura de carpetas

```
ClipSphere/
├── server.js              ← Servidor web local y toda la API (puerto 3600). Punto de entrada.
├── manifest.json          ← Versión actual + lista de archivos con su SHA-256 (lo usa el actualizador).
├── make-manifest.js       ← Script del desarrollador para generar manifest.json antes de publicar.
│
├── instalar.bat           ← (Windows) Instala Node.js, yt-dlp, ffmpeg, Python y Whisper con winget.
├── iniciar.bat            ← (Windows) Arranca ClipSphere y abre el navegador.
├── reiniciar.bat          ← (Windows) Cierra cualquier Node abierto y vuelve a arrancar.
│
├── lib/                   ← El "cerebro" (backend)
│   ├── pipeline.js        ← Flujo completo de un trabajo: leer link → transcribir → elegir → descargar → renderizar. También los directos.
│   ├── local.js           ← Motor local de momentos: puntaje por segundo, ventanas por frase, puntuación viral 0–100, títulos y hashtags.
│   ├── research.js        ← "Algoritmo de cada video": tipo de contenido, estadísticas, TF-IDF, temas del momento, investigación gratis en internet.
│   ├── render.js          ← Montaje vertical con ffmpeg: fondo difuminado, subtítulos ASS, quitar pausas, portadas.
│   ├── reframe.js         ← Encuadre inteligente (llama a tools/reframe.py).
│   ├── story.js           ← Acontecimientos: historia completa, categoría por evidencia, confianza, títulos y descripción.
│   ├── audioev.js         ← Sonidos con IA local (llama a tools/audio_events.py); umbrales calibrados por video.
│   ├── visual.js          ← Evidencia visual (llama a tools/visual_scan.py).
│   ├── subs.js            ← Lee subtítulos de la plataforma y la salida de Whisper.
│   ├── transcribe.js      ← Transcripción: Deepgram, Groq o Whisper local.
│   ├── loud.js            ← Volumen por segundo del audio.
│   ├── llm.js             ← IA gratis (Gemini / Ollama) SOLO para textos de 🚀 Lanzamientos.
│   ├── launch.js          ← Sección 🚀 Lanzamientos: campañas y misiones 1–5.
│   ├── backup.js          ← Respaldo automático a OneDrive / Google Drive (sin claves ni secretos).
│   ├── updater.js         ← Actualizador desde GitHub, con verificación y "deshacer".
│   ├── security.js        ← Seguridad: token CSRF, revisión de Host/Origin, sesiones firmadas del móvil, límite de intentos.
│   ├── seclog.js          ← Registro de seguridad (seguridad.log) con rotación.
│   ├── events.js          ← Limita la cantidad de mensajes de progreso guardados en memoria.
│   └── util.js            ← Utilidades: encontrar programas (yt-dlp, ffmpeg, python), ejecutar comandos, guardado seguro.
│
├── public/
│   ├── index.html         ← Esqueleto de la interfaz: barra lateral, barra superior, ventanas.
│   ├── app.css            ← Estilos de toda la interfaz (escritorio y móvil).
│   └── js/                ← Una sección por archivo (core, jobs, inicio, crear, directos, viral, editor,
│                            biblioteca, publicaciones, lanzamientos, historial, ajustes, main). Sin frameworks.
│
├── prompts/
│   └── campana.md         ← Instrucciones para la IA gratis de 🚀 Lanzamientos.
│
├── tools/
│   ├── reframe.py         ← Script Python de encuadre inteligente (caras, quién habla, pantalla dividida).
│   ├── face_yunet.onnx    ← Modelo de detección de caras (YuNet) que usa reframe.py.
│   ├── audio_events.py    ← Sonidos por segundo (risas, gritos, aplausos, llanto) con el modelo de abajo.
│   ├── audio_mn10.onnx    ← Modelo de sonidos EfficientAT (MIT), 20 MB.
│   ├── visual_scan.py     ← Personas en cuadro y movimiento por segundo (evidencia visual).
│   └── LICENCIAS-MODELOS.txt ← Licencias de los modelos incluidos.
│
├── test/                  ← Pruebas automáticas (no se instalan con el actualizador)
│   ├── *.test.js          ← unit, server, updater, backup, pipeline.
│   ├── helpers.js
│   └── fixtures/bin/      ← yt-dlp y whisper falsos para probar sin internet (Linux/macOS/Git Bash).
│
├── README.md              ← Manual de uso (funciones).
├── LEEME-PRIMERO.txt      ← Guía rápida para el usuario final.
├── LICENCIA.txt           ← Licencia (uso personal, todos los derechos reservados).
├── ANUNCIOS.md            ← Registro de qué versiones ya se anunciaron a la comunidad.
└── .gitignore
```

**Archivos que se crean solos al usar la app** (no vienen en el zip y no se deben compartir):

| Archivo / carpeta | Dónde | Qué es |
|---|---|---|
| `config.json` (+ `config.json.bak`) | carpeta de ClipSphere | Tus ajustes y claves. Se crea al primer arranque. |
| `.clipsphere-secret` | junto a `config.json` | Secreto para firmar las sesiones del teléfono. **Privado.** |
| `cookies.txt` | carpeta de ClipSphere | Tu sesión de YouTube, si la subes en Ajustes. **Privado.** |
| `errores.log` | carpeta de ClipSphere | Motivo si la app se cierra sola. |
| `seguridad.log` (.1, .2) | junto a `config.json` | Accesos fallidos, bloqueos, solicitudes rechazadas. |
| `momento.txt` | carpeta de ClipSphere (opcional, lo creas tú) | Temas del momento, uno por línea. |
| `_update_tmp/`, `_update_backup/` | carpeta de ClipSphere | Temporales del actualizador. |
| `Videos\ClipSphere\` | carpeta de tu usuario | **Salida:** una subcarpeta por trabajo (`<fecha>-<video>`), `_cache/` (descargas y transcripciones) y `_campanas/`. |

---

## 4. Servicios y puertos

**ClipSphere no usa Docker** (no hay `Dockerfile` ni `docker-compose.yml`). Es un solo proceso de Node.

| Servicio | Qué hace | Puerto | ¿Obligatorio? |
|---|---|---|---|
| **ClipSphere** (`node server.js`) | Servidor web + API + interfaz | **3600** (escucha en `0.0.0.0`, o sea, también en la red local para el teléfono) | Sí |
| Ollama (programa aparte) | IA local para textos de 🚀 Lanzamientos | 11434 | No |

Direcciones:
- En la PC: **http://localhost:3600**
- En el teléfono (mismo Wi-Fi): `http://<IP-de-la-PC>:3600`. La ventana negra muestra la dirección exacta y el **código de 6 dígitos**.

Servicios de internet que puede llamar: GitHub (actualizaciones), YouTube y otros sitios (vía yt-dlp), Google Suggest (investigación), y solo si pusiste clave: Deepgram, Groq y Gemini.

---

## 5. Variables de entorno

**ClipSphere no usa archivo `.env` y no necesita ninguna variable de entorno para funcionar.** Todo se configura desde la app (⚙️ Ajustes), que lo guarda en `config.json`.

### 5.1 Variables opcionales (para avanzados o pruebas)

| Variable | Para qué sirve | Valor por defecto | ¿Obligatoria? |
|---|---|---|---|
| `PORT` | Puerto del servidor | `3600` | No |
| `CLIPSPHERE_CONFIG` | Ruta de otro `config.json` (útil para pruebas) | `<carpeta de ClipSphere>\config.json` | No |
| `CLIPSPHERE_APP_ROOT` | Carpeta que administra el actualizador | la carpeta de ClipSphere | No |
| `CLIPSPHERE_REPO` | Repositorio de GitHub de donde se actualiza | `Erickdo/clipsphere` | No |
| `CLIPSPHERE_BRANCH` | Rama de GitHub de donde se actualiza | `main` | No |
| `CLIPSPHERE_RAW` | URL base de descarga de archivos | `https://raw.githubusercontent.com/<repo>/<rama>` | No |

Las variables de Windows `LOCALAPPDATA`, `APPDATA`, `OneDrive`, `PATH` las pone el sistema; ClipSphere solo las lee para encontrar programas y la carpeta de OneDrive.

Ejemplo (PowerShell) para arrancar en otro puerto:
```powershell
$env:PORT = "3700"; node server.js --open
```

### 5.2 Ajustes de `config.json` (lo que haría las veces de `.env`)

Se crea solo; **no hace falta escribirlo a mano.** Valores de ejemplo, NO reales:

```json
{
  "geminiKey": "AIzaEJEMPLO-no-real",
  "groqKey": "gsk_EJEMPLO_no_real",
  "deepgramKey": "dg_EJEMPLO_no_real",
  "ollamaUrl": "http://localhost:11434",
  "ollamaModel": "qwen2.5:7b",
  "outputRoot": "C:\\Users\\TuUsuario\\Videos\\ClipSphere",
  "language": "es",
  "minSeconds": 90,
  "maxSeconds": 200,
  "maxHeight": 1080,
  "encoder": "libx264",
  "framingMode": "completo",
  "audioModel": true,
  "visualScan": true,
  "cookiesFile": "",
  "whisperModel": "small",
  "focus": "todo",
  "accessCode": "123456",
  "backupEnabled": true,
  "backupDir": ""
}
```

| Ajuste | Qué significa | ¿Obligatorio? |
|---|---|---|
| `geminiKey` | Clave gratis de Google Gemini, solo para textos de 🚀 Lanzamientos | No |
| `groqKey` | Clave de Groq para transcribir rápido en la nube | No |
| `deepgramKey` | Clave de Deepgram para transcribir (y saber quién habla) | No (recomendada si los videos no traen subtítulos) |
| `ollamaUrl` / `ollamaModel` | IA local alternativa a Gemini | No |
| `outputRoot` | Carpeta donde salen los clips | No (por defecto `Videos\ClipSphere`) |
| `language` | Idioma del video | No (`es`) |
| `minSeconds` / `maxSeconds` | Duración mínima y máxima de cada clip | No |
| `maxHeight` | Calidad de descarga (360–2160) | No (1080) |
| `encoder` | `libx264` (normal) o NVENC (tarjeta NVIDIA, más rápido) | No |
| `framingMode` | `completo` (video entero, sin recortes) o `inteligente` (recorta a la persona) | No |
| `audioModel` | `true`: detecta risas, gritos, aplausos y llanto con el modelo local de sonidos | No (`true`) |
| `visualScan` | `true`: añade evidencia visual (personas en cuadro, movimiento) a cada acontecimiento | No (`true`) |
| `cookiesFile` | Ruta a un `cookies.txt` si YouTube pide iniciar sesión | No |
| `whisperModel` | Tamaño del modelo de Whisper local | No (`small`) |
| `focus` | Qué buscar: `todo`, `peleas`, `reality`, `gta` (streamers) | No |
| `accessCode` | Código de 6 dígitos para entrar desde el teléfono | Se genera solo |
| `backupEnabled` / `backupDir` | Respaldo automático y carpeta (vacío = detecta OneDrive / Google Drive) | No |

**Ninguna clave es obligatoria**: sin claves, ClipSphere elige los clips con el motor local y transcribe con Whisper en tu PC.

---

## 6. Requisitos previos

| Requisito | Versión | ¿Obligatorio? | Lo instala `instalar.bat` |
|---|---|---|---|
| Windows 10 u 11 | — | Sí (para los `.bat`) | — |
| **winget** (Instalador de aplicación de Microsoft) | cualquiera reciente | Sí, para el instalador automático | No; si falta, el instalador abre la Microsoft Store |
| **Node.js** | **20 LTS o más nuevo** (probado con 22) | Sí | Sí (`OpenJS.NodeJS.LTS`) |
| **yt-dlp** | la más reciente | Sí | Sí (`yt-dlp.yt-dlp`) y lo actualiza |
| **ffmpeg** | 6 o más nuevo | Sí | Sí (`Gyan.FFmpeg`) |
| **Python 3** | 3.10+ (instala 3.12) | Recomendado (Whisper y encuadre inteligente) | Sí (`Python.Python.3.12`) |
| **whisper-ctranslate2** | la que instale pip | Recomendado (videos sin subtítulos) | Sí (con `pip`) |
| OpenCV (`opencv-python-headless`, `numpy`) | — | Encuadre *Inteligente* y evidencia visual | No; ClipSphere lo instala sola la primera vez |
| `onnxruntime` | — | Modelo de sonidos (acontecimientos) | No; se instala solo la primera vez. Si falla, se sigue sin él |
| Ollama | — | No | No |
| Internet | — | Sí (para descargar videos) | — |
| Espacio en disco | 5 GB libres o más | Sí (los videos pesan) | — |

Recomendado: 8 GB de RAM o más. Una tarjeta NVIDIA acelera mucho el renderizado (codificador NVENC).

---

## 7. Instalación paso a paso desde el zip (Windows)

1. **Desbloquea el zip.** Clic derecho a `ClipSphere.zip` → *Propiedades* → marca **Desbloquear** → *Aceptar*. Si no lo haces, Windows puede bloquear los `.bat`.
2. **Descomprime.** Clic derecho → *Extraer todo*. Ponlo en una carpeta tuya, por ejemplo `C:\Users\TuUsuario\Documents\ClipSphere`.
   - Evita `C:\Program Files` (no se puede escribir ahí y el actualizador fallaría).
   - Asegúrate de que `server.js` quede directamente dentro de la carpeta, no en `ClipSphere\ClipSphere\`.
3. **Instala las herramientas (una sola vez).** Doble clic en **`instalar.bat`**.
   - Si Windows pregunta *¿Permitir cambios?* → **Sí**.
   - Espera a que diga **"Listo"**. Puede tardar varios minutos.
4. **Reinicia la PC.** Así Windows reconoce los programas recién instalados (`node`, `yt-dlp`, `ffmpeg`).
5. **Arranca.** Doble clic en **`iniciar.bat`**. Se abre una ventana negra; **déjala abierta** mientras uses la app.
6. **Firewall.** Si Windows pregunta por el Firewall, marca **Redes privadas** y dale a **Permitir** (necesario para el teléfono).
7. **Abre la página.** El navegador se abre solo en **http://localhost:3600**. Si no se abre, escríbela tú.
8. **(Opcional) Ajustes.** En ⚙️ Ajustes puedes poner la clave de Deepgram o Groq (transcripción), la de Gemini (🚀 Lanzamientos) y tu `cookies.txt` de YouTube. No hace falta ninguna para empezar.
9. **Prueba.** Pega el link de un video y dale a **Generar clips**. Los clips quedan en `Videos\ClipSphere\<fecha>-<video>`.
10. **(Opcional) Teléfono.** Con el móvil en el mismo Wi-Fi, abre la dirección que muestra la ventana negra (`http://192.168.x.x:3600`) y escribe el código de 6 dígitos.

**Si ya tenías ClipSphere en otra PC** y usabas OneDrive / Google Drive: inicia sesión en la misma nube antes del paso 5. Al primer arranque ClipSphere recupera sola los ajustes y el historial. **Las claves no viajan en el respaldo**; vuelve a ponerlas en Ajustes.

**Instalación manual (sin `instalar.bat`, o en Linux/macOS):**
```bash
# 1. Instala Node.js 20+, ffmpeg, yt-dlp y (opcional) Python 3
# 2. (opcional) Whisper local:
python3 -m pip install --upgrade whisper-ctranslate2
# 3. Arranca desde la carpeta del proyecto:
cd ClipSphere
node server.js --open
```
No hay `npm install`: el proyecto no tiene dependencias de npm.

---

## 8. Cómo se levanta y se apaga

### Arrancar
| Forma | Comando |
|---|---|
| Normal (Windows) | Doble clic en **`iniciar.bat`** |
| Desde una terminal, con auto-reinicio al actualizar (lo mismo que hace `iniciar.bat`) | `node --watch-path=lib --watch-path=server.js --watch-path=prompts server.js --open` |
| Simple, sin auto-reinicio | `node server.js` (agrega `--open` para abrir el navegador) |
| En otro puerto | `set PORT=3700` y luego `node server.js` (CMD) |

Al arrancar verás: `ClipSphere listo en http://localhost:3600`, la dirección para el teléfono y el código.

Si ya estaba abierto en otra ventana, la nueva solo abre el navegador y se cierra sola.

### Apagar
- **Cierra la ventana negra**, o
- Haz clic en ella y pulsa **Ctrl + C** (si pregunta *¿Desea terminar el trabajo por lotes?*, responde **S**).

Si hay un trabajo corriendo, espera a que termine o se cancelará. Con **Reintentar** retoma desde donde iba.

### Reiniciar
- Doble clic en **`reiniciar.bat`**. Cierra **todos** los procesos `node.exe` de la PC (si usas Node para otra cosa, se cerrará también) y vuelve a abrir ClipSphere.

### Actualizar
- Dentro de la app aparece el aviso amarillo **Actualizar** cuando hay versión nueva en GitHub. Al terminar, pulsa **Ctrl + F5** en el navegador.

### Pruebas (desarrolladores)
```bash
node --test test/*.test.js
```
Necesitan ffmpeg. Los yt-dlp y Whisper falsos de `test/fixtures/bin` son scripts para Linux/macOS o Git Bash.

---

## 9. Problemas comunes

| Síntoma | Causa | Solución |
|---|---|---|
| Doble clic al `.bat` y no pasa nada, o sale "Windows protegió su PC" | El zip no se desbloqueó | *Más información → Ejecutar de todas formas*, o borra la carpeta, desbloquea el zip (paso 1) y descomprime otra vez. |
| `instalar.bat` dice que falta **winget** | Windows sin "Instalador de aplicación" | Se abre la Microsoft Store: dale a *Obtener/Actualizar*, reinicia y vuelve a ejecutar `instalar.bat`. |
| `iniciar.bat` dice **"No encuentro Node.js"** | No se instaló o falta reiniciar | Reinicia la PC. Si sigue, ejecuta `instalar.bat` otra vez o instala Node LTS de nodejs.org. |
| La app dice que falta **yt-dlp** o **ffmpeg** | Instalación incompleta o falta reiniciar | Reinicia la PC y vuelve a ejecutar `instalar.bat`. |
| `node --watch-path` da error, o falla `fetch` | Node muy viejo | Instala Node 20 LTS o más nuevo (`node --version` para comprobar). |
| "ClipSphere ya está abierto en otra ventana" | El puerto 3600 está ocupado (otra ventana de ClipSphere u otro programa) | Usa la ventana que ya estaba abierta, o `reiniciar.bat`. Si es otro programa, arranca con otro `PORT`. |
| YouTube: **"Sign in to confirm you're not a bot"** / pide iniciar sesión / edad | YouTube bloquea descargas sin sesión (pasa más con VPN) | Apaga el VPN. En ⚙️ Ajustes → *Sesión de YouTube (cookies.txt)*, sigue los 3 pasos y dale a **Reintentar**. |
| "Ese link no es de un video" | Pegaste el link del canal o de la página principal | Abre el video y copia su link. |
| "Ese canal no está en vivo" | El directo terminó o no ha empezado | Pega el link cuando esté en vivo, o el de la repetición. |
| "No pude leer la señal…" (`format is not available`) | El sitio cambió algo | ClipSphere actualiza yt-dlp al arrancar: cierra, abre y **Reintentar**. |
| Tarda mucho transcribiendo | Video sin subtítulos y Whisper corriendo en la CPU | Pon una clave gratis de Deepgram o Groq en Ajustes. |
| Los botones dan error **"csrf"** después de actualizar | La página abierta es la versión vieja | **Ctrl + F5** en el navegador. |
| El teléfono no abre la página | Firewall, otra red Wi-Fi o datos móviles | Mismo Wi-Fi que la PC; en el Firewall de Windows permite Node.js en *Redes privadas*. Usa la IP que muestra la ventana negra. |
| El teléfono dice "Espera…" al poner el código | 5 intentos fallidos: bloqueo temporal | Espera el tiempo indicado y escribe el código correcto (está en la ventana negra y en Ajustes). |
| El encuadre *Inteligente* no recorta | Falta Python u OpenCV, o recortar dejaría fuera a alguien | Instala Python (con `instalar.bat`). Ese clip sale con el encuadre completo a propósito; no es un error grave. |
| Inicio dice «Sonidos con IA local: no disponible» | No se pudo instalar `onnxruntime` (sin internet o sin Python) | Los clips salen igual (con palabras y volumen). Conecta internet y procesa otro video, o apágalo en Ajustes → Motor. |
| Renderiza lento | Codificación por CPU | Con tarjeta NVIDIA, elige **NVENC** en Ajustes → *Codificador*. |
| Se llena el disco | Videos y caché | Borra trabajos viejos desde el historial. *Guardar video original* debe estar apagado. |
| La app se cierra sola | Error inesperado | Mira `errores.log` en la carpeta de ClipSphere y envíalo a *Soporte ClipSphere*. |
| "La actualización falló y se deshizo" | Internet cortado o archivo dañado al bajar | No se perdió nada: vuelve a darle a **Actualizar** más tarde. |
| No respalda | No hay OneDrive ni Google Drive en la PC | En Ajustes → *Respaldo automático*, elige otra carpeta (USB o disco externo). |

### Notas de documentación desactualizada (encontradas en el análisis)
- `LEEME-PRIMERO.txt` (paso 5) todavía dice que la clave de **Claude es obligatoria**. Ya no es así: desde la v1.9 Claude se eliminó y **no se necesita ninguna clave**.
- `README.md` (tabla *Archivos*) menciona `prompts/system.md`, que ya no existe. Solo queda `prompts/campana.md`.
