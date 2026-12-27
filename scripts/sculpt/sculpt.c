// Sculpts people and two-wheelers as blended solids, then skins each part with a mesh.
// gcc -O3 -march=native -ffast-math sculpt.c -o sculpt -lm && ./sculpt outdir
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V;
static inline V v(float x, float y, float z) { return (V){x, y, z}; }
static inline V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v(a.x * s, a.y * s, a.z * s); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { return mul(a, 1 / (len(a) + 1e-9f)); }
static inline V cross(V a, V b) { return v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V mix3(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float ss(float a, float b, float x) { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static inline float mn(float a, float b) { return a < b ? a : b; }
static inline float mx(float a, float b) { return a > b ? a : b; }
static inline float sm(float a, float b, float k) { float h = mx(k - fabsf(a - b), 0) / k; return mn(a, b) - h * h * k * .25f; }
static inline float sM(float a, float b, float k) { return -sm(-a, -b, k); }
static inline float ell(V p, V c, V r) { V q = sub(p, c); V a = v(q.x / r.x, q.y / r.y, q.z / r.z), b = v(a.x / r.x, a.y / r.y, a.z / r.z); float k0 = len(a), k1 = len(b); return k0 * (k0 - 1) / (k1 + 1e-6f); }
static inline float rc(V p, V a, V b, float r1, float r2) { V ba = sub(b, a), pa = sub(p, a); float h = cl(dot(pa, ba) / (dot(ba, ba) + 1e-9f), 0, 1); return len(sub(pa, mul(ba, h))) - (r1 + (r2 - r1) * h); }
static inline float rb(V p, V c, V h, float r) { V q = sub(p, c); q = v(fabsf(q.x) - h.x + r, fabsf(q.y) - h.y + r, fabsf(q.z) - h.z + r); V m = v(mx(q.x, 0), mx(q.y, 0), mx(q.z, 0)); return len(m) + mn(mx(q.x, mx(q.y, q.z)), 0) - r; }
static float hs(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffff) / 65535.f; }
static float ns(V p) { int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); float a = p.x - x, b = p.y - y, c = p.z - z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
#define H(i, j, k) hs(x + i, y + j, z + k)
  float t = (H(0,0,0) * (1 - a) + H(1,0,0) * a) * (1 - b) + (H(0,1,0) * (1 - a) + H(1,1,0) * a) * b, u = (H(0,0,1) * (1 - a) + H(1,0,1) * a) * (1 - b) + (H(0,1,1) * (1 - a) + H(1,1,1) * a) * b; return t * (1 - c) + u * c; }
static float key(float t, const float (*k)[4], int n, int c) { if (t <= k[0][0]) return k[0][c]; for (int i = 1; i < n; i++) if (t < k[i][0]) { float f = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); f = f * f * (3 - 2 * f); return k[i - 1][c] + (k[i][c] - k[i - 1][c]) * f; } return k[n - 1][c]; }

