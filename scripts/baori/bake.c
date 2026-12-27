// Builds the stepwell and bakes soft light into it (sky, plus two bounces of sun).
// gcc -O3 -march=native -ffast-math -fopenmp bake.c -lm -o bake && ./bake ../../public/baori/well.bin
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define MAXB 2048
static float lo[3][MAXB], hi[3][MAXB], tint[MAXB]; static int nb;
typedef struct { float x, y, z; } V;
static V v(float x, float y, float z) { V a = {x, y, z}; return a; }
static float rnd(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s >> 8) / 16777216.f; }
static float hashf(float a, float b) { float s = sinf(a * 127.1f + b * 311.7f) * 43758.547f; return s - floorf(s); }
static void box(float x0, float x1, float y0, float y1, float z0, float z1) {
  lo[0][nb] = fminf(x0, x1); hi[0][nb] = fmaxf(x0, x1); lo[1][nb] = y0; hi[1][nb] = y1; lo[2][nb] = fminf(z0, z1); hi[2][nb] = fmaxf(z0, z1);
  tint[nb] = .84f + .28f * hashf(nb, 3); nb++;
}
#define WATER -1.05f
#define STEP .21f
#define N 6
#define TIERS 4
#define LEDGE .95f
#define FLIGHT .62f
static void build(void) {
  float HX = 4.7f, Z = -7.8f, base = WATER + .12f, tall = N * STEP;
  for (int t = 0; t < TIERS; t++) {
    float y = base + t * tall, o = t * LEDGE, u = 2.36f;
    // Terraces: far side, then both flanks
    box(-HX - 5, HX + 5, y - tall - 1, y, Z - o, Z - o - 6);
    box(-HX - o, -HX - o - 5, y - tall - 1, y, 1.2f, Z - o - .001f);
    box(HX + o, HX + o + 5, y - tall - 1, y, 1.2f, Z - o - .001f);
    float in = o + LEDGE; // the wall that rises from this terrace
    for (int k = 0; k < N; k++) {
      float half = u * .5f * (1 - (k + .02f) / N), y0 = y + k * STEP, y1 = y0 + STEP;
      for (int i = -4; i <= 4; i++) { float c = i * u + (t & 1) * u * .5f; // each tier sits half a flight along, so the zigzags interlock
        if (fabsf(c) > HX + o + .2f) continue;
        box(c - half, c + half, y0, y1, Z - in - .1f, Z - in + FLIGHT); }
      for (int i = 0; i < 5; i++) { float c = -1.1f - i * u - (t & 1) * u * .5f; if (c - u * .5f < Z - o - .3f) continue;
        box(-HX - in - .1f, -HX - in + FLIGHT, y0, y1, c - half, c + half);
        box(HX + in + .1f, HX + in - FLIGHT, y0, y1, c - half, c + half); }
    }
  }
  float y = base + TIERS * tall, o = TIERS * LEDGE;
  box(-HX - 5, HX + 5, y - tall - 1, y, Z - o, Z - o - 6);
  box(-HX - o, -HX - o - 5, y - tall - 1, y, 1.2f, Z - o); box(HX + o, HX + o + 5, y - tall - 1, y, 1.2f, Z - o);
  // Parapet along the top
  box(-HX - 5, HX + 5, y, y + .5f, Z - o - .5f, Z - o - .8f);
  // Steps from the viewer down into the water
  for (int k = 0; k < 9; k++) for (int j = -3; j <= 3; j++) {
    float w = 1.34f, off = (k & 1) * .5f * w; float x0 = j * w + off - w * .5f;
    float sag = .012f * hashf(k, j);
    box(x0 + .004f, x0 + w - .004f, -3.2f, -.50f - k * .13f - sag, .3f, -.40f - k * .42f);
  }
  box(-12, 12, -3.2f, 1.7f, .12f, 1.3f); // the wall you look out of (drawn separately, blocks light here)
}
static int hit(V o, V d, float *tb) {
  float ix = 1 / (fabsf(d.x) < 1e-7f ? 1e-7f : d.x), iy = 1 / (fabsf(d.y) < 1e-7f ? 1e-7f : d.y), iz = 1 / (fabsf(d.z) < 1e-7f ? 1e-7f : d.z);
  static _Thread_local float T[MAXB];
  for (int i = 0; i < nb; i++) {
    float a = (lo[0][i] - o.x) * ix, b = (hi[0][i] - o.x) * ix, c = (lo[1][i] - o.y) * iy, e = (hi[1][i] - o.y) * iy, f = (lo[2][i] - o.z) * iz, g = (hi[2][i] - o.z) * iz;
    float n = fmaxf(fmaxf(fminf(a, b), fminf(c, e)), fminf(f, g)), m = fminf(fminf(fmaxf(a, b), fmaxf(c, e)), fmaxf(f, g));
    T[i] = (m >= n && m > 0) ? fmaxf(n, 0) : 1e9f;
  }
  int k = -1; float t = 1e8f; for (int i = 0; i < nb; i++) if (T[i] < t) { t = T[i]; k = i; }
  *tb = t; return k;
}
static V SUN; static const float SC[3] = {9.6f, 7.2f, 4.7f}, AL[3] = {.56f, .385f, .245f};
static void sky(V d, float *c) { float h = fmaxf(d.y, 0); float g = fmaxf(0, d.x * SUN.x + d.y * SUN.y + d.z * SUN.z); g = powf(g, 6) * .9f;
  c[0] = .42f - .26f * h + g * .5f; c[1] = .47f - .19f * h + g * .4f; c[2] = .58f - .04f * h + g * .25f; }
