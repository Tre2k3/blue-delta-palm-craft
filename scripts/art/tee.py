"""The green tee: his drawn walking tops, over the same stepping legs as every other fit (he wears the one pair of jeans)."""
from ride import *
import walk as steps

FITS = "/home/user/blue-delta-palm-craft/public/game-v2/characters/benji-fits"
# Everything below the hem comes off: outline of what goes, in the drawing's own pixels, and where the middle of the hem is.
TOPS = {
    "walk-back-a": ("76,500 120,507 165,509 210,507 250,499 262,520 310,540 310,800 0,800 0,600 60,590 62,520", (163, 506), 0.7896),
    "walk-back-b": ("41,502 90,508 135,511 180,509 226,500 226,585 292,600 292,800 0,800 0,520 40,520", (133, 508), 0.791),
    "walk-front-a": ("62,490 110,496 150,499 195,496 240,486 240,550 294,570 294,800 0,800 0,560 50,545 64,530", (150, 496), 0.762),
    "walk-front-b": ("56,488 100,495 140,498 180,496 226,486 226,520 250,560 294,570 294,800 0,800 0,560 40,545 56,530", (141, 494), 0.762),
    "walk-left-a": ("116,500 150,507 200,510 240,507 278,498 290,510 300,580 374,650 374,800 0,800 0,600 80,540 116,520", (197, 506), 0.759),
    "walk-left-b": ("150,489 200,492 240,489 268,480 264,500 275,520 300,540 390,600 390,770 0,770 0,560 100,530 128,522 140,505", (205, 489), 0.764),
    "reel-back": ("0,400 186,436 240,464 300,473 360,464 408,436 606,400 606,750 0,750", (298, 466), 0.7896),
}
HEM = {"back": 417, "front": 383, "left": 393}  # where the tee stops on the black tour tee, whose legs these are


def top(name, view, cx):
    cut, mid, k = TOPS[name]
    i = load(f"{FITS}/starter/{name}.webp")
    i = i * (1 - poly(i.shape, P(cut), 0.5))[..., None]
    i = resize(i, k)
    dx, dy = cx - mid[0] * k, PAD_Y + HEM[view] + 3 - mid[1] * k
    return cv2.warpAffine(i, np.float32([[1, 0, dx], [0, 1, dy]]), (CW, CH), flags=cv2.INTER_LINEAR)


def lower(view, tee):
    """
    The black tour tee's drawing without the tee: belt to crotch, and the two legs, taken in at the
    belt to the width of the green one (`tee` px across the hem).
    """
    rest, legs, cut = take_apart(stand(f"{FITS}/tour_black/{view}.webp"))
    l, r = hips(legs, cut)
    y0 = PAD_Y + HEM[view]
    skin = ndi.binary_dilation(rest[..., 2] > rest[..., 0] + 0.12, iterations=3)
    ok = np.zeros(rest.shape[:2], np.float32)
    ok[y0 - 2 :, l : r + 1] = 1
    ok[skin] = 0
    mid = (l + r) / 2
    k = min(1, tee / (r - l))

    def where(x, y):
        s = k + (1 - k) * step(cut - 20, CH - 110, y)
        return mid + (x - mid) * s, y

    trim = lambda p: splat((CW, CH), p, where)
    return trim(rest * ok[..., None]), [trim(g) for g in legs], cut, mid


def under(view, tee):
    """Eight steps of those legs, belt down."""
    import walk

    rest, legs, cut, mid = lower(view, tee)
    still, apart = walk.swing, walk.take_apart
    walk.swing = lambda p, *a: p
    walk.take_apart = lambda i: (rest, legs, cut)
    try:
        f = f"{FITS}/tour_black/{view}.webp"
        return (walk.side_on(f) if view == "left" else walk.face_on(f, view == "back")), mid
    finally:
        walk.swing, walk.take_apart = still, apart


WIDE = {"back": 126, "front": 122, "left": 112}


LOGO = f"{FITS}/../../mat/logo-ink.webp"

# The name across the chest shows in three pieces past the chain: where each is in the two side drawings, in px of the
# canvas with the hem's middle at 217.
NAME = {
    "walk-left-a": ("170,281 188,281 188,309 170,309", "194,272 224,272 221,290 194,290", "228,284 253,284 253,309 240,309 228,298"),
    "walk-left-b": ("165,286 183,286 183,313 165,313", "188,277 218,277 215,295 188,295", "219,304 219,289 238,289 231,308"),
}