// ---------- people ----------
enum { SKIN = 0, LIPS, EYE, IRIS, HAIR, TOP, LEGS, SHOE, SOLE, BAG, STRAP, SCARF, PHONE, CUP, HELM, VISOR, BEARD, JACKET, PAINT = 20, TRIM, SEAT, SILVER, ENGINE, LAMP, TAIL, AMBER, PLATE, TYRE, DISC, STAND };
typedef struct { int her, top, hair, beard, bag, scarf, phone, cup, helm; int jac, wide; float yaw, pitch, fat, jaw, nose, mouth; V pel, lean; V kn[2], an[2], el[2], ha[2]; float toe[2], curl[2], fyaw[2]; float ht; int seed, sit; } Man;
static Man M;
static V HC, NB, SH[2], HP[2], HX, HY, HZ;
static V up(V o) { return add(M.pel, add(o, v(M.lean.x * o.y, 0, M.lean.z * o.y))); }
static void rig(void) {
  float w = M.her ? .128f : .163f;
  NB = up(v(0, .5, -.012)); HC = up(v(0, .65, .018));
  for (int i = 0; i < 2; i++) { float s = i ? 1 : -1; SH[i] = up(v(s * w, .422, -.012)); HP[i] = add(M.pel, v(s * .088f, -.02, 0)); }
  float a = M.yaw, b = M.pitch; HX = v(cosf(a), 0, -sinf(a)); HZ = v(sinf(a) * cosf(b), -sinf(b), cosf(a) * cosf(b)); HY = cross(HZ, HX);
}
static V hd(V p) { V q = sub(p, HC); return v(dot(q, HX), dot(q, HY), dot(q, HZ)); }
static float skull(V h) {
  float d = ell(h, v(0, .036, -.014), v(.075, .09, .095));
  d = sm(d, ell(h, v(0, -.042 - .006f * (M.jaw - 1) * 4, .02), v((M.her ? .0465f : .056f) * M.jaw, .068, .062)), .045);
  return d;
}
static float face(V h) {
  float ax = fabsf(h.x); V m = v(ax, h.y, h.z);
  float d = skull(h);
  d = sm(d, ell(m, v(.036, -.024, .052), v(.024, .022, .024)), .025);
  d = sm(d, ell(h, v(0, M.her ? -.089f : -.094f, .056), v(M.her ? .014f : .02f, .014, .016)), .03);
  d = sm(d, rc(m, v(.008, .031, .077), v(.044, .03, .063), M.her ? .006f : .0085f, .005), .018);
  d = -sm(-d, ell(m, v(.031, .011, .094), v(.018, .011, .017)), .014);
  d = sm(d, rc(h, v(0, .017, .081), v(0, -.021f + .02f * (M.nose - 1), (M.her ? .0885f : .092f) + .008f * M.nose), .0062, (M.her ? .0078f : .0095f) * (.6f + .4f * M.nose)), .013);
  d = sm(d, ell(m, v(.0095, -.026, .09), v(.0075, .006, .009)), .007);
  d = sm(d, ell(v(h.x, h.y - 13 * h.x * h.x, h.z), v(0, -.053, .076), v(.021f * M.mouth, .0085, .011)), .008);
  d = sm(d, ell(m, v(.077, -.002, -.008), v(.008, .029, .017)), .008);
  return d;
}
static float hand(V p, int i) {
  V w = M.ha[i], e = M.el[i], d = norm(sub(w, e)); float s = i ? 1 : -1;
  V o = v(s, 0, .35f); V n = norm(sub(o, mul(d, dot(o, d)))), f = cross(d, n); // n: back of hand, f: across the knuckles
  float c = M.curl[i]; V pc = add(w, mul(d, .045)); V q = sub(p, pc); V l = v(dot(q, d), dot(q, f), dot(q, n));
  float r = ell(l, v(0, 0, 0), v(.05, .037, .017));
  for (int k = 0; k < 4; k++) { float y = -.027f + k * .018f, L = .036f - fabsf(k - 1.5f) * .004f; V a = v(.036, y, 0), b = add(a, v(L * cosf(c), 0, -L * sinf(c))), g = add(b, v(L * .85f * cosf(c * 2.1f), 0, -L * .85f * sinf(c * 2.1f))); r = sm(r, mn(rc(l, a, b, .0088, .008), rc(l, b, g, .008, .0066)), .007); }
  float t = f.z > 0 ? 1 : -1; r = sm(r, mn(rc(l, v(-.02, t * .026f, -.004), v(.014, t * .047f, -.016), .012, .0095), rc(l, v(.014, t * .047f, -.016), v(.038, t * .046f, -.022), .0095, .0075)), .012);
  return r;
}
static float skin(V p) {
  float d = face(hd(p)); d = sm(d, rc(p, add(NB, v(0, -.03, 0)), add(HC, mul(HY, -.07)), M.her ? .04f : .056f, M.her ? .037f : .051f), .035);
  if (!M.her) d = sm(d, rc(p, add(NB, v(-.05, -.015, .0)), add(NB, v(.05, -.015, .0)), .035, .035), .04);
  for (int i = 0; i < 2; i++) { float a = M.her ? .031f : .043f; V m = mix3(M.el[i], M.ha[i], .32); float f = rc(p, mix3(SH[i], M.el[i], .3), M.el[i], a, a * .86f); f = sm(f, rc(p, M.el[i], m, a * .84f, a * .9f), .02); f = sm(f, rc(p, m, M.ha[i], a * .9f, a * .6f), .02); f = sm(f, hand(p, i), .018); d = mn(d, f); }
  if (M.top == 2) for (int i = 0; i < 2; i++) d = mn(d, rc(p, M.kn[i], M.an[i], .043, .029));
  for (int i = 0; i < 2; i++) d = mn(d, rc(p, mix3(M.kn[i], M.an[i], .8), add(M.an[i], v(0, -.03, 0)), .036, .036));
  return d;
}
static float lips(V p) { V h = hd(p); h.y -= 13 * h.x * h.x - .001f; return ell(h, v(0, -.053, .079), v(.0215f * M.mouth, .0072f * (.5f + .5f * M.mouth), .0098)); }
static float eye(V p) { V h = hd(p); h.x = fabsf(h.x); return ell(h, v(.031, .0095, .0745), v(.014, M.her ? .0084f : .0072f, .0107)); }
static float iris(V p) { V h = hd(p); h.x = fabsf(h.x); return mn(ell(h, v(.031, .0095, .081), v(.0064, .0066, .0049)), rc(h, v(.018, .0178, .0832), v(.0445, .0165, .0738), M.her ? .0019f : .0014f, .0012)); }
static float strands(V h, float f) { float a = atan2f(h.x, h.z + .02f); return .0016f * sinf(a * f + 4 * ns(mul(h, 16))) + .004f * (ns(v(a * 5, h.y * 7, 3)) - .5f); }
static float hair(V p) {
  V h = hd(p), m = v(fabsf(h.x), h.y, h.z); float d, g = strands(h, M.her ? 46 : 38);
  if (!M.her) {
    float vol = M.hair == 1 ? .024f : .013f;
    float tp = ss(-.02, .08, h.y); vol *= .25f + .75f * tp; d = ell(h, v(0, .042 + vol * .5f, -.018), v(.0775 + vol * .5f, .089 + vol, .097 + vol * .45f));
    if (M.hair == 1) d -= .008f * (ns(mul(h, 38)) - .4f) + .012f * ss(.02, .08, h.z) * ns(mul(h, 20));
    d = sM(d, -ell(h, v(0, -.045, .088), v(.079, .122, .064)), .008); d = mx(d, -(h.y + .052f - .45f * mx(-h.z - .02f, 0) * 0 + .35f * mx(h.z, 0)));
    d += g * .55f;
  } else {
    d = ell(h, v(0, .046, -.02), v(.087, .1, .106)); d = sM(d, -ell(h, v(0, -.036, .086), v(.0675, .115, .068)), .012);
    d += .004f * expf(-powf(h.x / .006f, 2)) * (h.z > -.03f);
    if (M.hair == 1) { V a = v(0, .035, -.105), b = v(.0, -.04, -.165), c = v(0, -.27, -.135); d = mx(d, -(h.y + .06f)); float t = sm(rc(h, a, b, .026, .036), rc(h, b, c, .036, .013), .03); d = sm(d, t, .012); }
    else if (M.hair == 2) { d = mx(d, -(h.y + .07f)); float t = 1e3; for (int k = 0; k < 9; k++) { float y = -.06f - k * .042f; t = sm(t, ell(h, v((k % 2 ? .009f : -.009f), y, -.1f + .012f * mn(k, 3) * -1), v(.027 - k * .0013f, .03, .024 - k * .001f)), .008); } d = sm(d, t, .02); }
    else { // loose, over the shoulders
      float w = .083f + .02f * ss(0, -.2f, h.y), y = cl(h.y, -.3f, .02f); V q = v(h.x / (w + .004f), (h.y - y) / .03f, (h.z + .062f + .02f * ss(-.1f, -.3f, h.y)) / (.04f)); float t = (powf(powf(fabsf(q.x), 2.6f) + powf(fabsf(q.z), 2.6f), 1 / 2.6f) - 1) * .036f; t = h.y < -.3f ? mx(t, len(v(0, h.y - y, 0)) - .0f + t) : t; t = mx(t, -.3f - .03f * ns(v(h.x * 60, 1, 1)) - h.y); t = mx(t, h.y - .04f); d = sm(d, t, .03);
      d = sm(d, rc(m, v(.072, .02, .012), v(.088, -.2, .03), .02, .009), .02);
    }
    d += g * .8f;
  }
  if (M.helm) d = mx(d, h.y + .05f);
  return d;
}
static float brow(V p) { V h = hd(p); h.x = fabsf(h.x); return rc(h, v(.015, .0345, .0875), v(.047, .035, .0705), M.her ? .0018f : .0033f, .0013); }
static float beard(V p) { V h = hd(p); float d = face(h) - .003f; d = mx(d, h.y + .034f - .85f * mx(fabsf(h.x) - .03f, 0)); d = mx(d, -ell(h, v(0, -.052, .092), v(.025, .0105, .03))); d = mx(d, -(ell(h, v(0, -.012, .09), v(.05, .032, .045)))); d = mn(d, mx(face(h) - .003f, mx(fabsf(h.y + .0385f + 5 * h.x * h.x) - .0045f, mx(fabsf(h.x) - .027f, -h.z)))); return mx(d, -(h.z - .012f)); }
static float ridge(V p) { float a = 1 - fabsf(2 * ns(p) - 1); return a * a; }
static float creases(V p, float amt) { float w = 1.3f * ns(v(p.x * 5 + M.seed, p.y * 4, p.z * 5)); V q = v(p.x * 9 + M.seed * 3.1f + p.y * 3.5f, p.y * 3.2f + w * 1.6f, p.z * 9); float a = ridge(q); return -amt * (.62f * a * a + .3f * ns(mul(q, .8f))); }
static float torso(V p, float hem, float puff) {
  V q = sub(p, M.pel); q.x -= M.lean.x * q.y; q.z -= M.lean.z * q.y; float y = q.y;
  static const float m[][4] = {{-.6f, .2f, .165f, 0}, {-.1f, .16f, .117f, 0}, {.06f, .146f, .108f, .005f}, {.18f, .142f, .104f, .004f}, {.33f, .17f, .118f, .006f}, {.41f, .152f, .104f, -.006f}, {.475f, .082f, .072f, -.014f}, {.53f, .056f, .055f, -.014f}};
  static const float f[][4] = {{-.62f, .225f, .175f, 0}, {-.3f, .183f, .138f, 0}, {-.08f, .156f, .112f, -.006f}, {.06f, .134f, .094f, 0}, {.17f, .108f, .08f, .002f}, {.32f, .126f, .092f, .008f}, {.4f, .115f, .08f, 0}, {.47f, .06f, .056f, -.012f}, {.53f, .042f, .044f, -.012f}};
  const float (*k)[4] = M.her ? f : m; int n = M.her ? 9 : 8; float w = key(y, k, n, 1) * M.fat + puff, dd = key(y, k, n, 2) * M.fat + puff, zc = key(y, k, n, 3);
  float r = powf(powf(fabsf(q.x) / w, 2.3f) + powf(fabsf(q.z - zc) / dd, 2.3f), 1 / 2.3f), d = (r - 1) * dd; 
  if (M.her) { V b = v(fabsf(q.x), q.y, q.z); d = sm(d, ell(b, v(.057, .312, .064), v(.05, .052, .042)), .05); }
  d = sM(d, hem - y, .012); return sM(d, y - .5f, .02);
}
static float legs(V p);
static float top(V p) {
  float hem = M.top == 1 ? -.44f : M.top == 2 ? -.4f : M.her ? -.07f : -.12f; if (M.sit && M.top) hem = -.12f; if (M.sit) hem = mx(hem, -.1f);
  float d = torso(p, hem, .006f + (M.top == 0 && !M.her ? .008f : 0)); int full = M.top == 3; float t = full ? 1 : M.her ? .62f : .72f, a = M.her ? .04f : .054f;
  for (int i = 0; i < 2; i++) { V e = full ? M.el[i] : mix3(SH[i], M.el[i], t); d = sm(d, rc(p, add(NB, v((i ? .04f : -.04f), -.022f, -.004f)), SH[i], .034, a * .96f), .05);
    float s = rc(p, SH[i], e, a, full ? (M.her ? .04f : .05f) : a * .98f + .004f); if (!full) { V dr = norm(sub(e, SH[i])); s = sM(s, dot(sub(p, e), dr) - .012f, .008f); } else { V m = mix3(M.el[i], M.ha[i], .82); s = sm(s, rc(p, e, m, M.her ? .039f : .048f, M.her ? .032f : .038f), .02); V dr = norm(sub(M.ha[i], M.el[i])); s = mx(s, -1e3f) ; float cut = dot(sub(p, m), dr) - .012f; if (len(sub(p, m)) < .09f) s = sM(s, cut, .008f); }
    d = sm(d, s, .05); }
  V q = sub(p, M.pel); float low = 1 - ss(.05, .3, q.y), arm = 1 - ss(.03f, .2f, mn(len(sub(p, M.el[0])), len(sub(p, M.el[1])))), pit = 1 - ss(.02, .14, mn(len(sub(p, add(SH[0], v(.02, -.09, .03)))), len(sub(p, add(SH[1], v(-.02, -.09, .03))))));
  d += creases(p, .0045f + .006f * low + .011f * arm + .009f * pit); 
  if (M.top == 1 && !M.sit) { float g = 1; for (int i = 0; i < 2; i++) g = mn(g, rc(p, HP[i], mix3(M.kn[i], M.an[i], .12), .098, .082)); g = sM(g, M.pel.y + hem - p.y, .01f); d = sm(d, g, .07); }
  if (M.top != 1 && M.top != 2) { V q2 = sub(p, M.pel); if (q2.y < .1f && q2.y > hem - .05f) { float g = sM(legs(p) - .009f, mx(hem - q2.y, q2.y - .06f), .008f); if (M.sit) g = sM(g, q2.z - .045f, .02f); d = sm(d, g, .02f); } }
  // Neckline
  V n = add(NB, v(0, .03, .035)); d = sM(d, -ell(p, n, v(M.her ? .068 : .062, .075, .062)), .008);
  if (M.top == 3) { V c = sub(p, add(NB, v(0, .012, .004))); float r = sqrtf(c.x * c.x * .85f + c.z * c.z) - .064f; float col = sqrtf(r * r + powf(mx(fabsf(c.y + .25f * c.z) - .02f, 0), 2)) - .007f; if (c.z > .045f) col = mx(col, .012f - fabsf(c.x)); d = mn(d, col); }
  return d;
}
static float jacket(V p) { int t = M.top; M.top = 3; float d = top(p) - .013f; M.top = t; V q = sub(p, M.pel); q.z -= M.lean.z * q.y; if (q.z > -.02f) d = sM(d, .045f + .07f * ss(.45f, .0f, q.y) - fabsf(q.x), .012f); V c = sub(p, add(NB, v(0, .004, -.004))); float r = sqrtf(c.x * c.x * .8f + c.z * c.z) - .072f; float col = sqrtf(r * r + powf(mx(fabsf(c.y + .35f * c.z) - .022f, 0), 2)) - .008f; if (c.z > .03f) col = mx(col, .035f - fabsf(c.x)); return mn(d, col); }
static float legs(V p) {
  int tight = M.top == 1; float th = M.her ? .072f : .088f, kn = tight ? .053f : M.wide ? .068f : M.her ? .049f : .062f, an = tight ? .036f : M.wide ? .082f : M.her ? .041f : .057f; if (M.top == 2) return 1;
  float d = ell(p, add(M.pel, v(0, -.015, M.her ? -.012 : -.004)), v((M.her ? .14f : .158f) * M.fat, .12, M.her ? .1f : .112f)); 
  for (int i = 0; i < 2; i++) { V m = mix3(HP[i], M.kn[i], .4); float l = rc(p, HP[i], m, th * 1.05f, th * .96f); l = sm(l, rc(p, m, M.kn[i], th * .96f, kn), .03); V c = add(mix3(M.kn[i], M.an[i], .33), v(0, 0, -.012)); l = sm(l, rc(p, M.kn[i], c, kn, kn * .98f), .03); l = sm(l, rc(p, c, M.an[i], kn * .98f, an), .03);
    float a = 1 - ss(.02, .2, len(sub(p, M.kn[i]))), b = 1 - ss(.0, .17, len(sub(p, M.an[i]))); V dr = norm(sub(M.an[i], M.kn[i])); float t = dot(sub(p, M.an[i]), dr);
    l += -(tight ? .003f : .011f) * b * (.5f + .5f * sinf(t * 150 + 5 * ns(mul(p, 14)))) - .006f * a * ridge(v(p.x * 8, p.y * 26, p.z * 8)); d = sm(d, l, i ? .035f : .05f); l = 0; }
  d += creases(p, tight ? .002f : .0055f); for (int i = 0; i < 2; i++) { V dr = norm(sub(M.an[i], M.kn[i])); if (len(sub(p, M.an[i])) < .16f) d = sM(d, dot(sub(p, M.an[i]), dr) - (tight ? -.01f : .028f), .008f); }
  return sM(d, p.y - M.pel.y - .085f, .01f);
}
static V ft(V p, int i) { V q = sub(p, M.an[i]); float a = M.fyaw[i], b = M.toe[i]; V r = v(q.x * cosf(a) - q.z * sinf(a), q.y, q.x * sinf(a) + q.z * cosf(a)); return v(r.x, r.y * cosf(b) + r.z * sinf(b), -r.y * sinf(b) + r.z * cosf(b)); }
static float shoe(V p) { float d = 1; for (int i = 0; i < 2; i++) { V q = ft(p, i); float s = rc(q, v(0, -.038, -.032), v(0, -.052, .1), .04, .033); s = sm(s, ell(q, v((i ? 1 : -1) * -.004f, -.052, .108), v(.042, .03, .052)), .02); s = sm(s, rc(q, v(0, .0, -.008), v(0, -.03, .02), .038, .036), .03); s = sM(s, -.068f - q.y, .006f); s = sM(s, q.y - .012f + .1f * q.z, .008f); s += .0022f * (sinf(q.z * 260) > .3f && q.z > .025f && q.z < .085f && fabsf(q.x) < .02f && q.y > -.045f ? -1 : 0); d = mn(d, s); } return d; }
static float sole(V p) { float d = 1; for (int i = 0; i < 2; i++) { V q = ft(p, i); float t = cl((q.z + .06f) / .19f, 0, 1), w = .035f + .011f * ss(.4f, .85f, t); V a = v(q.x, 0, q.z - cl(q.z, -.036f, .115f)); float s = len(v(a.x * (.041f / w), 0, a.z)) - .042f; s = sM(s, fabsf(q.y + .072f) - .013f, .006f); d = mn(d, s); } return d; }
static float bag(V p) {
  V q = sub(p, M.pel); q.x -= M.lean.x * q.y; q.z -= M.lean.z * q.y;
  if (M.bag == 1) { float d = rb(q, v(0, .27, -.195), v(.142, .215, .078), .06); d = sm(d, rb(q, v(0, .18, -.275), v(.108, .1, .034), .03), .012); d += .003f * expf(-powf((q.y - .35f) / .004f, 2)) + creases(p, .004); return mn(d, rc(q, v(-.03, .49, -.19), v(.03, .49, -.19), .008, .008)); }
  float d = rb(q, v(-.185, -.06, -.07), v(.035, .085, .11), .03); return d + creases(p, .003); }
