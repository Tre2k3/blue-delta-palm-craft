"""
Benji's court and dance drawings facing the other way, with everything written on him the right
way round. Each was drawn once and mirrored in the game, lettering and all. Here the mirrored
drawing gets its shirt front and the lettering of its cap from the same fit drawn facing that
way, bent to fit the pose. Writes <drawing>-turned.webp next to the drawing.

FRONT: matching points on the standing drawing and on each mirrored one: chain, print, hem.
Points are read off 640 by 560 enlargements of the part of the drawing in BOX.
"""
import sys

from scipy.interpolate import RBFInterpolator

from cap import *

BOX = {"left": (0.08, 0.36, 0.95, 0.66), "ready": (0.27, 0.31, 0.75, 0.65), "drive": (0.2, 0.29, 0.75, 0.65)}
# The green tee was drawn apart from the rest.
TEE_BOX = {"left": (0, 0.4, 1, 0.75), "ready": (0.15, 0.3, 0.85, 0.66), "drive": (0.2, 0.3, 0.85, 0.66), "jook-glide": (0.15, 0.3, 0.7, 0.62)}
TEE = dict(
    left="298,65 293,148 242,88 405,88 240,45 400,45 258,10 390,10",
    ready="295,210 287,300 178,220 392,235 172,175 395,178 205,138 372,138",
    drive="262,212 282,280 182,218 365,185 175,175 335,135 175,140 305,140",
)
TEE["jook-glide"] = "238,245 240,335 132,282 360,250 122,232 340,192 132,168 310,168"

FRONT = {
    "blue_901": dict(left="235,45 365,45 285,85 285,193 172,213 445,217 172,250 172,375 430,250 435,382", ready="165,150 335,150 250,190 255,278 148,322 445,293 172,350 178,470 463,320 465,445", drive="92,130 238,125 170,172 185,257 78,305 348,268 108,325 138,437 360,285 370,392"),
    "fresh_black": dict(left="195,40 338,40 262,480 240,75 240,190 148,202 415,197 257,337 95,520 492,530", ready="105,160 240,160 265,520 160,202 185,297 88,298 340,270 270,380 80,480 520,485", drive="88,160 225,160 240,495 160,202 175,292 85,312 325,265 242,380 175,535 500,450"),
    "fresh_blue": dict(left="232,47 368,47 290,432 285,87 285,187 175,215 447,220 290,290 130,465 515,470", ready="135,150 285,150 305,472 203,195 218,290 135,312 402,318 272,375 135,450 610,460", drive="82,140 220,140 225,435 148,180 165,265 88,305 310,270 220,338 200,510 510,440"),
    "jersey_224": dict(left="310,522 262,92 260,200 125,448 490,443 105,510 515,512 485,180", ready="265,532 180,205 195,298 110,425 425,425 72,468 515,475 410,235", drive="320,470 163,208 185,297 140,462 395,398 165,520 502,460 395,238"),
    "nightmare": dict(left="400,75 180,20 318,20 238,72 95,140 408,145 240,190 85,260 412,255 75,550 425,550", ready="340,148 100,140 228,140 153,192 75,245 350,215 240,268 115,310 430,340 160,490 455,470", drive="320,130 85,130 200,130 145,182 80,220 332,188 230,240 120,300 410,330 200,470 400,405"),
    "sackrow_11": dict(left="174,30 462,40 283,70 277,150 165,355 430,358 165,170 440,190 282,400 495,180 505,540", ready="65,110 402,80 257,185 265,258 172,405 432,400 150,300 400,255 308,442 465,258 550,485", drive="-24,130 302,80 172,210 192,280 132,435 368,390 88,330 332,268 252,455 405,240 465,470"),
    "tour_black": dict(left="180,128 443,127 437,460 155,450 290,463 288,125 287,227", ready="75,208 348,188 420,460 135,475 270,505 193,200 198,290", drive="63,232 302,178 402,437 175,487 280,470 160,208 173,290"),
    "tour_red": dict(left="188,128 472,128 470,477 172,468 320,485 300,130 297,222", ready="72,208 335,187 420,478 135,480 270,520 193,205 198,298", drive="63,223 308,167 402,435 180,495 290,470 163,205 180,288"),
    "tour_white": dict(left="180,142 487,142 485,480 172,478 330,492 303,160 303,252", ready="75,210 338,182 425,478 142,478 280,512 192,205 198,295", drive="65,220 312,160 405,438 180,495 295,470 167,205 182,288"),
}


