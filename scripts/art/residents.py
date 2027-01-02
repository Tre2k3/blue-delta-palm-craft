"""
The residents: 34 people drawn standing from four sides. This gives each of them a walk from every
side, cut from their own drawings, and packs the lot on one sheet a person.

    python scripts/art/residents.py <folder of drawings> [contact sheet folder] [name ...]

Sheet: cells CW x CH, soles on the bottom edge. Row 0 stands (front, back, left, right), then
four steps of the walk in front; row 1 four steps from behind, then steps 0-3 to the left; row 2
steps 4-7 to the left. People carrying something on one side have a row 3 and 4 walking to the right.
"""
import os
import sys

import walk
from walk import *

CW, CH, TALL = 196, 344, 330
OUTDIR = os.path.join(os.path.dirname(__file__), "../../public/game-v2/characters/residents")
KNOWN = "black_hoodie_man blue_hoodie_boy bucket_hat_oldman denim_girl green_jacket_man orange_woman pink_jacket_girl purple_tracksuit_kid".split()
# Drawings filed under the side they do not face: which file faces left, or the one to turn round.
LEFT = {
    "cornrows_tank_man": "~right", "headphones_teen": "~right", "guayabera_elder": "right",
    "floral_grandma": "right", "scrubs_nurse": "right",
    "mechanic_coverall_man": "~right", "pink_church_grandma": "~right", "puffs_little_girl": "~right",
    "silver_locs_reader": "~right", "suit_briefcase_man": "~right",
}
STILL = ("jersey_teen_boy", "green_wrap_dress_woman", "orange_sundress_woman", "puffs_little_girl")
SIDED = ("sunset_skater", "olive_shopper")
# Where the legs come away in profile, as a share of height: below the hands, or at a hem.
CUT = {}
HEM = {"church_hat_lady": 0.81, "pink_church_grandma": 0.82, "floral_grandma": 0.85, "silver_locs_reader": 0.85, "headwrap_grocery_woman": 0.925}


# Things held against a leg, as a shape on the standing canvas (left-facing): they stay with the hand.
HELD = {
    ("sunset_skater", "left"): [(148, 384), (166, 380), (170, 440), (171, 505), (184, 550), (178, 557), (164, 525), (148, 522)],
    ("sunset_skater", "right"): [(180, 368), (206, 358), (202, 400), (202, 505), (207, 566), (199, 564), (178, 564), (176, 527), (160, 526), (160, 500), (179, 498), (179, 426), (160, 423), (160, 396), (179, 394)],
}


def tread(leg, cut, drop, size, dark):
    """The walk's own step, with the shade of the far leg coming on gradually below the belt."""
    o = step_of(leg, cut, drop, size, 1)
    k = 1 - (1 - dark) * step(cut, cut + 90, np.arange(len(o)))
    o[..., :3] *= k[:, None, None]
    return o


step_of, swing_of = walk.tread, walk.swing
walk.tread = tread


def pieces(i, cut):
    """What stays put and the legs below `cut`, seen from the side: whatever does not reach the ground stays."""
    a = i[..., 3] > 0.35
    lab, _ = ndi.label(a[cut:])
    ground = np.nonzero(a.any(1))[0].max()
    m = np.zeros(a.shape, bool)
    sizes = {k: (lab == k).sum() for k in np.unique(lab[ground - 10 - cut :]) if k}
    big = max(sizes.values())
    for k, n in sizes.items():
        if n > big * 0.3:
            m[cut:] |= lab == k
    rest = i.copy()
    grown = ndi.binary_dilation(m, iterations=3)
    grown[:cut] = False
    rest[grown & ~(a & ~m)] = 0
    xs = np.nonzero(m[cut : cut + 4].any(0))[0]
    m = grown & ~(a & ~m)
    m[cut - 14 : cut, xs.min() : xs.max() + 1] = True
    return rest, i * m[..., None]


def gait(f):
    if f < 0.5:
        return 1 - 4 * f, 0
    return -math.cos((f - 0.5) * 2 * math.pi), math.sin((f - 0.5) * 2 * math.pi)


