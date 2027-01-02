"""
Shoppers for the HQ: the people from the food trucks with SackReligious things in their hands,
and four neighbours with a shopping bag over the wrist. Everything they hold is drawn here.

    python scripts/art/shoppers.py        writes public/game-v2/characters/shoppers/
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2] / "public"
LUNCH = ROOT / "game-v2/characters/lunch"
PEDS = ROOT / "game-v2/characters/pedestrians"
OUT = ROOT / "game-v2/characters/shoppers"
K = 6  # drawn this much bigger, then brought down
INK = (18, 16, 18, 255)
GREEN, BLACK, WHITE, RED = (31, 158, 74), (38, 38, 42), (240, 236, 226), (190, 44, 34)

logo = Image.open(ROOT / "game-v2/mat/logo-ink.webp").convert("RGBA")
logo = logo.crop(logo.getchannel("A").getbbox())


def mark(w, colour):
    im = logo.resize((w, round(w * logo.height / logo.width)), Image.LANCZOS)
    flat = Image.new("RGBA", im.size, colour + (255,))
    flat.putalpha(im.getchannel("A"))
    return flat


def shade(c, k):
    return tuple(max(0, min(255, round(v * k))) for v in c) + (255,)


def bag(w):
    """A paper shopping bag, its handles at the top middle. Returns the picture and where the hand goes."""
    w *= K
    h = round(w * 1.16)
    grip = round(w * 0.42)
    im = Image.new("RGBA", (w + 4 * K, h + grip + 4 * K))
    d = ImageDraw.Draw(im)
    x, y = 2 * K, grip + 2 * K
    line = max(2, round(1.5 * K))
    for dx in (0.05, -0.02):
        d.arc((x + w * (0.27 + dx), 2 * K, x + w * (0.7 + dx), 2 * K + grip * 2.1), 180, 360, fill=INK, width=line)
    face = [(x, y), (x + w * 0.8, y), (x + w * 0.8, y + h), (x + w * 0.03, y + h)]
    side = [(x + w * 0.8, y), (x + w, y + h * 0.05), (x + w * 0.97, y + h * 0.96), (x + w * 0.8, y + h)]
    d.polygon(side, fill=shade(GREEN, 0.62))
    d.polygon(face, fill=shade(GREEN, 1))
    d.rectangle((x, y, x + w * 0.8, y + h * 0.07), fill=shade(GREEN, 1.2))
    d.line([(x + w * 0.88, y + h * 0.04), (x + w * 0.88, y + h * 0.9)], fill=shade(GREEN, 0.45), width=K // 2)
    d.line(face + [face[0]], fill=INK, width=line, joint="curve")
    d.line(side + [side[0]], fill=INK, width=line, joint="curve")
    m = mark(round(w * 0.7), (12, 14, 12))
    im.alpha_composite(m, (round(x + w * 0.06), round(y + h * 0.36)))
    return im, (x + w * 0.49, 2 * K + line)


def stack(w, colours):
    """Folded tees, one on another. The hand goes under the middle of it."""
    w *= K
    t = round(w * 0.2)
    im = Image.new("RGBA", (w + 4 * K, t * len(colours) + 6 * K))
    d = ImageDraw.Draw(im)
    line = max(2, round(1.4 * K))
    y = im.height - 2 * K
    for i, c in enumerate(colours):
        off = (i % 2) * K
        box = (2 * K + off, y - t, 2 * K + w - (1 - i % 2) * K, y)
        d.rounded_rectangle(box, t * 0.45, fill=shade(c, 1), outline=INK, width=line)
        d.line([(box[0] + t * 0.5, y - t * 0.42), (box[2] - t * 0.3, y - t * 0.42)], fill=shade(c, 0.6), width=K // 2 + 1)
        y -= t - line // 2
    return im, (im.width / 2, im.height - 2 * K)


def hanger(w, colour, ink):
    """A tee on a hanger. The hand goes on the hook."""
    w *= K
    hook = round(w * 0.2)
    im = Image.new("RGBA", (w + 4 * K, round(w * 1.16) + hook + 4 * K))
    d = ImageDraw.Draw(im)
    line = max(2, round(1.4 * K))
    cx, y = im.width / 2, hook + 2 * K
    d.arc((cx - hook * 0.4, 2 * K, cx + hook * 0.4, 2 * K + hook * 0.8), 150, 400, fill=(150, 154, 160, 255), width=line)
    d.line([(cx, 2 * K + hook * 0.75), (cx, y + 2 * K)], fill=(150, 154, 160, 255), width=line)
    p = lambda a, b: (cx + a * w, y + b * w)
    tee = [p(-0.14, 0), p(-0.3, 0.05), p(-0.5, 0.33), p(-0.35, 0.44), p(-0.28, 0.34), p(-0.3, 1.1), p(0.3, 1.1), p(0.28, 0.34), p(0.35, 0.44), p(0.5, 0.33), p(0.3, 0.05), p(0.14, 0)]
    d.polygon(tee, fill=shade(colour, 1))
    d.polygon([p(0.14, 1.1), p(0.2, 0.35), p(0.28, 0.34), p(0.3, 1.1)], fill=shade(colour, 0.78))
    d.chord((*p(-0.14, -0.1), *p(0.14, 0.1)), 0, 180, fill=shade(colour, 0.55), outline=INK, width=line // 2)
    d.line(tee + [tee[0]], fill=INK, width=line, joint="curve")
    m = mark(round(w * 0.46), ink)
    im.alpha_composite(m, (round(cx - m.width / 2), round(y + w * 0.36)))
    return im, (cx, 2 * K + hook * 0.3)


def put(person, thing, at, behind=False):
    im, (hx, hy) = thing
    small = im.resize((max(1, im.width // K), max(1, im.height // K)), Image.LANCZOS)
    layer = Image.new("RGBA", person.size)
    layer.alpha_composite(small, (max(0, round(at[0] - hx / K)), max(0, round(at[1] - hy / K))))
    return Image.alpha_composite(layer, person) if behind else Image.alpha_composite(person, layer)


# Where the hands are in each drawing, in pixels of a 240 x 312 cell.
HANDS = {
    "reese": dict(front=(165, 200), back=(182, 122), walk=(162, 180), walk2=(163, 179), hold=(119, 157), takeout=(182, 137), takeout2=(182, 136), reach=(192, 131)),
    "jada": dict(front=(165, 201), back=(167, 201), walk=(163, 190), walk2=(160, 190), hold=(119, 164), takeout=(177, 147), takeout2=(175, 145), reach=(192, 135)),
    "duke": dict(front=(180, 204), back=(178, 168), walk=(205, 195), walk2=(174, 193), hold=(123, 163), takeout=(181, 139), takeout2=(181, 139), reach=(200, 123)),
    "kim": dict(front=(159, 191), back=(168, 191), walk=(189, 177), walk2=(203, 180), hold=(119, 160), takeout=(174, 142), takeout2=(174, 142), reach=(194, 122)),
}
PILE = {"reese": [WHITE, GREEN, BLACK], "jada": [BLACK, RED, WHITE], "duke": [GREEN, WHITE, GREEN], "kim": [RED, BLACK, GREEN]}
TEE = {"reese": (GREEN, (245, 240, 225)), "jada": (BLACK, (232, 184, 74)), "duke": (WHITE, (20, 20, 22)), "kim": (GREEN, (245, 240, 225))}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for who, at in HANDS.items():
        cell = lambda n: Image.open(LUNCH / f"{who}-{n}.webp").convert("RGBA")
        save = lambda n, im: im.save(OUT / f"{who}-{n}.webp", quality=92, method=6)
        # The lettering always reads left to right, so the other side is the person mirrored, never the bag.
        turned = lambda n: (cell(n).transpose(Image.FLIP_LEFT_RIGHT), (239 - at[n][0], at[n][1]))
        for n in ("front", "walk", "walk2"):
            save(f"bag-{n}", put(cell(n), bag(46), at[n]))
        for n in ("back", "walk", "walk2"):
            im, hand = turned(n)
            save(f"bag-{n}" + ("" if n == "back" else "-l"), put(im, bag(46), hand))
        for n in ("hold", "takeout", "takeout2"):
            save(f"stack-{n}", put(cell(n), stack(62 if n == "hold" else 56, PILE[who]), at[n]))
        save("tee", put(cell("reach"), hanger(66, *TEE[who]), at["reach"]))
        im, hand = turned("reach")
        save("tee-l", put(im, hanger(66, *TEE[who]), hand))
    # The neighbours keep their hands in their pockets: the bag hangs off the wrist.
    for who in ("male-02", "female-02", "male-10", "female-12"):
        for n in ("", "-walk", "-walk-b", "-back", "-walk-back", "-walk-back-b"):
            src = next(p for p in (PEDS / f"{who}{n}.webp", PEDS / f"{who}{n}.png") if p.exists())
            im = Image.open(src).convert("RGBA")
            scale = 420 / im.height
            im = im.resize((round(im.width * scale), 420), Image.LANCZOS)
            a = np.asarray(im)[:, :, 3] > 128
            row = round(420 * 0.5)
            xs = np.where(a[row - 6 : row + 6].any(0))[0]
            right = "back" not in n
            hand = (xs.max() - 9 if right else xs.min() + 9, row)
            pad = 60
            wide = Image.new("RGBA", (im.width + pad * 2, 420))
            wide.paste(im, (pad, 0))
            put(wide, bag(74), (hand[0] + pad, hand[1])).save(OUT / f"{who}{n}.webp", quality=90, method=6)


if __name__ == "__main__":
    main()
