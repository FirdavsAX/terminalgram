"""Draws the terminalgram icon (a terminal prompt ">_") and writes every size the apps need.

Run from the repo root:  python tools/make-icons.py      (needs Pillow: pip install pillow)
Outputs: Android mipmaps, desktop/build/icon.png + icon.ico, assets/icon.png, and the
data: URI used as the favicon in www/index.html (printed, paste it if the design changes).
"""
import base64, io, os
from PIL import Image, ImageDraw

BG, AMBER, GREEN = (12, 12, 12), (229, 192, 123), (152, 195, 121)   # same palette as the app
SS = 4  # supersampling for smooth edges


def glyph(size, scale, bg=None, mask=None):
    """The prompt on a size x size canvas. bg=None -> transparent. mask: 'square' | 'circle' | None."""
    S = size * SS
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    k = S / 1024
    if bg:
        if mask == 'circle':
            d.ellipse([0, 0, S - 1, S - 1], fill=bg)
        elif mask == 'square':
            d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(230 * k), fill=bg)
        else:
            d.rectangle([0, 0, S, S], fill=bg)

    def p(x, y):  # glyph coords (1024 space, centred) -> pixels
        return ((512 + (x - 512) * scale) * k, (512 + (y - 512) * scale) * k)

    w = 96 * scale * k
    pts = [p(275, 330), p(500, 512), p(275, 694)]
    d.line(pts, fill=AMBER, width=int(w), joint='curve')
    for x, y in (pts[0], pts[2]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=AMBER)
    a, b = p(565, 694), p(795, 694)
    d.rounded_rectangle([a[0], a[1] - w / 2, b[0], b[1] + w / 2], radius=int(w / 2), fill=GREEN)
    return im.resize((size, size), Image.LANCZOS)


def save(im, *path):
    p = os.path.join(*path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    im.save(p)


if __name__ == '__main__':
    res = 'android/app/src/main/res'
    legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    for dpi, px in legacy.items():
        save(glyph(px, 1.0, BG, 'square'), res, f'mipmap-{dpi}', 'ic_launcher.png')
        save(glyph(px, 1.0, BG, 'circle'), res, f'mipmap-{dpi}', 'ic_launcher_round.png')
        # adaptive foreground: 108dp canvas, glyph kept inside the 66% safe zone
        save(glyph(px * 108 // 48, 0.82), res, f'mipmap-{dpi}', 'ic_launcher_foreground.png')
    master = glyph(1024, 1.0, BG, 'square')
    save(master, 'assets', 'icon.png')
    save(glyph(512, 1.0, BG, 'square'), 'desktop', 'build', 'icon.png')
    master.save('desktop/build/icon.ico', sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
    buf = io.BytesIO(); glyph(64, 1.0, BG, 'square').save(buf, 'PNG', optimize=True)
    print('data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode())
