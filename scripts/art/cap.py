"""
The small word under the name on the cap. Two fits were drawn with "Nothing" there; it says
"Klothing". The word comes off the Nightmare tee's cap, the same cap drawn from the same sides.
Run once on the standing drawings, then build.py for the fits it touched.
"""
import sys

from tee import *


def green(i):
    b, g, r, a = [i[..., n] for n in range(4)]
    return np.clip((g - np.maximum(r, b)) / 0.22, 0, 1) * (a > 0.9)


# Where the small word sits, in a box 620 by 372 drawn round all the lettering.
WORD = {
    "front": "214,206 320,204 428,222 428,325 214,300",
    "left": "160,205 300,203 372,238 372,336 160,295",
    "right": "262,188 345,185 480,180 480,276 262,276",
}


def word(i, view):
    m = green(i)
    m[int(len(i) * 0.15) :] = 0
    lab, n = ndi.label(m > 0.25)
    y, x = ndi.find_objects(lab)[int(np.argmax(ndi.sum_labels(m > 0.25, lab, np.arange(1, n + 1))))]
    box = (x.start, x.stop, y.start, y.stop)
    sx, sy = (x.stop - x.start) / 620, (y.stop - y.start) / 372
    return box, poly(i.shape, [(x.start + u * sx, y.start + v * sy) for u, v in P(WORD[view])], 0) > 0.5


def reword(path, donor, view):
    i, d = load(path), load(donor)
    (x0, x1, y0, y1), old = word(i, view)
    (a0, a1, b0, b1), new = word(d, view)
    def blank(p):
        """The cap with no word on it, from the white round the letters."""
        cap = ((p[..., :3].min(-1) > 0.5) & ~ndi.binary_dilation(green(p) > 0.05, iterations=2) & (p[..., 3] > 0.9)).astype(np.float32)
        near = ndi.gaussian_filter(cap, 4) + 1e-6
        return np.dstack([ndi.gaussian_filter(p[..., c] * cap, 4) / near for c in range(3)])

    # How much each point of the donor's word darkens its cap, put on this cap.
    ink = np.where(new[..., None], d[..., :3] / np.maximum(blank(d), 0.05), 1).clip(0, 1)
    sx, sy = (x1 - x0) / (a1 - a0), (y1 - y0) / (b1 - b0)
    move = np.float32([[sx, 0, x0 - a0 * sx], [0, sy, y0 - b0 * sy]])
    ink = cv2.warpAffine(ink.astype(np.float32), move, (i.shape[1], i.shape[0]), flags=cv2.INTER_CUBIC, borderValue=(1, 1, 1)).clip(0, 1)
    out = i.copy()
    out[..., :3] = np.where(old[..., None], blank(i) * ink, i[..., :3])
    return out


if __name__ == "__main__":
    for f in ("claw", "doll"):
        for v in ("front", "left", "right"):
            save(f"{sys.argv[1] if len(sys.argv) > 1 else FITS}/{f}/{v}.webp", reword(f"{FITS}/{f}/{v}.webp", f"{FITS}/nightmare/{v}.webp", v), 95)
