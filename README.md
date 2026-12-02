# pace24 landing page (new site)

Vite + TypeScript, Three.js (WebGL photo treatment), GSAP ScrollTrigger, Lenis smooth scroll.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

- `index.html`: all sections and copy (English).
- `src/style.css`: brand tokens (pace24 v5) and layout. Line 1 is the Hallmark stamp.
- `src/gl.ts`: one fixed WebGL canvas that redraws every `<img data-gl>`; `raw` photos get the brand treatment live (lime light follows the pointer).
- `src/main.ts`: scroll, nav, the how-it-works phone, the reshape demo, the Cliff Young section.
- The waitlist form has an empty `data-endpoint`; connect it to the real waitlist before going live.
