"""
Takes out the paper left showing between an arm and the body of a drawing: a small, near-white,
unshaded patch off the middle of the figure at hand height, with skin on its edge.

    python scripts/art/gaps.py [--mark <folder>] <drawing.webp> ...

Sheets of residents are done a cell at a time. `--mark` paints what would go in red instead, into a folder.
"""
import os
import sys

import cv2
import numpy as np
from scipy import ndimage as ndi

CW, CH = 196, 344
# White sleeves and cuffs come down to here (share of height), so nothing above it is looked at.
SLEEVE = {"braids_teen_girl": 0.515, "headphones_teen": 0.565, "pixie_blonde_woman": 0.44, "pink_church_grandma": 0.53, "suit_briefcase_man": 0.565, "white_suit_elder": 0.64, "puffer_vest_man": 0.42}
# And these have white of their own below here: a flowered dress, torn jeans, a bottle.
LOW = {"floral_grandma": 0.6, "locs_leather_woman": 0.3, "bald_beard_runner": 0.51}


def gaps(i, top=0.28, low=0.72, white=232, tint=24, by=0.14, most=0.009, least=4):
    """Mask of the paper left inside one figure."""
    a = i[..., 3] > 40
    out = np.zeros(a.shape, bool)
    if a.sum() < 400:
        return out
    ys, xs = np.nonzero(a)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    h = y1 - y0
    c = i[..., :3].astype(int)
    b, g, r = c[..., 0], c[..., 1], c[..., 2]
    mn, mx = c.min(-1), c.max(-1)
    skin = (r > 70) & (r < 215) & (r - b > 34) & (g < r * 0.82) & (g > r * 0.4) & (i[..., 3] > 120)
    paper = (mn > white) & (mx - mn < tint) & (i[..., 3] > 90)
    paper[: y0 + int(top * h)] = False
    lab, n = ndi.label(paper)
    for k, s in enumerate(ndi.find_objects(lab), 1):
        m = lab[s] == k
        area = m.sum()
        t, l = s[0].start, s[1].start
        cy, cx = (t + s[0].stop) / 2, (l + s[1].stop) / 2
        if area < least * (h / 330) ** 2 or area > most * h * h:
            continue
        if not (y0 + top * h < cy < y0 + low * h):
            continue
        if abs(cx - (x0 + x1) / 2) < 0.13 * min(x1 - x0, 0.42 * h):
            continue
        w = max(3, round(h / 90))
        box = tuple(slice(max(0, q.start - w - 1), q.stop + w + 1) for q in s)
        ring = ndi.binary_dilation(lab[box] == k, iterations=w) & (lab[box] != k)
        if (skin[box] & ring).sum() < by * ring.sum():
            continue
        out |= lab == k
    return out


def clear(i, m):
    """The figure without the paper: its soft edge goes too, and the line beside it keeps its colour."""
    if not m.any():
        return i
    c = i[..., :3].astype(np.float32) / 255
    near = ndi.binary_dilation(m, iterations=2)
    white = np.clip((c.min(-1) - 0.35) / 0.5, 0, 1) * (c.max(-1) - c.min(-1) < 0.25)
    keep = np.where(near, 1 - white, 1) * ~m
    o = i.copy()
    o[..., 3] = (i[..., 3] * keep).round().astype(np.uint8)
    edge = near & (o[..., 3] > 0) & (white > 0)
    k = np.maximum(keep, 0.2)[..., None]
    o[..., :3] = np.where(edge[..., None], ((c - (1 - k)) / k).clip(0, 1) * 255, i[..., :3]).round().astype(np.uint8)
    return o


def cells(i):
    if i.shape[1] == CW * 8 and i.shape[0] % CH == 0:
        return [(slice(y, y + CH), slice(x, x + CW)) for y in range(0, i.shape[0], CH) for x in range(0, i.shape[1], CW)]
    return [(slice(None), slice(None))]


if __name__ == "__main__":
    args = sys.argv[1:]
    mark = None
    if args[0] == "--mark":
        mark, args = args[1], args[2:]
    for p in args:
        i = cv2.imread(p, cv2.IMREAD_UNCHANGED)
        if i is None or i.ndim < 3 or i.shape[2] < 4:
            continue
        name = os.path.basename(p).split(".")[0].replace("female-", "").replace("male-", "")
        o, found = i.copy(), 0
        for s in cells(i):
            m = gaps(i[s], SLEEVE.get(name, 0.28), LOW.get(name, 0.72), white=205 if "residents" in p else 232)
            if "residents" in p:  # slivers inside a curled hand, greyed by the shrinking
                m |= gaps(i[s], SLEEVE.get(name, 0.28), LOW.get(name, 0.72), white=158, tint=52, by=0.42, most=0.0016, least=2)
            found += m.any()
            if mark:
                o[s][m] = (0, 0, 255, 255)
            else:
                o[s] = clear(i[s], m)
        if not found:
            continue
        print(p.split("characters/")[-1], found)
        if mark:
            cv2.imwrite(os.path.join(mark, p.split("characters/")[-1].replace("/", "__")), o)
        else:
            q = [cv2.IMWRITE_WEBP_QUALITY, 90] if p.endswith("webp") else []
            cv2.imwrite(p, o, q)
