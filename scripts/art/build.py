"""Draws every walking and riding frame. python3 build.py [fit ...] — writes webp files and a contact sheet to $SHEETS."""
import os, sys
from tee import *
import walk as steps

steps.NARROW = 9

ROOT = "/home/user/blue-delta-palm-craft/public/game-v2/characters"
OUT_H = 420
fits = [f for f in sorted(os.listdir(FITS)) if os.path.exists(f"{FITS}/{f}/left.webp") or f == "starter"]


def put(frames, stem):
    k = OUT_H / H
    for n, f in enumerate(frames):
        save(f"{stem}-{n}.webp", resize(f, k))


def black_jeans(p):
    """The same legs in the claw fit's black trousers."""
    b, g, r, a = [p[..., n] for n in range(4)]
    denim = np.clip((b - r) * 10, 0, 1) * np.clip((b - g) * 25, 0, 1)
    v = p[..., :3].mean(-1) * 0.42
    return np.dstack([p[..., n] * (1 - denim) + v * w * denim for n, w in ((0, 1.02), (1, 1.0), (2, 1.0))] + [a]).astype(np.float32)


def dark_denim(p):
    """... and in the doll's dungarees."""
    b, g, r, a = [p[..., n] for n in range(4)]
    denim = np.clip((b - r) * 10, 0, 1) * np.clip((b - g) * 25, 0, 1)
    return np.dstack([p[..., n] * (1 - denim * w) for n, w in ((0, 0.42), (1, 0.5), (2, 0.35))] + [a]).astype(np.float32)


CLOTH = {"claw": black_jeans, "doll": dark_denim}


def fit(f, rider):
    d = f"{FITS}/{f}"
    sleeved = f in SLEEVED
    steps.DARK = f in ("claw", "doll")
    if f == "starter":
        walk = {v: tee_walk(v) for v in ("front", "back", "left")}
        cap = stand(f"{FITS}/tour_red/right.webp")
        walk["right"] = [facing_right(g, cap) for g in tee_walk("left", True)]
        ride = {"front": tee_ride("front"), "back": tee_ride("back"), "left": pedal(rider)}
        ride["right"] = [facing_right(g, cap, 0.55) for g in ride["left"]]
    else:
        walk = {"front": face_on(f"{d}/front.webp", False), "back": face_on(f"{d}/back.webp", True), "left": side_on(f"{d}/left.webp")}
        walk["right"] = [g[:, ::-1] for g in side_on(f"{d}/right.webp", True)]
        ride = {}
        for v in ("front", "back"):
            rest, legs, cut = take_apart(stand(f"{d}/{v}.webp"))
            ride[v] = saddle(rest, legs, cut, v == "front", swing(rest, 1, 1, (hips(legs, cut)[0] - 4, hips(legs, cut)[1] + 4), 26) if sleeved else True)
        ride["left"] = sideways(f"{d}/left.webp", False, rider, CLOTH.get(f), sleeved)
        ride["right"] = [g[:, ::-1] for g in sideways(f"{d}/right.webp", True, rider, CLOTH.get(f), sleeved)]
    os.makedirs(f"{d}/go", exist_ok=True)
    if f in MENDED:
        for v in ("front", "back", "left", "right"):
            i = stand(f"{d}/{v}.webp")
            save(f"{d}/go/stand-{v}.webp", resize(i[PAD_Y : PAD_Y + H], 1.2))
    for kind, set_ in (("walk", walk), ("ride", ride)):
        for v, frames in set_.items():
            if frames:
                put(frames, f"{d}/go/{kind}-{v}")
    if os.environ.get("SHEETS"):
        show = [fr[k] for fr in walk.values() if fr for k in (0, 2)]
        show += [fr[k][: CH] for fr in ride.values() for k in (0, 2)]
        strip(show, f"{os.environ['SHEETS']}/fit-{f}.jpg", 8)


if __name__ == "__main__":
    rider = seated("benji", f"{FITS}/starter/swing.webp")
    want = sys.argv[1:]
    for f in fits:
        if not want or f in want:
            fit(f, rider)
            print(f, flush=True)
    if not want or "people" in want:
        for n in TALL:
            put(pedal(seated(n, f"{ROOT}/pedestrians/{n}-sit-side.webp")), f"{ROOT}/pedestrians/{n}-ride")
