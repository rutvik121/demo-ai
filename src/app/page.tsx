import Link from "next/link";

const labs = [
  { href: "/lab/fc-road", name: "FC Road", note: "Bike race from Cafe Goodluck to the college gate" },
  { href: "/lab/window", name: "Baori", note: "Stepwell behind the screen, seen with head tracking" },
  { href: "/lab/compare", name: "Taste Skill or Unslop", note: "One product, three pages" },
  { href: "/lab/three", name: "Three.js", note: "3D scene through React Three Fiber" },
  { href: "/lab/excalidraw", name: "Excalidraw", note: "Embedded whiteboard" },
  { href: "/lab/remotion", name: "Remotion", note: "Video composition in the player" },
];

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight">Demo AI</h1>
      <p className="mt-3 opacity-70">Experiments, and one test page per library.</p>
      <ul className="mt-10 divide-y divide-current/15 border-y border-current/15">
        {labs.map((lab) => (
          <li key={lab.href}>
            <Link href={lab.href} className="flex justify-between gap-6 py-4 hover:underline">
              <span className="font-medium">{lab.name}</span>
              <span className="opacity-70">{lab.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
