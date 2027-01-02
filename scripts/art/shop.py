"""
Shop pictures: each piece cropped square, centred, out of the full-size store art. A piece with no
true picture gets a plain "photo coming soon" tile, never somebody else's picture.

    python scripts/art/shop.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ART = next((ROOT / "assets/sackreligious_game_asset_pack").glob("07*"))
OUT = ROOT / "public/game/products"
SIZE = 720


def save(im, name):
    im.convert("RGB").save(OUT / f"{name}.webp", quality=90)


def crop(src, x0, y0, x1, y1, w=SIZE, h=SIZE):
    m = Image.open(ART / src).convert("RGB").crop((x0, y0, x1, y1))
    m = m.resize((w, h), Image.LANCZOS)
    return m.filter(ImageFilter.UnsharpMask(1.6, 70, 2))


def tour(color):
    """The shirt on its own. The sheet's next shirt cuts into the right sleeve, so that comes from the left one."""
    im = np.asarray(Image.open(ROOT / f"public/game/apparel/tour-{color}-front.webp").convert("RGB")).copy()
    h, w, _ = im.shape
    im[int(h * 0.945):] = 0
    if color != "red":
        # The middle of the shirt, halfway along its hem.
        mid = w * (0.502 if color == "black" else 0.488)
        for x in range(int(w * 0.86), w):
            m = round(2 * mid - x)
            im[: int(h * 0.55), x] = im[: int(h * 0.55), m] if m >= 0 else 0
            im[int(h * 0.55):, x] = 0
    bg = np.zeros((SIZE, SIZE, 3), "uint8")
    k = SIZE / max(h, w)
    shirt = Image.fromarray(im).resize((round(w * k), round(h * k)), Image.LANCZOS)
    bg = Image.fromarray(bg)
    bg.paste(shirt, ((SIZE - shirt.width) // 2, SIZE - shirt.height + 14))
    if color == "black":
        bg = bg.point(lambda v: min(255, round(255 * (v / 255) ** 0.8)))
    save(bg, f"sr-tour-{color}")


def tile():
    y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE - 0.5
    g = np.clip(1 - np.hypot(x, y) * 1.3, 0, 1)[..., None]
    return Image.fromarray((np.array([20, 23, 26]) + g * np.array([52, 58, 62])).astype("uint8"))


def soon(name):
    im = tile()
    bag = Image.open(ART / "logo-wall.png").convert("L").crop(BAG)
    bag = bag.resize((round(bag.width * 400 / bag.height), 400), Image.LANCZOS)
    ink = np.clip((150 - np.asarray(bag).astype(int)) * 2, 0, 255) * 0.75
    # The shop's dark ceiling runs along the top of the picture.
    ink[:12] = 0
    ink[:60, :70] = 0
    ink[ink < 70] = 0
    ink = Image.fromarray(ink.astype("uint8"))
    im.paste((244, 215, 122), ((SIZE - bag.width) // 2, 100), ink)
    f = ImageFont.truetype("DejaVuSans-Bold.ttf", 40)
    ImageDraw.Draw(im).text((SIZE / 2, 590), "PHOTO COMING SOON", font=f, fill=(244, 215, 122), anchor="mm")
    save(im, name)


BAG = (1240, 0, 2000, 1143)

save(crop("shopping-bags.jpg", 843, 322, 1213, 692), "sr-starter-tee")
save(crop("shopping-bags.jpg", 903, 322, 1143, 562), "sr-moneybag-chain")
save(crop("store-welcome.jpg", 606, 160, 876, 430), "sr-white-snapback")
save(crop("featured-products.png", 1430, 462, 1692, 724), "sr-moneybag-hoodie")
save(crop("featured-products.png", 1512, 478, 1942, 908), "sr-green-sweats")
jersey = Image.new("RGB", (SIZE, SIZE))
jersey.paste(crop("k-blanco-jerseys.png", 1992, 310, 2292, 910, SIZE // 2, SIZE), (0, 0))
jersey.paste(crop("k-blanco-jerseys.png", 1992, 910, 2292, 1510, SIZE // 2, SIZE), (SIZE // 2, 0))
save(jersey, "sr-fresh-jersey")
for c in ("black", "white", "red"):
    tour(c)
for n in ("sr-black-gold-tee", "sr-midnight-hoodie", "sr-gold-drop", "sr-night-run"):
    soon(n)
