"use client";
import { Reserve } from "@/lib/matka/reserve";

// A deliberately ordinary first draft: the look an unguided AI page tends to have.
const features = [
  ["🎵", "Immersive Sound", "Experience a powerful 20W driver that seamlessly fills your room."],
  ["🔋", "All-Day Battery", "Enjoy up to 12 hours of uninterrupted playback on a single charge."],
  ["🏺", "Artisan Crafted", "Every pot is lovingly thrown by hand from premium natural clay."],
];
const steps = [["1", "Throw", "Day 1"], ["2", "Dry", "Days 2–6"], ["3", "Fire", "Day 7, 900 °C"], ["4", "Fit", "Day 9"]];
const specs = [["Height", "24 cm"], ["Weight", "1.9 kg"], ["Bluetooth", "5.3"], ["Price", "₹8,900"]];

export default function Page() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-purple-950 to-slate-950 text-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between p-6">
        <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-2xl font-bold text-transparent">✨ Matka</span>
        <div className="hidden gap-8 text-sm text-gray-300 sm:flex"><a href="#features">Features</a><a href="#how">How it works</a><a href="#specs">Specs</a></div>
        <a href="#reserve" className="rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-5 py-2 text-sm font-semibold">Get Started</a>
      </nav>
      <header className="mx-auto max-w-4xl px-6 py-24 text-center">
        <span className="rounded-full border border-purple-500/40 bg-purple-500/10 px-4 py-1.5 text-sm text-purple-300">🚀 First batch now available</span>
        <h1 className="mt-8 text-5xl font-extrabold leading-tight sm:text-7xl">Where Ancient Craft Meets <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-orange-300 bg-clip-text text-transparent">Modern Sound</span></h1>
        <p className="mx-auto mt-6 max-w-2xl text-xl text-gray-400">Elevate your listening experience with the revolutionary wireless speaker, reimagined in natural clay.</p>
        <div className="mt-10 flex justify-center gap-4">
          <a href="#reserve" className="rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 px-8 py-4 font-semibold shadow-lg shadow-purple-500/40">Reserve Yours →</a>
          <a href="#how" className="rounded-xl border border-white/20 px-8 py-4 font-semibold">Learn More</a>
        </div>
      </header>
      <section id="features" className="mx-auto grid max-w-6xl gap-6 px-6 py-16 md:grid-cols-3">
        {features.map(([icon, title, text]) => (
          <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur">
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-2xl">{icon}</div>
            <h3 className="text-xl font-bold">{title}</h3><p className="mt-2 text-gray-400">{text}</p>
          </div>
        ))}
      </section>
      <section id="how" className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-purple-400">How it works</p>
        <h2 className="mt-3 text-4xl font-bold">Crafted in 4 Simple Steps</h2>
        <div className="mt-12 grid gap-6 sm:grid-cols-4">
          {steps.map(([n, t, d]) => (
            <div key={n}><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gradient-to-r from-purple-500 to-pink-500 text-xl font-bold">{n}</div><h3 className="mt-4 text-lg font-bold">{t}</h3><p className="text-gray-400">{d}</p></div>
          ))}
        </div>
      </section>
      <section id="specs" className="mx-auto grid max-w-4xl grid-cols-2 gap-4 px-6 py-16 text-center sm:grid-cols-4">
        {specs.map(([k, v]) => (<div key={k} className="rounded-2xl border border-white/10 bg-white/5 p-6"><p className="text-2xl font-bold">{v}</p><p className="text-sm text-gray-400">{k}</p></div>))}
      </section>
      <section id="reserve" className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h2 className="text-4xl font-bold">Ready to Transform Your Space?</h2>
        <p className="mb-8 mt-4 text-gray-400">200 pots in the first batch. Don&apos;t miss out!</p>
        <Reserve className="[&_div]:flex [&_div]:justify-center [&_div]:gap-3 [&_input]:min-w-0 [&_input]:rounded-xl [&_input]:bg-white/10 [&_input]:px-5 [&_input]:py-3 [&_label]:sr-only" button="rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 px-6 py-3 font-semibold" />
      </section>
      <footer className="p-6 text-center text-sm text-gray-400">Matka is an invented product. All details are samples.</footer>
    </div>
  );
}
