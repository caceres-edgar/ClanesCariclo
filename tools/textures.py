"""Genera las texturas repetibles de cada faccion (color + normal)."""
import os, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures')
os.makedirs(OUT, exist_ok=True)

def hexc(h): return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)]) / 255.
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def noise(n, seed, beta=1.8, lo=1, ax=1., ay=1.):
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((n, n)))
    fy = np.fft.fftfreq(n)[:, None] * n * ay; fx = np.fft.rfftfreq(n)[None] * n * ax
    k = np.hypot(fy, fx); k[0, 0] = 1
    f *= np.where(k < lo, 0, k ** -beta); f[0, 0] = 0
    x = np.fft.irfft2(f, (n, n)); return x / x.std()
def bil(a, y, x):
    n = a.shape[0]; y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int)
    fy = y - y0; fx = x - x0; g = lambda i, j: a[i % n, j % n]
    return (g(y0, x0)*(1-fx)+g(y0, x0+1)*fx)*(1-fy)+(g(y0+1, x0)*(1-fx)+g(y0+1, x0+1)*fx)*fy
def blur(a, s):
    n = a.shape[0]; fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.rfftfreq(n)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (fy**2 + fx**2)), a.shape)
def ramp(cols, t):
    c = np.array([hexc(x) for x in cols]); t = np.clip(t, 0, 1) * (len(c) - 1)
    i = np.minimum(t.astype(int), len(c) - 2); f = (t - i)[..., None]
    return c[i] * (1 - f) + c[i + 1] * f
def save(name, col, h, strength, size=None, ao=.5):
    n = h.shape[0]
    occ = np.clip(1 + (h - blur(h, n / 90)) * ao * 2.2, .4, 1.05)
    col = np.clip(col * occ[..., None], 0, 1)
    k = strength * n / 1024 * 8
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    nz = 1 / np.sqrt(dx**2 + dy**2 + 1)
    nm = np.stack([-dx * nz, dy * nz, nz], -1) * .5 + .5
    for suf, a, q in (('color', col, 80), ('normal', nm, 68)):
        im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8'))
        if size: im = im.resize((size, size), Image.LANCZOS)
        im.save(f'{OUT}/{name}_{suf}.webp', quality=q, method=6)
    print(name)

def stone(name, seed, pal, mortar, rows, avgw, warp, rough, joint, stain=None, n=1024):
    r = np.random.default_rng(seed)
    w1, w2 = noise(n, seed+1, 2.2, 3), noise(n, seed+2, 2.2, 3)
    f1, f2 = noise(n, seed+3, 1.6, 30), noise(n, seed+4, 1.6, 30)
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    y = (yy + w1 * warp + f1 * warp * .1) % n; x = (xx + w2 * warp + f2 * warp * .1)
    hs = r.uniform(.72, 1.3, rows); ys = np.concatenate([[0], np.cumsum(hs / hs.sum() * n)])
    row = np.clip(np.searchsorted(ys, y, 'right') - 1, 0, rows - 1)
    dv = np.minimum(y - ys[row], ys[row + 1] - y); cy = (y - (ys[row]+ys[row+1])/2)
    dist = np.zeros((n, n)); tone = np.zeros((n, n)); ti = np.zeros((n, n)); tj = np.zeros((n, n)); lift = np.zeros((n, n))
    for i in range(rows):
        m = row == i; c = max(3, int(round(n / avgw * r.uniform(.8, 1.2))))
        ws = r.uniform(.6, 1.45, c); xs = np.concatenate([[0], np.cumsum(ws / ws.sum() * n)])
        xi = (x[m] + r.uniform(0, n)) % n
        k = np.clip(np.searchsorted(xs, xi, 'right') - 1, 0, c - 1)
        dh = np.minimum(xi - xs[k], xs[k+1] - xi); a = dv[m]; rad = joint * 3.2
        q = np.hypot(np.maximum(rad - dh, 0), np.maximum(rad - a, 0))
        dist[m] = np.where((dh < rad) & (a < rad), rad - q, np.minimum(dh, a))
        tone[m] = r.uniform(0, 1, c)[k]; lift[m] = r.uniform(.72, 1, c)[k]
        ti[m] = (r.uniform(-1, 1, c)[k]) * (xi - (xs[k]+xs[k+1])/2) / avgw; tj[m] = r.uniform(-1, 1, c)[k] * cy[m] / avgw
    b = smooth(joint * .35, joint * 2.4, dist)
    g1, g2, g3 = noise(n, seed+5, 1.5, 6), noise(n, seed+6, 1.0, 40), noise(n, seed+7, 2, 2)
    pits = smooth(1.5, 2.6, noise(n, seed+8, 1.3, 50))
    h = b * (lift * .75 + ti * .22 + tj * .22 + g1 * .055 * rough + g2 * .022 * rough) - pits * .1 * b + (1-b) * (.08 + g2 * .02)
    t = tone * .72 + .14 + g1 * .085 + g3 * .05
    c = ramp(pal, t) * (1 + g2 * .045 + g1 * .03)[..., None]
    edge = smooth(joint * 4.5, joint * 1.6, dist) * b
    c = c * (1 + edge * .03)[..., None]
    c = hexc(mortar) * (1 + g2 * .08)[..., None] * (1 - b[..., None]) + c * b[..., None]
    if stain:
        s = smooth(.5, 1.9, noise(n, seed+9, 1.7, 3) + (1-b) * .7)[..., None] * stain[1]
        c = c * (1-s) + hexc(stain[0]) * (.8 + .25 * noise(n, seed+10, 1, 30)[..., None] * .4) * s
    save(name, c, h, 5.2)

