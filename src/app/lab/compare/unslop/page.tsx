"use client";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/newsreader";
import { useEffect, useRef } from "react";
import { Reserve } from "@/lib/matka/reserve";
import { PotStill } from "@/lib/matka/still";
import type { rainStage } from "@/lib/matka/stage";
import s from "./unslop.module.css";

const steps = [
  { name: "Throw", day: 1, span: 1, when: "Day 1" },
  { name: "Dry in shade", day: 2, span: 5, when: "Days 2 to 6" },
  { name: "Fire at 900 °C", day: 7, span: 1, when: "Day 7" },
  { name: "Cool", day: 8, span: 1, when: "Day 8" },
  { name: "Fit the speaker", day: 9, span: 1, when: "Day 9" },
];
const specs = [["Height", "24 cm"], ["Weight", "1.9 kg"], ["Bluetooth", "5.3"], ["Price", "₹8,900"]];

export default function Page() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<ReturnType<typeof rainStage>>(undefined);
  useEffect(() => {
    let gone = false;
    void import("@/lib/matka/stage").then((m) => {
      if (!gone && canvas.current) stage.current = m.rainStage(canvas.current);
    });
    return () => { gone = true; stage.current?.dispose(); };
  }, []);
  return (
    <div className={s.page}>
      <header className={s.hero}>
        <canvas ref={canvas} role="img" aria-label="A clay pot speaker on a wet stone sill, with monsoon rain running down the window behind it" />
        <nav className={s.nav} aria-label="Main">
          <a href="#top" className={s.name}>Matka</a>
          <span><a href="#features">Features</a><a href="#how">How it is made</a><a href="#specs">Specs</a></span>
          <a href="#reserve" className={s.small}>Reserve</a>
        </nav>
        <div className={s.words}>
          <h1>A wireless speaker, thrown by hand in raw clay</h1>
          <p>Made for the room you listen to the rain in. The first batch is 200 pots.</p>
          <div className={s.acts}>
            <a className={s.go} href="#reserve">Reserve one</a>
            <button className={s.tap} onClick={() => stage.current?.hit(0.35)}>Tap the pot</button>
          </div>
        </div>
      </header>

      <section id="features" className={s.features}>
        <figure className={s.wide}>
          <PotStill shot={{ turn: 2.7, from: [-0.6, 3.5, 3.4], to: [0, 1.56, 0.1], fov: 23 }} label="The pierced shoulder and mouth of the pot, seen from above" />
          <figcaption><h2>Sound leaves through the shoulder</h2><p>A 20 watt driver faces up into the neck. Three rows of cut holes let it out on all sides.</p></figcaption>
        </figure>
        <figure>
          <PotStill shot={{ cut: true, turn: -0.12, from: [0, 1.7, 4.2], to: [0, 0.68, 0], fov: 24 }} label="Four battery cells in the base of the cut-open pot" />
          <figcaption><h2>12 hours on a charge</h2><p>Four cells sit low in the base, where they also keep the pot steady.</p></figcaption>
        </figure>
        <figure>
          <PotStill shot={{ turn: 0.9, from: [1.5, 1.2, 2.6], to: [0.35, 0.86, 0.4], fov: 22 }} label="Throwing rings and smoke marks on the belly of the pot" />
          <figcaption><h2>Left as the kiln made it</h2><p>No glaze and no paint. The dark marks are smoke, and they land differently on every pot.</p></figcaption>
        </figure>
      </section>

      <section id="how" className={s.how}>
        <h2>Nine days, most of them waiting</h2>
        <ol>
          {steps.map((x) => (
            <li key={x.name} style={{ "--day": x.day, "--span": x.span } as React.CSSProperties} data-hot={x.day === 7 || undefined}>
              <i aria-hidden="true" /><strong>{x.name}</strong><span>{x.when}</span>
            </li>
          ))}
        </ol>
      </section>

      <section id="specs" className={s.specs}>
        <h2>Specs</h2>
        <dl>{specs.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
      </section>

      <section id="reserve" className={s.reserve}>
        <h2>Reserve a pot from the first batch</h2>
        <Reserve className={s.form} button={s.go} />
      </section>
      <footer className={s.foot}><span>Matka is an invented product, made to test Unslop. All details are samples.</span><span>Redesigned with <a href="https://heydamir.design/unslop">unslop by @heydamir</a>, CC BY 4.0</span></footer>
    </div>
  );
}
