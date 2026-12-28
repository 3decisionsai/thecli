#!/usr/bin/env python3
"""Builds src/og-font.js: DejaVu Sans Mono drawn at three sizes, sixteen levels of gray a pixel, for the link preview pictures
the Worker draws (/og/run.png). Run: python3 scripts/og-font.py /usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf > src/og-font.js
DejaVu fonts are free to use, embed and redistribute (Bitstream Vera license, https://dejavu-fonts.github.io/License.html)."""
import sys, base64
from PIL import Image, ImageDraw, ImageFont
CHARS = ''.join(chr(c) for c in range(32, 127)) + '°·…−–—→←↑↓€£¥’‘“”×±≈•éèáíóúñüöäç½¼¾'
SIZES = [(26, 52, 42), (20, 40, 32), (16, 32, 26)]   # cell width, cell height, font size in pixels
out = []
for w, h, px in SIZES:
    f = ImageFont.truetype(sys.argv[1], px)
    asc, desc = f.getmetrics()
    top = (h - (asc + desc)) // 2
    raw = bytearray()
    for ch in CHARS:
        im = Image.new('L', (w, h), 0)
        ImageDraw.Draw(im).text((max(0, (w - f.getlength(ch)) / 2), top), ch, fill=255, font=f)
        p = [v >> 4 for v in im.tobytes()]
        for i in range(0, len(p), 2): raw.append((p[i] << 4) | p[i + 1])
    out.append('{w:%d,h:%d,d:"%s"}' % (w, h, base64.b64encode(bytes(raw)).decode()))
print('/* Made by scripts/og-font.py from DejaVu Sans Mono (free license). Each glyph: w*h pixels, four bits a pixel. */')
print('export const OG_CHARS=%s;' % __import__('json').dumps(CHARS, ensure_ascii=False))
print('export const OG_FONTS=[%s];' % ',\n'.join(out))
