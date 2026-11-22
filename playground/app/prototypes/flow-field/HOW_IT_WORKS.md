# Flow Field

## What It Does
Particles drift through a smoothly shifting vector field and leave fading trails. A control panel tunes the field; Randomize picks a new look.

## Architecture
```
localStorage ──► useControls ──► values ──► FlowCanvas (props → ref)
 (flow-field)        ▲                          │
                     │                    rAF loop: stepParticle()
              ControlPanel                       │
         (sliders, Reset, Randomize)       canvas 2D (trail fade)
```

## Frontend / API
- No API. Everything runs client-side.
- State: control values via the shared `useControls` hook, persisted under `playground:flow-field:controls`, loaded on mount.
- Params are mirrored into a ref so the animation loop never restarts when a slider moves.
- Stroke color is read from the `text-foreground` token and refreshed when the resolved theme changes.
- Responsive: panel is a sticky side column at `md:` and up, a bottom sheet below. Tap targets are 44px.
- `prefers-reduced-motion`: no animation loop; a static field is drawn and redrawn when controls change.

## Key Dependencies
- `next-themes` (resolved theme for canvas color)
- Shared `components/controls` (schema → panel, persistence, Reset, Randomize)

## Component Tree
```
page.tsx
└─ FlowFieldView
   └─ ControlsLayout
      ├─ FlowCanvas
      └─ ControlPanel (aside on desktop / Sheet on mobile)
```

## Error Handling
- localStorage reads/writes are wrapped in try/catch; defaults are used on failure.
- Stored values are sanitized against the schema (type, range, allowed options).
- A missing 2D context makes the canvas effect exit without drawing.

## File Structure
```
flow-field/
├─ page.tsx            thin entry
├─ flow-field-view.tsx wires controls to canvas
├─ flow-canvas.tsx     canvas + animation loop
├─ simulation.ts       pure field/particle math
├─ data.ts             control schema, slug
├─ types.ts            shared types
├─ metadata.json
└─ HOW_IT_WORKS.md
```
