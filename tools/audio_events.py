# ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
"""
Sonidos del audio, segundo a segundo, con un modelo local (EfficientAT mn10, entrenado con AudioSet,
licencia MIT — ver tools/LICENCIAS-MODELOS.txt). Sin internet y sin servicios de pago.

Uso: python audio_events.py <ffmpeg> <audio_o_video> <modelo.onnx> <salida.json> [inicio_seg] [duracion_seg]

Salida: {"hop": 1, "start": <inicio>, "groups": [...], "p": [[prob por grupo], ...]}  (una fila por segundo)
Grupos: risa, grito, aplausos, llanto, sorpresa, musica, habla, silencio.
Son PROBABILIDADES del sonido, no hechos: ClipSphere las usa como una pista más, nunca solas.
"""
import json, os, subprocess, sys
import numpy as np

SR, NFFT, HOP, WIN, NMELS = 32000, 1024, 320, 800, 128
WIN_SEC, STEP_SEC, BATCH = 5.0, 1.0, 16  # 5 s: con menos el modelo falla (entrenado con 10 s)
GROUPS = {
    "risa": [16, 17, 18, 19, 20, 21],          # Laughter, Baby laughter, Giggle, Snicker, Belly laugh, Chuckle
    "grito": [8, 11, 12, 13, 14],              # Shout, Yell, Battle cry, Children shouting, Screaming
    "aplausos": [63, 66, 67, 10],              # Clapping, Cheering, Applause, Whoop
    "llanto": [22, 24, 25],                    # Crying/sobbing, Whimper, Wail/moan
    "sorpresa": [44],                          # Gasp
    "musica": [137],                           # Music
    "habla": [0, 1, 2, 4, 5],                  # Speech, Male/Female speech, Conversation, Narration
    "silencio": [500],                         # Silence
}


def _mel(f):
    return 1127.0 * np.log(1.0 + f / 700.0)


def mel_basis(fmin=0.0, fmax=15000.0):
    """Igual que torchaudio.compliance.kaldi.get_mel_banks (lo que usa el modelo al entrenar)."""
    nfb = NFFT // 2
    fw = SR / NFFT
    lo, hi = _mel(fmin), _mel(fmax)
    d = (hi - lo) / (NMELS + 1)
    b = np.arange(NMELS)[:, None]
    left, center, right = lo + b * d, lo + (b + 1) * d, lo + (b + 2) * d
    m = _mel(fw * np.arange(nfb))[None, :]
    fb = np.maximum(0.0, np.minimum((m - left) / (center - left), (right - m) / (right - center)))
    return np.pad(fb, ((0, 0), (0, 1)))


MB = mel_basis()
WINDOW = np.zeros(NFFT)
WINDOW[(NFFT - WIN) // 2:(NFFT - WIN) // 2 + WIN] = np.hanning(WIN)  # ventana simétrica (periodic=False)


def logmel(x):
    """Espectrograma mel logarítmico igual al del entrenamiento (preénfasis, STFT centrada, mel kaldi)."""
    x = np.asarray(x, dtype=np.float64)
    x = x[1:] - 0.97 * x[:-1]
    x = np.pad(x, NFFT // 2, mode="reflect")
    n = 1 + (len(x) - NFFT) // HOP
    idx = np.arange(NFFT)[None, :] + HOP * np.arange(n)[:, None]
    spec = np.fft.rfft(x[idx] * WINDOW, n=NFFT, axis=1)
    pw = (spec.real ** 2 + spec.imag ** 2).T
    return ((np.log(MB @ pw + 1e-5) + 4.5) / 5.0).astype(np.float32)


def read_audio(ffmpeg, src, start, dur):
    cmd = [ffmpeg, "-v", "error", "-nostdin"]
    if start > 0:
        cmd += ["-ss", "%.3f" % start]
    cmd += ["-i", src]
    if dur > 0:
        cmd += ["-t", "%.3f" % dur]
    cmd += ["-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    out = subprocess.run(cmd, capture_output=True, check=False, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if out.returncode != 0 and not out.stdout:
        raise RuntimeError("ffmpeg no pudo leer el audio: " + out.stderr.decode("utf-8", "ignore")[-300:])
    return np.frombuffer(out.stdout, dtype=np.float32)


def main():
    ffmpeg, src, model, out_file = sys.argv[1:5]
    start = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
    dur = float(sys.argv[6]) if len(sys.argv) > 6 else 0.0
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.intra_op_num_threads = max(1, (os.cpu_count() or 2) // 2)  # deja CPU libre para lo demás
    sess = ort.InferenceSession(model, sess_options=so, providers=["CPUExecutionProvider"])
    x = read_audio(ffmpeg, src, start, dur)
    secs = int(len(x) // SR)
    names = list(GROUPS)
    rows = []
    if secs >= 1:
        mel = logmel(x)  # una sola vez para todo el audio: 100 columnas por segundo
        per = SR // HOP  # 100
        wlen = int(WIN_SEC * per)
        # ventana de 3 s centrada en cada segundo
        starts = [min(max(0, int((s + 0.5 - WIN_SEC / 2) * per)), max(0, mel.shape[1] - wlen)) for s in range(secs)]
        for i in range(0, secs, BATCH):
            chunk = starts[i:i + BATCH]
            batch = np.stack([mel[:, a:a + wlen] if mel.shape[1] >= wlen else np.pad(mel, ((0, 0), (0, wlen - mel.shape[1])), constant_values=(np.log(1e-5) + 4.5) / 5) for a in chunk])[:, None]
            probs = sess.run(None, {"mel": batch})[0]
            probs = probs.reshape(-1, probs.shape[-1])  # (lote, 527)
            for p in probs:
                rows.append([round(float(max(p[k] for k in GROUPS[g])), 3) for g in names])
    tmp = out_file + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump({"hop": 1, "start": start, "groups": names, "p": rows, "model": os.path.basename(model)}, fh)
    os.replace(tmp, out_file)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # ClipSphere sigue sin esta señal si algo falla
        print("AUDIOEV_ERROR: " + str(e), file=sys.stderr)
        sys.exit(2)
