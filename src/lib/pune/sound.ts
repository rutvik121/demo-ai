/** Everything you hear, made in the browser. The street comes first; the bike is a low putter underneath that fades once you're cruising. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private soft!: BiquadFilterNode; private bike!: AudioBufferSourceNode; private eng!: GainNode; private cut!: BiquadFilterNode; private wind!: GainNode; private crowd!: GainNode; private birds = 0; private hush: Record<string, number> = {}; private push = 0; private then = 0; muted = false;
  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext()), sr = c.sampleRate, out = (this.out = c.createGain()); out.gain.value = this.muted ? 0 : 0.5; const lim = c.createDynamicsCompressor(); lim.threshold.value = -20; lim.ratio.value = 6; out.connect(lim).connect(c.destination);
    // Short sounds lose their sharp edge on the way out
    this.soft = c.createBiquadFilter(); this.soft.type = "lowpass"; this.soft.frequency.value = 2200; this.soft.Q.value = 0.3; this.soft.connect(out);
    // The engine: separate soft thumps, each a little different, so it putters and never hums one note
    const beat = Math.floor(sr / 17), n = 34, e = c.createBuffer(1, beat * n, sr), w = e.getChannelData(0); let q = 0;
    for (let k = 0; k < n; k++) { const amp = 0.75 + Math.random() * 0.25, at = k * beat + Math.floor((Math.random() - 0.5) * beat * 0.12), f = 62 + Math.random() * 8; for (let i = 0; i < beat * 1.6; i++) { const t = i / sr, j = (at + i + w.length) % w.length; q = q * 0.93 + (Math.random() * 2 - 1) * 0.07; w[j] += amp * Math.min(1, t / 0.004) * (Math.exp(-t * 34) * Math.sin(2 * Math.PI * f * t) + Math.exp(-t * 60) * q * 0.9); } }
    this.bike = c.createBufferSource(); this.bike.buffer = e; this.bike.loop = true; this.cut = c.createBiquadFilter(); this.cut.type = "lowpass"; this.cut.frequency.value = 200; this.cut.Q.value = 0.4; this.eng = c.createGain(); this.eng.gain.value = 0; this.bike.connect(this.cut).connect(this.eng).connect(out); this.bike.start();
    const len = sr * 4, b = c.createBuffer(1, len, sr), d = b.getChannelData(0); let p = 0; for (let i = 0; i < len; i++) { p = p * 0.96 + (Math.random() * 2 - 1) * 0.2; d[i] = p; } for (let i = 0; i < sr / 4; i++) { const k = i / (sr / 4); d[i] = d[i] * k + d[len - 1 - i] * (1 - k); }
    const noise = (f: number, res: number) => { const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; l.type = "bandpass"; l.frequency.value = f; l.Q.value = res; g.gain.value = 0; s.connect(l).connect(g).connect(out); s.start(0, Math.random() * 2); return g; };
    this.wind = noise(420, 0.5); this.crowd = noise(360, 0.9);
  }
  set(v: number, top: number, go: boolean, boost: boolean) {
    if (!this.c) return; const t = this.c.currentTime, k = Math.min(1.4, v / top), dt = Math.min(0.1, Math.max(0, t - this.then)); this.then = t;
    // Loudest while pulling away, then it drops back and leaves the street
    const work = boost ? 1 : go ? Math.max(0, 1 - k) : 0; this.push += (work - this.push) * Math.min(1, dt * (work > this.push ? 3 : 0.8));
    this.bike.playbackRate.setTargetAtTime(0.72 + 0.62 * k + (boost ? 0.12 : 0), t, 0.25); this.cut.frequency.setTargetAtTime(170 + 150 * k + 120 * this.push, t, 0.2);
    this.eng.gain.setTargetAtTime(0.1 + 0.16 * this.push, t, 0.25); this.wind.gain.setTargetAtTime(k * k * 0.16, t, 0.4); this.crowd.gain.setTargetAtTime(0.14, t, 0.8);
    if (t > this.birds) { if (this.birds) { const f = 1700 + Math.random() * 500, s = Math.random() * 1.6 - 0.8; for (let i = 0; i < 2 + Math.random() * 3; i++) this.tone(f, 0.09, 0.012, "sine", s, f * 1.25, i * 0.14); } this.birds = t + 4 + Math.random() * 7; }
  }
  /** False if this sound already played within the last so many seconds. */
  private ready(k: string, gap: number) { const t = this.c?.currentTime ?? 0; if (t < (this.hush[k] ?? -1)) return false; this.hush[k] = t + gap; return true; }
  private tone(f: number, len: number, g: number, type: OscillatorType = "sine", pan = 0, to = f, at = 0) {
    const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); p.pan.value = pan; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g * 3, t + 0.02); a.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(a).connect(p).connect(this.soft); o.start(t); o.stop(t + len + 0.02);
  }
  play(what: string, pan = 0) {
    if (what === "beep") this.tone(440, 0.22, 0.12); else if (what === "go") { this.tone(660, 0.5, 0.12); this.tone(880, 0.5, 0.05); }
    // Horns stay far off, and only one now and then
    else if (what === "horn") { if (!this.ready("horn", 9 + Math.random() * 8)) return; const f = 340 + Math.random() * 90; for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) { this.tone(f, 0.16, 0.022, "triangle", pan, f, i * 0.22); this.tone(f * 1.26, 0.16, 0.016, "triangle", pan, f * 1.26, i * 0.22); } }
    else if (what === "own") { if (!this.ready("own", 0.3)) return; this.tone(392, 0.26, 0.08, "triangle"); this.tone(494, 0.26, 0.06, "triangle"); }
    else if (what === "hit") { if (this.ready("hit", 0.6)) this.tone(120, 0.26, 0.3, "sine", 0, 45); } else if (what === "scrape") { if (this.ready("scrape", 0.7)) this.tone(170, 0.12, 0.05, "sine", pan * 0.5, 100); }
    else if (what === "near") { if (this.ready("near", 1.5)) this.tone(520, 0.18, 0.035, "sine", 0, 700); } else if (what === "chai") { this.tone(660, 0.2, 0.08); this.tone(990, 0.32, 0.07, "sine", 0, 990, 0.1); }
    else if (what === "done") [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.45, 0.09, "sine", 0, f, i * 0.15));
  }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.c.currentTime, 0.05); }
  quiet() { void this.c?.suspend(); } stop() { void this.c?.close(); this.c = undefined; }
}
