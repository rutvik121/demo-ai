"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { makePot, softboxes, type Stage } from "./clay";

// One WebGL context draws every still on the page and copies it to a plain canvas.
let shared: { r: THREE.WebGLRenderer; env: THREE.Texture } | undefined;
function studio() {
  if (shared) return shared;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const env = softboxes(r, [
    { at: [-5, 4, 3], size: [4, 5], color: "#fff0dc", power: 9 },
    { at: [6, 2, 1], size: [2, 6], color: "#ffd2b0", power: 8 },
    { at: [0, 2, 7], size: [6, 5], color: "#ffe8d6", power: 1.6 },
  ], "#3a2a24");
  return (shared = { r, env });
}

type Shot = { stage?: Stage; cut?: boolean; turn?: number; from: [number, number, number]; to: [number, number, number]; fov?: number };

export function PotStill({ shot, label, className }: { shot: Shot; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(shot);
  useEffect(() => {
    const el = ref.current!;
    const s = JSON.parse(key) as Shot;
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const { r, env } = studio();
      const dpr = Math.min(2, devicePixelRatio);
      r.setPixelRatio(dpr);
      r.setSize(w, h, false);
      const scene = new THREE.Scene();
      scene.environment = env;
      scene.environmentIntensity = 0.95;
      const pot = makePot(s.stage, s.cut);
      pot.rotation.y = s.turn ?? 0;
      scene.add(pot);
      const key1 = new THREE.DirectionalLight("#fff0dd", s.stage === "hot" ? 0.4 : 3.6);
      key1.position.set(-4, 4.5, 3.2);
      key1.castShadow = true;
      key1.shadow.mapSize.set(1024, 1024);
      key1.shadow.bias = -0.0008;
      key1.shadow.normalBias = 0.02;
      Object.assign(key1.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1 });
      scene.add(key1);
      const cam = new THREE.PerspectiveCamera(s.fov ?? 24, w / h, 0.05, 50);
      cam.position.set(...s.from);
      cam.lookAt(...s.to);
      r.setClearColor(0, 0);
      r.render(scene, cam);
      el.width = w * dpr;
      el.height = h * dpr;
      el.getContext("2d")!.drawImage(r.domElement, 0, 0);
    };
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        draw();
        seen.disconnect();
        size.observe(el);
      }
    }, { rootMargin: "400px" });
    let first = true;
    const size = new ResizeObserver(() => {
      if (first) first = false;
      else draw();
    });
    seen.observe(el);
    return () => { seen.disconnect(); size.disconnect(); };
  }, [key]);
  return <canvas ref={ref} role="img" aria-label={label} className={className} />;
}
