# Graphics architecture

The introduction is a single scroll narrative with four authored chapters. It is deliberately
lazy-loaded so the workspace never pays for it.

## Module boundaries

```
src/cinematic/Landing.tsx      routes, Lenis instance, reveal observer, chapters 2/4/5
src/cinematic/Hero.tsx         chapter 1 — layered scene, occlusion, intro timeline
src/cinematic/ParticleField.tsx chapter 3 — Three.js point field, lazy chunk
src/cinematic/Slats.tsx        chapter 4 — vertical image slats, CSS/transform only
src/cinematic/landing.css      art direction, layout, reduced-motion overrides
```

`Landing` is imported with `React.lazy` in `app/App.tsx`; `ParticleField` is a second lazy
chunk (≈6 KB of code, Three.js shared with the equipment viewer).

## Chapter 1 — occlusion

The wordmark is real text (one span per letter, metallic gradient clipped to the glyphs). It sits
at a lower stacking level than two foreground ore masses. The masses are SVG silhouettes clipped
to photographic ore texture, so they genuinely cover the letters rather than faking a mask. On
scroll the stage scales down and the rocks translate upward faster than the wordmark, revealing
it — the camera pulling back through material.

Intro timeline (HIGH/BALANCED/LOW): stage zoom 1.24 → 1 over 1.35s; letters rise with a 55ms
stagger from 120ms; supporting copy and actions fade at 1.7s. Navigation links animate with a
100ms stagger. The whole assembly is CSS-driven; scroll transforms are written in one rAF loop.

## Chapter 2 — the chain

A typographic plant map: six stations from feed to record, with a vertical hairline and
hover translation. Reveals use one IntersectionObserver; no scroll library is required.

## Chapter 3 — formation field

A single `THREE.Points` cloud morphs between four formations: a boulder shell, a gyratory
chamber, a conveyor band and an evidence lattice. Positions are generated deterministically in
JavaScript; morphing writes into one `BufferAttribute` with an ease-in-out curve over 1.7s.
The camera drifts slowly; pointer movement adds small parallax. Rendering pauses when the
section is out of view.

Quality tiers: HIGH 60,000 points, BALANCED 26,000, LOW 8,000. STATIC or reduced motion replaces
WebGL with a static SVG composition of the same formations. WebGL context creation is guarded;
failure falls back to the still.

## Chapter 4 — material slats

52 vertical slats sample one image. Widths are measured on resize, and each slat receives a
background offset so together they reconstruct the photograph without 52 image requests. Hover
dimensions the group and lifts one slat; a scroll-progress transform staggers the bottom edge.
The effect is CSS/transform only and is disabled under reduced motion.

## Chapter 5 — evidence

The product showcase uses real screenshots captured from this running build at 1440×900, stored
in `frontend/public/assets/shots/`. Each card links to the working route. No screenshot is a
composite, and the capture date/provenance is recorded in `ASSET_PROVENANCE.md`.

## Performance guards

- Lazy routes and a separate particle chunk; Three.js is a shared vendor chunk.
- `dpr` is capped per tier; antialiasing is off on LOW; the equipment canvas uses
  `powerPreference: "low-power"` and `frameloop="demand"` when off-screen or reduced.
- The equipment model pauses with `IntersectionObserver` and `visibilitychange`.
- A STATIC tier removes WebGL from both the introduction and the workspace; the 3D panel becomes
  an annotated SVG schematic, and every control remains available.
- Only one scroll loop and one Lenis instance exist. Lenis is not created under reduced motion.
- Fonts are self-hosted `.woff2` with `font-display: swap`; there are no external font requests.

## Known constraints

- The reference “Kage” scene could not be retrieved or verified, so the spatial chapter is an
  original industrial composition rather than a reproduction. This is recorded in
  `SOURCE_VERIFICATION.md`.
- The ore masses are stylised SVG/photo composites, not a photogrammetric asset.
- Generated imagery is used as art direction, never as detection evidence.