def grain(n, seed, cells):
    """veta vertical: devuelve veta fina, veta ancha y grietas."""
    a = noise(n, seed, 1.25, 4, 1, 14); b = noise(n, seed+1, 1.5, 2, 1, 7)
    cr = smooth(1.55, 2.5, noise(n, seed+2, 1.15, 10, 1, 18)); return a, b, cr

def strips(name, seed, pal, count, roundness, gap, strength=4., n=1024, size=None, moss=None, contrast=1.):
    """troncos (roundness alto) o tablones (bajo), verticales."""
    r = np.random.default_rng(seed); yy, xx = np.mgrid[0:n, 0:n].astype(float)
    a, b, cr = grain(n, seed+3, count); wob = noise(n, seed+9, 2.6, 1, 1, 3)
    x = (xx + wob * n / count * .035) % n
    ws = r.uniform(.8, 1.2, count); xs = np.concatenate([[0], np.cumsum(ws / ws.sum() * n)])
    k = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, count - 1); w = xs[k+1] - xs[k]
    u = (x - xs[k]) / w * 2 - 1; d = (1 - np.abs(u)) * w / 2
    tone = r.uniform(0, 1, count)[k]; lift = r.uniform(.85, 1, count)[k]
    prof = np.sqrt(np.clip(1 - (u * .97) ** 2, 0, 1)); body = roundness * prof + (1 - roundness)
    m = smooth(0, gap, d)
    h = m * (body * lift + a * .035 + b * .03 - cr * .16)
    t = .5 + (tone - .5) * .5 + a * .1 * contrast + b * .1
    c = ramp(pal, t) * (1 - cr * .45)[..., None] * (.25 + .75 * m)[..., None]
    c *= (.42 + .58 * smooth(0, .95, prof))[..., None] if roundness > .5 else 1
    if moss:
        s = smooth(.75, 2.1, noise(n, seed+20, 1.6, 3, 1, 1.6))[..., None] * moss[1]
        c = c * (1-s) + hexc(moss[0]) * (.85 + .15 * noise(n, seed+21, .9, 40))[..., None] * s
    save(name, c, h, strength, size)

def beam(name, seed, pal, n=512):
    a, b, cr = grain(n, seed, 1); h = .5 + a * .06 + b * .08 - cr * .25
    c = ramp(pal, .5 + a * .13 + b * .13) * (1 - cr * .5)[..., None]; save(name, c, h, 4.5)

def plain(name, seed, pal, n=512):
    g1, g2, g3 = noise(n, seed, 1.5, 4), noise(n, seed+1, 1.0, 40), noise(n, seed+2, 2, 1); pits = smooth(1.4, 2.6, noise(n, seed+3, 1.3, 30))
    h = .5 + g1 * .06 + g2 * .022 - pits * .12
    save(name, ramp(pal, .5 + g3 * .16 + g1 * .08) * (1 + g2 * .05 - pits * .18)[..., None], h, 5.)

def shingles(name, seed, pal, rows, cols, n=1024, size=768):
    r = np.random.default_rng(seed); yy, xx = np.mgrid[0:n, 0:n].astype(float)
    a, b, cr = grain(n, seed+3, 1); H = n / rows
    h = np.full((n, n), -9.); c = np.zeros((n, n, 3)); base = ramp(pal, .5 + a * .1 + b * .08)
    for i in range(rows + 1):
        for z in (0,):
            jit = r.uniform(-.13, .13, cols); tone = r.uniform(.72, 1.22, cols); off = r.uniform(0, n)
            ws = r.uniform(.7, 1.3, cols); xs = np.concatenate([[0], np.cumsum(ws/ws.sum()*n)])
            x = (xx + off) % n; k = np.clip(np.searchsorted(xs, x, 'right')-1, 0, cols-1)
            bot = (i + 1 + jit[k]) * H; top = (i - .5) * H; Y = yy
            for s in (-n, 0, n):
                yv = Y + s; ins = (yv < bot) & (yv >= top)
                d = np.minimum(x - xs[k], xs[k+1] - x); g = smooth(0, 5, d) * smooth(0, 6, bot - yv)
                hh = ((yv - top) / (1.5 * H)) * .85 + g * .16 + a * .02 - cr * .05
                m = ins & (hh > h); h[m] = hh[m]
                c[m] = (base * (tone[k] * (.45 + .55 * g) * (1 - cr * .3))[..., None])[m]
    save(name, c, h, 5., size, .7)