def spots(shape, view, pts, box=BOX):
    h, w = shape[:2]
    a, b, c, d = [int(n * m) for n, m in zip(box[view], (w, h, w, h))]
    k = min(640 / (c - a), 560 / (d - b))
    return np.float64([(a + x / k, b + y / k) for x, y in P(pts)])


def bend(donor, src, dst, shape):
    """The donor drawing bent so that its points `src` land on `dst`."""
    f = RBFInterpolator(dst, src, kernel="thin_plate_spline", smoothing=2.0)
    ys, xs = np.mgrid[0 : shape[0], 0 : shape[1]]
    m = f(np.stack([xs.ravel(), ys.ravel()], 1).astype(np.float64)).reshape(shape[0], shape[1], 2).astype(np.float32)
    return cv2.remap(donor, m[..., 0], m[..., 1], cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)).clip(0, 1)


def shirt(i, donor, src, dst, grow=9, dark=False, pale=False, match=False):
    """`i` with the donor's shirt front over its own, inside the points."""
    d = donor.copy()
    if dark:  # a hole in a black shirt is black
        d[:, int(d.shape[1] * 0.785) :] = d[:, : int(d.shape[1] * 0.17)] = 0.07
        d[..., :3] = np.maximum(d[..., :3], 0.05)
        d[..., 3:] = 1
    else:  # the lines some drawings lost are black too; the arms are no part of the shirt
        r, g, b, a = d[..., 2], d[..., 1], d[..., 0], d[..., 3]
        arm = ndi.binary_opening((r > 0.5) & (g > r * 0.42) & (g < r * 0.7) & (b < g * 0.85) & (b > r * 0.2) & (a > 0.9))
        lab, n = ndi.label(arm)
        big = 1 + np.nonzero(ndi.sum_labels(arm, lab, np.arange(1, n + 1)) > 250)[0]
        d[..., 3] = ndi.binary_closing(a > 0.5, iterations=4) & ~ndi.binary_dilation(np.isin(lab, big), iterations=2)
        if pale:  # nor is the black line round a white one
            d[..., 3] *= ~ndi.binary_dilation((a < 0.5) | np.isin(lab, big), iterations=6)
    warped = bend(d, src, dst, i.shape)
    m = np.zeros(i.shape[:2], np.uint8)
    cv2.fillConvexPoly(m, cv2.convexHull(np.round(dst).astype(np.int32)), 255)
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1,) * 2)) > 0
    b, g, r = i[..., 0], i[..., 1], i[..., 2]
    inside = ndi.binary_erosion(ndi.binary_closing(i[..., 3] > 0.9, iterations=3), iterations=3)
    if match:  # the two were not coloured quite alike
        on = m & inside & (warped[..., 3] > 0.9)
        cloth = np.median(warped[on][:, :3], 0)
        gain = (np.median(i[on][:, :3], 0) / np.maximum(cloth, 0.04)).clip(0.7, 1.6)
        hue = warped[..., :3] / np.maximum(warped[..., :3].sum(-1, keepdims=True), 0.05)
        like = np.exp(-((np.abs(hue - cloth / cloth.sum()).sum(-1, keepdims=True) / 0.22) ** 2))  # not the chain or print
        warped[..., :3] = (warped[..., :3] * (1 + (gain - 1) * like)).clip(0, 1)
    m &= ndi.binary_erosion(warped[..., 3] > 0.9, iterations=2)
    m = ndi.gaussian_filter((m & inside).astype(np.float32), 1.2)[..., None] * inside[..., None]
    out = i.copy()
    out[..., :3] = i[..., :3] * (1 - m) + warped[..., :3] * m
    out[..., 3:] = np.maximum(i[..., 3:], m)
    return out


