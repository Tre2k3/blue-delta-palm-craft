"""
On a bike: Benji in every fit, and the eight street people who have a seated drawing. Eight frames
to a turn of the pedals. Every frame has the middle of the crank on the centre line, CRANK px up.
"""
from walk import *

M = 1.68 / H  # metres to a pixel at working size
CRANK = 45  # px from the bottom of the canvas to the middle of the crank
R = 0.105 / M  # pedal circle
CW, CH = 420, H + PAD_Y + 6
RH = CH + 24  # room under the pedals for a tipped toe


def P(s):
    return [tuple(map(float, q.split(","))) for q in s.split()]


# From the seated side drawings, all facing left. cut: above this line stays; leg: the near leg;
# pins: hip, knee, ankle, toe; mpp: metres to a pixel of the drawing; lean: degrees over the bars.
SEATED = {
    "benji": dict(cut="0,360 88,360 178,364 190,376 240,389 262,414 300,438 372,440", over="0,601 372,601",
        leg="290,438 262,455 200,447 186,442 182,470 184,512 174,516 180,562 140,585 60,601 40,590 40,565 80,540 100,515 108,500 104,470 118,440 120,400 132,384 165,377 195,382 240,395 262,420",
        pins="262,425 150,400 142,508 60,560", foot=(34, 52), height=1.31, seat=(0.23, 0.39), lean=9, lap=78),
    "male-01": dict(cut="0,320 108,330 110,368 122,366 130,352 150,348 180,350 225,348 262,350 272,352 300,370 345,402 360,402 398,395",
        leg="108,372 106,400 115,430 118,500 115,510 122,525 118,535 90,560 48,590 46,612 80,622 207,614 210,590 203,535 205,500 201,450 200,424 230,424 300,424 345,420 358,406 300,372 262,352 180,352 130,354 122,368",
        pins="318,388 148,385 165,540 80,595"),
    "male-02": dict(cut="0,330 88,330 90,362 105,360 112,357 145,355 180,358 230,352 262,352 270,358 315,396 328,396 359,385",
        leg="100,362 95,400 97,470 95,500 100,518 112,515 90,545 50,565 10,592 12,608 50,615 174,604 173,585 165,535 172,520 175,490 172,440 178,424 250,424 290,418 315,400 270,360 180,360 112,359",
        pins="275,388 130,385 140,535 50,590"),
    "male-03": dict(cut="0,300 108,300 112,330 125,328 140,323 200,325 245,325 270,340 300,362 325,370 355,368 383,360",
        leg="112,332 97,360 95,400 88,440 83,465 95,482 100,500 98,505 60,530 25,560 20,585 60,594 174,587 174,560 168,510 172,490 180,470 175,430 182,402 230,404 310,402 335,395 345,372 300,364 245,328 140,326",
        pins="300,375 135,365 140,510 50,570"),
    "male-04": dict(cut="0,370 85,370 100,364 125,362 180,364 225,360 240,365 280,400 318,420 330,420 358,410",
        leg="118,378 97,395 95,415 103,460 108,500 112,520 90,545 60,560 18,580 18,606 60,616 167,600 170,580 155,530 155,490 158,457 165,457 205,440 260,437 318,428 280,402 240,367 170,362 125,364",
        pins="285,405 130,400 130,535 55,590"),
    "female-01": dict(cut="0,330 82,332 90,345 100,342 140,335 200,333 215,340 235,375 262,402 290,404 310,395 339,385",
        leg="85,345 80,345 72,370 70,420 68,505 75,512 75,530 60,560 16,578 14,594 60,603 147,592 148,570 138,530 138,500 140,440 140,400 200,404 262,404 235,377 215,342 140,337",
        pins="230,385 105,370 115,530 45,580"),
    "female-02": dict(cut="0,350 80,352 82,365 92,360 100,342 150,340 185,342 225,342 235,350 250,395 290,385 335,374 360,368",
        leg="95,345 75,370 68,395 80,430 80,490 78,500 90,530 75,550 35,575 28,594 80,600 159,592 158,565 157,530 158,500 155,440 160,404 240,409 310,402 335,376 250,396 233,350 150,342",
        pins="270,380 115,375 120,535 55,580"),
    "female-03": dict(cut="0,350 100,352 102,372 115,368 140,370 180,376 230,378 245,380 262,402 310,392 350,380",
        leg="100,372 80,385 80,410 92,480 97,520 95,525 80,550 33,575 30,594 70,605 150,592 147,560 133,530 133,515 143,460 145,420 190,432 270,434 300,425 310,398 262,403 243,382 140,372",
        pins="270,402 110,395 118,525 55,580"),
    "female-04": dict(cut="0,360 75,365 78,395 90,398 98,382 150,380 210,380 240,364 312,378 333,378",
        leg="90,396 78,420 85,470 72,500 80,515 90,520 90,535 60,560 16,585 16,607 60,614 162,607 158,570 152,540 165,515 165,470 160,437 220,437 290,435 310,415 312,380 240,366 150,382 98,384",
        pins="270,405 115,405 120,535 50,585"),
}
TALL = {"male-01": 1.78, "female-01": 1.72, "male-02": 1.7, "female-02": 1.68, "male-03": 1.8, "female-03": 1.66, "male-04": 1.76, "female-04": 1.64}
SIDE = {"male-01": 0.995, "female-01": 0.97, "male-02": 0.989, "female-02": 0.965, "male-03": 0.952, "female-03": 0.971, "male-04": 0.99, "female-04": 0.989}


