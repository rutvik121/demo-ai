"use client";
import { useState } from "react";

export function Reserve({ className, button }: { className?: string; button?: string }) {
  const [note, setNote] = useState("");
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        setNote("This is a demo page, so nothing was sent or reserved.");
      }}
    >
      <label htmlFor="email">Email</label>
      <div>
        <input id="email" type="email" required autoComplete="email" placeholder="you@example.com" />
        <button className={button}>Reserve one</button>
      </div>
      <p role="status">{note}</p>
    </form>
  );
}
