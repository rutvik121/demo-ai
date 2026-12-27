"""Makes every surface used on the FC Road stretch. Nothing here is copied from photos."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
N = 1024
rng = np.random.default_rng(11)
def spec(beta, lo=1, hi=N, sx=1.0, sy=1.0):
    fy = np.fft.fftfreq(N)[:, None] * N * sy; fx = np.fft.rfftfreq(N)[None, :] * N * sx
    r = np.hypot(fx, fy); a = np.where((r >= lo) & (r <= hi), np.maximum(r, 1) ** (-beta / 2), 0)
    x = np.fft.irfft2(a * np.exp(2j * np.pi * rng.random(a.shape)), s=(N, N)); return (x - x.mean()) / x.std()
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t[..., None]
C = lambda *c: np.broadcast_to(np.array(c, float), (N, N, 3))
def save(name, col): Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f"{out}/{name}.jpg", quality=88)
def normal(name, h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); save(name, n * .5 + .5)
def cells(k, wob=0.0):
    pts = rng.random((k, k, 2)); y, x = np.mgrid[0:N, 0:N] * k / N
    if wob: x = x + spec(2.6, 2, 100) * wob; y = y + spec(2.6, 2, 100) * wob
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int); a = np.full((N, N), 9.); b = a.copy(); ident = np.zeros((N, N))
    tone = rng.random((k, k))
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            q = pts[(iy + j) % k, (ix + i) % k]; d = np.hypot(ix + i + q[..., 0] - x, iy + j + q[..., 1] - y)
            ident = np.where(d < a, tone[(iy + j) % k, (ix + i) % k], ident); b = np.where(d < a, a, np.minimum(b, d)); a = np.minimum(a, d)
    return a, b - a, ident
# Asphalt, 4 m across: stone chips in tar, dust, a few cracks
a, gap, tone = cells(210)
chip = S(.02, .22, gap) ; big, mid = spec(2.8, 1, 24), spec(2.2, 4, 160)
g = .235 + .085 * (tone - .5) * chip + .018 * big + .012 * mid - .075 * (1 - chip)
col = np.stack([g * 1.03, g, g * .965], -1); col = mix(col, C(.46, .40, .33), S(.5, 2.1, spec(2.5, 1, 40)) * .30)
_, ck, _ = cells(3, .12); crack = (1 - S(.002, .012, ck)) * S(.2, .9, spec(2.4, 1, 12)); col *= (1 - .6 * crack)[..., None]
save("asphalt", col); normal("asphalt_n", chip * .8 + tone * .5 + mid * .12 - crack * 3, .55)
# Plaster, 3 m: patched, streaked with rain and soot
b1, b2 = spec(2.7, 1, 30), spec(2.0, 8, 400); run = spec(2.2, 1, 260, 1, 8)
g = .84 + .035 * b1 + .02 * b2; col = np.stack([g, g * .985, g * .96], -1)
col = mix(col, C(.36, .34, .31), S(1.1, 2.6, run) * .34); col = mix(col, C(.62, .56, .48), S(1.1, 1.9, b1) * .5)
_, ck, _ = cells(4, .16); crack = (1 - S(.002, .010, ck)) * S(.5, 1.2, spec(2.4, 1, 14)); col *= (1 - .5 * crack)[..., None]
save("plaster", col); normal("plaster_n", b2 * .5 + b1 * .5 - crack * 3, .35)
# Footpath: small interlocking pavers, 2 m
y, x = np.mgrid[0:N, 0:N] / N; r = 10; row = np.floor(y * r); u = x * 5 + .5 * (row % 2); cu = np.floor(u) % 5
ed = np.minimum(np.minimum(u % 1, 1 - u % 1) * 2, np.minimum(y * r % 1, 1 - y * r % 1)); tn = rng.random((r, 5))[row.astype(int), cu.astype(int)]
j = S(.02, .10, ed + .012 * mid); g = .50 + .14 * (tn - .5) + .03 * b2 + .03 * b1
col = np.where((tn > .78)[..., None], np.stack([g * 1.05, g * .72, g * .60], -1), np.stack([g * 1.03, g * .97, g * .88], -1)) * (.42 + .58 * j)[..., None]
col = mix(col, C(.40, .34, .27), S(.3, 1.9, b1) * .45); save("paver", col); normal("paver_n", j * 2.2 + b2 * .25, .8)
# Bark, 1.2 m
rid = spec(2.0, 3, 300, 1, 5); g = .30 + .075 * rid; col = np.stack([g * 1.08, g * .93, g * .76], -1); col = mix(col, C(.42, .44, .34), S(.6, 1.8, spec(2.4, 2, 60)) * .4)
save("bark", col); normal("bark_n", rid * 1.6 + b2 * .5, .9)
# Roof tiles, 2 m
r = 8; row = np.floor(y * r); u = x * 9 + .5 * (row % 2); fu, fv = u % 1, (y * r) % 1; tn = rng.random((r, 9))[row.astype(int), (np.floor(u) % 9).astype(int)]
arc = np.sqrt(np.clip(1 - (fu * 2 - 1) ** 2, 0, 1)); g = (.40 + .20 * tn) * (.40 + .60 * arc) * (.55 + .45 * S(0, .22, fv)) + .02 * b2
col = np.stack([g * 1.28, g * .56, g * .42], -1); col = mix(col, C(.16, .14, .11), S(.5, 2, b1) * .5); save("tile", col); normal("tile_n", arc * 5 - fv * 3, .8)

def leaves(name, draw, size=1024):
    im = Image.new("RGBA", (size * 2, size * 2), (40, 62, 22, 0)); draw(ImageDraw.Draw(im), size * 2, np.random.default_rng(5))
    im = im.resize((size, size), Image.LANCZOS); a = np.asarray(im).copy(); rgb = Image.fromarray(a[..., :3])
    # Bleed colour outwards so edges do not go dark
    al = a[..., 3:4] / 255.; acc = a[..., :3] * al; w = al.copy()
    def blur(v, k):
        for ax in (0, 1):
            c = np.cumsum(np.concatenate([np.zeros_like(np.take(v, [0], ax)), np.concatenate([np.take(v, range(-k, 0), ax), v, np.take(v, range(k), ax)], ax)], ax), ax)
            n = v.shape[ax]; v = (np.take(c, np.arange(n) + 2 * k, ax) - np.take(c, np.arange(n), ax)) / (2 * k)
        return v
    for s in (3, 9, 27):
        bl, bw = blur(acc, s), blur(w, s)
        acc = np.where(w > .02, acc, bl); w = np.where(w > .02, w, bw)
    a[..., :3] = np.clip(acc / np.maximum(w, 1e-3), 0, 255); Image.fromarray(a).save(f"{out}/{name}.webp", quality=88, alpha_quality=95)
def leaf(d, x, y, ang, L, W, c, rib=True):
    t = np.linspace(0, 1, 12); w = W * np.sin(np.pi * t ** .8); ca, sa = np.cos(ang), np.sin(ang)
    up = [(x + ca * L * p - sa * q, y + sa * L * p + ca * q) for p, q in zip(t, w)]; dn = [(x + ca * L * p + sa * q, y + sa * L * p - ca * q) for p, q in zip(t, w)]
    d.polygon(up + dn[::-1], fill=c + (255,))
    if rib: d.polygon(dn + [(x + ca * L, y + sa * L), (x, y)], fill=tuple(int(k * .86) for k in c) + (255,)); d.line([(x, y), (x + ca * L * .92, y + sa * L * .92)], fill=tuple(min(255, int(k * 1.3)) for k in c) + (255,), width=max(1, int(W * .12)))
def green(r, lo=0): v = r.random(); b = .75 + .5 * r.random(); return tuple(int(min(255, k * b)) for k in ((86 + 40 * v, 116 + 22 * v, 40 + 8 * v)))
def raintree(d, s, r):  # feathery sprays of small paired leaflets
    for _ in range(46):
        x, y = s * .5 + r.normal() * s * .17, s * .5 + r.normal() * s * .17; a = np.arctan2(y - s / 2, x - s / 2) + r.normal() * .8; L = s * (.16 + .10 * r.random()); c = green(r)
        d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L)], fill=(92, 84, 48, 255), width=5)
        for k in range(9):
            p = (k + 1) / 9.5
            for sd in (-1, 1): leaf(d, x + np.cos(a) * L * p, y + np.sin(a) * L * p, a + sd * (1.05 - .25 * p), s * .036 * (1.15 - .4 * p), s * .0115, tuple(int(q * (.9 + .25 * r.random())) for q in c), False)
def ivy(d, s, r):
    for _ in range(150):
        x, y = r.random() * s * .86 + s * .07, r.random() * s * .86 + s * .07; v = r.random(); c = green(r) if v > .22 else (118, 70, 44); leaf(d, x, y, 1.57 + r.normal() * .7, s * .075, s * .034, tuple(int(k * (.55 + .5 * r.random())) for k in c))
def hedge(d, s, r):
    for _ in range(420):
        x, y = s * .5 + r.normal() * s * .19, s * .5 + r.normal() * s * .19; c = green(r); leaf(d, x, y, r.random() * 6.28, s * .052, s * .019, tuple(int(min(255, k * (.75 + .6 * r.random()))) for k in c))
leaves("leaf_rain", raintree); leaves("leaf_ivy", ivy); leaves("leaf_hedge", hedge, 512)
