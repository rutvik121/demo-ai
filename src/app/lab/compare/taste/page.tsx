"use client";
import "@fontsource-variable/figtree";
import { useEffect, useRef } from "react";
import { Reserve } from "@/lib/matka/reserve";
import { PotStill } from "@/lib/matka/still";
import type { sandStage } from "@/lib/matka/stage";
import s from "./taste.module.css";

const tones = [["Belly", 0.3], ["Shoulder", 0.62], ["Neck", 0.92]] as const;
const days = [
  { day: "Day 1", stage: "wet", text: "Thrown on the wheel in one piece. The clay is still wet and dark." },
  { day: "Days 2 to 6", stage: "dry", text: "Dried slowly in the shade. The pot turns pale." },
  { day: "Day 7", stage: "hot", text: "Fired at 900 °C." },
  { day: "Day 8", stage: "fired", text: "Cooled in the kiln. Smoke leaves marks that differ on every pot." },
  { day: "Day 9", stage: "done", text: "Pierced shoulder checked, speaker fitted and tested." },
] as const;

export default function Page() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof sandStage>>(undefined);
  useEffect(() => {
    let gone = false;
    void import("@/lib/matka/stage").then((m) => {
      if (!gone && canvas.current) stage.current = m.sandStage(canvas.current);
    });
    return () => { gone = true; stage.current?.dispose(); };
  }, []);
  return (
    <div className={s.page}>
      <header className={s.hero}>
        <canvas ref={canvas} role="img" aria-label="An unglazed clay pot standing in red sand. Ridges in the sand circle the pot." />
        <nav className={s.nav} aria-label="Main">
          <a href="#top" className={s.name}>Matka</a>
          <a href="#inside">Inside</a>
          <a href="#days">Nine days</a>
          <a href="#reserve">Reserve</a>
        </nav>
        <div className={s.words}>
          <h1>A speaker in a clay pot</h1>
          <p>Thrown by hand and left unglazed. Tap the pot, and the sand shows you the note.</p>
          <a className={s.go} href="#reserve">Reserve one</a>
        </div>
        <div className={s.tones} role="group" aria-label="Tap the pot">
          {tones.map(([name, p]) => (
            <button key={name} onClick={() => stage.current?.hit(p)}>{name}</button>
          ))}
        </div>
      </header>

      <section id="inside" className={s.inside}>
        <PotStill className={s.cut} shot={{ cut: true, turn: -0.12, from: [0.5, 2.5, 7.2], to: [0, 1.04, 0], fov: 20 }} label="The pot cut open. A speaker cone sits under the neck, facing up, with four battery cells below it." />
        <div>
          <h2>The pot is the cabinet</h2>
          <p>One 20 watt driver faces up into the neck. Sound leaves through the mouth and through three rows of holes cut into the shoulder.</p>
          <dl>
            <div><dt>Battery</dt><dd>12 hours</dd></div>
            <div><dt>Connection</dt><dd>Bluetooth 5.3</dd></div>
            <div><dt>Charging</dt><dd>USB-C, under the base</dd></div>
          </dl>
        </div>
      </section>

      <section id="days" className={s.days}>
        <h2>Nine days for each pot</h2>
        <ol tabIndex={0} aria-label="The nine days, in five stages">
          {days.map((d) => (
            <li key={d.day}>
              <PotStill shot={{ stage: d.stage, turn: 2.2, from: [0, 1.7, 8], to: [0, 1.06, 0], fov: 19 }} label={`The pot on ${d.day.toLowerCase()}`} />
              <h3>{d.day}</h3>
              <p>{d.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="reserve" className={s.reserve}>
        <PotStill className={s.macro} shot={{ turn: 2.9, from: [-1.9, 2.5, 3.1], to: [0.05, 1.42, 0.35], fov: 22 }} label="Close view of the shoulder: throwing rings, grit, smoke marks and drop-shaped holes" />
        <div>
          <h2>Two hundred in the first batch</h2>
          <p>₹8,900 each. 24 cm tall, 1.9 kg. No two have the same smoke marks, so yours will differ from the photos.</p>
          <Reserve className={s.form} button={s.go} />
        </div>
      </section>
      <footer className={s.foot}>Matka is an invented product, made to test the Taste Skill. All details are samples.</footer>
    </div>
  );
}
