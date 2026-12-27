/** Everything you hear, made in the browser: engine, wind, crowd, horns. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private osc: OscillatorNode[] = []; private eng!: GainNode; private cut!: BiquadFilterNode; private wind!: GainNode; private crowd!: GainNode; muted = false;
  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext()), out = (this.out = c.createGain()); out.gain.value = this.muted ? 0 : 0.6; const lim = c.createDynamicsCompressor(); out.connect(lim).connect(c.destination);
    this.eng = c.createGain(); this.eng.gain.value = 0; this.cut = c.createBiquadFilter(); this.cut.type = "lowpass"; this.cut.frequency.value = 400; this.cut.Q.value = 2; this.cut.connect(this.eng).connect(out);
    for (const [t, d, g] of [["sawtooth", 1, 0.5], ["square", 0.5, 0.5], ["sawtooth", 1.012, 0.35]] as [OscillatorType, number, number][]) { const o = c.createOscillator(), a = c.createGain(); o.type = t; o.detune.value = 1200 * Math.log2(d); a.gain.value = g; o.connect(a).connect(this.cut); o.start(); this.osc.push(o); }
    const len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); let p = 0; for (let i = 0; i < len; i++) { p = p * 0.96 + (Math.random() * 2 - 1) * 0.2; d[i] = p; }
    const noise = (f: number, q: number) => { const s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; l.type = "bandpass"; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l).connect(g).connect(out); s.start(0, Math.random() * 2); return g; };
    this.wind = noise(900, 0.4); this.crowd = noise(480, 1.1);
  }
  set(v: number, top: number, go: boolean, boost: boolean) {
    if (!this.c) return; const t = this.c.currentTime, k = v / top, gear = Math.min(4, Math.floor(k * 4.6)), in_ = k * 4.6 - gear, f = 38 + 26 * in_ + gear * 9 + (boost ? 18 : 0);
    for (const o of this.osc) o.frequency.setTargetAtTime(f * 2, t, 0.06);
    this.cut.frequency.setTargetAtTime(260 + 900 * in_ + (go ? 420 : 0) + (boost ? 900 : 0), t, 0.08); this.eng.gain.setTargetAtTime(go ? 0.13 : 0.07, t, 0.1); this.wind.gain.setTargetAtTime(k * k * 0.5, t, 0.2); this.crowd.gain.setTargetAtTime(0.22, t, 0.5);
  }
  private tone(f: number, len: number, g: number, type: OscillatorType = "sine", pan = 0, to = f, at = 0) {
    const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), a = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); p.pan.value = pan; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.012); a.gain.setValueAtTime(g, t + len * 0.7); a.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(a).connect(p).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  play(what: string, pan = 0) {
    if (what === "beep") this.tone(520, 0.16, 0.25, "triangle"); else if (what === "go") this.tone(1040, 0.45, 0.28, "triangle");
    else if (what === "horn") { const f = 330 + Math.random() * 120, n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { this.tone(f, 0.13, 0.07, "square", pan, f, i * 0.19); this.tone(f * 1.26, 0.13, 0.05, "square", pan, f * 1.26, i * 0.19); } }
    else if (what === "own") { this.tone(415, 0.24, 0.13, "square"); this.tone(523, 0.24, 0.1, "square"); }
    else if (what === "hit") { this.tone(150, 0.22, 0.5, "square", 0, 42); this.tone(900, 0.1, 0.12, "sawtooth", 0, 200); } else if (what === "scrape") this.tone(210 + Math.random() * 90, 0.09, 0.1, "sawtooth", pan, 120);
    else if (what === "near") this.tone(700, 0.14, 0.12, "sine", 0, 1200); else if (what === "chai") { this.tone(880, 0.12, 0.2, "triangle"); this.tone(1320, 0.2, 0.2, "triangle", 0, 1320, 0.1); }
    else if (what === "done") [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 0.2, "triangle", 0, f, i * 0.13));
  }
  mute(m: boolean) { this.muted = m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : 0.6, this.c.currentTime, 0.05); }
  quiet() { void this.c?.suspend(); } stop() { void this.c?.close(); this.c = undefined; }
}