def profile(i, cut, hem=None, held=None):
    """Eight frames walking to the left, square side on: one pair of legs drawn, so each leg is that drawing."""
    row = PAD_Y + int(H * (hem or cut))
    if held:
        m = poly(i.shape, held)[..., None]
        kept, i = i * m, i * (1 - m)
    rest, leg = pieces(i, row)
    if held:
        rest = over(rest, kept)
    size = (i.shape[1], i.shape[0])
    ys, xs = np.nonzero(leg[..., 3] > 0.3)
    g = ys.max()
    mid = lambda y: xs[(ys > y - 5) & (ys < y + 5)].mean()
    out = []
    dim = leg.copy()
    dim[..., :3] *= (1 - 0.24 * step(row - 8, row + 30, np.arange(len(i))))[:, None, None]
    hip = (mid(row + 8), row + 8)
    kn, an = row + (g - row) * 0.45, g - 46
    pin = [hip, (mid(kn), kn), (mid(an), an), (xs[ys > g - 24].min() + 12, g - 12)]
    for k in range(FRAMES):
        can = np.zeros_like(i)
        for n in (0, 1):
            fwd, lift = gait((k / FRAMES + n * 0.5) % 1)
            piece = leg if n else dim
            if hem:
                # Only what shows below the skirt: the whole shin goes with the step.
                def where(x, y, fwd=fwd, lift=lift):
                    t = np.clip((y - row) / (g - row), 0, 1)
                    return x - fwd * (20 + 10 * t), y - lift * 13 * step(0, 0.6, t)

                can = over(can, splat(size, piece, where))
                continue
            _, kp, ap, toe = pin
            l1, l2 = math.dist(hip, kp), math.dist(kp, ap)
            foot = (ap[0] - fwd * 46, ap[1] - lift * 22 - (7 if fwd < -0.6 else 0))
            knee, foot = ik(hip, foot, l1, l2, -1)
            tip = math.radians(-13 * max(0, fwd) * (1 if lift < 0.5 else 0.4) + 26 * max(0, -fwd))
            v = np.subtract(toe, ap)
            c, s = math.cos(-tip), math.sin(-tip)
            t = (foot[0] + c * v[0] - s * v[1], foot[1] + s * v[0] + c * v[1])
            belt = (hip[0], hip[1] - 40)
            can = over(can, limb(size, piece, [belt, *pin], [belt, hip, knee, foot, t], soft=(10, 18, 20, 10)))
        if hem:
            f0 = abs(gait(k / FRAMES)[0])
            c0 = hip[0]
            top = PAD_Y + H * 0.6

            def flare(x, y):
                return c0 + (x - c0) * (1 + 0.07 * f0 * step(top, row, y)), y

            can = over(can, splat(size, rest, flare))
        else:
            can = over(can, rest)
        out.append(can)
    return out


def shuffle(i, back):
    """Four steps for someone in a skirt too long to show a gap: the hem sways and one foot then the other comes up."""
    g = np.nonzero((i[..., 3] > 0.35).any(1))[0].max()
    xs = np.nonzero((i[g - 60 : g] [..., 3] > 0.35).any(0))[0]
    c0 = (xs.min() + xs.max()) / 2
    out = []
    for k in range(4):
        fwd = [1, 0, -1, 0][k]

        def where(x, y):
            low = step(PAD_Y + H * 0.55, PAD_Y + H * 0.9, y)
            foot = step(g - 46, g - 20, y)
            mine = step(-6, 6, (x - c0) * fwd) if fwd else 0
            return x + fwd * 5 * low, y - 12 * foot * mine

        out.append(splat((i.shape[1], i.shape[0]), i, where))
    return out


def faced(path, back, name):
    # Nothing swings against a skirt or with a board in the hand.
    walk.swing = (lambda rest, *_: rest) if name in HEM or name in SIDED or name in STILL else swing_of
    try:
        return walk.face_on(path, back)[::2]
    except (AssertionError, ValueError) as e:
        print(name, "back" if back else "front", "shuffles:", e)
        return shuffle(stand(path), back)


def cell(i):
    """Down to a cell of the sheet: soles on the bottom edge, middle of the canvas in the middle."""
    i = i[: PAD_Y + H]
    i = resize(i, TALL / H)
    h, w = i.shape[:2]
    c = np.zeros((CH, CW, 4), np.float32)
    x = (w - CW) // 2
    y = CH - h
    c[max(0, y) :] = i[max(0, -y) :, x : x + CW]
    c[:2] = 0
    c[:, :2] = c[:, -2:] = 0
    return c


def main():
    src = sys.argv[1]
    look = sys.argv[2] if len(sys.argv) > 2 else None
    names = sys.argv[3:] or sorted(d for d in os.listdir(src) if os.path.isdir(f"{src}/{d}") and d not in KNOWN)
    os.makedirs(OUTDIR, exist_ok=True)
    for name in names:
        f = lambda v: next(f"{src}/{name}/{v}.{e}" for e in ("webp", "png") if os.path.exists(f"{src}/{name}/{v}.{e}"))
        side = LEFT.get(name, "left")
        left = stand(f(side.strip("~")), side[0] == "~")
        right = stand(f("right")) if name in SIDED else left[:, ::-1]
        cut, hem = CUT.get(name, 0.605), HEM.get(name)
        cells = [stand(f("front")), stand(f("back")), left, right, *faced(f("front"), False, name), *faced(f("back"), True, name), *profile(left, cut, hem, HELD.get((name, "left")))]
        if name in SIDED:
            cells += [c[:, ::-1] for c in profile(right[:, ::-1].copy(), cut, hem, HELD.get((name, "right")))]
        cells = [cell(c) for c in cells]
        while len(cells) % 8:
            cells.append(np.zeros_like(cells[0]))
        sheet = np.concatenate([np.concatenate(cells[r : r + 8], 1) for r in range(0, len(cells), 8)])
        save(f"{OUTDIR}/{name}.webp", sheet, 84)
        if look:
            cv2.imwrite(f"{look}/{name}.jpg", ((sheet[..., :3] + 0.62 * (1 - sheet[..., 3:])) * 255).astype(np.uint8))
        print(name, len(cells), os.path.getsize(f"{OUTDIR}/{name}.webp") // 1024, "KB", flush=True)


if __name__ == "__main__":
    main()
