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


SLICED = ("blue_901", "claw", "doll", "nightmare")  # the edge of the sheet cut the brim and the toe off, facing right


def unsliced(c, other, flip):
    """
    Puts back the tip of the brim and of the shoe that the edge of the sheet cut away, from the
    same fit drawn facing the other way (`other`, already turned round). Head and feet are lined up
    each on its own, since the two drawings do not stand quite alike.
    """
    if flip:
        c, other = c[:, ::-1].copy(), other[:, ::-1].copy()
    edge = np.nonzero((c[..., 3] > 0.5).any(0))[0].max()
    flat = lambda i: (i[..., :3] + 0.5 * (1 - i[..., 3:])).astype(np.float32)
    for y0, y1, reach in ((PAD_Y, PAD_Y + int(H * 0.17), 90), (PAD_Y + int(H * 0.88), PAD_Y + H + 5, 60)):
        look = flat(c)[y0:y1, edge - reach : edge - 3]
        pad = 14
        field = cv2.copyMakeBorder(flat(other), pad, pad, 0, 0, cv2.BORDER_CONSTANT, value=(0.5, 0.5, 0.5))
        x0 = edge - reach - 45
        field = field[y0 : y1 + 2 * pad, x0 : x0 + reach + 90]
        fit = cv2.matchTemplate(field, look, cv2.TM_SQDIFF)
        _, _, (mx, my), _ = cv2.minMaxLoc(fit)
        dx, dy = (edge - reach) - (x0 + mx), pad - my
        moved = cv2.warpAffine(other, np.float32([[1, 0, dx], [0, 1, dy]]), (c.shape[1], c.shape[0]), flags=cv2.INTER_LINEAR)
        w = np.zeros(c.shape[:2], np.float32)
        w[y0 if y0 > 99 else 0 : y1] = step(edge - 12, edge - 5, np.arange(c.shape[1], dtype=np.float32))
        c = c * (1 - w[..., None]) + moved * w[..., None]
    return c[:, ::-1].copy() if flip else c


def stand(path, flip=False, whole_edge=True):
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
    if whole_edge and path.endswith("/right.webp") and path.split("/")[-2] in SLICED:
        c = unsliced(c, stand(path.replace("/right.", "/left."), not flip, False), flip)
    if not whole_edge:
        return c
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


def trim(leg, cut):
    """A fingertip or a scrap of its outline caught beside the belt is not part of the leg: a leg is never that thin."""
    disk = np.hypot(*np.mgrid[-7:8, -7:8]) <= 7
    body = ndi.binary_dilation(ndi.binary_opening(leg[..., 3] > 0.3, disk), iterations=2)
    # The rows at the top are too few to judge on their own; they go by the leg just under them.
    under = np.nonzero(body[cut + 8 : cut + 16].any(0))[0]
    x = np.arange(leg.shape[1])
    body[: cut + 8] = (x >= under.min()) & (x <= under.max())
    leg[: cut + 70][~body[: cut + 70]] = 0
    tidy(leg)


def loose_ink(p, line, edges, lo, hi):
    """Rub out the torn black line left between a hand that moved and the hip it was drawn against."""
    solid = p[..., 3] > 0.3
    colour = solid & (p[..., :3].max(-1) > 0.3)
    colour = ndi.binary_opening(colour, iterations=2)
    far = ndi.distance_transform_edt(~colour) > line
    y, x = np.mgrid[0 : p.shape[0], 0 : p.shape[1]]
    p[far & (y > lo) & (y < hi) & ((x < edges[0] + 2) | (x > edges[1] - 2))] = 0
    return p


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
        trim(legs[-1], cut)
    tidy(rest)
    return rest, legs, cut


def hips(legs, cut):
    """Where the cloth stops and the arms begin, either side."""
    x = [np.nonzero(leg[cut : cut + 6, :, 3].max(0) > 0.3)[0] for leg in legs]
    return x[0].min(), x[1].max()


def swing(rest, left, right, edges, amt=24, along=0):
    """
    Both arms swing: `left` and `right` run from -1 (hand back) to 1 (hand forward), and a hand
    that is not hanging straight is a little higher and closer in. `edges` is where the torso stops.
    From the side the hands also travel `along` px the way he walks (to the left) and back.
    """
    l, r = edges
    top, low = PAD_Y + H * 0.44, PAD_Y + H * 0.72

    def where(x, y):
        k = step(top, low, y)
        a = step(-l - 4, 10 - l, -x) * k
        b = step(r - 4, r + 10, x) * k
        ny = y - (a * left + b * right) * amt
        if along:
            # The near arm passes in front of the body and the far one behind it.
            return x - (a * left + b * right) * along, ny, 60.0 ** (b - a)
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


DARK = False  # black clothes to the wrist: nothing there can be told from a stray line
NARROW = 0  # how far each foot is brought in under the body, seen from in front or behind


