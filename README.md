# Demo AI

Test bed for trying out libraries and agent skills before using them elsewhere.

    npm install
    npm run dev

- Libraries: Next.js, Tailwind, GSAP, Lenis, Three.js, React Three Fiber, Remotion, Excalidraw, HyperFrames
- Test pages: `/lab/three`, `/lab/excalidraw`, `/lab/remotion`
- Baori: `/lab/window`, a head-tracked 3D window. `npm run standalone` packs it into `dist/baori.html`
- Matka: `/lab/compare`, one product as a first draft, with Unslop and with Taste Skill
- `scripts/baori` makes the stepwell's textures and baked light
- Agent skills: `.claude/skills` (each keeps its own licence file)

## Licence limits

- onetake: noncommercial use only; client or company work needs onetake Pro
- Remotion: free for individuals and for-profit companies of up to 3 people; larger companies need a licence
- unslop: CC BY 4.0, credit required

## Changes to the skills

- design-taste-frontend: the automatic Stop hook is removed, so its page check runs only when asked for
- onetake: the README showcase images are left out
- remotion: links between its skills point at the sibling folders

## Third-party assets

- `public/baori/water_n.jpg`: water normals from the three.js examples (MIT)
- Water light and stone cracks: adapted from shader-skills (MIT, gokayfem)
- `public/mediapipe`: MediaPipe face detection (Apache 2.0)
