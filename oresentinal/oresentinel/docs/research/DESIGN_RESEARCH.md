# Design research notes

These notes record the design direction that was actually implemented. They are not a literature
review and do not cite sources that were not consulted.

## References and what was taken

Four references framed the brief: an “Embers” opening, a “Kage” spatial world, the LITHO particle
work and a “SAVARRA” slat treatment. Only the first, third and fourth could be studied as
behaviour descriptions in the brief itself; the Kage source bundle could not be retrieved or
verified in this environment. Consequently:

- The opening uses the brief's timing language (wordmark behind material, ~1.35s zoom-out, ~1.7s
  formations, ~100ms navigation stagger) and was authored from scratch.
- The particle chapter uses four formations and a single cloud, not a reproduction of LITHO's
  shader.
- The material chapter uses 52 vertical slats sampling one image, with a light editorial section
  after it.
- The spatial chapter is an original typographic plant map rather than an imitation of Kage.

No reference assets, code, fonts or copy were copied.

## Visual principles applied

1. **Material first.** Photography and ore texture carry the opening; interface chrome recedes to
   hairlines.
2. **One accent.** Copper is the only brand colour and never a status.
3. **Editorial restraint.** Copy is short, declarative and free of marketing superlatives. Numbers
   in prose are avoided unless they come from the record.
4. **Evidence aesthetics.** Measurement is shown as axes, bands and monospaced values, not as a
   dashboard of gauges.
5. **Honest emptiness.** Unavailable values are em dashes with an explanation; empty states say
   what is missing and how to produce it.

## Typography and layout

Archivo for display, Onest for interface, IBM Plex Mono for identifiers and measurements, and
Cormorant italic only in the light editorial section. The workspace uses a 60px rail plus a 232px
contextual sidebar; panels are flat, 1px-bordered and dense.

## Motion

Motion is used to establish depth (parallax layers, camera pull-back) and to reveal evidence
(staggered sections). It is never required to understand or operate the product. The reduced-motion
path removes the intro, the particle field and smooth scrolling, and leaves a complete static
reading of the same content.

## Open design questions

- The hero spends a full viewport on atmosphere; whether a first-time reviewer understands the
  product before scrolling is a usability question worth testing.
- The workspace uses very small metadata text (9.5–10.5px) for density. It reads well at 1440px
  but should be reviewed at 1280px and on lower-DPI screens.
- The evidence graph is legible for the six-node demo incidents; incidents with many alerts and
  outcomes will need a different layout.