def gather(legs, cut):
    """Brings the feet in under the hips: he was drawn standing wide, and nobody walks like that."""
    if not NARROW:
        return legs
    out = []
    for leg, way in zip(legs, (1, -1)):
        g = np.nonzero(leg[..., 3].max(1) > 0.3)[0].max()
        out.append(splat((leg.shape[1], leg.shape[0]), leg, lambda x, y: (x + way * NARROW * step(cut - 10, cut + (g - cut) * 0.7, y), y)))
    return out


def same_way(legs, cut):
    """
    He was drawn standing with his toes out, so from the side the near shoe pointed back the way he
    came. From the knee down the near leg takes the far one's drawing, which faces the way he walks.
    """
    far, near = legs
    ys, xs = np.nonzero(far[..., 3] > 0.3)
    yn, xn = np.nonzero(near[..., 3] > 0.3)
    g = min(ys.max(), yn.max())
    kn = cut + (g - cut) * 0.36
    at = lambda y, x: (x[np.abs(y - kn) < 5].min() + x[np.abs(y - kn) < 5].max()) / 2
    dx, dy = at(yn, xn) - at(ys, xs), yn.max() - ys.max()
    low = cv2.warpAffine(far, np.float32([[1, 0, dx], [0, 1, dy]]), (far.shape[1], far.shape[0]), flags=cv2.INTER_LINEAR)
    w = step(kn - 9, kn + 9, np.arange(len(far)))[:, None, None].astype(np.float32)
    return [far, near * (1 - w) + low * w]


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
    belt = hips(legs, cut)
    legs = gather(legs, cut)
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
        can = over(can, swing(rest, feet[1][2], feet[0][2], belt))
        out.append(can)
    return out


def whole(legs, cut, path):
    """Some drawings had the toe sliced off by the edge of their sheet. Those take the legs of the same fit drawn facing the other way."""
    if not cropped(legs[0]):
        return legs
    _, sound, c2 = take_apart(stand(path))
    out = []
    for a, b in zip(legs, sound):
        mid = lambda p, c: np.nonzero(p[c + 6 : c + 14, :, 3].max(0) > 0.3)[0].mean()
        low = lambda p: np.nonzero(p[..., 3].max(1) > 0.3)[0].max()
        m = np.float32([[1, 0, mid(a, cut) - mid(b, c2)], [0, 1, low(a) - low(b)]])
        out.append(cv2.warpAffine(b, m, (a.shape[1], a.shape[0]), flags=cv2.INTER_LINEAR))
    print("  legs from", path.split("/")[-2:], flush=True)
    return out


def cropped(leg):
    """A straight upright edge at the toe."""
    foot = leg[int(H * 0.88) :, :, 3] > 0.5
    x = np.nonzero(foot.any(0))[0].min()
    return foot[:, x : x + 3].any(1).sum() > 24


def ease(track, f):
    """A joint's angle at a point in the step, from its keys, run smoothly round the loop."""
    n = len(track)
    k = f * n
    a, t = int(k) % n, k - int(k)
    p = [track[(a + d) % n] for d in (-1, 0, 1, 2)]
    return p[1] + 0.5 * t * (p[2] - p[0] + t * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + t * (3 * (p[1] - p[2]) + p[3] - p[0])))


# One step of one leg in eight: heel down, flat, under him, behind, toe off, coming through twice, reaching.
THIGH = (22, 15, 3, -10, -20, -3, 17, 25)
KNEE = (3, 8, 4, 2, 12, 46, 42, 13)
# The sole's tilt on the ground, toe up above zero. Never far from square to the shin: that is what an ankle does.
SOLE = (13, 2, 0, -4, -20, -24, -10, 9)


def unshod(leg, low):
    """
    A leg facing left as two pieces: the trouser down to the edge of its cuff, and the shoe, which goes
    up out of sight under it. He has the one pair of shoes, so the cuff meets them in the same place in
    every fit; `low` is how much further down it hangs.
    """
    ys, xs = np.nonzero(leg[..., 3] > 0.3)
    g = ys.max()
    toe = xs[ys > g - 40].min()
    h, w = leg.shape[:2]
    x, y = np.arange(w), np.arange(h)[:, None]
    line = g - 76 + low + np.clip(x - toe - 58, -20, 70) * 0.36  # the edge of the cuff, sloping back to the heel
    cloth = leg * step(1.5, -0.5, y - line)[..., None]
    shoe = leg * step(-1, 1, y - line - 1)[..., None]
    # Carried on up behind the cuff, so that a tilted foot never shows daylight at the ankle.
    top = np.clip(np.round(line + 4), 0, h - 1).astype(int)
    up = (y <= top) & (y > top - 11)
    up &= x > toe + 80
    shoe = np.where(up[..., None], leg[top, x][None], shoe)
    return cloth, shoe.astype(np.float32), (toe + 92, g - 64 + low)


DROPS = []  # how far the body rode down in each frame side_on drew last