static float strap(V p) { V q = sub(p, M.pel); q.z -= M.lean.z * q.y; float t = fabsf(top(p) - .003f) - .0055f; if (M.bag == 1) return mx(t, mx(fabsf(fabsf(q.x) - .092f - .03f * ss(.3, .12, q.y)) - .019f, .14f - q.y)); return mx(t, mx(fabsf(dot(sub(q, v(-.02, .22, 0)), norm(v(.62, -.78, 0)))) - .013f, mx(q.y - .5f, -.02f - q.y))); }
static float scarf(V p) { V q = sub(p, M.pel); float b = top(p), d; V c = sub(p, add(NB, v(0, .0, .01))); float r = sqrtf(c.x * c.x * .6f + c.z * c.z) - .068f; d = sqrtf(r * r + powf(c.y + .5f * c.z, 2) * .4f) - .017f; for (int i = 0; i < 2; i++) { float s = i ? 1 : -1, x = s * (.07f + .03f * (.4f - q.y)), end = i ? -.3f : -.24f; float t = mx(fabsf(b - .008f - .004f * sinf((q.x - x) * 150)) - .0055f, fabsf(q.x - x - .008f * sinf(q.y * 7 + s)) - .05f - .012f * (.4f - q.y)); t = mx(t, mx(end - q.y, q.y - .46f)); t = mx(t, .015f - q.z); d = sm(d, t, .02); } return d; }
static float phone(V p) { V w = M.ha[1], d = norm(sub(w, M.el[1])); V c = add(w, add(mul(d, .06), v(-.012, .035, .0))); V q = sub(p, c); float a = .75f; V l = v(q.x, q.y * cosf(a) + q.z * sinf(a), -q.y * sinf(a) + q.z * cosf(a)); return rb(l, v(0, 0, 0), v(.037, .076, .0045), .004); }
static float cup(V p) { V c = add(M.ha[1], add(mul(norm(sub(M.ha[1], M.el[1])), .06), v(-.018, .012, .012))); V q = sub(p, c); float r = sqrtf(q.x * q.x + q.z * q.z) - (.026f + .12f * q.y); return sM(r, fabsf(q.y) - .04f, .003f); }
static float helm(V p) { V h = hd(p); float d = ell(h, v(0, .03, -.012), v(.125, .138, .15)); d = sm(d, ell(h, v(0, -.045, -.005), v(.115, .085, .135)), .05); d = sM(d, -.108f - h.y - .15f * h.z, .012f); return sM(d, -rb(h, v(0, -.004, .13), v(.098, .052, .1), .04), .01f); }
static float visor(V p) { V h = hd(p); float d = ell(h, v(0, .028, -.012), v(.121, .134, .147)); return mx(d, rb(h, v(0, -.004, .13), v(.106, .058, .13), .03)); }

