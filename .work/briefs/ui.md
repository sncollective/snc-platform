# UI brief (`ui` surface)

Applies to `apps/web/`: TanStack Start routes, React 19 components, CSS modules, brand tokens and
mockups. Read with the base brief.

## CSS and brand-token contract

- Split components by structural concern (page sections, tangled state), never by line count; a
  component with ten `useState` hooks mixing concerns is a reducer or a split waiting to happen.
- `global.css` imports the single token entry `styles/tokens/index.css`; feature code imports only
  its own `.module.css`. Every custom property has exactly one declaration owner under
  `styles/tokens/**`.
- Use semantic `var(--token-name)` roles for every color, space, radius, shadow, z-index and
  duration. Raw colors are fail-closed to token definitions, Simple Icons vendor data, validated
  runtime creator-brand injection and the owning signature chip; `transparent` and `currentColor`
  are keywords. `apps/web/tests/unit/styles/color-leaks.test.ts` enforces this: add a semantic
  owner, never an exemption.
- Classify before choosing a role. **STATE** (focus, selected, generic hover, disabled, workflow
  status) uses shared roles such as `--color-selected-bg`, `--color-focus-*`, `--color-success` /
  `warning` / `error`. **IDENTITY** (CTA, prose link, emphasis, active navigation) uses
  route-resolved `--color-accent`, `--color-on-accent` and `--color-accent-*`, so it breathes with
  the page's voice.
- Generic components consume only route-resolved aliases, never a raw `--voice-*` property. The
  sole exception is the owning signature chip, which may use its own voice's `accent2`.
- Prose and inline links are underlined by default (`--color-link*`). Structural navigation, tabs
  and chrome may drop the underline only when position, shape and current-page semantics identify
  the control without color. Color is never the only signal.

## Accessibility (WCAG 2.2 AA)

- Native semantic interactive controls (`<button>`, `<a>`, `<select>`) over `div` / `span` with
  click handlers; Ark UI primitives for anything custom.
- Every input, select and textarea has a programmatic label (`htmlFor`, `aria-label` or
  `aria-labelledby`). A placeholder is not a label.
- One `h1` per route; heading levels never skip. A component that renders a heading documents the
  nesting it expects.
- Custom widgets follow the WAI-ARIA APG: Tab in and out, arrows within, Enter/Space activates,
  Escape closes. Dialogs and pickers return focus to the element that opened them.
- Route transitions announce the page change and move focus through the root layout's announcer.
  Preserve the skip-to-content link and the `<main id="main-content">` landmark; a route never
  renders a second `<main>`.
- `<img>` always carries `alt` (`alt=""` when decorative, meaningful text otherwise; enforced at
  `platform-lint` as `jsx-img-alt`). Decorative SVGs and icons beside visible text are
  `aria-hidden`. Video carries captions; audio content links a transcript.

## SEO and web performance

- Every route with a `loader` defines `head()` with a dynamic title and description from loader
  data, guarded with `loaderData?.` because the route may render before data resolves.
- Entity detail routes add Open Graph (`og:title`, `og:description`, `og:image`, `og:type`,
  `og:url`) and Twitter card fields; parameterized public routes declare a canonical URL; render
  JSON-LD where the entity maps to schema.org. OG images and canonicals must be absolute URLs.
- `<img>` uses `decoding="async"` plus explicit `width` / `height` (or an aspect-ratio box) to
  prevent layout shift; below-fold images are `loading="lazy"` and the hero image is
  `fetchpriority="high"`.
- Animate only `transform` and `opacity`. Landing sections load through the route `loader` and
  `Route.useLoaderData()`, never a client-side fetch.
- Client validation uses `zod/mini` only; a value import of `zod` fails `platform-lint`
  (`web-zod-mini`).
- React Compiler is active: add no `useMemo` / `useCallback` / `memo` ceremony without a measured
  cause.

## UX tradeoffs and visual verification

- Follow `docs/ux-decisions.md`. Code conventions, accessibility, SEO and performance are
  agent-autonomous; any new visual pattern, layout, navigation structure or interaction model is
  the operator's call. Put the options and evidence in the item and raise the tradeoff in the
  report instead of choosing silently.
- A visual claim requires a vision-capable reviewer that read the PNG:
  `.agents/skills/mockup-review/SKILL.md` for `.mockups/**` and
  `.agents/skills/screen-audit/SKILL.md` for live public routes. Pair every visual check with a
  code `grep` on exact strings (domains, emails, URLs). Never report a mockup or screen as
  verified without that pass.
