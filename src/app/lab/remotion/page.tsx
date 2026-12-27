"use client";
import dynamic from "next/dynamic";

// The Remotion player reads the clock while rendering, which breaks prerendering.
const Film = dynamic(() => import("./film"), { ssr: false });

export default function Page() {
  return <Film />;
}
