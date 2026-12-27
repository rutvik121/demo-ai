"use client";
import "@fontsource/baloo-2/devanagari-800.css";
import "@fontsource/baloo-2/latin-600.css";
import "@fontsource/baloo-2/latin-800.css";
import { useEffect, useRef } from "react";

export default function Page() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void import("@/lib/pune/mount").then(({ mountRide }) => {
      if (!gone && root.current) off = mountRide(root.current, (f) => `/fcroad/${f}`);
    });
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  return <div ref={root} style={{ position: "fixed", inset: 0, background: "#cbd2d6" }} />;
}
