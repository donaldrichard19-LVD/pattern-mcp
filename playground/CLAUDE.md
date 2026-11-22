# Prototype Playground — rules for agents

One Next.js app holding many small, self-contained prototypes. The owner asks for new ones, often from a phone, so everything must be **fast to build, consistent, and hard to break**. Read this whole file before touching anything. These rules are non-negotiable.

All commands run from `playground/`. Stack: Next.js 15 (App Router) · TypeScript · Tailwind v4 · shadcn/ui (all 60+ components already in `components/ui/`) · `next-themes` (dark default).

## Repo map

```
app/
  page.tsx                  gallery (server) → components/gallery/*
  layout.tsx                root layout + ThemeProvider
  prototypes/<slug>/        ONE FOLDER PER PROTOTYPE (private route /prototypes/<slug>)
  prototypes/[slug]/        404 fallback. Don't touch.
  p/[slug]/                 public route; only serves metadata "public": true; else 404
  og/[slug]/                fallback og:image for public prototypes
  api/auth/                 password gate login. api/<prototype>/ for prototype APIs
  login/                    login page
middleware.ts               password gate (production only)
components/ui/              shared design system (shadcn). Don't edit casually.
components/controls/        shared control-panel library (see "Control panels")
lib/prototypes.ts           discovers prototypes + reads metadata
public/thumbnails/          <slug>.light.jpg / <slug>.dark.jpg
public/og/                  <slug>.png / <slug>.mp4 (public prototypes only)
scripts/                    thumbnails.mjs, new-prototype.mjs
```

## How to create a prototype (start → pull request)

1. Branch off the default branch (follow any branch name the session gives you).
2. `npm install` if `node_modules` is missing.
3. `npm run new -- <kebab-slug> "Title"` scaffolds `app/prototypes/<slug>/` (`page.tsx`, view, `data.ts`, `types.ts`, `metadata.json`, `HOW_IT_WORKS.md`). Replace every `TODO`.
4. Build it following every rule in Section A. Study `app/prototypes/flow-field/` as the reference implementation.
5. Run the dev server (`npm run dev`) and check it at 375px wide, in light and dark, with a real browser (Playwright is preinstalled). Check the console for errors.
6. Capture thumbnails: `npm run thumbnails -- <slug>`. **Open both images and look at them** before committing.
7. `npm run check` (lint + type-check + production build) must pass.
8. Commit prototype + thumbnails together, push, open a pull request.
9. **End your final message with the preview deployment link to `/prototypes/<slug>`** so the owner can open it from their phone. If you can't find the link, say so and give the PR link.

Do not build a "new prototype" button, form, or create API. Prototypes are only ever created by an agent.

---

# Section A — Rules for every prototype (non-negotiable)

## Metadata
Every prototype has `metadata.json`:

```json
{
  "title": "My Prototype",
  "description": "What it does",
  "tags": ["tag1"],
  "createdAt": "YYYY-MM-DD",
  "updatedAt": "ISO timestamp",
  "hidden": false,
  "public": false
}
```

**Bump `updatedAt` to the current time on every edit** so the gallery stays sorted by most recently updated.

## Documentation
Every prototype has `HOW_IT_WORKS.md`, **kept current on every change**:
- **What It Does** — 1–2 sentences
- **Architecture** — ASCII data-flow diagram
- **Frontend / API** — bullets: state, shortcuts, responsive behavior, request/response
- **AI Usage** (only if a model is called) — model ID, why that model, how it's called, key parameters, system prompt summary, user prompt shape
- **Key Dependencies**, **Component Tree**, **Error Handling**, **File Structure**

## Self-contained and decomposed
- A prototype lives entirely in its own folder and **never imports from another prototype**. Shared things come only from `components/ui`, `components/controls`, `lib/`.
- **Never write one giant file.** Keep `page.tsx` thin (~60 lines max) and split out:
  - `types.ts` — shared types
  - `data.ts` — mock data, constants, config
  - pure logic files (`search.ts`, `simulation.ts`, `utils.ts`) — testable without React
  - one file per meaningful UI component, named descriptively
- New dependencies are installed at the `playground/` root (`npm install <pkg>`), never inside a prototype folder.

