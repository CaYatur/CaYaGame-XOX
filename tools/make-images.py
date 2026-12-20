"""XOX görselleri: simge (512), kapak (1200x630), varsayılan profil resmi (256) ve başarım simgeleri (128).
Çalıştırma: python tools/make-images.py   (Pillow gerekir). Yazı tipi kullanmaz; her şey şekillerle çizilir."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'game', 'assets')
SS = 3  # süper örnekleme

BG, BG2 = (10, 13, 20), (17, 24, 39)
CARD, CELL, LINE = (17, 24, 39), (20, 28, 43), (51, 64, 90)
RED, ORANGE, BLUE, INDIGO, GOLD = (239, 68, 68), (249, 115, 22), (96, 165, 250), (129, 140, 248), (251, 191, 36)


def canvas(w, h, color=(0, 0, 0, 0)):
    return Image.new('RGBA', (w * SS, h * SS), color)


def finish(img, w, h):
    return img.resize((w, h), Image.LANCZOS)


def radial(img, cx, cy, r, color, alpha):
    """Yumuşak ışıma: bulanık bir daire."""
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (alpha,))
    layer = layer.filter(ImageFilter.GaussianBlur(r * 0.55))
    img.alpha_composite(layer)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def grad_line(d, p1, p2, c1, c2, width, steps=24):
    """İki renk arasında geçişli, yuvarlak uçlu çizgi."""
    for i in range(steps):
        t0, t1 = i / steps, (i + 1) / steps
        a = (p1[0] + (p2[0] - p1[0]) * t0, p1[1] + (p2[1] - p1[1]) * t0)
        b = (p1[0] + (p2[0] - p1[0]) * t1, p1[1] + (p2[1] - p1[1]) * t1)
        c = lerp(c1, c2, (t0 + t1) / 2)
        d.line([a, b], fill=c + (255,), width=int(width))
        r = width / 2
        d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], fill=c + (255,))
    r = width / 2
    d.ellipse([p2[0] - r, p2[1] - r, p2[0] + r, p2[1] + r], fill=c2 + (255,))


def mark_layer(size, kind, cx, cy, s, width, glow=True):
    """X ya da O, ışımalı. s = yarı boy."""
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    if kind == 'X':
        grad_line(d, (cx - s, cy - s), (cx + s, cy + s), RED, ORANGE, width)
        grad_line(d, (cx + s, cy - s), (cx - s, cy + s), RED, ORANGE, width)
        col = RED
    else:
        steps = 90
        for i in range(steps):
            a0 = i / steps * 2 * math.pi
            a1 = (i + 1.2) / steps * 2 * math.pi
            c = lerp(BLUE, INDIGO, (math.sin(a0) + 1) / 2)
            d.arc([cx - s, cy - s, cx + s, cy + s], math.degrees(a0), math.degrees(a1), fill=c + (255,), width=int(width))
        col = BLUE
    if not glow:
        return layer
    g = Image.new('RGBA', size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(g)
    if kind == 'X':
        gd.line([(cx - s, cy - s), (cx + s, cy + s)], fill=col + (150,), width=int(width * 1.8))
        gd.line([(cx + s, cy - s), (cx - s, cy + s)], fill=col + (150,), width=int(width * 1.8))
    else:
        gd.ellipse([cx - s, cy - s, cx + s, cy + s], outline=col + (150,), width=int(width * 1.8))
    g = g.filter(ImageFilter.GaussianBlur(width * 1.1))
    g.alpha_composite(layer)
    return g


def rounded(d, box, r, fill=None, outline=None, width=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=width)


def background(w, h):
    img = Image.new('RGBA', (w * SS, h * SS), BG + (255,))
    d = ImageDraw.Draw(img)
    for y in range(0, h * SS, SS):
        d.line([(0, y), (w * SS, y)], fill=lerp(BG2, BG, y / (h * SS)) + (255,), width=SS)
    return img


def board(img, x, y, size, marks, line=None, n=3, gap_ratio=0.06, rad_ratio=0.16):
    """Tahta: marks = {indis: 'X'|'O'}, line = (indis1, indis2) kazanma çizgisi."""
    d = ImageDraw.Draw(img)
    gap = size * gap_ratio / (n / 3)
    cell = (size - gap * (n + 1)) / n
    rounded(d, [x, y, x + size, y + size], int(size * 0.07), fill=(14, 20, 32, 255))
    rounded(d, [x, y, x + size, y + size], int(size * 0.07), outline=(255, 255, 255, 22), width=max(1, SS * 2))
    centers = {}
    for i in range(n * n):
        r, c = divmod(i, n)
        cx0 = x + gap + c * (cell + gap)
        cy0 = y + gap + r * (cell + gap)
        rounded(d, [cx0, cy0, cx0 + cell, cy0 + cell], int(cell * rad_ratio), fill=CELL + (255,), outline=(255, 255, 255, 14), width=SS)
        centers[i] = (cx0 + cell / 2, cy0 + cell / 2)
    for i, k in marks.items():
        cx, cy = centers[i]
        img.alpha_composite(mark_layer(img.size, k, cx, cy, cell * 0.27, cell * 0.11))
    if line:
        (ax, ay), (bx, by) = centers[line[0]], centers[line[1]]
        dx, dy = bx - ax, by - ay
        ln = math.hypot(dx, dy)
        ext = cell * 0.42
        p1 = (ax - dx / ln * ext, ay - dy / ln * ext)
        p2 = (bx + dx / ln * ext, by + dy / ln * ext)
        glow = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(glow).line([p1, p2], fill=(255, 255, 255, 120), width=int(cell * 0.2))
        img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(cell * 0.1)))
        ld = ImageDraw.Draw(img)
        grad_line(ld, p1, p2, (255, 255, 255), (255, 230, 230), cell * 0.07)
    return centers


def icon(path, size=512):
    S = size * SS
    img = canvas(size, size)
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    bg = background(size, size)
    radial(bg, S * 0.15, S * 0.1, S * 0.5, RED, 70)
    radial(bg, S * 0.95, S * 0.95, S * 0.55, (37, 99, 235), 80)
    d = ImageDraw.Draw(bg)
    # ızgara
    for k in (1, 2):
        p = S * (0.14 + 0.72 * k / 3)
        d.line([(p, S * 0.16), (p, S * 0.84)], fill=LINE + (255,), width=int(S * 0.022))
        d.line([(S * 0.16, p), (S * 0.84, p)], fill=LINE + (255,), width=int(S * 0.022))
    for k in (1, 2):
        p = S * (0.14 + 0.72 * k / 3)
        for e in (0.16, 0.84):
            r = S * 0.011
            d.ellipse([p - r, S * e - r, p + r, S * e + r], fill=LINE + (255,))
            d.ellipse([S * e - r, p - r, S * e + r, p + r], fill=LINE + (255,))
    c = lambda i: (S * (0.14 + 0.72 * (i + 0.5) / 3) + S * 0.0, S * (0.14 + 0.72 * (i + 0.5) / 3))
    bg.alpha_composite(mark_layer(bg.size, 'X', c(0)[0], c(0)[0], S * 0.075, S * 0.05))
    bg.alpha_composite(mark_layer(bg.size, 'O', c(2)[0], c(0)[0], S * 0.08, S * 0.045))
    bg.alpha_composite(mark_layer(bg.size, 'X', c(1)[0], c(1)[0], S * 0.075, S * 0.05))
    bg.alpha_composite(mark_layer(bg.size, 'O', c(0)[0], c(2)[0], S * 0.08, S * 0.045))
    bg.alpha_composite(mark_layer(bg.size, 'X', c(2)[0], c(2)[0], S * 0.075, S * 0.05))
    # kazanma çizgisi
    glow = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).line([(S * 0.17, S * 0.17), (S * 0.83, S * 0.83)], fill=(255, 255, 255, 140), width=int(S * 0.05))
    bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(S * 0.02)))
    grad_line(ImageDraw.Draw(bg), (S * 0.17, S * 0.17), (S * 0.83, S * 0.83), (255, 255, 255), (255, 228, 228), S * 0.022)
    img.paste(bg, (0, 0), mask)
    ImageDraw.Draw(img).rounded_rectangle([SS, SS, S - SS, S - SS], radius=int(S * 0.22), outline=(255, 255, 255, 30), width=SS * 2)
    finish(img, size, size).save(path)


def cover(path, w=1200, h=630):
    img = background(w, h)
    W, H = w * SS, h * SS
    radial(img, W * 0.12, H * 0.05, W * 0.32, RED, 75)
    radial(img, W * 0.9, H * 0.95, W * 0.38, (37, 99, 235), 85)
    radial(img, W * 0.5952, H * 0.3, W * 0.2, (124, 58, 237), 35)
    d = ImageDraw.Draw(img)
    # ince nokta deseni
    step = 34 * SS
    for yy in range(0, H, step):
        for xx in range(0, W, step):
            d.ellipse([xx - SS, yy - SS, xx + SS, yy + SS], fill=(255, 255, 255, 10))
    # sol: büyük "XOX" kelime işareti (şekillerle)
    cy = H * 0.42
    s = H * 0.13
    img.alpha_composite(mark_layer(img.size, 'X', W * 0.1, cy, s, s * 0.42))
    img.alpha_composite(mark_layer(img.size, 'O', W * 0.1 + s * 2.55, cy, s * 1.02, s * 0.38))
    img.alpha_composite(mark_layer(img.size, 'X', W * 0.1 + s * 5.1, cy, s, s * 0.42))
    # alt: beş kip simgesi (küçük kartlar)
    y0 = H * 0.68
    cw = H * 0.155
    for i, kind in enumerate(['classic', 'fading', 'big', 'five', 'ultimate']):
        x0 = W * 0.06 + i * (cw + H * 0.03)
        rounded(d, [x0, y0, x0 + cw, y0 + cw], int(cw * 0.2), fill=(17, 24, 39, 235), outline=LINE + (255,), width=SS * 2)
        mini_picto(img, kind, x0 + cw * 0.14, y0 + cw * 0.14, cw * 0.72)
    # sağ: eğik tahta (klasik) ve Süper XOX tahtası
    bw = H * 0.74
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    board(layer, W * 0.595, H * 0.11, bw, {0: 'X', 1: 'O', 4: 'X', 5: 'O', 8: 'X', 6: 'O'}, line=(0, 8))
    shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([W * 0.595 + 20 * SS, H * 0.11 + 30 * SS, W * 0.595 + bw + 20 * SS, H * 0.11 + bw + 30 * SS], radius=int(bw * 0.07), fill=(0, 0, 0, 150))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(30 * SS)))
    img.alpha_composite(layer.rotate(-6, resample=Image.BICUBIC, center=(W * 0.595 + bw / 2, H * 0.11 + bw / 2)))
    finish(img.convert('RGB'), w, h).save(path, optimize=True)


def mini_picto(img, kind, x, y, s):
    d = ImageDraw.Draw(img)
    if kind in ('classic', 'fading'):
        for k in (1, 2):
            p = k / 3
            d.line([(x + s * p, y + s * 0.05), (x + s * p, y + s * 0.95)], fill=LINE + (255,), width=int(s * 0.035))
            d.line([(x + s * 0.05, y + s * p), (x + s * 0.95, y + s * p)], fill=LINE + (255,), width=int(s * 0.035))
        c = lambda i: (x + s * (i + 0.5) / 3, y + s * (i + 0.5) / 3)
        if kind == 'classic':
            pts = [('X', 0, 0), ('O', 1, 1), ('X', 2, 2), ('O', 2, 0)]
        else:
            pts = [('X', 0, 0), ('X', 1, 1), ('X', 2, 0), ('O', 0, 2), ('O', 2, 2)]
        for k, cc, rr in pts:
            lay = mark_layer(img.size, k, c(cc)[0], c(rr)[1], s * 0.1, s * 0.055, glow=False)
            if kind == 'fading' and cc == 0 and rr == 0:
                lay.putalpha(lay.getchannel('A').point(lambda a: a * 0.35))
            img.alpha_composite(lay)
    elif kind in ('big', 'five'):
        n = 7 if kind == 'big' else 11
        line = {(1, 1), (2, 2), (3, 3), (4, 4)} if kind == 'big' else {(2, 5), (3, 5), (4, 5), (5, 5), (6, 5)}
        opp = {(2, 4), (4, 2), (1, 3), (3, 4)} if kind == 'big' else {(4, 4), (5, 6), (3, 6), (6, 4), (7, 7)}
        st = s / n
        for r in range(n):
            for c in range(n):
                cx, cy = x + st * (c + 0.5), y + st * (r + 0.5)
                if (c, r) in line:
                    rr = st * 0.36; d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=RED + (255,))
                elif (c, r) in opp:
                    rr = st * 0.36; d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=BLUE + (255,))
                else:
                    rr = st * 0.14; d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=LINE + (255,))
    else:
        st = s / 3
        for b in range(9):
            bx, by = x + (b % 3) * st + st * 0.06, y + (b // 3) * st + st * 0.06
            fill = (40, 60, 100, 255) if b == 4 else (31, 42, 64, 255)
            rounded(d, [bx, by, bx + st * 0.88, by + st * 0.88], int(st * 0.2), fill=fill, outline=(BLUE + (255,)) if b == 4 else None, width=SS * 2)
        img.alpha_composite(mark_layer(img.size, 'X', x + st * 0.5, y + st * 0.5, st * 0.24, st * 0.1, glow=False))
        img.alpha_composite(mark_layer(img.size, 'O', x + st * 2.5, y + st * 0.5, st * 0.26, st * 0.09, glow=False))
        img.alpha_composite(mark_layer(img.size, 'X', x + st * 1.5, y + st * 2.5, st * 0.24, st * 0.1, glow=False))


def avatar(path, size=256):
    S = size * SS
    img = canvas(size, size)
    bg = background(size, size)
    radial(bg, S * 0.3, S * 0.2, S * 0.5, RED, 60)
    radial(bg, S * 0.8, S * 0.9, S * 0.5, (37, 99, 235), 70)
    # baş ve omuz (genel kişi simgesi), içinde küçük X ve O
    d = ImageDraw.Draw(bg)
    d.ellipse([S * 0.33, S * 0.2, S * 0.67, S * 0.54], fill=(31, 42, 64, 255), outline=LINE + (255,), width=SS * 3)
    d.pieslice([S * 0.16, S * 0.58, S * 0.84, S * 1.26], 180, 360, fill=(31, 42, 64, 255), outline=LINE + (255,), width=SS * 3)
    bg.alpha_composite(mark_layer(bg.size, 'X', S * 0.43, S * 0.37, S * 0.045, S * 0.025, glow=False))
    bg.alpha_composite(mark_layer(bg.size, 'O', S * 0.57, S * 0.37, S * 0.045, S * 0.022, glow=False))
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, S - 1, S - 1], fill=255)
    img.paste(bg, (0, 0), mask)
    finish(img, size, size).save(path)


ACH = {
    'first-win': ('X', None, RED), 'online-win': ('globe', None, BLUE), 'ten-wins': ('num', 10, GOLD),
    'fifty-wins': ('num', 50, GOLD), 'ultimate-win': ('ult', None, INDIGO), 'fading-win': ('fade', None, RED),
    'five-win': ('five', None, ORANGE), 'expert-win': ('crown', None, GOLD), 'expert-draw': ('shield', None, BLUE),
    'streak-5': ('flame', None, ORANGE), 'all-modes': ('stars', None, GOLD), 'flawless': ('diamond', None, BLUE),
    'rating-1300': ('arrow', None, (52, 211, 153)), 'hundred-games': ('num', 100, GOLD),
}

# rakamlar için 3x5 nokta yazı (yazı tipi gerektirmez)
DIGITS = {'0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '5': ['111', '100', '111', '001', '111']}


def ach_icon(path, kind, num, col, size=128):
    S = size * SS
    img = canvas(size, size)
    d = ImageDraw.Draw(img)
    rounded(d, [0, 0, S - 1, S - 1], int(S * 0.26), fill=(23, 32, 51, 255))
    radial(img, S * 0.5, S * 0.45, S * 0.36, col, 70)
    d = ImageDraw.Draw(img)
    rounded(d, [SS, SS, S - SS, S - SS], int(S * 0.26), outline=col + (120,), width=SS * 3)
    cx, cy = S / 2, S / 2
    w = int(S * 0.07)
    c = col + (255,)
    if kind == 'X':
        img.alpha_composite(mark_layer(img.size, 'X', cx, cy, S * 0.2, S * 0.09))
    elif kind == 'globe':
        d.ellipse([cx - S * 0.26, cy - S * 0.26, cx + S * 0.26, cy + S * 0.26], outline=c, width=w)
        d.ellipse([cx - S * 0.11, cy - S * 0.26, cx + S * 0.11, cy + S * 0.26], outline=c, width=int(w * 0.7))
        d.line([(cx - S * 0.26, cy), (cx + S * 0.26, cy)], fill=c, width=int(w * 0.7))
    elif kind == 'num':
        txt = str(num)
        px = S * 0.055
        total = len(txt) * 3 * px + (len(txt) - 1) * px
        x0 = cx - total / 2
        for k, ch in enumerate(txt):
            for r, row in enumerate(DIGITS[ch]):
                for cc, bit in enumerate(row):
                    if bit == '1':
                        x = x0 + k * 4 * px + cc * px
                        y = cy - 2.5 * px + r * px
                        d.rounded_rectangle([x + px * 0.06, y + px * 0.06, x + px * 0.94, y + px * 0.94], radius=int(px * 0.25), fill=c)
    elif kind == 'ult':
        st = S * 0.16
        for b in range(9):
            bx, by = cx - st * 1.5 + (b % 3) * st, cy - st * 1.5 + (b // 3) * st
            d.rounded_rectangle([bx + SS * 2, by + SS * 2, bx + st - SS * 2, by + st - SS * 2], radius=int(st * 0.2), fill=(col + (255,)) if b in (0, 4, 8) else (51, 64, 90, 255))
    elif kind == 'fade':
        for k, a in enumerate((70, 150, 255)):
            lay = mark_layer(img.size, 'X', cx - S * 0.2 + k * S * 0.2, cy, S * 0.075, S * 0.04, glow=False)
            lay.putalpha(lay.getchannel('A').point(lambda v, a=a: v * a / 255))
            img.alpha_composite(lay)
    elif kind == 'five':
        for k in range(5):
            r = S * 0.045
            x = cx - S * 0.24 + k * S * 0.12
            d.ellipse([x - r, cy - r, x + r, cy + r], fill=c)
    elif kind == 'crown':
        pts = [(cx - S * 0.26, cy + S * 0.16), (cx - S * 0.26, cy - S * 0.12), (cx - S * 0.12, cy + S * 0.02), (cx, cy - S * 0.2), (cx + S * 0.12, cy + S * 0.02), (cx + S * 0.26, cy - S * 0.12), (cx + S * 0.26, cy + S * 0.16)]
        d.polygon(pts, fill=c)
    elif kind == 'shield':
        pts = [(cx, cy - S * 0.27), (cx + S * 0.22, cy - S * 0.17), (cx + S * 0.19, cy + S * 0.08), (cx, cy + S * 0.27), (cx - S * 0.19, cy + S * 0.08), (cx - S * 0.22, cy - S * 0.17)]
        d.polygon(pts, fill=c)
        d.line([(cx - S * 0.09, cy - S * 0.02), (cx + S * 0.09, cy - S * 0.02)], fill=(23, 32, 51, 255), width=int(w * 0.8))
        d.line([(cx - S * 0.09, cy + S * 0.07), (cx + S * 0.09, cy + S * 0.07)], fill=(23, 32, 51, 255), width=int(w * 0.8))
    elif kind == 'flame':
        def drop(scale, fill, dy=0.0):
            pts = []
            for i in range(80):
                t = i / 80 * 2 * math.pi
                # damla: altı yuvarlak, üstü sivri ve hafif kıvrık
                x = math.sin(t) * (1 - math.cos(t)) * 0.5
                y = -math.cos(t)
                pts.append((cx + x * S * 0.24 * scale + math.sin(y * 2.2) * S * 0.02 * scale, cy - S * 0.02 + dy * S + y * S * 0.27 * scale))
            d.polygon(pts, fill=fill)
        drop(1.0, c)
        drop(0.5, (255, 226, 150, 255), 0.07)
    elif kind == 'stars':
        for (ox, oy, rr) in ((-0.15, 0.06, 0.13), (0.15, 0.06, 0.13), (0, -0.12, 0.15)):
            pts = []
            for i in range(10):
                a = -math.pi / 2 + i * math.pi / 5
                r = S * rr * (1 if i % 2 == 0 else 0.45)
                pts.append((cx + S * ox + r * math.cos(a), cy + S * oy + r * math.sin(a)))
            d.polygon(pts, fill=c)
    elif kind == 'diamond':
        d.polygon([(cx, cy - S * 0.27), (cx + S * 0.22, cy - S * 0.05), (cx, cy + S * 0.27), (cx - S * 0.22, cy - S * 0.05)], fill=c)
        d.line([(cx - S * 0.22, cy - S * 0.05), (cx + S * 0.22, cy - S * 0.05)], fill=(255, 255, 255, 140), width=SS * 3)
    elif kind == 'arrow':
        d.line([(cx - S * 0.22, cy + S * 0.18), (cx - S * 0.05, cy + S * 0.0), (cx + S * 0.05, cy + S * 0.08), (cx + S * 0.22, cy - S * 0.14)], fill=c, width=w, joint='curve')
        d.polygon([(cx + S * 0.25, cy - S * 0.2), (cx + S * 0.1, cy - S * 0.17), (cx + S * 0.23, cy - S * 0.04)], fill=c)
    finish(img, size, size).save(path)


if __name__ == '__main__':
    os.makedirs(os.path.join(OUT, 'ach'), exist_ok=True)
    icon(os.path.join(OUT, 'icon.png'))
    cover(os.path.join(OUT, 'cover.png'))
    avatar(os.path.join(OUT, 'avatar.png'))
    for k, (kind, num, col) in ACH.items():
        ach_icon(os.path.join(OUT, 'ach', k + '.png'), kind, num, col)
    print('görseller hazır:', OUT)