def seated(name, path):
    """The seated drawing in pieces, at working size, moved so the crank is where it belongs."""
    d = SEATED[name]
    i = load(path)
    h, w = i.shape[:2]
    height = d.get("height") or TALL[name] * 0.7 * SIDE[name]
    k = height / h / M
    fore, up = d.get("seat", (0.27, 0.47))
    pins = [np.array(p) * k for p in P(d["pins"])]
    off = np.array([CW / 2 + fore / M, CH - CRANK - up / M]) - pins[0]
    mv = lambda s: [(x * k + off[0], y * k + off[1]) for x, y in s]
    big = cv2.warpAffine(resize(i, k), np.float32([[1, 0, off[0]], [0, 1, off[1]]]), (CW, RH), flags=cv2.INTER_LINEAR)
    keep = poly(big.shape, mv([(-40, -40), (w + 40, -40), (w + 40, P(d["cut"])[-1][1]), *P(d["cut"])[::-1], (-40, P(d["cut"])[0][1])]), 0.6)
    leg = big * poly(big.shape, mv(P(d["leg"])), 0.6)[..., None]
    pins = [p + off for p in pins]
    # What he sits on stays on the saddle whatever the leg does.
    x, y = np.arange(CW)[None], np.arange(RH)[:, None]
    ramp = ((x > pins[0][0] - 18 * k) | ((x > pins[0][0] - d.get("lap", 60) * k) & (y < pins[0][1] + 6 * k))).astype(np.float32)[..., None]
    return dict(up=big * keep[..., None], leg=leg, seat=leg * ramp, pins=pins, k=k, foot=[v * k for v in d.get("foot", (40, 58))], lean=d.get("lean", 5))


def pedal(rig, legs_only=False, cloth=None, apart=False):
    out = []
    H0, K0, A0, T0 = rig["pins"]
    l1, l2 = math.dist(H0, K0), math.dist(K0, A0)
    fx, fy = rig["foot"]
    leg, seat = rig["leg"], rig["seat"]
    if cloth:
        leg, seat = cloth(leg), cloth(seat)
    a = math.radians(-rig["lean"])
    c, s = math.cos(a), math.sin(a)
    body = splat((CW, RH), rig["up"], lambda x, y: (H0[0] + c * (x - H0[0]) - s * (y - H0[1]), H0[1] + s * (x - H0[0]) + c * (y - H0[1])))
    for f in range(FRAMES):
        def turn(q):
            px, py = CW / 2 - R * math.sin(q), CH - CRANK - R * math.cos(q)
            kn, an = ik(H0, (px + fx, py - fy), l1, l2, -1)
            tip = 0.2 * math.sin(q + 0.6)
            v = T0 - A0
            C, S = math.cos(tip), math.sin(tip)
            return [H0, kn, an, (an[0] + C * v[0] - S * v[1], an[1] + S * v[0] + C * v[1])]

        q = f / FRAMES * 2 * math.pi
        soft = (1, 24 * rig["k"], 13 * rig["k"])
        can = shade(limb((CW, RH), leg, rig["pins"], turn(q + math.pi), soft), 0.72)
        near = limb((CW, RH), leg, rig["pins"], turn(q), soft)
        if apart:
            out.append((can, near))
            continue
        can = over(over(can, seat), near)
        out.append((can, body))
    return out if legs_only else [over(a, b) for a, b in out]


def saddle(rest, legs, cut, front, arms=True):
    """From behind or in front, on the bike: one foot up, one down, both hands out to the bars."""
    body = reach(rest, legs, cut, front) if arms is True else arms if arms is not False else rest
    cx = CW / 2
    out = []
    for f in range(FRAMES):
        can = np.zeros((CH, CW, 4), np.float32)
        for n in (0, 1):
            q = (f / FRAMES + n * 0.5) * 2 * math.pi
            drop = -CRANK + 12 - R * 0.8 * math.cos(q)
            piece = tread(legs[n], cut, drop, 0.96, 1)
            ys, xs = np.nonzero(piece[..., 3] > 0.3)
            inn = (cx - xs.mean()) * 0.3
            piece = splat((CW, CH), piece, lambda x, y: (x + inn * step(cut, cut + 60, y), y))
            can = over(can, piece)
        out.append(np.concatenate([over(can, body), np.zeros((RH - CH, CW, 4), np.float32)]))
    return out


def sideways(fit_path, flip, rider, cloth=None, sleeved=False):
    """A fit with no seated drawing of its own: its standing side view from the belt up, on Benji's pedalling legs."""
    rest, legs, cut = take_apart(stand(fit_path, flip))
    l, r = hips(legs, cut)
    body = swing(rest, 1, 1, (l - 4, r + 4), 26) if sleeved else reach(rest, legs, cut, True)
    # Round the seat of the jeans off where they meet the saddle.
    y, x = np.mgrid[0 : body.shape[0], 0 : body.shape[1]]
    rad = (r - l) / 2
    d = np.hypot(x - (l + r) / 2, (y - (cut - rad * 0.75)) * 1.15)
    low = y > cut - rad * 0.75
    body[low & (d > rad)] = 0
    line = low & (d <= rad) & (d > rad - 5)
    body[line] = (0.04, 0.04, 0.04, 1)
    hip = rider["pins"][0]
    dx, dy = hip[0] - (l + r) / 2 + 4, max(hip[1] - cut + 14, 8 - PAD_Y)
    body = cv2.warpAffine(body, np.float32([[1, 0, dx], [0, 1, dy]]), (CW, RH), flags=cv2.INTER_LINEAR)
    rig = dict(rider, up=body, lean=6, seat=rider["seat"] * 0)
    out = []
    a = math.radians(-6)
    c, s = math.cos(a), math.sin(a)
    lean = splat((CW, RH), body, lambda x, y: (hip[0] + c * (x - hip[0]) - s * (y - hip[1]), hip[1] + s * (x - hip[0]) + c * (y - hip[1])))
    for far, near in pedal(rig, True, cloth, apart=True):
        out.append(over(over(far, lean), near))
    return out
