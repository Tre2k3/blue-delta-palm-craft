"""
Benji's walk in every fit: eight frames from behind, from in front and from each side, all cut
from the four standing drawings of that fit. The legs come away at the crotch and step; the arms
swing against them; everything above the belt is the drawing as it was.
"""
import math
import sys

from rig import *

H = 600  # working height of a standing drawing, crown to sole
PAD_X, PAD_Y = 60, 14
FRAMES = 8


def stand(path, flip=False):
    """The standing drawing at working size on the canvas every frame uses. The bottom row is the ground."""
    i = load(path)
    ragged = path.split("/")[-2] in RAGGED
    if "/claw/" in path:
        # The green screen still showing between the blades.
        screen = (i[..., 1] > 0.6) & (i[..., 2] < 0.42) & (i[..., 0] < 0.42) & (i[..., 1] > i[..., 0] * 1.9) & (np.arange(len(i))[:, None] < len(i) * 0.85)
        i = i * (1 - ndi.gaussian_filter(ndi.binary_dilation(screen, iterations=2).astype(np.float32), 0.6))[..., None]
    if flip:
        i = i[:, ::-1].copy()
    ys = np.nonzero(i[..., 3].max(1) > 0.3)[0]
    i = resize(i[ys[0] : ys[-1] + 1], (H - 8 * ragged) / (ys[-1] + 1 - ys[0]))
    h, w = i.shape[:2]
    W = 420
    c = np.zeros((H + PAD_Y + 6, W, 4), np.float32)
    x = (W - w) // 2
    top = PAD_Y + 4 * ragged
    c[top : top + h, x : x + w] = i[: c.shape[0] - top]
    if "blue_901" in path:
        if path.endswith("/front.webp"):
            c[535:588, :112] = 0  # the toe of the next drawing on the sheet
        return mend(c, False, 2.4, 3)
    return mend(c, "nightmare" in path) if ragged else c


RAGGED = ("blue_901", "doll", "nightmare")  # cut out badly: no line round him, and holes in the black tee


def mend(i, tee, line_px=4.6, close=7):
    """Puts back the black line round a drawing whose cut-out ate it, and the black cloth that went with it."""
    a = i[..., 3] > 0.5
    lab, n = ndi.label(ndi.binary_dilation(a, iterations=2))
    size = ndi.sum_labels(np.ones_like(lab), lab, np.arange(n + 1))
    size[0] = 0
    a &= lab == size.argmax()
    # The ragged fringe goes; the new line covers where it was.
    a = ndi.binary_opening(ndi.binary_closing(a, iterations=3), iterations=2)
    ball = np.hypot(*np.mgrid[-9:10, -9:10])
    solid = ndi.binary_closing(np.pad(a, 12), ball <= close)[12:-12, 12:-12]
    gaps = ndi.binary_fill_holes(solid) & ~solid
    lab, n = ndi.label(gaps)
    size = ndi.sum_labels(np.ones_like(lab), lab, np.arange(n + 1))
    solid |= gaps & (size < 900)[lab]
    if tee:
        for y in range(PAD_Y + int(H * 0.3), PAD_Y + int(H * 0.665)):
            xs = np.nonzero(solid[y])[0]
            solid[y, xs.min() : xs.max() + 1] = True
    solid = ndi.gaussian_filter(solid.astype(np.float32), 2.5) > 0.5  # a drawn line, not a nibbled one
    line = ndi.distance_transform_edt(~solid)
    alpha = np.clip(line_px - line, 0, 1).astype(np.float32)
    ink = np.dstack([np.full_like(alpha, v) * alpha for v in (0.05, 0.04, 0.04)] + [alpha])
    keep = ndi.gaussian_filter(a.astype(np.float32), 0.7)[..., None]
    return over(ink, i * keep)


MENDED = (*RAGGED, "claw")  # standing drawings worth saving again
SLEEVED = (*RAGGED, "claw")  # arms that do not come away from the clothes cleanly


def tidy(p, least=500):
    """Rub out scraps of a finger or an outline left hanging where a piece came away."""
    lab, n = ndi.label(p[..., 3] > 0.03)
    size = ndi.sum_labels(np.ones_like(lab), lab, np.arange(n + 1))
    p[(size < least)[lab] & (lab > 0)] = 0


