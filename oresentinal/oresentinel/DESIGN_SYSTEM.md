# Design system

The interface has two registers: a restrained operational workspace and a cinematic introduction.
They share one palette, one type scale and one rule about colour.

## Colour

Tokens live in `frontend/src/styles/tokens.css` as Tailwind v4 `@theme` variables.

| Token | Value | Use |
| --- | --- | --- |
| `void` | `#080908` | page ground |
| `obsidian` | `#0C0B0A` | chrome, navigation |
| `graphite` | `#131211` | panels |
| `elevated` | `#1B1F21` | raised rows, inputs |
| `line` | `#2A3134` | hairlines (used with `/70`) |
| `mineral` | `#EEE7DD` | primary text |
| `muted` | `#A8A6A0` | secondary text |
| `copper` | `#D28C5B` | brand accent, selection, editorial emphasis |
| `critical` | `#EF5350` | high risk, failures |
| `warning` | `#E8B34B` | medium risk, degraded states |
| `healthy` | `#48B88B` | low risk, verified delivery |
| `info` | `#75A9C5` | informational, demo origin |
| `unknown` | `#899096` | insufficient data, unconfigured |

Copper never encodes a status. A high-risk region is red whether or not it is selected; the
selected region gets weight and a crosshair, not a brand colour.

## Type

- **Archivo** (variable) — display: the wordmark, chapter titles, screen headings.
- **Onest** (variable) — interface and body copy at 11–14px.
- **IBM Plex Mono** — identifiers, measurements, timestamps, axis labels.
- **Cormorant** italic — editorial pull quotes on the introduction only.

Numbers use tabular figures (`numeric` utility). Measurements always show their unit, and a
missing value is an em dash, never zero.

## Layout and density

- Workspace rail: 60px icon rail, then a 232px contextual sidebar. Both collapse on small screens.
- Top bar: 54px, breadcrumb, global equipment and time filters, search, notifications, account.
- Panel chrome: 1px `line` border, 4px header padding rhythm, no rounded cards beyond 2px.
- Tables are dense by design: 9.5px uppercase headers, 12px cells, no zebra striping.
- Drawers (460–520px) carry metric definitions and record detail rather than separate routes.

## Components

Primitives in `frontend/src/components/ui/index.tsx`: Panel, Button, IconButton, Badge,
OriginBadge, Empty, Metric, Field, inputs, Toggle, RangeInput, Tabs, Drawer, MetricDrawer,
InlineStatus, SectionTitle, KeyValue, Skeleton, Spinner.

Charts in `components/charts/charts.tsx` are hand-built SVG: line/area with hover readout and
click-through, horizontal bars with click selection, risk distribution bar, sparkline and gauge.
No chart library is bundled.

## Status language

- `Badge` tone follows the semantic palette.
- `OriginBadge` always names the data origin (`DEMO`, `MEASURED`, …) with a tooltip definition.
- Unavailable metrics render as “—” plus an explanation, never as a plausible number.
- `InlineStatus` is used for calibration refusal, insufficient quality and policy boundaries.

## Motion

- Workspace transitions are 120–260ms, mostly colour and transform.
- Numbers and bars animate with CSS transitions capped at ~700ms.
- The introduction has its own timeline (see `GRAPHICS_ARCHITECTURE.md`); it is skipped entirely
  under `prefers-reduced-motion` or when the STATIC quality tier is selected.
- No essential function depends on animation.

## Accessibility

- All interactive icons have `aria-label` and title text.
- Tables use real `<th>` headers; charts expose an accessible summary and caption.
- Focus states use the native outline plus colour contrast; the command palette traps Escape.
- Text contrast targets 4.5:1 for body copy where the background is flat; muted metadata is
  intentionally quieter but never the only carrier of meaning.
- The app is usable via keyboard: ⌘/Ctrl+K palette, ⌘/Ctrl+B sidebar, Escape closes overlays.
- Reduced motion is a persisted setting and also respected from the OS preference on first load
  where the browser exposes it.