// ---------- two-wheelers ----------
static float loft(V p, const float (*k)[4], int n, float e, float z0, float z1, float k0) { float z = p.z, y = key(z, k, n, 1), h = key(z, k, n, 2), w = key(z, k, n, 3); float r = powf(powf(fabsf(p.x) / w, e) + powf(fabsf(p.y - y) / h, e), 1 / e); return sM((r - 1) * mn(h, w), mx(z0 - z, z - z1), k0); }
static float cyl(V p, V c, float r, float hw, float k) { float q = hypotf(p.y - c.y, p.z - c.z) - r; return sM(q, fabsf(p.x - c.x) - hw, k); }
static float tor(V p, V c, float R, float rx, float rr) { float q = hypotf(p.y - c.y, p.z - c.z) - R; return (hypotf((p.x - c.x) / rx, q / rr) - 1) * mn(rx, rr); }
static float SY = .235f, SF = .64f, SB = -.57f;
static float shield(V p, float t, float o, float in) { float u = (p.y - .34f) / .64f, zc = .545f - .235f * u + .05f * u * u; float w = (u < .55f ? .175f + .05f * ss(0, .55f, u) : .225f - .085f * ss(.55f, 1, u)) - in; float d = fabsf(p.z - o - (zc - 1.9f * p.x * p.x)) * .93f - t; d = sM(d, fabsf(p.x) - w, .02f); return sM(d, mx(.36f + in - p.y, p.y - .985f + in), .03f); }
static float sPaint(V p) {
  static const float k[][4] = {{-.9f, .735f, .03f, .05f}, {-.84f, .72f, .075f, .115f}, {-.68f, .675f, .122f, .172f}, {-.42f, .61f, .175f, .2f}, {-.2f, .575f, .2f, .188f}, {-.05f, .55f, .2f, .15f}, {.02f, .53f, .17f, .12f}};
  float d = loft(p, k, 7, 2.7, -.9, .01, .05); d = sM(d, -(cyl(p, v(0, SY, SB), .31, .5, .03)), .02); float ln = p.y - (.63f - .18f * (p.z + .4f)); d += .0055f * expf(-powf(ln / .006f, 2)); d = sm(d, d + .012f * ss(.0f, .03f, -ln) * ss(-.2f, -.05f, ln), .001f);
  float a = shield(p, .017, 0, 0); a = sm(a, ell(p, v(0, .7, .435), v(.075, .24, .07)), .06); a += .004f * expf(-powf((fabsf(p.x) - .085f) / .005f, 2)); d = mn(d, a);
  float q = hypotf(p.y - SY, p.z - SF), an = atan2f(p.y - SY, p.z - SF); float m = fabsf(q - .272f + 2.2f * p.x * p.x) - .008f; m = sM(m, fabsf(p.x) - .068f, .012f); m = sM(m, (an < -1.7f ? 1 : mx(.42f - an, an - 2.7f)) * .27f, .02f); d = mn(d, m);
  float c = ell(p, v(0, 1.0, .335), v(.13, .085, .1)); V s = v(fabsf(p.x), p.y, p.z); c = sm(c, rc(s, v(.08, 1.015, .32), v(.2, 1.035, .265), .05, .028), .05); return mn(d, c); }
static float sTrim(V p) { V s = v(fabsf(p.x), p.y, p.z); float d = rb(p, v(0, .315, .19), v(.15, .035, .25), .025); d += .003f * (sinf(p.x * 200) > 0 && p.y > .34f); d = mn(d, shield(p, .014, -.036, .012)); d = mn(d, rb(p, v(0, .42, -.02), v(.13, .12, .035), .03));
  d = mn(d, rc(s, v(.055, SY, SF), v(.055, .42, .56), .021, .023)); d = mn(d, rc(p, v(0, .42, .55), v(0, 1.0, .33), .03, .03)); d = mn(d, rc(s, v(.2, 1.035, .262), v(.335, 1.04, .235), .018, .0185)); d = mn(d, rc(s, v(.16, 1.03, .315), v(.31, 1.03, .3), .006, .005));
  d = mn(d, rc(s, v(.17, 1.05, .27), v(.235, 1.2, .29), .0065, .006)); d = mn(d, ell(s, v(.255, 1.245, .288), v(.062, .043, .017))); d = mn(d, rb(p, v(0, .56, -.86), v(.075, .1, .02), .015)); d = mn(d, rb(p, v(0, .4, -.42), v(.12, .07, .2), .04)); return mn(d, mx(ell(p, v(0, 1.06, .29), v(.085, .03, .05)), -p.z + .2f)); }
