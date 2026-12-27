"use client";
import dynamic from "next/dynamic";

// Excalidraw needs the browser, so it can't render on the server.
const Board = dynamic(() => import("./board"), { ssr: false });

export default function Page() {
  return (
    <main className="h-screen w-full">
      <Board />
    </main>
  );
}