def ground(name, seed, pal, kind, n=1024):
    a, b, f = noise(n, seed, 1.7, 2), noise(n, seed+1, 1.2, 20), noise(n, seed+2, .7, 60)
    if kind == 'snow':
        h = a * .11 + b * .03 + f * .008; c = ramp(pal, .55 + a * .16 + b * .06)
    elif kind == 'sand':
        yy = np.mgrid[0:n, 0:n][0]
        rp = np.sin((yy / n * 2 * np.pi * 22) + noise(n, seed+4, 2.3, 1) * 3.4)
        peb = smooth(2.1, 2.7, noise(n, seed+5, 1.4, 45))
        h = a * .1 + rp * .055 * smooth(-1, 1, a) + b * .04 + f * .01 + peb * .3
        c = ramp(pal, .5 + a * .13 + b * .09 + rp * .03) * (1 - peb * .25)[..., None]
    else:
        l = noise(n, seed+6, 1.1, 30); gr = .85 * smooth(-1.3, 1.6, noise(n, seed+7, 1.6, 2) + l * .4)
        h = a * .08 + l * .09 + f * .03
        c = ramp(pal[:3], .5 + l * .2 + b * .1) * (1-gr[..., None]) + ramp(pal[3:], .5 + l * .22 + f * .07) * gr[..., None]
    save(name, c, h, 3.4, 768)

only = sys.argv[1] if len(sys.argv) > 1 else ''
for _n in ('strips', 'plain', 'stone', 'beam', 'shingles', 'ground'):
    globals()[_n] = (lambda fn: lambda name, *a, **k: fn(name, *a, **k) if name.startswith(only) else None)(globals()[_n])
# Silvanis
strips('silvanis_wall', 11, ['33271d', '5c4634', '7a604a', '927a60'], 8, 1.25, 8, 8.5, moss=('566030', .55))
stone('silvanis_base', 21, ['5f6054', '7d7d6e', '97947f', 'a9a389'], '33342a', 7, 190, 11, 1.25, 7, ('5f6d2f', .75))
beam('silvanis_beam', 31, ['34261b', '5e4631', '806447'])
strips('silvanis_plank', 41, ['38281c', '5d4430', '7d6045'], 11, .12, 5, 3.4, size=768)
shingles('silvanis_roof', 51, ['3b3025', '65523e', '86705a'], 9, 11)
ground('silvanis_ground', 61, ['3a3122', '544630', '6d5b3e', '333a1e', '4c532b', '686b3c'], 'forest')
# Borealis
stone('borealis_wall', 12, ['4b5157', '666c71', '7f8385', '94938d'], '2b2f34', 11, 165, 7, 1.1, 5.5)
stone('borealis_base', 22, ['596067', '747a7e', '8e9192', 'a5a49f'], '31363c', 7, 230, 9, 1.2, 7)
plain('borealis_block', 78, ['575e64', '6c7276', '818483', '8f8f8a'])
beam('borealis_beam', 32, ['2c2521', '4d413a', '6d5f55'])
strips('borealis_plank', 42, ['30261f', '51402f', '6b5745'], 11, .12, 5, 3.4, size=768)
shingles('borealis_roof', 52, ['30302f', '4c4b49', '686560'], 9, 11)
ground('borealis_ground', 62, ['b9cbdc', 'dfe9f1', 'f8fbfd'], 'snow')
# Solaris
stone('solaris_wall', 13, ['a86a42', 'c08a5b', 'd0a272', 'deb98c'], '7d5236', 12, 150, 5.5, .95, 4.8)
stone('solaris_base', 23, ['b07448', 'c99463', 'd9ad7c', 'e2bd8f'], '85583a', 8, 210, 7, 1.05, 6)
plain('solaris_block', 77, ['ab7044', 'be8857', 'cc9c6b', 'd6ad7e'])
beam('solaris_beam', 33, ['4f3b2b', '7d6149', 'a2866a'])
strips('solaris_plank', 43, ['4d3625', '79583c', '9c7854'], 11, .12, 5, 3.4, size=768)
shingles('solaris_roof', 53, ['6e4f37', '99754f', 'bb966b'], 9, 11)
ground('solaris_ground', 63, ['a9693f', 'c78a57', 'dda875'], 'sand')
# Ignis (ruinas calcinadas)
stone('ignis_wall', 14, ['2b2827', '433e3b', '5a524d', '6d625a'], '141212', 11, 165, 7, 1.35, 5.5, ('1a1615', .7))
stone('ignis_base', 24, ['322e2c', '4b4542', '625953', '746860'], '171414', 7, 230, 9, 1.4, 7, ('1c1817', .6))
plain('ignis_block', 75, ['322e2c', '4b4542', '625953', '746860'])
beam('ignis_beam', 34, ['0f0d0c', '262120', '453c37'])
strips('ignis_plank', 44, ['110e0d', '2a2320', '4a3d35'], 11, .12, 5, 3.8, size=768)
shingles('ignis_roof', 54, ['141211', '2a2624', '453e3a'], 9, 11)
ground('ignis_ground', 64, ['1f1c1b', '3a3532', '5b5450'], 'snow')