static float sSeat(V p) { static const float k[][4] = {{-.68f, .85f, .035f, .115f}, {-.45f, .855f, .055f, .145f}, {-.3f, .828f, .052f, .14f}, {-.1f, .815f, .05f, .125f}, {.02f, .8f, .035f, .08f}}; float d = loft(p, k, 5, 3, -.7, .03, .04); d += .0022f * expf(-powf((fabsf(p.x) - .1f) / .004f, 2)) + .002f * (sinf(p.z * 120) * .5f + .5f) * (fabsf(p.x) < .095f); return d; }
static float wheelM(V p, float r, float zf, float zb, int part, float tw) { float d = 1; for (int i = 0; i < 2; i++) { V c = v(0, r, i ? zf : zb); if (part == 0) { float t = tor(p, c, r - tw * .85f, tw, tw * .92f); float a = atan2f(p.y - c.y, p.z - c.z); t += .0022f * (sinf(a * 46 + 60 * fabsf(p.x)) > .5f && hypotf(p.y - c.y, p.z - c.z) > r - tw * .35f); d = mn(d, t); } else if (part == 1) { float R = r - tw * 1.72f; float q = hypotf(p.y - c.y, p.z - c.z); float t = sM(fabsf(q - R) - .012f, fabsf(p.x) - tw * .8f, .006f); float a = atan2f(p.y - c.y, p.z - c.z), st = 6.28318f / 5; a = a - st * floorf(a / st + .5f); V l = v(p.x, q * sinf(a), q * cosf(a)); t = sm(t, rb(l, v(0, 0, R * .55f), v(.013, .016, R * .5f), .008), .012); t = sm(t, cyl(p, c, .042, .045, .01), .012); d = mn(d, t); } else { float q = hypotf(p.y - c.y, p.z - c.z); d = mn(d, sM(mx(q - r * .36f, r * .18f - q), fabsf(p.x - .052f) - .003f, .002f)); } } return d; }
static float sEng(V p) { float d = ell(p, v(-.115, .27, -.4), v(.05, .085, .27)); d = mn(d, rc(p, v(.13, .285, -.25), v(.165, .37, -.8), .04, .056)); d += .003f * (sinf(p.z * 170) > .6f && p.x < -.1f); return mn(d, rb(p, v(0, .3, -.3), v(.1, .07, .15), .03)); }
static float sSil(V p) { V s = v(fabsf(p.x), p.y, p.z); float d = mx(ell(p, v(.158, .35, -.58), v(.071, .066, .17)), .178f - p.x); d = mn(d, mn(rc(s, v(.13, .84, -.5), v(.11, .885, -.8), .011, .011), rc(s, v(.11, .885, -.8), v(0, .895, -.86), .011, .011))); return d; }
static float sStand(V p) { return rc(p, v(-.1, .25, -.1), v(-.2, .02, -.04), .011, .011); }
static float sLamp(V p) { float d = ell(p, v(0, .995, .405), v(.088, .048, .04)); return d; }
static float sTail(V p) { return ell(p, v(0, .715, -.873), v(.085, .032, .035)); }
static float sAmb(V p) { V s = v(fabsf(p.x), p.y, p.z); return mn(ell(s, v(.112, .725, -.845), v(.032, .024, .04)), ell(s, v(.125, .76, .405), v(.032, .022, .025))); }
static float sPlate(V p) { V q = sub(p, v(0, .53, -.9)); float a = .35f; return rb(v(q.x, q.y * cosf(a) - q.z * sinf(a), q.y * sinf(a) + q.z * cosf(a)), v(0, 0, 0), v(.1, .055, .004), .003); }
// a plain 150 cc commuter with a round lamp
#define BR .305f
#define BF .69f
#define BB -.63f
static float bPaint(V p) { static const float k[][4] = {{-.1f, .83f, .06f, .07f}, {.02f, .855f, .1f, .115f}, {.2f, .885f, .118f, .15f}, {.34f, .895f, .1f, .13f}, {.42f, .88f, .05f, .07f}}; float d = loft(p, k, 5, 2.35, -.12, .43, .05); V s = v(fabsf(p.x), p.y, p.z); d += .005f * ss(.05f, .0f, fabsf(p.y - .87f)) * ss(.1, .12, s.x);
  d = mn(d, rb(v(s.x, s.y + .35f * (s.z + .2f), s.z), v(.1, .655, -.24), v(.032, .095, .15), .028)); d = mn(d, rb(p, v(0, .8, -.75), v(.085, .045, .13), .035)); for (int i = 0; i < 2; i++) { float zz = i ? BF : BB, q = hypotf(p.y - BR, p.z - zz), a = atan2f(p.y - BR, p.z - zz); float m = sM(fabsf(q - .335f + 1.6f * p.x * p.x) - .006f, fabsf(p.x) - .06f, .01f); float lo = i ? .55f : .7f, hi = i ? 2.7f : 2.6f; m = sM(m, mx(lo - a, a - hi) * .33f, .015f); d = mn(d, m); } return d; }
static float bTrim(V p) { V s = v(fabsf(p.x), p.y, p.z); float d = rc(p, v(0, .92, .4), v(0, .42, .33), .024, .022); d = mn(d, rc(s, v(.02, .4, .33), v(.075, .33, -.12), .018, .018)); d = mn(d, rc(p, v(0, .76, -.8), v(0, .82, .3), .025, .025)); d = mn(d, rc(s, v(.1, .33, -.08), v(.1, BR, BB), .018, .02)); d = mn(d, rc(s, v(.29, 1.075, .3), v(.405, 1.06, .24), .018, .018)); d = mn(d, rc(s, v(.2, 1.1, .36), v(.26, 1.25, .37), .006, .006)); d = mn(d, ell(s, v(.285, 1.3, .365), v(.06, .042, .016))); d = mn(d, rb(p, v(0, .68, -.93), v(.07, .12, .02), .015)); d = mn(d, rc(s, v(.1, .33, .02), v(.24, .33, .03), .014, .018)); return mn(d, rc(p, v(-.115, .4, -.1), v(-.115, .33, BB), .035, .04)); }
static float bSeat(V p) { static const float k[][4] = {{-.82f, .885f, .035f, .09f}, {-.55f, .88f, .055f, .135f}, {-.3f, .845f, .052f, .14f}, {-.1f, .85f, .045f, .1f}, {0, .86f, .03f, .07f}}; float d = loft(p, k, 5, 3, -.84, .0, .04); return d + .002f * (sinf(p.z * 130) * .5f + .5f) * (fabsf(p.x) < .1f); }
static float bEng(V p) { float d = ell(p, v(0, .38, .06), v(.13, .12, .19)); d = sm(d, cyl(p, v(0, .38, .1), .095, .14, .02), .02); V q = sub(p, v(0, .6, .13)); float f = .018f * (sinf(p.y * 300) > 0 ? 1 : 0); d = mn(d, rb(q, v(0, 0, 0), v(.088 + f * .6f, .13, .088 + f), .012)); return d; }
static float bSil(V p) { V s = v(fabsf(p.x), p.y, p.z); float d = mn(rc(p, v(.05, .55, .22), v(.12, .3, .2), .02, .02), rc(p, v(.12, .3, .2), v(.15, .3, -.3), .022, .03)); d = mn(d, rc(p, v(.15, .3, -.3), v(.17, .38, -.86), .042, .05)); d = mn(d, rc(s, v(.085, BR, BF), v(.075, .98, .42), .024, .026)); d = mn(d, rc(s, v(.12, BR + .02f, BB), v(.12, .72, -.5), .024 + .004f * sinf(p.y * 260), .026)); d = mn(d, mn(rc(s, v(.03, 1.02, .4), v(.15, 1.08, .37), .012, .012), rc(s, v(.15, 1.08, .37), v(.3, 1.075, .3), .012, .012))); d = mn(d, rc(s, v(.1, .85, -.6), v(.07, .9, -.86), .01, .01)); d = mn(d, sM(ell(p, v(0, .95, .5), v(.092, .092, .1)), p.z - .545f, .005)); return d; }
static float bStand(V p) { return rc(p, v(-.1, .3, -.02), v(-.2, .02, .04), .012, .012); }
static float bLamp(V p) { return mx(ell(p, v(0, .95, .53), v(.082, .082, .035)), .53f - p.z); }
static float bTail(V p) { return ell(p, v(0, .815, -.885), v(.06, .032, .03)); }
static float bAmb(V p) { V s = v(fabsf(p.x), p.y, p.z); return mn(ell(s, v(.14, .78, -.83), v(.035, .022, .024)), ell(s, v(.17, .9, .45), v(.035, .022, .024))); }
static float bPlate(V p) { V q = sub(p, v(0, .63, -.972)); float a = .35f; return rb(v(q.x, q.y * cosf(a) - q.z * sinf(a), q.y * sinf(a) + q.z * cosf(a)), v(0, 0, 0), v(.1, .06, .004), .003); }
#define W(n, r, f, b, k, t) static float n(V p) { return wheelM(p, r, f, b, k, t); }
W(sTy, SY, SF, SB, 0, .05f) W(sRim, SY, SF, SB, 1, .05f) W(sDi, SY, SF, SB, 2, .05f) W(bTy, BR, BF, BB, 0, .047f) W(bRim, BR, BF, BB, 1, .047f) W(bDi, BR, BF, BB, 2, .047f)

