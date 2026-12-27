import Link from "next/link";

const pages = [
  { href: "/lab/compare/draft", name: "First draft", note: "What AI tends to make with no direction" },
  { href: "/lab/compare/unslop", name: "Unslop", note: "The same draft and sections, redesigned" },
  { href: "/lab/compare/taste", name: "Taste Skill", note: "The same product, designed from an open brief" },
];

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight">One product, three pages</h1>
      <p className="mt-3 opacity-70">Matka is an invented speaker built into a clay pot. Each page sells it a different way.</p>
      <ul className="mt-10 divide-y divide-current/15 border-y border-current/15">
        {pages.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="flex flex-wrap justify-between gap-x-6 py-4 hover:underline">
              <span className="font-medium">{p.name}</span><span className="opacity-70">{p.note}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