def take_apart(i):
    """Splits a standing drawing into what stays put, and its two legs below the crotch (screen left, right)."""
    a = i[..., 3] > 0.35
    h, w = a.shape
    y0 = PAD_Y + int(H * 0.66)
    cut = None
    for y in range(y0, PAD_Y + int(H * 0.86)):
        # The crotch: the first row with daylight between two legs that both reach the ground.
        lab, _ = ndi.label(a[y:])
        low = [k for k in np.unique(lab[int(H * 0.94) + PAD_Y - y :]) if k and (lab == k).sum() > 2500]
        if len(low) >= 2:
            cut = y
            break
    assert cut, "legs never part"
    lab, _ = ndi.label(a[cut:])
    low = sorted((k for k in np.unique(lab[int(H * 0.94) + PAD_Y - cut :]) if k and (lab == k).sum() > 2500), key=lambda k: np.nonzero(lab == k)[1].mean())[:2]
    legs = []
    rest = i.copy()
    # Soft edges belong to whichever piece they touch.
    seeds = np.zeros((h, w), int)
    seeds[cut:] = lab
    seeds[:cut][a[:cut]] = -1
    near = ndi.distance_transform_edt(seeds == 0, return_distances=False, return_indices=True)
    own = seeds[near[0], near[1]]
    for k in low:
        m = (own == k) & (np.arange(h)[:, None] >= cut)
        rest[m] = 0
        # A few rows of the cloth above the cut go with the leg too, under the belt piece, so no seam shows.
        xs = np.nonzero(m[cut : cut + 4].any(0))[0]
        m[cut - 12 : cut, xs.min() : xs.max() + 1] = True
        legs.append(i * m[..., None])
    tidy(rest)
    return rest, legs, cut


def hips(legs, cut):
    """Where the cloth stops and the arms begin, either side."""
    x = [np.nonzero(leg[cut : cut + 6, :, 3].max(0) > 0.3)[0] for leg in legs]
    return x[0].min(), x[1].max()


def swing(rest, left, right, edges, amt=24):
    """
    Both arms swing: `left` and `right` run from -1 (hand back) to 1 (hand forward), and a hand
    that is not hanging straight is a little higher and closer in. `edges` is where the torso stops.
    """
    l, r = edges
    top, low = PAD_Y + H * 0.44, PAD_Y + H * 0.72

    def where(x, y):
        k = step(top, low, y)
        a = step(-l - 4, 10 - l, -x) * k
        b = step(r - 4, r + 10, x) * k
        ny = y - (a * left + b * right) * amt
        nx = x + a * abs(left) * 5 - b * abs(right) * 5
        return nx, ny

    return splat((rest.shape[1], rest.shape[0]), rest, where)


def reach(rest, legs, cut, front):
    """Both hands lifted out to a pair of handlebars. Only bare arms: a sleeve to the wrist stays as it hangs."""
    b, g, r, a = [rest[..., n] for n in range(4)]
    y = np.arange(len(rest))[:, None]
    skin = (r > 0.35) & (g > r * 0.36) & (g < r * 0.74) & (b < r * 0.62) & (y > PAD_Y + H * 0.42)
    raw = skin
    skin = ndi.binary_opening(skin, iterations=2)
    lab, n = ndi.label(skin)
    lo, hi = hips(legs, cut)
    mid = (lo + hi) / 2
    out = [rest.copy(), np.zeros_like(rest)]
    for k in range(1, n + 1):
        m = lab == k
        xs = np.nonzero(m)[1]
        if m.sum() < 900 or abs(xs.mean() - mid) < (hi - lo) * 0.42:
            continue
        # Fingers and shadows the first pass missed.
        m = ndi.binary_fill_holes(m | (raw & ndi.binary_dilation(m, iterations=14)))
        cloth = (a > 0.5) & (rest[..., :3].max(-1) > 0.2) & ~ndi.binary_dilation(m, iterations=2)
        near = ndi.binary_dilation(m, iterations=7)
        mine = near & ~cloth
        out[1] += rest * (mine & (out[1][..., 3] == 0))[..., None]
        # The line round the shirt stays on the shirt.
        out[0][mine & ~ndi.binary_dilation(cloth & (np.abs(np.arange(rest.shape[1]) - mid) < (hi - lo) * 0.62), iterations=5)] = 0
    for p in out:
        tidy(p)
    top, low = PAD_Y + H * 0.46, PAD_Y + H * 0.72

    def where(x, y):
        k = step(top, low, y)
        return x + np.where(x < mid, 8, -8) * k, y - 78 * k

    arms = splat((rest.shape[1], rest.shape[0]), out[1], where)
    return over(out[0], arms) if front else over(arms, out[0])