def cap_of(i):
    """The box round the white of the cap."""
    h = int(len(i) * 0.3)
    top = i[:h]
    m = (top[..., :3].min(-1) > 0.55) & (top[..., :3].max(-1) - top[..., :3].min(-1) < 0.16) & (top[..., 3] > 0.9)
    lab, n = ndi.label(ndi.binary_closing(m, iterations=3))
    k = int(np.argmax(ndi.sum_labels(m, lab, np.arange(1, n + 1))))
    y, x = ndi.find_objects(lab)[k]
    return x.start, x.stop, y.start, y.stop


def blank(p):
    cap = ((p[..., :3].min(-1) > 0.5) & ~ndi.binary_dilation(green(p) > 0.05, iterations=2) & (p[..., 3] > 0.9)).astype(np.float32)
    near = ndi.gaussian_filter(cap, 4) + ndi.gaussian_filter(cap, 12) * 0.02 + 1e-6
    return np.dstack([(ndi.gaussian_filter(p[..., c] * cap, 4) + ndi.gaussian_filter(p[..., c] * cap, 12) * 0.02) / near for c in range(3)])


def lettering(i, limit=0.3):
    """The green on the cap, and the ground it covers."""
    x0, x1, y0, y1 = cap_of(i)
    m = green(i)
    keep = np.zeros_like(m)
    keep[y0:y1, x0:x1] = 1
    # On the white of the cap, not the green fringe some drawings have round the edge.
    keep *= ndi.binary_erosion(i[..., 3] > 0.9, iterations=6, border_value=0)
    m = m * keep
    lab, n = ndi.label(m > 0.08)
    at = np.arange(1, n + 1)
    real = at[(ndi.maximum(m, lab, at) > 0.35) & (ndi.sum_labels(m > 0.08, lab, at) >= 8)]  # not a tinge by the brim
    return ndi.binary_dilation(np.isin(lab, real), iterations=2)


def bare(i):
    """The cap in grey with its lettering taken off, for lining two caps up."""
    out = i[..., :3].copy()
    m = lettering(i)
    out[m] = blank(i)[m]
    return (out.mean(-1) + (1 - i[..., 3]) * 0.4).astype(np.float32)


def cap(i, donor, turn=(0,)):
    """`i` with the donor's cap lettering in place of its own."""
    a, b = bare(donor), bare(i)
    ax0, ax1, ay0, ay1 = cap_of(donor)
    bx0, bx1, by0, by1 = cap_of(i)
    ca, cb = np.float32([(ax0 + ax1) / 2, (ay0 + ay1) / 2]), np.float32([(bx0 + bx1) / 2, (by0 + by1) / 2])
    look = np.zeros(a.shape, np.uint8)
    look[max(0, ay0 - 4) : ay1 + 4, max(0, ax0 - 4) : ax1 + 4] = 1
    best = (-1, None)
    for t in turn:
        s = (ax1 - ax0) / (bx1 - bx0)
        c, n = s * math.cos(math.radians(t)), s * math.sin(math.radians(t))
        w = np.float32([[c, -n, 0], [n, c, 0]])
        w[:, 2] = ca - w[:, :2] @ cb
        try:
            cc, w = cv2.findTransformECC(b, a, w, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), look, 5)
        except cv2.error as e:
            if "converge" in str(e) or "correlation" in str(e):
                continue
            raise
        if cc > best[0]:
            best = (cc, w)
    cc, w = best
    on = lettering(donor)
    ink = np.where(on[..., None], donor[..., :3] / np.maximum(blank(donor), 0.05), 1).clip(0, 1).astype(np.float32)
    ink = cv2.warpAffine(ink, w, (i.shape[1], i.shape[0]), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderValue=(1, 1, 1)).clip(0, 1)
    old = ndi.binary_dilation(lettering(i))
    white = blank(i)
    out = i.copy()
    base = np.where(old[..., None], white, i[..., :3])
    out[..., :3] = base * ink * i[..., 3:]
    return out, cc