static V cosine(V n, uint32_t *s) { float a = 6.2831853f * rnd(s), z = 2 * rnd(s) - 1, r = sqrtf(1 - z * z); V d = v(n.x + r * cosf(a), n.y + r * sinf(a), n.z + z); float l = sqrtf(d.x * d.x + d.y * d.y + d.z * d.z) + 1e-6f; return v(d.x / l, d.y / l, d.z / l); }
static void light(V p, V n, uint32_t *s, int rays, float *out) {
  out[0] = out[1] = out[2] = 0;
  for (int r = 0; r < rays; r++) {
    V o = v(p.x + n.x * .004f, p.y + n.y * .004f, p.z + n.z * .004f), m = n; float w[3] = {1, 1, 1};
    for (int b = 0; b < 3; b++) {
      V d = cosine(m, s); float t; int k = hit(o, d, &t); float tw = d.y < 0 ? (WATER - o.y) / d.y : 1e9f;
      if (k >= 0 && t < 1e-5f) break;
      if (k < 0 && tw > 1e7f) { float c[3]; sky(d, c); for (int i = 0; i < 3; i++) out[i] += w[i] * c[i]; break; }
      int water = tw < t && o.y > WATER; if (water) t = tw;
      V q = v(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
      if (water) { m = v(0, 1, 0); w[0] *= .10f; w[1] *= .16f; w[2] *= .12f; }
      else { float e = 1e9f; for (int a = 0; a < 3; a++) { float c = a == 0 ? q.x : a == 1 ? q.y : q.z, x = fabsf(c - lo[a][k]), y = fabsf(c - hi[a][k]);
          if (x < e) { e = x; m = v(a == 0 ? -1 : 0, a == 1 ? -1 : 0, a == 2 ? -1 : 0); } if (y < e) { e = y; m = v(a == 0, a == 1, a == 2); } }
        for (int i = 0; i < 3; i++) w[i] *= AL[i]; }
      o = v(q.x + m.x * .004f, q.y + m.y * .004f, q.z + m.z * .004f);
      float nl = m.x * SUN.x + m.y * SUN.y + m.z * SUN.z, ts;
      if (nl > 0 && hit(o, SUN, &ts) < 0) for (int i = 0; i < 3; i++) out[i] += w[i] * SC[i] * nl / 3.14159f;
    }
  }
  for (int i = 0; i < 3; i++) out[i] /= rays;
}
static float vh(int x, int y, int z) { uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffff) / 65535.f; }
static float noise(V p) { int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); float f = p.x - x, g = p.y - y, h = p.z - z; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h); float r = 0;
  for (int i = 0; i < 8; i++) r += vh(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2)) * ((i & 1) ? f : 1 - f) * (((i >> 1) & 1) ? g : 1 - g) * ((i >> 2) ? h : 1 - h); return r; }
