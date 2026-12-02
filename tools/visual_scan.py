# ClipSphere © 2026 NexTech360 (Erick Ramírez). Todos los derechos reservados. Ver LICENCIA.txt
"""
Qué se VE en un tramo, segundo a segundo (para la evidencia de un acontecimiento):
  personas (caras visibles, con YuNet), movimiento (cuánto cambia la imagen) y cortes de plano.

Uso: python visual_scan.py <ffmpeg> <video> <inicio_seg> <duracion_seg> <salida.json>

Solo describe lo observable. ClipSphere NUNCA concluye de aquí un beso, un golpe o una pelea:
como mucho «dos personas en cuadro» o «movimiento brusco».
"""
import json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reframe import probe_size, read_frames, Detector, scene_cuts, FPS, AW  # mismo detector que el encuadre


def main():
    ffmpeg, video, start, dur, out_file = sys.argv[1:6]
    start, dur = float(start), float(dur)
    W, H = probe_size(ffmpeg, video)
    frames, ah = read_frames(ffmpeg, video, start, dur, W, H)
    n = len(frames)
    det = Detector(AW, ah)
    secs = int(np.ceil(n / FPS)) if n else 0
    faces, sizes, motion = [0] * secs, [0.0] * secs, [0.0] * secs
    prev = None
    for i, f in enumerate(frames):
        s = min(secs - 1, i // FPS)
        d = det(f) or []
        big = [b for b in d if b[3] >= ah * 0.06]  # caras de un tamaño razonable (no el público del fondo)
        faces[s] = max(faces[s], len(big))
        if big:
            sizes[s] = max(sizes[s], max(b[3] for b in big) / ah)
        g = f[::4, ::4].astype(np.int16).mean(axis=2)
        if prev is not None:
            motion[s] = max(motion[s], float(np.abs(g - prev).mean()) / 255.0)
        prev = g
    cuts = [round(c / FPS, 2) for c in scene_cuts(frames) if c > 0] if n > 2 else []
    res = {"start": start, "fps": 1, "faces": faces, "faceSize": [round(x, 3) for x in sizes],
           "motion": [round(x, 4) for x in motion], "cuts": cuts, "W": W, "H": H}
    tmp = out_file + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(res, fh)
    os.replace(tmp, out_file)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("VISUAL_ERROR: " + str(e), file=sys.stderr)
        sys.exit(2)
