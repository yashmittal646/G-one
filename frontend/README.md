# Lifelong: Frontend

The landing page for Lifelong, built with React + Vite + TypeScript, Tailwind CSS v4, Motion (animations) and Lenis (smooth scrolling).

```powershell
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build into dist/
```

In development, calls to `/api/...` are proxied to the FastAPI backend on `http://localhost:8000`.

## Landing page sections (`src/components/`)

| Section | File | Effect |
|---|---|---|
| Background | `ShaderBackground.tsx` | WebGL aurora shader that follows the mouse and shifts colour as you scroll; low-res render; a still frame for reduced-motion users |
| Hero | `Hero.tsx` | Headline revealed word by word; floating glass cards that move with the mouse and drift on scroll |
| Two windows | `TwoWindows.tsx` | Pinned section where a wipe turns the child UI into the parent UI inside one device |
| Grows with you | `Journey.tsx` | Horizontal age timeline (0 → 18 → adult) driven by vertical scroll |
| Buddy | `BuddyDemo.tsx` | Interactive age slider; the same question is re-answered at each age with a typing effect |
| Privacy | `Privacy.tsx` | Orbit diagram of who can see what; rings draw in on scroll |
| Features | `Features.tsx` | Feature grid with live mini-animations (report → graph, doses, ECG, QR, calendar) |
| Local AI / CTA | `LocalAI.tsx`, `Finale.tsx` | Terminal card, counting stats, closing call to action |

Reusable motion pieces live in `src/components/ui/motion.tsx`: `Reveal`, `SplitWords` (wrap words in `*asterisks*` for the serif accent), `Magnetic`, `SpotlightCard` and `Counter`.
Brand colours and fonts are tokens in `src/index.css` (`@theme`).