typedef struct { V p, n; float t, c[3]; } Vert;
static Vert *vs; static uint32_t *is; static int nv, ni;
static int cuts(float L, float cell, float *out) { float b = fminf(.022f, L * .2f); int n = (int)ceilf((L - 2 * b) / cell); if (n < 1) n = 1; int k = 0; out[k++] = 0; for (int i = 0; i <= n; i++) out[k++] = b + (L - 2 * b) * i / n; out[k++] = L; return k; }
static void face(int b, int ax, int side) {
  int u = (ax + 1) % 3, w = (ax + 2) % 3; float a[3] = {lo[0][b], lo[1][b], lo[2][b]}, c[3] = {hi[0][b], hi[1][b], hi[2][b]};
  // Only what the window can show
  float L0 = lo[u][b], H0 = hi[u][b], L1 = lo[w][b], H1 = hi[w][b];
  float lim[3][2] = {{-9.2f, 9.2f}, {-2.3f, 9}, {-12.6f, .3f}};
  int cl0 = L0 < lim[u][0], ch0 = H0 > lim[u][1], cl1 = L1 < lim[w][0], ch1 = H1 > lim[w][1];
  L0 = fmaxf(L0, lim[u][0]); H0 = fminf(H0, lim[u][1]); L1 = fmaxf(L1, lim[w][0]); H1 = fminf(H1, lim[w][1]); if (H0 - L0 < .01f || H1 - L1 < .01f) return;
  float at = side ? c[ax] : a[ax]; float cx = (L0 + H0) / 2, mid[3]; mid[ax] = at; mid[u] = cx; mid[w] = (L1 + H1) / 2;
  float dist = sqrtf(mid[0] * mid[0] + mid[1] * mid[1] + mid[2] * mid[2]); float cell = dist < 3 ? .085f : .17f;
  static float U[4096], W[4096]; int n = cuts(H0 - L0, cell, U), m = cuts(H1 - L1, cell, W); int s0 = nv;
  for (int j = 0; j < m; j++) for (int i = 0; i < n; i++) {
    float p[3], q[3] = {0, 0, 0}; p[ax] = at; p[u] = L0 + U[i]; p[w] = L1 + W[j]; q[ax] = side ? 1 : -1;
    int e = 0; if (i == 0 && !cl0) q[u] = -1, e = 1; if (i == n - 1 && !ch0) q[u] = 1, e = 1; if (j == 0 && !cl1) q[w] = -1, e = 1; if (j == m - 1 && !ch1) q[w] = 1, e = 1;
    float l = sqrtf(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]); V P = v(p[0], p[1], p[2]), Q = v(q[0] / l, q[1] / l, q[2] / l);
    float chip = noise(v(P.x * 7 + b, P.y * 7, P.z * 7)), big = noise(v(P.x * 2.1f, P.y * 2.1f + b * 3, P.z * 2.1f));
    float d = .012f * (big - .5f) - (e ? .006f + .030f * chip * chip * chip : 0);
    Vert *o = &vs[nv++]; o->p = v(P.x + Q.x * d, P.y + Q.y * d, P.z + Q.z * d); o->n = Q; o->t = tint[b];
  }
  for (int j = 0; j + 1 < m; j++) for (int i = 0; i + 1 < n; i++) { uint32_t p = s0 + j * n + i, q = p + 1, r = p + n, s = r + 1;
    uint32_t A[6] = {p, q, s, p, s, r}; if (!side) { A[1] = s; A[2] = q; A[4] = r; A[5] = s; } memcpy(is + ni, A, 24); ni += 6; }
}
int main(int c, char **a) {
  float l = sqrtf(.60f * .60f + .66f * .66f + .52f * .52f); SUN = v(-.60f / l, .66f / l, .52f / l);
  build(); int all = nb; vs = malloc(sizeof(Vert) * 2000000); is = malloc(4 * 12000000);
  for (int b = 0; b < all - 1; b++) { face(b, 1, 1); face(b, 2, 1); if (hi[0][b] < 0 || (hi[0][b] - lo[0][b]) < 3) face(b, 0, 1); if (lo[0][b] > 0 || (hi[0][b] - lo[0][b]) < 3) face(b, 0, 0); if (hi[2][b] - lo[2][b] < 3) face(b, 2, 0); }
  fprintf(stderr, "boxes %d verts %d tris %d\n", nb, nv, ni / 3);
#pragma omp parallel for schedule(dynamic, 256)
  for (int i = 0; i < nv; i++) { uint32_t s = i * 2654435761u + 12345; V n = vs[i].n, p = vs[i].p; p = v(p.x + n.x * .02f, p.y + n.y * .02f, p.z + n.z * .02f); light(p, n, &s, 220, vs[i].c); }
  // Leave out what is buried inside other blocks
  char *lit = calloc(nv, 1);
  for (int pass = 0; pass < 2; pass++) { char *was = malloc(nv); for (int i = 0; i < nv; i++) was[i] = pass ? lit[i] : vs[i].c[1] > .003f;
    for (int i = 0; i < ni; i += 3) if (was[is[i]] | was[is[i + 1]] | was[is[i + 2]]) lit[is[i]] = lit[is[i + 1]] = lit[is[i + 2]] = 1; }
  int keep = 0; for (int i = 0; i < ni; i += 3) { if (lit[is[i]] | lit[is[i + 1]] | lit[is[i + 2]]) { memmove(is + keep, is + i, 12); keep += 3; } } ni = keep;
  int *map = malloc(4 * nv), n2 = 0; memset(map, -1, 4 * nv); Vert *out = malloc(sizeof(Vert) * nv);
  for (int i = 0; i < ni; i++) { if (map[is[i]] < 0) { map[is[i]] = n2; out[n2++] = vs[is[i]]; } is[i] = map[is[i]]; } vs = out; nv = n2;
  fprintf(stderr, "kept verts %d tris %d\n", nv, ni / 3);
  FILE *f = fopen(a[1], "wb"); uint32_t h[2] = {nv, ni}; fwrite(h, 4, 2, f);
  for (int i = 0; i < nv; i++) { int16_t p[4] = {lrintf(vs[i].p.x * 2500), lrintf(vs[i].p.y * 2500), lrintf(vs[i].p.z * 2500), 0}; fwrite(p, 2, 4, f); }
  for (int i = 0; i < nv; i++) { int8_t p[4] = {lrintf(vs[i].n.x * 127), lrintf(vs[i].n.y * 127), lrintf(vs[i].n.z * 127), 0}; fwrite(p, 1, 4, f); }
  for (int i = 0; i < nv; i++) { uint8_t p[4]; for (int k = 0; k < 3; k++) p[k] = fminf(255, sqrtf(vs[i].c[k] / 3.f) * 255); p[3] = fminf(255, vs[i].t * 200); fwrite(p, 1, 4, f); }
  fwrite(is, 4, ni, f); fclose(f); return 0;
}