def side_on(path, flip=False):
    """
    Eight frames walking to the left, three-quarters to the lens. The leg on the right of the drawing
    is the near one. Each leg swings from the hip as it was drawn, nearly straight while it carries
    him; the body rides up and down so that a sole is always on the ground.
    """
    i = stand(path, flip)
    rest, legs, cut = take_apart(i)
    belt_line = hips(legs, cut)
    if flip:
        legs = whole(legs, cut, path.replace("right", "left"))
    legs = same_way(legs, cut)
    size = (i.shape[1], i.shape[0])
    out = []
    pins, cloths, shod, shoes, floor = [], [], [], [], []
    DROPS.clear()
    for n, leg in enumerate(legs):
        ys, xs = np.nonzero(leg[..., 3] > 0.3)
        g = ys.max()
        mid = lambda y: xs[(ys > y - 4) & (ys < y + 4)].mean()
        kn = cut + (g - cut) * 0.36
        cloth, shoe, an = unshod(leg, 9 if "/claw/" in path else 0)
        pins.append([(mid(cut + 14), cut + 12), (mid(kn), kn), an])
        ys, xs = np.nonzero(shoe[..., 3] > 0.5)
        low = (ys > an[1] + 10) & (ys % 3 == 0) & (xs % 3 == 0)
        shoes.append(np.stack([xs[low], ys[low]], -1) - an)
        floor.append(g)
        if not n:
            # The far leg sits in shade, coming on gradually below the belt.
            dim = (1 - 0.18 * step(cut - 8, cut + 40, np.arange(len(i))))[:, None, None]
            cloth[..., :3] *= dim
            shoe[..., :3] *= dim
        cloths.append(cloth)
        shod.append(shoe)
    cx = (pins[0][0][0] + pins[1][0][0]) / 2

    def turn(v, deg):
        """Turned toward the way he walks by so many degrees."""
        c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
        return np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c])

    def leg_at(n, f, bend=None):
        """Leg `n` at `f` of its step: hip, knee, ankle, the tilt of its shoe, and how far its shoe is below the floor it stands on."""
        hip, kn, an = (np.array(p, float) for p in pins[n])
        # He was drawn with his feet apart: they come in under him to walk.
        thigh = ease(THIGH, f) + math.degrees(math.atan2((hip[0] - cx) * 0.35 + (an[0] - hip[0]), an[1] - hip[1]))
        sole = ease(SOLE, f)
        knee = hip + turn(kn - hip, thigh)
        foot = knee + turn(an - kn, thigh - (ease(KNEE, f) if bend is None else bend))
        c, s = math.cos(math.radians(sole)), math.sin(math.radians(sole))
        return [hip, knee, foot], sole, foot[1] + (shoes[n][:, 0] * s + shoes[n][:, 1] * c).max() - floor[n]

    # The planted leg carries him: the body is as high as that leg makes it.
    ride = [min(16, max(-6, -leg_at(n, k / 8)[2])) for n in (0, 1) for k in range(4)]
    ride = [ride[k] * 0.7 + (ride[k - 1] + ride[(k + 1) % 8]) * 0.15 for k in range(8)]
    for k in range(FRAMES):
        fw = [0, 0]
        put = []
        drop = ride[k]
        for n in (0, 1):
            f = (k / FRAMES + n * 0.5) % 1
            fw[n] = math.cos(f * 2 * math.pi)
            bend = ease(KNEE, f)
            at, sole, sunk = leg_at(n, f)
            # Whatever would go through the floor is taken up at the knee, as anybody does.
            while bend < 85 and sunk + drop > (0.5 if f < 0.5 else -3):
                bend += 0.5
                at, sole, sunk = leg_at(n, f, bend)
            hip = pins[n][0]
            put.append((n, sole, [(hip[0], hip[1] - 40), *pins[n]], [(hip[0], hip[1] - 40), *at]))
        can = np.zeros((size[1] + 60, size[0], 4), np.float32)
        for n, sole, src, dst in put:  # the far leg first
            m = cv2.getRotationMatrix2D((0, 0), -sole, 1)
            m[:, 2] = np.asarray(dst[-1]) - m[:, :2] @ np.asarray(src[-1], float)
            can = over(can, cv2.warpAffine(shod[n], m, (size[0], size[1] + 60), flags=cv2.INTER_LINEAR))
            can = over(can, limb((size[0], size[1] + 60), cloths[n], src, dst, soft=(1, 16, 16)))
        top = swing(rest, fw[1], fw[0], belt_line, 9, 13)
        can[: size[1]] = over(can[: size[1]], top if DARK else loose_ink(top, 6, belt_line, PAD_Y + H * 0.58, PAD_Y + H * 0.8))
        DROPS.append(drop)
        out.append(cv2.warpAffine(can, np.float32([[1, 0, 0], [0, 1, drop]]), size, flags=cv2.INTER_LINEAR))
    return out


def strip(frames, path, per=4, bg=0.55):
    rows = []
    for r in range(0, len(frames), per):
        got = frames[r : r + per]
        row = np.concatenate(got + [np.zeros_like(got[0])] * (per - len(got)), 1)
        rows.append(row[..., :3] + bg * (1 - row[..., 3:]))
    cv2.imwrite(path, (np.concatenate(rows) * 255).astype(np.uint8))
