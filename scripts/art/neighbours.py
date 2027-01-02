"""
Six more neighbours: people the game already has, in other clothes. Only the cloth of one colour
is repainted, line and shading kept, in every drawing they have.
"""
import cv2, sys
import numpy as np
from build import ROOT

# new name: (who, (hue from, to), least saturation, (new hue, x saturation, x value, + value))
PEOPLE = {
    "male-10": ("male-01", (52, 100), 0.18, (352, 1.25, 1.05, 0)),
    "male-11": ("male-02", (195, 250), 0.35, (8, 0.12, 1.1, 0.1)),
    "female-10": ("female-02", (185, 235), 0.14, (230, 0.16, 0.42, 0)),
    "female-11": ("female-03", (315, 359), 0.12, (172, 1.0, 0.86, 0)),
    "female-12": ("female-04", (240, 300), 0.25, (356, 1.05, 1.2, 0)),
    "male-12": ("male-01", (52, 100), 0.18, (214, 1.5, 0.95, 0)),
}
FILES = ["", "-back", "-walk", "-walk-b", "-walk-back", "-walk-back-b", "-cheer-front", "-cheer-back", "-sit-front", "-sit-back", "-sit-side"] + [f"-ride-{k}" for k in range(8)]


def dye(i, hue, least, to, mouth=False):
    a = i[..., 3:]
    hsv = cv2.cvtColor(i[..., :3].astype(np.float32) / 255, cv2.COLOR_BGR2HSV)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    inside = np.minimum(h - hue[0], hue[1] - h)
    m = np.clip(inside / 5 + 1, 0, 1) * np.clip((s - least) / 0.08 + 1, 0, 1) * np.clip((v - 0.06) / 0.05, 0, 1)
    if mouth:
        # The laughing mouth is the same pink as the jacket was.
        H, W = h.shape
        m[: int(H * 0.66), int(W * 0.4) : int(W * 0.6)] = 0
    new = np.dstack([np.full_like(h, to[0]), np.clip(s * to[1], 0, 1), np.clip(v * to[2] + to[3] * (v > 0.12), 0, 1)]).astype(np.float32)
    rgb = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR) * (1 - m[..., None]) + cv2.cvtColor(new, cv2.COLOR_HSV2BGR) * m[..., None]
    return np.dstack([(rgb * 255).round().clip(0, 255).astype(np.uint8), a])


sheet = []
for name, (who, hue, least, to) in PEOPLE.items():
    row = []
    for f in FILES:
        import os
        src = f"{ROOT}/pedestrians/{who}{f}.webp"
        if not os.path.exists(src):
            src = src[:-4] + "png"
        i = cv2.imread(src, cv2.IMREAD_UNCHANGED)
        if i.shape[0] > 620:
            # Average with the edge colours weighed by how solid they are, so no pale rim appears.
            k = 600 / i.shape[0]
            a = i[..., 3:].astype(np.float32) / 255
            j = cv2.resize(np.dstack([i[..., :3] * a, a * 255]), None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            i = np.dstack([(j[..., :3] / np.maximum(j[..., 3:] / 255, 1e-3)).clip(0, 255), j[..., 3:]]).round().astype(np.uint8)
        o = dye(i, hue, least, to, f == "-cheer-front" and who == "female-03")
        cv2.imwrite(f"{ROOT}/pedestrians/{name}{f}.webp", o, [cv2.IMWRITE_WEBP_QUALITY, 86])
        if f in ("", "-back", "-walk", "-cheer-front", "-sit-side", "-ride-2"):
            t = np.full((300, 230, 3), 140, np.uint8)
            k = min(290 / o.shape[0], 225 / o.shape[1])
            o = cv2.resize(o, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            al = o[..., 3:] / 255
            t[: o.shape[0], : o.shape[1]] = o[..., :3] * al + t[: o.shape[0], : o.shape[1]] * (1 - al)
            row.append(t)
    sheet.append(np.concatenate(row, 1))
if len(sys.argv) > 1:
    cv2.imwrite(sys.argv[1], np.concatenate([np.concatenate(sheet[:3]), np.concatenate(sheet[3:])], 1))
