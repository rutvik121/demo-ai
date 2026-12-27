"use client";
import "@fontsource/rozha-one/latin-400.css";
import { useEffect, useRef } from "react";

export default function Page() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void import("@/lib/well/mount").then(({ mountWell }) => {
      if (!gone && root.current) off = mountWell(root.current, (f) => `/mediapipe/${f}`);
    });
    return () => {
      gone = true;
      off?.();
    };
  }, []);
  return <div ref={root} style={{ position: "fixed", inset: 0, background: "#0a3234" }} />;
}
