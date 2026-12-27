"use client";
import { Player } from "@remotion/player";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

function Title() {
  const frame = useCurrentFrame();
  const clamp = { extrapolateRight: "clamp" } as const;
  const opacity = interpolate(frame, [0, 25], [0, 1], clamp);
  const y = interpolate(frame, [0, 25], [40, 0], clamp);
  return (
    <AbsoluteFill style={{ background: "#1c1a17", color: "#f3ede2", alignItems: "center", justifyContent: "center" }}>
      <h1 style={{ fontSize: 120, opacity, transform: `translateY(${y}px)` }}>Demo AI</h1>
    </AbsoluteFill>
  );
}

export default function Film() {
  return (
    <main className="mx-auto w-full max-w-4xl p-8">
      <Player component={Title} durationInFrames={90} fps={30} compositionWidth={1280} compositionHeight={720} style={{ width: "100%" }} controls initialFrame={45} />
    </main>
  );
}