def turned(fit, name):
    """A court drawing of a fit, facing left."""
    i = load(f"{FITS}/{fit}/{name}.webp")[:, ::-1].copy()
    donor = load(f"{FITS}/{fit}/left.webp")
    if fit in FRONT:
        f = FRONT[fit]
        i = shirt(i, donor, spots(donor.shape, "left", f["left"]), spots(i.shape, name, f[name]), dark=fit == "nightmare", pale=fit == "jersey_224", match=fit in ("blue_901", "fresh_blue"))
    i, cc = cap(i, donor, (-14, -7, 0, 7, 14))
    print(fit, name, round(float(cc), 3))
    return i


def heel_tee(i):
    """The two letters that show over his folded arms, turned where they are."""
    x0, x1, y0, y1 = 146, 176, 248, 276
    c = i[y0:y1, x0:x1].copy()
    b, g, r = c[..., 0], c[..., 1], c[..., 2]
    ink = np.clip((r - 0.2) / 0.5, 0, 1) * (b > r * 0.72) * (g > r * 0.95)
    cloth = (g > r * 1.9) & (g > b * 1.3) & (g > 0.3)
    xs = np.nonzero(ink > 0.4)[1]
    mid = int(round(xs.min() + xs.max()))
    new = np.zeros_like(ink)
    for x in range(ink.shape[1]):
        if 0 <= mid - x < ink.shape[1]:
            new[:, x] = ink[:, mid - x]
    shows = (cloth | ndi.binary_dilation(ink > 0.05)).astype(np.float32)
    old = ndi.binary_dilation(ink > 0.05)[..., None]
    flat = np.where(old, np.median(c[cloth][:, :3], 0), c[..., :3])
    k = (new * shows)[..., None]
    i[y0:y1, x0:x1, :3] = flat * (1 - k) + np.float32([0.9, 0.95, 0.9]) * k
    return i


def tee(name):
    """The green tee's stance, drive, glide, heel-toe and spin, turned."""
    i = load(f"{FITS}/starter/{name}.webp")[:, ::-1].copy()
    if name in TEE:
        donor = load(f"{FITS}/starter/walk-left-a.webp")
        i = shirt(i, donor, spots(donor.shape, "left", TEE["left"], TEE_BOX), spots(i.shape, name, TEE[name], TEE_BOX), match=True)
    if name == "jook-heel":
        i = heel_tee(i)
    best = None
    for v in ("starter/walk-front-a", "starter/walk-left-a", "fresh_black/right"):
        o, cc = cap(i, load(f"{FITS}/{v}.webp"), (-24, -14, -7, 0, 7, 14, 24))
        if best is None or cc > best[1]:
            best = (o, cc, v)
    print("starter", name, best[2], round(float(best[1]), 3))
    return best[0]


# His cap square from the side: where the name starts, towards his ear, round to where the front hides it.
BRIM = {
    "swing": [(118, 31), (171, 14), (181, 47), (127, 62)],
    "slide": [(193, 36), (236, 8), (250, 36), (203, 60)],
    "putt": [(236, 58), (288, 59), (292, 95), (238, 91)],
}