// a small family hatchback
static float poly(float x, float y, const float (*v)[2], int n) { float d = 1e9, s = 1; for (int i = 0, j = n - 1; i < n; j = i++) { float ex = v[j][0] - v[i][0], ey = v[j][1] - v[i][1], wx = x - v[i][0], wy = y - v[i][1], t = cl((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t; d = mn(d, bx * bx + by * by); int a = y >= v[i][1], b = y < v[j][1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * sqrtf(d); }
static float carBody(V p) {
  static const float k[][2] = {{-1.80f, .30f}, {-1.86f, .60f}, {-1.84f, .95f}, {-1.74f, 1.08f}, {-1.52f, 1.42f}, {-1.15f, 1.49f}, {-.1f, 1.5f}, {.3f, 1.42f}, {.98f, 1.0f}, {1.62f, .88f}, {1.84f, .70f}, {1.88f, .42f}, {1.78f, .28f}};
  float w = .80f - .21f * ss(.92f, 1.5f, p.y) - .05f * ss(.5f, .25f, p.y) - .16f * powf(cl(fabsf(p.z) - 1.05f, 0, 1), 2) / .7f + .012f * expf(-powf((p.y - .86f) / .05f, 2));
  float d = sM(poly(p.z, p.y, k, 13) - .02f, (fabsf(p.x) - w) * .96f, .13f); float a = mn(hypotf(p.y - .3f, p.z - 1.16f), hypotf(p.y - .3f, p.z + 1.12f)) - .355f; d = sM(d, -mx(a, .5f - fabsf(p.x)), .02f);
  if (fabsf(p.x) > .55f && p.y > .38f && p.y < 1.4f) d += .006f * (expf(-powf((p.z - .62f + .1f * ss(.9f, .5f, p.y)) / .008f, 2)) + expf(-powf((p.z + .33f) / .008f, 2)) + (p.y < 1 ? expf(-powf((p.z + 1.02f) / .008f, 2)) : 0)); if (p.y < .4f) return d; return d + .005f * expf(-powf((p.z - .98f - .0f) / .008f, 2)) * (fabsf(p.x) < .7f); }
static float cPaint(V p) { V s = v(fabsf(p.x), p.y, p.z); float d = carBody(p); d = sm(d, ell(s, v(.86, 1.02, .66), v(.09, .062, .06)), .02); return mn(d, rb(s, v(.80, .88, .02), v(.012, .012, .085), .008)); }
static float cGlass(V p) { static const float k[][2] = {{-1.44f, 1.05f}, {-1.27f, 1.35f}, {-1.05f, 1.41f}, {-.1f, 1.42f}, {.24f, 1.35f}, {.74f, 1.04f}}; float b = carBody(p) - .005f, side = mx(poly(p.z, p.y, k, 6), .5f - fabsf(p.x)); side = mx(side, .035f - fabsf(p.z + .33f)); side = mx(side, .03f - fabsf(p.z + 1.02f)); float f = mx(mx(.02f + .3f - p.z, fabsf(p.x) - .60f + .1f * (p.y - 1)), mx(1.04f - p.y, p.y - 1.4f)), r = mx(mx(p.z + 1.42f, fabsf(p.x) - .55f), mx(1.1f - p.y, p.y - 1.4f)); return mx(b, mn(side, mn(f, r))); }
static float cTrim(V p) { float b = carBody(p) - .006f, z = fabsf(p.z); float g = rb(p, v(0, .56, 1.85), v(.42, .07, .2), .03), lo = mx(p.y - .36f, -1), bump = rb(p, v(0, .4, 1.85), v(.55, .06, .2), .03); float d = mx(b, mn(mn(g, bump), lo)); d = mn(d, mx(mx(p.y - .5f, .3f - p.y), mx(fabsf(p.x) - .6f, z - 1.7f)) ); return mn(d, rc(v(fabsf(p.x), p.y, p.z), v(.74, 1.0, .64), v(.8, 1.02, .64), .02, .02)); }
static float cLamp(V p) { V s = v(fabsf(p.x), p.y, p.z); return mx(carBody(p) - .007f, ell(s, v(.6, .745, 1.7), v(.19, .085, .3))); }
static float cTail(V p) { V s = v(fabsf(p.x), p.y, p.z); return mx(carBody(p) - .007f, rb(s, v(.68, .93, -1.8), v(.12, .15, .16), .05)); }
static float cPlate(V p) { return mn(rb(p, v(0, .72, -1.885), v(.25, .06, .012), .006), rb(p, v(0, .42, 1.895), v(.25, .06, .012), .006)); }
static float cWheel(V p, int part) { V q = v(fabsf(p.x) - .70f, p.y, p.z); return wheelM(q, .3f, 1.16f, -1.12f, part, part == 1 ? .062f : .085f); }
static float cTy(V p) { return cWheel(p, 0); } static float cRim(V p) { V q = v(fabsf(p.x) - .755f, p.y, p.z); return wheelM(q, .3f, 1.16f, -1.12f, 1, .058f); }

// ---------- skinning: surface nets ----------
static FILE *out; static int parts;
static void skinit(float (*f)(V), int mat, V lo, V hi, float h) {
  int nx = (hi.x - lo.x) / h + 2, ny = (hi.y - lo.y) / h + 2, nz = (hi.z - lo.z) / h + 2; size_t N = (size_t)nx * ny * nz; float *g = malloc(N * 4); int *id = malloc(N * 4);
#define I(i, j, k) ((size_t)(k) * nx * ny + (size_t)(j) * nx + (i))
  int st = 4; // skip blocks that are far from the surface
  for (int k0 = 0; k0 < nz; k0 += st) for (int j0 = 0; j0 < ny; j0 += st) for (int i0 = 0; i0 < nx; i0 += st) { V c = v(lo.x + (i0 + 1.5f) * h, lo.y + (j0 + 1.5f) * h, lo.z + (k0 + 1.5f) * h); float d = f(c); int far = fabsf(d) > h * 9 + .03f; for (int k = k0; k < k0 + st && k < nz; k++) for (int j = j0; j < j0 + st && j < ny; j++) for (int i = i0; i < i0 + st && i < nx; i++) g[I(i, j, k)] = far ? d : f(v(lo.x + i * h, lo.y + j * h, lo.z + k * h)); }
  float *P = malloc(1 << 20); int cap = (1 << 20) / 24, nv = 0; int *T = malloc(1 << 20), tc = (1 << 20) / 4, nt = 0;
  memset(id, 255, N * 4);
  for (int k = 0; k < nz - 1; k++) for (int j = 0; j < ny - 1; j++) for (int i = 0; i < nx - 1; i++) {
    float c[8]; int s = 0; for (int q = 0; q < 8; q++) { c[q] = g[I(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; s |= (c[q] < 0) << q; } if (!s || s == 255) continue;
    V a = v(0, 0, 0); int n = 0; for (int q = 0; q < 8; q++) for (int b = 1; b < 8; b <<= 1) if (!(q & b)) { int r = q | b; if ((c[q] < 0) != (c[r] < 0)) { float t = c[q] / (c[q] - c[r]); a = add(a, v((q & 1) + (b == 1) * t, ((q >> 1) & 1) + (b == 2) * t, (q >> 2) + (b == 4) * t)); n++; } }
    a = v(lo.x + (i + a.x / n) * h, lo.y + (j + a.y / n) * h, lo.z + (k + a.z / n) * h); float e = h * .35f; V nn = v(0, 1, 0);
    for (int it = 0; it < 2; it++) { V G = v(f(v(a.x + e, a.y, a.z)) - f(v(a.x - e, a.y, a.z)), f(v(a.x, a.y + e, a.z)) - f(v(a.x, a.y - e, a.z)), f(v(a.x, a.y, a.z + e)) - f(v(a.x, a.y, a.z - e))); float L = len(G); if (L < 1e-7f) break; nn = mul(G, 1 / L); float d = f(a) * 2 * e / L; a = sub(a, mul(nn, cl(d, -h * .6f, h * .6f))); }
    if (nv == cap) { cap *= 2; P = realloc(P, cap * 24); } memcpy(P + nv * 6, &a, 12); memcpy(P + nv * 6 + 3, &nn, 12); id[I(i, j, k)] = nv++; }
  for (int k = 1; k < nz - 1; k++) for (int j = 1; j < ny - 1; j++) for (int i = 1; i < nx - 1; i++) { int s = g[I(i, j, k)] < 0;
    for (int a = 0; a < 3; a++) { int o = g[I(i + (a == 0), j + (a == 1), k + (a == 2))] < 0; if (o == s) continue; int q[4]; 
      if (a == 0) { q[0] = id[I(i, j - 1, k - 1)]; q[1] = id[I(i, j, k - 1)]; q[2] = id[I(i, j, k)]; q[3] = id[I(i, j - 1, k)]; } else if (a == 1) { q[0] = id[I(i - 1, j, k - 1)]; q[1] = id[I(i - 1, j, k)]; q[2] = id[I(i, j, k)]; q[3] = id[I(i, j, k - 1)]; } else { q[0] = id[I(i - 1, j - 1, k)]; q[1] = id[I(i, j - 1, k)]; q[2] = id[I(i, j, k)]; q[3] = id[I(i - 1, j, k)]; }
      if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[3] < 0) continue; if (nt + 6 > tc) { tc *= 2; T = realloc(T, tc * 4); } int t[6] = {q[0], q[1], q[2], q[0], q[2], q[3]}; if (!s) { int x = t[1]; t[1] = t[2]; t[2] = x; x = t[4]; t[4] = t[5]; t[5] = x; } memcpy(T + nt, t, 24); nt += 6; } }
  if (nt) { int hd[3] = {mat, nv, nt}; fwrite(hd, 4, 3, out); fwrite(P, 24, nv, out); fwrite(T, 4, nt, out); parts++; }
  free(P); free(T); free(g); free(id);
}
static V bmin(V a, V b) { return v(mn(a.x, b.x), mn(a.y, b.y), mn(a.z, b.z)); } static V bmax(V a, V b) { return v(mx(a.x, b.x), mx(a.y, b.y), mx(a.z, b.z)); }
static void begin(const char *dir, const char *n) { char f[256]; snprintf(f, 256, "%s/%s.part", dir, n); out = fopen(f, "wb"); parts = 0; } static void end(void) { fclose(out); }
static void man(const char *dir, const char *name) {
  rig(); begin(dir, name); V lo = M.pel, hi = M.pel; for (int i = 0; i < 2; i++) { V a[4] = {M.kn[i], M.an[i], M.el[i], M.ha[i]}; for (int k = 0; k < 4; k++) { lo = bmin(lo, a[k]); hi = bmax(hi, a[k]); } lo = bmin(lo, SH[i]); hi = bmax(hi, SH[i]); }
  V e = v(.2, .2, .2); V L = sub(lo, e), U = add(hi, e), hl = sub(HC, v(.15, .16, .16)), hh = add(HC, v(.15, .19, .16));
  V cut = v(U.x, HC.y - .1f, U.z);
  static float (*body)(V); body = skin; skinit(skin, SKIN, hl, hh, .0036); skinit(skin, SKIN, L, v(cut.x, HC.y - .155f, cut.z), .0062);
  if (!M.helm || 1) { skinit(lips, LIPS, hl, hh, .0022); skinit(eye, EYE, hl, hh, .0022); skinit(iris, IRIS, hl, hh, .0016); skinit(brow, HAIR, hl, hh, .0016); }
  skinit(hair, HAIR, sub(HC, v(.17, .45, .22)), hh, .0048); if (M.beard) skinit(beard, BEARD, hl, hh, .0036);
  skinit(top, TOP, L, add(U, v(0, .1, 0)), .0066); if (M.jac) skinit(jacket, JACKET, L, add(U, v(0, .1, 0)), .0066); skinit(legs, LEGS, L, v(U.x, M.pel.y + .15f, U.z), .0072); skinit(shoe, SHOE, L, U, .0058); skinit(sole, SOLE, L, U, .006);
  if (M.bag) { skinit(bag, BAG, sub(L, v(.1, 0, .2)), add(U, v(0, .1, 0)), .0075); skinit(strap, STRAP, L, add(U, v(0, .1, 0)), .0065); } if (M.scarf) skinit(scarf, SCARF, L, add(U, v(0, .1, 0)), .0066);
  if (M.phone) skinit(phone, PHONE, sub(M.ha[1], e), add(M.ha[1], e), .004); if (M.cup) skinit(cup, CUP, sub(M.ha[1], e), add(M.ha[1], e), .0045);
  if (M.helm) { skinit(helm, HELM, sub(HC, e), add(HC, e), .0065); skinit(visor, VISOR, sub(HC, e), add(HC, e), .0065); }
  end(); }
static float R(int n) { return hs(n, 17, 5); }
static int idx;
static void pose(int kind, int her, int s) { // 0 walk 1 stand 2 chat 3 phone 4 sit 5 chai 6 ride scooter 7 pillion 8 ride motorcycle
  memset(&M, 0, sizeof M); M.her = her; M.seed = s; M.fat = .95f + .14f * R(s); M.jaw = .92f + .17f * R(s + 40); M.nose = .75f + .5f * R(s + 50); M.mouth = .88f + .26f * R(s + 60); M.pel = v(0, .93, 0); M.lean = v(0, 0, .02); M.yaw = (R(s + 1) - .5f) * .7f; M.pitch = .04f; M.hair = s % 3; M.beard = !her && s % 2 == 0; if (her) { static const int O[8] = {0, 4, 2, 3, 5, 6, 2, 1}; int o = O[idx % 8]; M.top = o == 1 ? 1 : o == 2 ? 2 : o == 3 ? 3 : 0; M.jac = o == 4 || o == 6; M.wide = o == 5 || o == 6; } else { M.top = s % 2 ? 3 : 0; M.jac = !M.top && idx % 3 == 1; } M.scarf = her && M.top == 1; if (!her) M.hair = s % 2; else M.hair = idx % 5 == 1 ? 1 : idx % 5 == 3 ? 2 : 0;
  for (int i = 0; i < 2; i++) { float x = i ? 1 : -1, w = (her ? .128f : .163f); M.fyaw[i] = x * .16f; M.curl[i] = .45f; V o = M.pel;
    M.kn[i] = v(x * .098f, .5, .022); M.an[i] = v(x * .108f, .085, -.015); M.el[i] = add(o, v(x * (w + .055f), .19, -.035)); M.ha[i] = add(o, v(x * (w + .045f), -.035, .045));
    if (kind == 0) { float f = x * (s % 2 ? 1 : -1), st = .2f; int fr = f > 0; M.kn[i] = v(x * .09f, fr ? .515 : .5, fr ? .17 : .035); M.an[i] = v(x * .085f, fr ? .11 : .15, fr ? st + .06f : -.24); M.toe[i] = fr ? -.22f : .62f; M.fyaw[i] = x * .06f; M.el[i] = add(o, v(x * (w + .045f), .2, -f * .11f - .03f)); M.ha[i] = add(o, v(x * (w + .02f), .0 + (f < 0 ? .05f : 0), -f * .17f + .05f)); M.pel.y = .915f; }
    if (kind == 1 || kind == 2) { int relax = i == (s & 1); if (relax) { M.kn[i] = v(x * .135f, .5, .075); M.an[i] = v(x * .165f, .085, .04); M.fyaw[i] = x * .42f; } }
    if (kind == 2) { int g = (s + i) % 4; if (g == 0) { M.el[i] = add(o, v(x * (w + .06f), .2, .04)); M.ha[i] = add(o, v(x * (w - .02f), .33, .24)); M.curl[i] = .25f; } if (g == 1) { M.el[i] = add(o, v(x * (w + .075f), .21, -.05)); M.ha[i] = add(o, v(x * (w - .015f), .0, .075)); M.curl[i] = 1; } if (g == 2) { M.el[i] = add(o, v(x * (w + .045f), .2, .03)); M.ha[i] = add(o, v(x * .02f, .2, .19)); } }
    if (kind == 3) { M.el[i] = add(o, v(x * (w + .03f), .2, .03)); M.ha[i] = i ? add(o, v(.085, .3, .22)) : add(o, v(-(w + .03f), -.02, .07)); M.curl[i] = .8f; M.pitch = .42f; M.yaw = -.05f; M.phone = 1; }
    if (kind == 5) { M.el[i] = i ? add(o, v(w + .04f, .19, .03)) : add(o, v(-(w + .06f), .2, -.05)); M.ha[i] = i ? add(o, v(.12, .37, .2)) : add(o, v(-(w - .02f), .0, .08)); M.curl[i] = 1.0f; M.cup = 1; }
    if (kind == 4) { M.sit = 1; o = M.pel = v(0, .915, 0); M.lean = v(0, 0, .08); M.kn[i] = v(x * .1f, .87, .4); M.an[i] = v(x * (.1f + .05f * R(s + i)), .45, .43 + .1f * (R(s + 3 + i) - .5f)); M.toe[i] = .15f; M.el[i] = add(o, v(x * (w + .05f), .2, .06)); M.ha[i] = (s + i) % 3 == 0 ? add(o, v(x * .06f, .27, .27)) : add(o, v(x * .1f, .055, .27)); M.curl[i] = .5f; }
    if (kind == 6 || kind == 8) { int b = kind == 8; M.sit = 1; o = M.pel = v(0, b ? .985 : .955, b ? -.25 : -.2); M.lean = v(0, 0, b ? .2 : .1); M.kn[i] = v(x * (b ? .2f : .13f), b ? .86 : .84, b ? .17 : .22); M.an[i] = v(x * (b ? .185f : .1f), b ? .42 : .44, b ? .0 : .16); M.ha[i] = b ? v(x * .345f, 1.08, .225) : v(x * .275f, 1.06, .205); M.el[i] = b ? v(x * .3f, 1.17, .02) : v(x * .275f, 1.14, .0); M.curl[i] = 1.25f; M.fyaw[i] = x * .1f; M.helm = 1; M.yaw = 0; M.pitch = .05f; }
    if (kind == 7) { M.sit = 1; o = M.pel = v(0, .985, -.52); M.lean = v(0, 0, .12); M.kn[i] = v(x * .24f, .88, -.14); M.an[i] = v(x * .23f, .45, -.3); M.toe[i] = .2f; M.el[i] = add(o, v(x * (w + .04f), .2, .06)); M.ha[i] = add(o, v(x * .15f, .13, .2)); M.curl[i] = .8f; } }
  if (kind < 4) M.bag = s % 4 == 1 ? 1 : her && s % 4 == 3 ? 2 : 0; if (kind == 7 && !her) M.bag = 1; if (kind == 8) { M.bag = 1; M.top = 3; } if (kind == 6 || kind == 7) { M.wide = 0; if (kind == 6) M.jac = 0; M.top = her ? 0 : s % 2 ? 3 : 0; M.scarf = 0; } if (kind == 4 && her) { M.scarf = 0; M.top = idx == 2 ? 3 : 0; M.jac = idx == 1; M.wide = 0; } if (kind == 8) M.jac = 0; if (M.bag == 1) { if (her) M.hair = 1; M.scarf = 0; } }
int main(int c, char **a) { const char *d = a[1]; const char *K[] = {"walk", "stand", "chat", "phone", "sit", "chai", "ride", "pillion", "moto"}; int N[][2] = {{3, 6}, {2, 4}, {4, 7}, {2, 2}, {3, 4}, {2, 2}, {2, 1}, {1, 2}, {1, 0}}; char n[64];
  if (c < 3 || a[2][0] == 'p') for (int k = 0; k < 9; k++) for (int h = 0; h < 2; h++) for (int i = 0; i < N[k][h]; i++) { idx = i + (k == 1 || k == 3 ? 3 : k == 5 ? 1 : k == 7 ? 1 : 0); if (k == 4) idx = i % 3; pose(k, h, k * 7 + i + h * 3); snprintf(n, 64, "%s_%c%d", K[k], h ? 'f' : 'm', i); man(d, n); }
  V l = v(-.45, -.02, -1.1), u = v(.45, 1.4, 1.05);
  begin(d, "scooter"); skinit(sPaint, PAINT, l, u, .0068); skinit(sTrim, TRIM, l, u, .0068); skinit(sSeat, SEAT, l, u, .007); skinit(sSil, SILVER, l, u, .0062); skinit(sRim, ENGINE, l, u, .0058); skinit(sEng, ENGINE, l, u, .0068); skinit(sLamp, LAMP, l, u, .006); skinit(sTail, TAIL, l, u, .005); skinit(sAmb, AMBER, l, u, .005); skinit(sPlate, PLATE, l, u, .005); skinit(sTy, TYRE, l, u, .0062); skinit(sDi, DISC, l, u, .005); skinit(sStand, STAND, l, u, .006); end();
  begin(d, "motorcycle"); skinit(bPaint, PAINT, l, u, .0066); skinit(bTrim, TRIM, l, u, .0066); skinit(bSeat, SEAT, l, u, .007); skinit(bSil, SILVER, l, u, .0062); skinit(bRim, ENGINE, l, u, .0058); skinit(bEng, ENGINE, l, u, .006); skinit(bLamp, LAMP, l, u, .006); skinit(bTail, TAIL, l, u, .005); skinit(bAmb, AMBER, l, u, .005); skinit(bPlate, PLATE, l, u, .005); skinit(bTy, TYRE, l, u, .0062); skinit(bDi, DISC, l, u, .005); skinit(bStand, STAND, l, u, .006); end();
  l = v(-1.02, -.02, -2.0); u = v(1.02, 1.62, 2.02); begin(d, "car"); skinit(cPaint, PAINT, l, u, .0135); skinit(cGlass, VISOR, l, u, .0135); skinit(cTrim, TRIM, l, u, .0135); skinit(cLamp, LAMP, l, u, .012); skinit(cTail, TAIL, l, u, .012); skinit(cPlate, PLATE, l, u, .0125); skinit(cTy, TYRE, l, u, .013); skinit(cRim, ENGINE, l, u, .012); end();
  return 0; }
