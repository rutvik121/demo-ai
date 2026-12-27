// Finds the viewer's head with the webcam. Frames stay in this browser tab.

export type Head = { x: number; y: number; z: number }; // cm from the middle of the screen

type Detection = {
  boundingBox: { xCenter: number; yCenter: number; width: number; height: number };
  landmarks: { x: number; y: number }[];
};
type Detector = {
  setOptions(o: { model: string; minDetectionConfidence: number }): void;
  onResults(cb: (r: { detections: Detection[] }) => void): void;
  initialize(): Promise<void>;
  send(i: { image: HTMLVideoElement }): Promise<void>;
  close(): Promise<void>;
};
declare global {
  interface Window {
    FaceDetection?: new (c: { locateFile: (f: string) => string }) => Detector;
  }
}

export const REST: Head = { x: 0, y: 0, z: 55 };
const FACE_CM = 15; // typical width of the detected face box
const FOCAL = 0.8; // focal length over frame width for a typical laptop webcam

/** One Euro filter: steady when still, quick when moving. */
class OneEuro {
  private x?: number;
  private dx = 0;
  constructor(private min: number, private beta: number) {}
  next(v: number, dt: number) {
    if (this.x === undefined) return (this.x = v);
    const a = (cut: number) => 1 / (1 + 1 / (2 * Math.PI * cut * dt));
    this.dx += a(1) * ((v - this.x) / dt - this.dx);
    this.x += a(this.min + this.beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
}

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => ok();
    s.onerror = () => fail(new Error("The face tracker did not load"));
    document.head.append(s);
  });
}

export class HeadTracker {
  head: Head = { ...REST };
  lastSeen = 0;
  /** Face box in the frame, 0 to 1, from the top left. */
  face = { x: 0.5, y: 0.5, w: 0.3, h: 0.4 };
  readonly video = document.createElement("video");
  private stream?: MediaStream;
  private detector?: Detector;
  private running = false;
  private neutral?: Head;
  private samples: Head[] = [];
  private f = { x: new OneEuro(1.6, 0.09), y: new OneEuro(1.6, 0.09), z: new OneEuro(0.7, 0.05) };
  private prev = 0;

  constructor(private locate: (file: string) => string) {}

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no-camera");
    this.running = true;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
    });
    this.stream = stream;
    if (!this.running) return this.stop();
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.srcObject = stream;
    await this.video.play();
    if (!window.FaceDetection) await loadScript(this.locate("face_detection.js"));
    const detector = new window.FaceDetection!({ locateFile: this.locate });
    this.detector = detector;
    detector.setOptions({ model: "short", minDetectionConfidence: 0.55 });
    detector.onResults((r) => this.read(r.detections));
    await detector.initialize();
    void this.loop();
  }

  private async loop() {
    let seen = -1;
    while (this.running) {
      if (this.video.currentTime !== seen && this.video.readyState >= 2) {
        seen = this.video.currentTime;
        await this.detector!.send({ image: this.video });
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  private read(list: Detection[]) {
    if (!list.length) return;
    // The nearest face wins when several people are in frame.
    const d = list.reduce((a, b) => (b.boundingBox.width > a.boundingBox.width ? b : a));
    const [e1, e2] = d.landmarks;
    const aspect = this.video.videoHeight / this.video.videoWidth;
    const b = d.boundingBox;
    const g = this.lastSeen ? 0.6 : 1;
    this.face.x += (b.xCenter - this.face.x) * g;
    this.face.y += (b.yCenter - this.face.y) * g;
    this.face.w += (b.width - this.face.w) * g;
    this.face.h += (b.height - this.face.h) * g;
    const z = (FACE_CM * FOCAL) / d.boundingBox.width;
    const raw: Head = {
      x: ((0.5 - (e1.x + e2.x) / 2) / FOCAL) * z,
      y: (((0.5 - (e1.y + e2.y) / 2) * aspect) / FOCAL) * z,
      z,
    };
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.008, (now - this.prev) / 1000));
    this.prev = now;
    this.lastSeen = now;
    if (!this.neutral) {
      // Wherever you first sit counts as straight ahead, whatever the camera angle.
      this.samples.push(raw);
      if (this.samples.length < 12) return;
      const mid = (k: keyof Head) => this.samples.map((s) => s[k]).sort((a, b) => a - b)[6];
      this.neutral = { x: mid("x"), y: mid("y"), z: mid("z") };
    }
    const n = this.neutral;
    this.head = {
      x: this.f.x.next(raw.x - n.x, dt),
      y: this.f.y.next(raw.y - n.y, dt),
      z: this.f.z.next(REST.z + raw.z - n.z, dt),
    };
  }

  recentre() {
    this.neutral = undefined;
    this.samples = [];
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
    void this.detector?.close().catch(() => {});
  }
}
