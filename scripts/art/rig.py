"""
Cut-out animation. Takes a finished drawing apart at the joints and turns the pieces, so every new
frame is made of the pixels of the drawing it came from: same face, same line, same colours.

Needs numpy, scipy and opencv-python-headless. Images are float RGBA, premultiplied.
"""
import cv2
import numpy as np
from scipy import ndimage as ndi

UP = 3  # a source pixel is cut this fine before it is moved, so stretched cloth has no holes
OUT = 2  # frames are drawn this many times larger and averaged down


def load(path):
    i = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if i.shape[2] == 3:
        i = np.dstack([i, np.full(i.shape[:2], 255, np.uint8)])
    i = i.astype(np.float32) / 255
    i[..., :3] *= i[..., 3:]
    return i


def resize(i, k):
    return cv2.resize(i, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC).clip(0, 1)


def save(path, i, quality=88):
    a = i[..., 3:]
    rgb = np.where(a > 1e-3, i[..., :3] / np.maximum(a, 1e-3), 0).clip(0, 1)
    cv2.imwrite(path, (np.dstack([rgb, a]) * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, quality])


def poly(shape, pts, soft=0.8):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.round(np.array(pts, float) * 8).astype(np.int32)], 255, cv2.LINE_AA, 3)
    return cv2.GaussianBlur(m, (0, 0), soft).astype(np.float32) / 255 if soft else m.astype(np.float32) / 255


def over(dst, src):
    return src + dst * (1 - src[..., 3:])


def shade(i, k):
    o = i.copy()
    o[..., :3] *= k
    return o


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    v = np.asarray(v, float)
    return v / np.hypot(*v)


def bone(a0, b0, a1, b1):
    """The turn and slide that carries the segment a0-b0 on to a1-b1 (length kept from a1)."""
    u = unit(np.subtract(b0, a0))
    w = unit(np.subtract(b1, a1))
    c, s = u @ w, u[0] * w[1] - u[1] * w[0]
    R = np.array([[c, -s], [s, c]])
    return R, np.asarray(a1, float) - R @ np.asarray(a0, float)


def ik(hip, target, l1, l2, side):
    """Where the knee goes. `side` is -1 to bend toward -x."""
    d = np.subtract(target, hip).astype(float)
    n = np.hypot(*d)
    reach = np.clip(n, abs(l1 - l2) + 1, l1 + l2 - 0.5)
    d = d / n
    x = (reach**2 + l1**2 - l2**2) / (2 * reach)
    h = np.sqrt(max(0, l1**2 - x**2))
    p = np.array([d[1], -d[0]])
    if p[0] * side < 0:
        p = -p
    return np.asarray(hip) + d * x + p * h, np.asarray(hip) + d * reach


def splat(canvas, part, where):
    """Move every pixel of `part`. `where(x, y)` gives its new place; `canvas` is (w, h)."""
    ys, xs = np.nonzero(part[..., 3] > 0.004)
    if not len(ys):
        return np.zeros((canvas[1], canvas[0], 4), np.float32)
    y0, y1, x0, x1 = max(0, ys.min() - 2), ys.max() + 3, max(0, xs.min() - 2), xs.max() + 3
    p = part[y0:y1, x0:x1]
    big = cv2.resize(p, None, fx=UP, fy=UP, interpolation=cv2.INTER_LINEAR)
    gy, gx = np.mgrid[0 : big.shape[0], 0 : big.shape[1]].astype(np.float32)
    gx = (gx + 0.5) / UP - 0.5 + x0
    gy = (gy + 0.5) / UP - 0.5 + y0
    keep = big[..., 3] > 0.004
    nx, ny, *top = where(gx[keep], gy[keep])
    col = big[keep]
    # Where a fold lands two pieces on one spot, the one further down the limb is on top.
    lay = top[0] if top else np.ones(len(nx), np.float32)
    W, H = canvas[0] * OUT, canvas[1] * OUT
    ix = np.floor((nx + 0.5) * OUT).astype(int)
    iy = np.floor((ny + 0.5) * OUT).astype(int)
    ok = (ix >= 0) & (iy >= 0) & (ix < W) & (iy < H)
    idx = iy[ok] * W + ix[ok]
    n = np.bincount(idx, lay[ok], minlength=W * H).astype(np.float32)
    o = np.stack([np.bincount(idx, col[ok, c] * lay[ok], minlength=W * H) for c in range(4)], -1) / np.maximum(n, 1e-6)[:, None]
    o = o.reshape(H, W, 4).astype(np.float32)
    # Any pinhole left by a stretch takes the colour beside it.
    hole = (n.reshape(H, W) == 0) & (ndi.uniform_filter((n.reshape(H, W) > 0).astype(np.float32), 3) > 0.6)
    if hole.any():
        o[hole] = ndi.uniform_filter(o, (3, 3, 0))[hole] / np.maximum(ndi.uniform_filter((n.reshape(H, W) > 0).astype(np.float32), 3)[hole], 0.1)[:, None]
    return cv2.resize(o, canvas, interpolation=cv2.INTER_AREA)


def limb(canvas, part, src, dst, soft=(26, 26, 14)):
    """
    A leg or an arm. `src` is hip, knee, ankle, toe in the drawing and `dst` where they go. The
    cloth bends smoothly across each joint; everything short of the first joint stays with it.
    """
    s = [np.asarray(p, float) for p in src]
    d = [np.asarray(p, float) for p in dst]
    bones = [bone(s[i], s[i + 1], d[i], d[i + 1]) for i in range(len(s) - 1)]

    def where(x, y):
        P = np.stack([x, y], -1).astype(np.float64)
        q = P @ bones[0][0].T + bones[0][1]
        lay = np.zeros(len(P))
        for i in range(1, len(bones)):
            n = unit(unit(s[i + 1] - s[i]) - unit(s[i - 1] - s[i]))
            w = step(-soft[i], soft[i], (P - s[i]) @ n)[:, None]
            q = q * (1 - w) + (P @ bones[i][0].T + bones[i][1]) * w
            lay += w[:, 0]
        return q[:, 0], q[:, 1], 60.0**lay

    return splat(canvas, part, where)
