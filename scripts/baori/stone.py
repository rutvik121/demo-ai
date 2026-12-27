"""Makes the tiling sandstone textures: colour (with height-shaded grain) and normal."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 1024
rng = np.random.default_rng(7)

def spec(beta, lo=1, hi=N, sx=1.0, sy=1.0):
    fy = np.fft.fftfreq(N)[:, None] * N * sy
    fx = np.fft.rfftfreq(N)[None, :] * N * sx
    r = np.hypot(fx, fy)
    a = np.where((r >= lo) & (r <= hi), np.maximum(r, 1) ** (-beta / 2), 0)
    f = a * np.exp(2j * np.pi * rng.random(a.shape))
    x = np.fft.irfft2(f, s=(N, N))
    return (x - x.mean()) / x.std()

step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
soft, mid, fine = spec(3.0, 1, 40), spec(2.2, 6, 300), spec(0.8, 90, 512)
bed = spec(2.4, 1, 200, sx=9, sy=1)  # sediment layers
pits = step(1.35, 2.3, spec(1.2, 40, 220)) 
# Chisel strokes
im = Image.new("L", (N * 2, N * 2), 0)
d = ImageDraw.Draw(im)
for _ in range(2600):
    x, y = rng.random(2) * N * 2
    a = -0.95 + rng.normal() * 0.16
    l = 22 + rng.random() * 60
    for ox in (-2 * N, 0, 2 * N):
        for oy in (-2 * N, 0, 2 * N):
            d.line([x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l], fill=int(90 + 165 * rng.random()), width=int(3 + rng.random() * 5))
cut = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)).resize((N, N), Image.LANCZOS), float) / 255
cut *= step(-0.6, 0.9, spec(3, 1, 14))

def cracks(cells, seed, wander):
    """Distance to Voronoi borders, tiling. After voronoiBorder in shader-skills (MIT), from Inigo Quilez."""
    r = np.random.default_rng(seed)
    pts = r.random((cells, cells, 2))
    y, x = np.mgrid[0:N, 0:N] * cells / N
    x = x + spec(2.6, 2, 120) * wander
    y = y + spec(2.6, 2, 120) * wander
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    near, second = np.full((N, N), 9.0), np.full((N, N), 9.0)
    for j in range(-1, 2):
        for i in range(-1, 2):
            q = pts[(iy + j) % cells, (ix + i) % cells]
            dist = np.hypot(ix + i + q[..., 0] - x, iy + j + q[..., 1] - y)
            second = np.where(dist < near, near, np.minimum(second, dist))
            near = np.minimum(near, dist)
    return second - near

gap = cracks(4, 3, 0.10)
crack = (1 - step(0.004, 0.030, gap)) * step(-0.1, 0.7, spec(2.4, 2, 24))
hair = (1 - step(0.004, 0.026, cracks(9, 11, 0.13))) * step(0.3, 1.0, spec(2.4, 2, 30)) * 0.6
crack = np.maximum(crack, hair)
flake = step(0.25, 0.75, spec(2.7, 3, 60)) * 1.6  # surface that has come away in sheets
h = -crack * 5.0 + flake + soft * 0.9 + mid * 0.75 + fine * 0.22 + bed * 0.22 - pits * 2.6 - cut * 2.1
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
k = 1.15
n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(f"{sys.argv[1]}/stone_n.jpg", quality=88)

A, B, C, D = (np.array(c, float) for c in ((0.60, 0.40, 0.25), (0.74, 0.55, 0.37), (0.50, 0.27, 0.18), (0.36, 0.31, 0.26)))
m = lambda a, b, t: a + (b - a) * t[..., None]
col = m(np.broadcast_to(A, (N, N, 3)), B, step(-1.1, 1.3, soft * 0.6 + mid * 0.6))
col = m(col, C, step(0.2, 1.8, bed) * 0.6)
col = m(col, D, step(0.7, 2.0, spec(2.6, 2, 60)) * 0.65)  # old grime
col = m(col, np.array([0.80, 0.74, 0.62]), step(1.5, 2.4, spec(2.0, 8, 90)) * 0.45)  # lichen
col *= (1 + 0.075 * fine + 0.05 * mid)[..., None]
col *= (1 - 0.62 * crack)[..., None]
col *= (1 - 0.45 * pits - 0.13 * cut)[..., None]
Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(f"{sys.argv[1]}/stone.jpg", quality=86)
