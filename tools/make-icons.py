#!/usr/bin/env python3
"""Рисует PNG-значки для корня и для игр (нужен Pillow): python3 tools/make-icons.py"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'docs')
S = 1024  # рисуем крупно, потом уменьшаем


def radial_bg(c_in, c_out):
    im = Image.new('RGB', (S, S), c_out)
    d = ImageDraw.Draw(im)
    for i in range(60, 0, -1):
        k = i / 60
        col = tuple(int(c_out[j] + (c_in[j] - c_out[j]) * (1 - k)) for j in range(3))
        r = S * 0.75 * k
        d.ellipse([S / 2 - r, S * 0.45 - r, S / 2 + r, S * 0.45 + r], fill=col)
    return im


def ashblade(scale_content=1.0):
    im = radial_bg((120, 60, 30), (16, 11, 10))
    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    cx, cy = S / 2, S / 2
    sc = scale_content

    def P(x, y):
        return (cx + (x - cx) * sc, cy + (y - cy) * sc)

    # меч остриём вниз, слегка наклонён
    ang = math.radians(-18)

    def rot(x, y):
        dx, dy = x - cx, y - cy
        return P(cx + dx * math.cos(ang) - dy * math.sin(ang), cy + dx * math.sin(ang) + dy * math.cos(ang))

    blade = [rot(cx - 34, 300), rot(cx + 34, 300), rot(cx + 20, 800), rot(cx, 880), rot(cx - 20, 800)]
    g.polygon(blade, fill=(255, 170, 80, 255))
    glow = glow.filter(ImageFilter.GaussianBlur(40))
    im = Image.alpha_composite(im.convert('RGBA'), glow)
    d = ImageDraw.Draw(im)
    d.polygon(blade, fill=(214, 220, 228))
    d.polygon([rot(cx, 300), rot(cx + 34, 300), rot(cx + 20, 800), rot(cx, 880)], fill=(170, 176, 188))
    d.polygon([rot(cx - 150, 262), rot(cx + 150, 262), rot(cx + 150, 300), rot(cx - 150, 300)], fill=(208, 160, 80))
    d.polygon([rot(cx - 22, 120), rot(cx + 22, 120), rot(cx + 22, 262), rot(cx - 22, 262)], fill=(70, 46, 34))
    px, py = rot(cx, 100)
    r = 40 * sc
    d.ellipse([px - r, py - r, px + r, py + r], fill=(208, 160, 80))
    # искры
    import random
    rnd = random.Random(3)
    for _ in range(40):
        x, y = P(rnd.uniform(150, 870), rnd.uniform(200, 900))
        rr = rnd.uniform(4, 10) * sc
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(255, rnd.randint(120, 200), 60))
    return im.convert('RGB')


def root(scale_content=1.0):
    im = radial_bg((70, 60, 90), (14, 12, 20))
    d = ImageDraw.Draw(im)
    cx, cy = S / 2, S / 2
    sc = scale_content

    def B(x0, y0, x1, y1):
        return [cx + (x0 - cx) * sc, cy + (y0 - cy) * sc, cx + (x1 - cx) * sc, cy + (y1 - cy) * sc]
    # геймпад
    d.rounded_rectangle(B(170, 360, 854, 700), radius=int(170 * sc), fill=(226, 222, 232))
    d.ellipse(B(150, 480, 420, 830), fill=(226, 222, 232))
    d.ellipse(B(604, 480, 874, 830), fill=(226, 222, 232))
    d.rectangle(B(268, 470, 308, 610), fill=(60, 56, 80))
    d.rectangle(B(218, 520, 358, 560), fill=(60, 56, 80))
    for (x, y, c) in [(700, 470, (90, 180, 90)), (760, 530, (200, 70, 60)), (640, 530, (70, 120, 210)), (700, 590, (220, 180, 60))]:
        d.ellipse(B(x - 30, y - 30, x + 30, y + 30), fill=c)
    return im


def save(im, folder, apple=True):
    os.makedirs(folder, exist_ok=True)
    for n in (192, 512):
        im.resize((n, n), Image.LANCZOS).save(os.path.join(folder, f'icon-{n}.png'))
    if apple:
        im.resize((180, 180), Image.LANCZOS).save(os.path.join(folder, 'apple-touch-icon.png'))


if __name__ == '__main__':
    save(ashblade(), os.path.join(ROOT, 'ashblade', 'icons'))
    ashblade(0.72).resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, 'ashblade', 'icons', 'icon-maskable-512.png'))
    save(root(), os.path.join(ROOT, 'icons'))
    root(0.75).resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, 'icons', 'icon-maskable-512.png'))
    print('ok')
