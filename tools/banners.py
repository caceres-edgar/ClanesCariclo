"""Compone los estandartes (varal + tela + emblema) y las banderas a partir de las piezas originales."""
import os
import numpy as np
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(D, '..', 'textures')
load = lambda n: Image.open(f'{D}/estandarte/{n}.png').convert('RGBA')
box = lambda im, t=60: im.getchannel('A').point(lambda a: 255 if a > t else 0).getbbox()
def solid(im):  # sangra el color hacia el borde para que el recorte no deje halo
    a = np.asarray(im).astype(float); w = a[..., 3:] / 255; rgb = a[..., :3] * w; k = w.copy()
    for s in (1, 2, 4, 8, 16):
        for ax in (0, 1):
            rgb = rgb + .5 * (np.roll(rgb, s, ax) + np.roll(rgb, -s, ax)); k = k + .5 * (np.roll(k, s, ax) + np.roll(k, -s, ax))
    f = np.where(w > .95, a[..., :3], rgb / np.maximum(k, 1e-6)); return Image.fromarray(np.dstack([f, a[..., 3]]).clip(0, 255).astype('uint8'))
def stitch(cloth, em, cx, cy):  # el emblema recibe los pliegues de la tela
    lay = Image.new('RGBA', cloth.size); lay.paste(em, (int(cx - em.width / 2), int(cy - em.height / 2)))
    c, e = np.asarray(cloth).astype(float) / 255, np.asarray(lay).astype(float) / 255
    lum = c[..., :3].mean(-1); lum = np.asarray(Image.fromarray((lum * 255).astype('uint8')).resize((40, 60), Image.BOX).resize(cloth.size, Image.BICUBIC)) / 255.
    sh = np.clip(lum / lum[c[..., 3] > .9].mean(), .7, 1.2)[..., None]; a = e[..., 3:] * (c[..., 3:] > .5)
    out = c.copy(); out[..., :3] = c[..., :3] * (1 - a) + np.clip(e[..., :3] * sh * 1.12, 0, 1) * a
    return Image.fromarray((out * 255).clip(0, 255).astype('uint8'))
pole = load('varal')
CORE = {'arbol': (245, 858), 'hielo': (292, 831), 'sol': (241, 806), 'fuego': (238, 872)}
for fid, tela, emb in (('silvanis', 'verde', 'arbol'), ('borealis', 'azul', 'hielo'), ('solaris', 'roja', 'sol'), ('ignis', 'negra', 'fuego')):
    cl, em = load('tela_' + tela), load('emblema_' + emb); x0, y0, x1, y1 = box(cl); W, H = x1 - x0, y1 - y0
    e = em.crop(box(em)); k = min(W * .8 / e.width, H * .76 / e.height); e = e.resize((int(e.width * k), int(e.height * k)), Image.LANCZOS)
    b = stitch(cl, e, (x0 + x1) / 2, y0 + H * .475)
    b = Image.alpha_composite(b, pole); px0, _, px1, _ = box(pole)
    print(fid, 'tela', (x0, y0, x1, y1), 'varal', box(pole))
    b = b.crop((px0 - 4, 0, px1 + 4, y1 + 4)); print(b.size)
    solid(b).save(f'{OUT}/{fid}_banner.webp', quality=88, method=6, exact=True)
    core = em.crop((0, CORE[emb][0], em.width, CORE[emb][1])); a = np.asarray(core).copy()
    if emb == 'sol': a[:46, a.shape[1]//2 - 60:a.shape[1]//2 + 60, 3] = 0; a[-6:, a.shape[1]//2 - 60:a.shape[1]//2 + 60, 3] = 0
    core = Image.fromarray(a); core = core.crop(box(core)); core.resize((int(256 * core.width / max(core.size)), int(256 * core.height / max(core.size))), Image.LANCZOS).save(f'{OUT}/{fid}_emblem.webp', quality=90, exact=False)
    f = cl.crop((x0, y0, x1, y1)).rotate(90, expand=True); h = int(f.height * .8); c2 = core.resize((int(core.width * h / core.height), h), Image.LANCZOS)
    if c2.width > f.width * .62: c2 = core.resize((int(f.width * .6), int(core.height * f.width * .6 / core.width)), Image.LANCZOS)
    solid(stitch(f, c2, f.width * .42, f.height * .5)).resize((768, int(768 * f.height / f.width)), Image.LANCZOS).save(f'{OUT}/{fid}_flag.webp', quality=86, exact=True)