## Design system
- Always use shared components from `components/ui` and design tokens: `bg-background`, `text-foreground`, `bg-card`, `bg-muted`, `text-muted-foreground`, `bg-primary`, `border-border`, `text-destructive`, etc.
- **Never hardcode colors**: no `bg-black`, `text-white`, `bg-zinc-900`, hex/rgb values, or inline color styles. (Only exception: places that physically can't read CSS, like `ImageResponse`; comment why.)
- **Read the component's actual source in `components/ui/` before assuming a prop exists.** Library docs differ from what's installed.

## Clean and minimal by default
- Start with a single centered column (`mx-auto max-w-2xl`). No sidebars, split panels, or tab-heavy layouts unless asked.
- Build only what was asked. No extra dashboards, charts, or views.
- Fewer elements is better; each must justify its existence. Plain badges, not colorful ones. No decorative icons.
- Minimal copy. Cut captions that restate labels and hints nobody needed.
- Leave `pt-16` at the top of the page: the back-to-gallery button floats in the top-left of private routes.

## Control panels
- Anything with tunable parameters (speed, color, size, count) gets a control panel, not scattered inputs.
- Use `components/controls`: define a schema in `data.ts`, call `useControls(SLUG, schema)`, wrap the subject in `<ControlsLayout>`. You get the panel, localStorage persistence, **Reset**, and **Randomize** for free. Every control panel has Randomize next to Reset. Mark a control `randomize: false` if randomizing it would be harmful (e.g. huge counts).
- Panel sits beside the subject on desktop and becomes a bottom sheet on mobile (handled by `ControlsLayout`). Never cover the subject.
- Need a control type that doesn't exist? Extend the shared library rather than hand-rolling inputs in a prototype.

## Mobile first
- Everything works at ~375px wide. Check it.
- Tap targets ≥ 44×44px (`h-11`, `size-11`, `min-h-11`).
- Icon-only buttons on mobile; labels from `sm:` up.
- **No hover-only interactions.** Every hover state needs a visible touch equivalent.
- Code blocks wrap; no horizontal scrolling. Verify `document.documentElement.scrollWidth <= innerWidth`.
- Modals need visible prev/next or swipe on mobile, not just keyboard shortcuts.

## Light and dark mode
- Design dark-first; light must also work, via tokens.
- **Never hardcode a `dark` class on a page.** The theme is global.
- Use `useTheme()` / `resolvedTheme` only when *behavior* (not just color) depends on theme, e.g. canvas or WebGL colors. Prefer reading a token color from computed style (see `flow-canvas.tsx`).
- Check both modes in screenshots.

## Motion
- Rows or sections the user adds or removes **animate their height** open and closed. Nothing pops in and makes the page jump.
- Smooth deceleration curves (ease-out). No bouncy overshoot.
- Respect `prefers-reduced-motion` (stop or simplify animation loops).
- **Verify animations actually run** (check computed styles / take two screenshots). Animation utility classes silently do nothing if their CSS isn't imported (`tw-animate-css` is imported in `globals.css`).

## AI-backed prototypes
- Call models **server-side** through an API route (`app/api/<prototype-slug>/route.ts`). Never expose keys to the client; read them from `process.env`, and tell the owner which env var to set.
- If a model generates UI or layout, put explicit layout constraints in the system prompt (max columns, no wide tables). Defensive CSS is a backup, not the fix.
- Parse JSON from model output defensively (extract the first `{...}` block, handle failure).
- Wrap every API route in try/catch and return proper status codes.
- Default to the latest, most capable Claude model unless the owner says otherwise; document the model in `HOW_IT_WORKS.md`.
- API routes sit behind the password gate. A public prototype can't call them unless the owner asks for that specifically; flag it rather than working around the gate.

## Storage
- Wrap **all** `localStorage` access in try/catch.
- Load on mount (in `useEffect`), **never during server render**.
- Namespace keys per prototype: `playground:<slug>:<thing>`.

## Thumbnails
- New prototype or any visual change → regenerate that prototype's thumbnails **in the same commit**: `npm run thumbnails -- <slug>`.
- Global style change (tokens, `components/ui`, layout) → regenerate all: `npm run thumbnails`.
- Flags: one or several slugs (`-- a b`), `--missing` (only those without a thumbnail), `--og` (also og assets for public prototypes), `--no-build` (reuse existing `.next` build).
- If the preinstalled browser version mismatches Playwright, run with `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- **Look at the captured images** before committing. A stale thumbnail is worse than none. A missing one falls back to a "No preview yet" tile and never breaks the build.

## Privacy
- Every prototype is **private by default** (`"public": false`). The whole site sits behind the password gate in production (`middleware.ts`, env `SITE_PASSWORD`; it fails closed with a 503 if unset).
- **Only make a prototype public when the owner explicitly asks for that specific prototype.** Set `"public": true`; it is then served at `/p/<slug>` rendering the same component. Unknown or private slugs 404 (never a login redirect).
- **Every public prototype must have og:image and og:video** so links look great when shared: run `npm run thumbnails -- <slug> --og` (writes `public/og/<slug>.png` and `.mp4`, needs `ffmpeg`), then confirm `/p/<slug>` has `og:image` and `og:video` meta tags. Commit those files. Don't make anything else public in the same change.
- Public prototypes must not rely on `localStorage` data or API routes that expose private data.

---

# Section B — Workflow rules

- **Work on a branch**, push, and **open a pull request** when done. The PR triggers a build check (`.github/workflows/playground-check.yml`) and a preview deployment.
- **End every task by posting the preview link** so the owner can open the prototype straight from their phone.
- **Before finishing run lint, type-check, and a production build**: `npm run check`. Fix everything; never skip or disable a check to get green.
- Keep changes scoped. Don't refactor shared components or other prototypes unless asked.
- **When something goes wrong and gets fixed, add the lesson to the "Lessons learned" list below** in the same PR, so it never happens again. This file should grow over time.

## Lessons learned

- `npx shadcn add` can write `import { cn } from "cn"` into components; after adding components, grep for `from "cn"` and rewrite to `@/lib/utils`.
- Spawn `next start` via `node node_modules/next/dist/bin/next`, not `npx`: killing `npx` leaves an orphan server on the port holding a stale password, and scripts then authenticate against the wrong server.
- Playwright's own video recorder needs a matching bundled ffmpeg that isn't preinstalled; the og:video is made by stitching screenshots with system `ffmpeg` instead.
- Next doesn't resolve relative `og:video` URLs against `metadataBase`; build them with `new URL(path, siteUrl())`.
- TypeScript here rejects side-effect CSS imports without a declaration; `globals.d.ts` declares `*.css`.

---

# Deployment (owner setup, once)

Vercel: import the repo, set **Root Directory** to `playground`, add env var `SITE_PASSWORD`, optionally `NEXT_PUBLIC_SITE_URL` (absolute URLs for og tags). Preview deployments per PR are automatic.