def side_cap(name):
    """The swing, the slide and the putt, turned: from this side the cap shows the first half of the name."""
    i = load(f"{FITS}/starter/{name}.webp")[:, ::-1].copy()
    donor = load(f"{FITS}/starter/walk-front-a.webp")
    on = lettering(donor)
    ys, xs = np.nonzero(on)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    half = x0 + (x1 - x0) * 0.6
    ink = np.where(on[..., None], donor[..., :3] / np.maximum(blank(donor), 0.05), 1).clip(0, 1).astype(np.float32)
    to = np.float32(BRIM[name])
    k = 4  # drawn big and brought down, so the small letters stay clean
    w = cv2.getPerspectiveTransform(np.float32([(x0, y0), (half, y0), (half, y1), (x0, y1)]), to * k)
    big = cv2.warpPerspective(ink, w, (i.shape[1] * k, i.shape[0] * k), flags=cv2.INTER_CUBIC, borderValue=(1, 1, 1)).clip(0, 1)
    ink = cv2.resize(big, (i.shape[1], i.shape[0]), interpolation=cv2.INTER_AREA)
    zone = np.zeros(i.shape[:2], np.uint8)
    cv2.fillConvexPoly(zone, np.round(to).astype(np.int32), 1)
    zone = ndi.binary_dilation(zone, iterations=9)
    old = ndi.binary_dilation((green(i) > 0.06) & zone, iterations=2)
    white = blank(i)
    dark = i[..., :3].max(-1) < 0.45
    line = ndi.binary_dilation(dark & ~(green(i) > 0.06) & zone, iterations=1)  # the line round the cap
    old &= ~line
    out = i.copy()
    base = np.where(old[..., None], white * i[..., 3:], i[..., :3])
    cloth = (base.min(-1) > 0.55) & zone
    ink = np.where(ndi.binary_erosion(ndi.binary_closing(cloth, iterations=2), iterations=1)[..., None], ink, 1)
    out[..., :3] = base * ink
    solid = i[..., 3] > 0.5
    rim = solid & ~ndi.binary_erosion(solid, iterations=3) & ndi.binary_dilation(old | line, iterations=2) & zone
    rim = ndi.gaussian_filter(rim.astype(np.float32), 0.6)[..., None]
    out[..., :3] = out[..., :3] * (1 - rim) + 0.05 * i[..., 3:] * rim
    return scraps(out)


def scraps(i):
    """The bits of the tee's name that show beside the chain, each letter turned where it is."""
    b, g, r = i[..., 0], i[..., 1], i[..., 2]
    cloth = (g > r * 1.9) & (g > b * 1.3) & (g > 0.3)
    ink = np.clip((np.minimum(r, b) - 0.3) / 0.45, 0, 1) * (g > r * 0.96) * (b > r * 0.8)
    h = len(i)
    ink[: int(h * 0.36)] = ink[int(h * 0.62) :] = 0
    lab, n = ndi.label(ink > 0.12)
    out = i.copy()
    for k, at in enumerate(ndi.find_objects(lab), 1):
        m = lab[at] == k
        at = tuple(slice(q.start - 2, q.stop + 2) for q in at)
        m = np.pad(m, 2)
        ring = ndi.binary_dilation(m, iterations=3) & ~ndi.binary_dilation(m, iterations=1)
        if m.sum() < 12 or cloth[at][ring].mean() < 0.35:
            continue
        glyph = (ink[at] * ndi.binary_dilation(m))[:, ::-1, None]
        c = out[at]
        near = cloth[at] & ~ndi.binary_dilation(m, iterations=1)
        flat = np.median(c[near][:, :3], 0) if near.any() else np.float32([0.25, 0.6, 0.1])
        room = (cloth[at] | ndi.binary_dilation(m, iterations=1))[..., None]
        c[..., :3] = np.where(ndi.binary_dilation(m, iterations=1)[..., None], flat, c[..., :3])
        c[..., :3] = np.where(room, c[..., :3] * (1 - glyph) + 0.93 * glyph, c[..., :3])
    return out


if __name__ == "__main__":
    where = sys.argv[1] if len(sys.argv) > 1 else None
    only = sys.argv[2:]
    for f in only or ("blue_901", "claw", "doll", "fresh_black", "fresh_blue", "jersey_224", "nightmare", "sackrow_11", "tour_black", "tour_red", "tour_white"):
        for n in ("ready", "drive") if f != "starter" else ():
            save(f"{where}/{f}-{n}.webp" if where else f"{FITS}/{f}/{n}-turned.webp", turned(f, n), 92)
    if not only or "starter" in only:
        for n in ("ready", "drive", "jook-glide", "jook-heel", "jook-spin"):
            save(f"{where}/starter-{n}.webp" if where else f"{FITS}/starter/{n}-turned.webp", tee(n), 92)
        for n in BRIM:
            save(f"{where}/starter-{n}.webp" if where else f"{FITS}/starter/{n}-turned.webp", side_cap(n), 92)