def turned_name(i, name, cx):
    """The side drawing with the name on the tee back to front, so that it reads right once the drawing is turned round."""
    at = cx - 217
    zone = lambda p: poly(i.shape, [(x + at, y) for x, y in P(p)], 0)

    def white(d):
        b, g, r = d[..., 0], d[..., 1], d[..., 2]
        return np.clip((r - 0.2) / 0.45, 0, 1) * (b > r * 0.72) * (g > r * 0.95)

    # The name off the logo itself, without the small word under it: the shirt has only the name.
    logo = cv2.imread(LOGO, cv2.IMREAD_UNCHANGED)[62:402, 60:964, 3].astype(np.float32) / 255
    logo[170:, 300:610] = 0
    x, y, w, h = (170 + at, 275, 81, 31) if name.endswith("a") else (166 + at, 280, 76, 31)
    small = cv2.resize(logo[:, ::-1], (w * 4, h * 4), interpolation=cv2.INTER_AREA)
    move = np.float32([[0.25, 0, x], [0, 0.25, y]])
    new = cv2.warpAffine(ndi.gaussian_filter(small, 1.6), move, (i.shape[1], i.shape[0])).clip(0, 1)
    green = (i[..., 1] > i[..., 2] * 1.5) & (i[..., 1] > i[..., 0] * 1.3) & (i[..., 1] > 0.22)
    old = white(i) * np.maximum.reduce([zone(p) for p in NAME[name]])
    gold = (i[..., 2] > i[..., 1] * 1.08) & (i[..., 2] > 0.25)
    gold = ndi.binary_opening(gold)
    marks = ndi.binary_dilation(old > 0.06, iterations=3) & ~gold & (i[..., 1] > 0.25)
    cloth = (green & (i[..., 1] > i[..., 2] * 1.9) & ~marks).astype(np.float32)
    near = ndi.gaussian_filter(cloth, 3) + ndi.gaussian_filter(cloth, 9) * 0.05 + 1e-6
    clean = np.dstack([(ndi.gaussian_filter(i[..., c] * cloth, 3) + ndi.gaussian_filter(i[..., c] * cloth, 9) * 0.05) / near for c in range(3)])
    w = ndi.gaussian_filter(marks.astype(np.float32), 0.6)[..., None]
    out = i.copy()
    out[..., :3] = i[..., :3] * (1 - w) + clean * w
    # On the front of the shirt only, not on the sleeve that crosses it.
    front = poly(i.shape, [(x + at, y) for x, y in (P("160,270 240,270 226,300 219,315 160,315") if name.endswith("b") else P("160,260 262,260 262,315 160,315"))], 0.6)
    k = new * front * ndi.gaussian_filter((green | marks).astype(np.float32), 0.5)
    out[..., :3] = out[..., :3] * (1 - k[..., None]) + np.float32([0.88, 0.95, 0.9]) * k[..., None]
    return out


def tee_walk(view, turn=False):
    legs, mid = under(view, WIDE[view])
    a, b = top(f"walk-{view}-a", view, mid), top(f"walk-{view}-b", view, mid)
    if turn:
        a, b = turned_name(a, "walk-left-a", mid), turned_name(b, "walk-left-b", mid)
    # `a` was drawn with the leg on the right of the picture nearer the lens (from behind and in front) or leading (from the side).
    out = []
    for k, f in enumerate(legs):
        g = (k / FRAMES + 0.5) % 1
        fwd = 1 - 4 * g if g < 0.5 else -math.cos((g - 0.5) * 2 * math.pi)
        lead = -fwd if view == "back" else fwd
        t = a if lead > 0 or (lead == 0 and g > 0.5) else b
        if view == "left":
            # The body rides up and down with the step.
            t = cv2.warpAffine(t, np.float32([[1, 0, 0], [0, 1, steps.DROPS[k]]]), (t.shape[1], t.shape[0]), flags=cv2.INTER_LINEAR)
        out.append(over(f, t))
    return out


def tee_ride(view):
    rest, legs, cut, mid = lower(view, WIDE[view])
    if view == "back":
        t = top("reel-back", view, mid)
        return saddle(over(rest, t), legs, cut, False, False)
    return saddle(over(rest, top("walk-front-a", view, mid)), legs, cut, True)


def lettering(p):
    """The green logo on the cap: where it is, and the letters on their own."""
    b, g, r, a = [p[..., n] for n in range(4)]
    m = (g > r * 1.25) & (g > b * 1.18) & (g - r > 0.09) & (g > 0.3) & (a > 0.9)
    ys = np.nonzero(a.max(1) > 0.5)[0]
    m[ys[0] + 125 :] = False
    lab, n = ndi.label(ndi.binary_dilation(m, iterations=5))
    size = ndi.sum_labels(m, lab, np.arange(n + 1))
    m &= lab == size[1:].argmax() + 1
    ys, xs = np.nonzero(m)
    return m, (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1)


def facing_right(frame, donor, part=1.0):
    """
    A frame drawn facing left, turned to face right, with the name on the cap still reading the
    right way: the letters come from `donor`, a drawing that faces right. `part` is how much of the
    name shows before it goes round the front of the cap: from square on to the side, only the start.
    """
    f = np.ascontiguousarray(frame[:, ::-1])
    m, (x0, x1, y0, y1) = lettering(f)
    rgb = f[..., :3]
    low, high = rgb.min(-1), rgb.max(-1)
    line = (high < 0.36) & ~m
    # Only the drawing's own outline: loose dark flecks belong to the letters.
    lab, n = ndi.label(line)
    line &= np.concatenate([[False], ndi.sum_labels(line, lab, np.arange(1, n + 1)) > 400])[lab]
    wide = ndi.binary_dilation(m, iterations=4) & ~line & (f[..., 3] > 0.5)
    # Paint the letters out with the white of the cap round them, never with its outline.
    white = ((low > 0.6) & (high - low < 0.14) & ~wide & (f[..., 3] > 0.9)).astype(np.float32)
    near = ndi.gaussian_filter(white, 5) + 1e-6
    clean = np.dstack([ndi.gaussian_filter(rgb[..., c] * white, 5) / near for c in range(3)])
    out = f.copy()
    out[..., :3] = np.where(wide[..., None], clean, rgb)
    dm, (a0, a1, b0, b1) = lettering(donor)
    a1 = a0 + int((a1 - a0) * part)
    size = (x1 - x0, y1 - y0)
    k = cv2.resize(ndi.gaussian_filter(dm.astype(np.float32), 0.6)[b0:b1, a0:a1], size, interpolation=cv2.INTER_AREA)
    ink = cv2.resize(np.ascontiguousarray(donor[b0:b1, a0:a1, :3]), size, interpolation=cv2.INTER_AREA)
    keep = ~line[y0:y1, x0:x1] & (f[y0:y1, x0:x1, 3] > 0.9)
    k = (k * keep)[..., None]
    box = out[y0:y1, x0:x1, :3]
    box[:] = box * (1 - k) + ink * k
    return out
