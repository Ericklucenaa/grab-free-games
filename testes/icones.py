# Gera os ícones da extensão: um zero, sem enfeite.
import pathlib
from PIL import Image, ImageDraw
pasta = pathlib.Path(__file__).resolve().parent.parent / 'extensao' / 'icones'
CLARO, ESCURO = '#98eb78', '#101114'
for n in (16, 32, 48, 128):
    N = n * 8; i = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(i)
    d.rounded_rectangle((0, 0, N - 1, N - 1), N * .24, fill=CLARO)
    w, h, e = N * .5, N * .68, N * .145; x, y = (N - w) / 2, (N - h) / 2
    d.rounded_rectangle((x, y, x + w, y + h), w / 2, fill=ESCURO)
    d.rounded_rectangle((x + e, y + e, x + w - e, y + h - e), (w - 2 * e) / 2, fill=CLARO)
    i.resize((n, n), Image.LANCZOS).save(pasta / f'{n}.png')