def tread(leg, cut, drop, size, dark):
    """A leg seen from in front or behind: the foot goes `drop` px down the screen and is drawn `size` times as big."""
    ys, xs = np.nonzero(leg[..., 3] > 0.3)
    ground = ys.max()
    cuff = cut + (ground - cut) * 0.5
    ax = xs[(ys > cuff) & (ys < cuff + 20)].mean()

    def where(x, y):
        t = np.clip((y - cut) / (cuff - cut), 0, 1)
        k = t * t * (3 - 2 * t)
        ny = np.where(y < cuff, cut + (y - cut) * (1 + (drop + (size - 1) * -10) / (cuff - cut)), cuff + drop - (size - 1) * 10 + (y - cuff) * size)
        return ax + (x - ax) * (1 + (size - 1) * k), ny

    return shade(splat((leg.shape[1], leg.shape[0]), leg, where), dark)


def face_on(path, back):
    """Eight frames of the walk from behind (`back`) or from in front."""
    i = stand(path)
    rest, legs, cut = take_apart(i)
    out = []
    for k in range(FRAMES):
        can = np.zeros_like(i)
        feet = []
        for n in (0, 1):
            f = (k / FRAMES + n * 0.5) % 1
            # On the ground for the first half, sliding from in front to behind; then it lifts and comes through.
            if f < 0.5:
                fwd, lift = 1 - 4 * f, 0
            else:
                fwd, lift = -math.cos((f - 0.5) * 2 * math.pi), math.sin((f - 0.5) * 2 * math.pi)
            near = -fwd if back else fwd
            feet.append((near, lift, fwd))
        order = sorted((0, 1), key=lambda n: feet[n][0])
        for n in order:
            near, lift, _ = feet[n]
            can = over(can, tread(legs[n], cut, near * 11 - 11 - lift * 15, 1 + near * 0.05, 0.93 + 0.07 * near))
        can = over(can, swing(rest, feet[1][2], feet[0][2], hips(legs, cut)))
        out.append(can)
    return out


def side_on(path, flip=False):
    """Eight frames walking to the left, three-quarters to the lens. The leg on the right of the drawing is the near one."""
    i = stand(path, flip)
    rest, legs, cut = take_apart(i)
    size = (i.shape[1], i.shape[0])
    out = []
    pins = []
    # The far leg sits in shade, coming on gradually below the belt.
    dim = legs[0].copy()
    dim[..., :3] *= (1 - 0.18 * step(cut - 8, cut + 40, np.arange(len(i))))[:, None, None]
    for leg in legs:
        ys, xs = np.nonzero(leg[..., 3] > 0.3)
        g = ys.max()
        mid = lambda y: xs[(ys > y - 4) & (ys < y + 4)].mean()
        hip = (mid(cut + 14), cut + 12)
        kn, an = cut + (g - cut) * 0.38, cut + (g - cut) * 0.74
        toe = xs[ys > an].min() + 12
        pins.append([hip, (mid(kn), kn), (mid(an), an), (toe, g - 14)])
    cx = (pins[0][0][0] + pins[1][0][0]) / 2
    for k in range(FRAMES):
        can = np.zeros_like(i)
        fw = [0, 0]
        for n in (0, 1):  # the far leg first
            f = (k / FRAMES + n * 0.5) % 1
            hip, kn, an, toe = pins[n]
            if f < 0.5:
                fwd, lift = 1 - 4 * f, 0
            else:
                fwd, lift = -math.cos((f - 0.5) * 2 * math.pi), math.sin((f - 0.5) * 2 * math.pi)
            fw[n] = fwd
            l1, l2 = math.dist(hip, kn), math.dist(kn, an)
            home = cx + (an[0] - cx) * 0.45
            foot = (home - fwd * 38, an[1] - lift * 20 - (6 if fwd < -0.6 else 0))
            knee, foot = ik(hip, foot, l1, l2, -1)
            tip = math.radians(-14 * max(0, fwd) * (1 if lift < 0.5 else 0.4) + 24 * max(0, -fwd))
            v = np.subtract(toe, an)
            c, s = math.cos(-tip), math.sin(-tip)
            t = (foot[0] + c * v[0] - s * v[1], foot[1] + s * v[0] + c * v[1])
            belt = (hip[0], hip[1] - 40)  # the cloth above the cut stays with the belt
            piece = limb(size, legs[n] if n else dim, [belt, *pins[n]], [belt, hip, knee, foot, t], soft=(1, 16, 18, 10))
            can = over(can, piece)
        can = over(can, swing(rest, fw[1], fw[0], hips(legs, cut), 20))
        out.append(can)
    return out


def strip(frames, path, per=4, bg=0.55):
    rows = []
    for r in range(0, len(frames), per):
        got = frames[r : r + per]
        row = np.concatenate(got + [np.zeros_like(got[0])] * (per - len(got)), 1)
        rows.append(row[..., :3] + bg * (1 - row[..., 3:]))
    cv2.imwrite(path, (np.concatenate(rows) * 255).astype(np.uint8))
