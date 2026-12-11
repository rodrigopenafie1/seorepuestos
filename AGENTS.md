# AGENTS.md

Landing page for SEO Repuestos SpA (seorepuestos.cl). One static page served by PHP/Apache. No build step, package manager, tests, lint, or CI.

## Run and verify

- `docker compose up -d` → http://localhost:8082 (`php:8.3-apache`, repo mounted as document root). Edits are live; no rebuild or restart needed.
- There is no automated verification. Check changes in a browser at desktop and <900 px widths, plus `prefers-reduced-motion: reduce`.
- `index.php` contains no PHP. Keep the `.php` entrypoint; Apache serves it directly.

## Layout

- `index.php` — all markup and inline SVG symbols. `style.css` — all styles. `script.js` — all behavior in one IIFE; no modules or bundler.
- The site is a 5-scene presentation, not a long scroll: `inicio`, `productos`, `cobertura`, `catalogo`, `contacto`. Scene order is the `names` array in `script.js`; it must match the dock's `data-go` indexes, the `body[data-s="N"]` theme rules in `style.css`, and the `updateTheme` color array.
- `go(index)` switches scenes. Triggers: `data-go` attributes, arrow keys, wheel, touch swipe, and URL hash. `html`/`body` are `overflow:hidden`; each `.scene-inner` scrolls internally, and wheel/swipe only change scenes when that inner scroll is exhausted. Mark horizontally scrolling areas `data-no-swipe`.
- Contact CTAs are WhatsApp deep links (`wa.me/56992550408`) with URL-encoded Spanish prefilled text. Keep the encoding when editing.
- In the brand marquee each logo appears twice (the second copy is `aria-hidden` for the loop); keep the pairs in sync.

## Gotchas

- `.split` headings are rewritten at runtime into per-letter `<span>`s and given an `aria-label`. Don't rely on their original DOM text or child structure.
- The intro loader keeps `body.is-loading`; `go()` is a no-op until it finishes (~1.5 s, fallback up to ~4.2 s). Browser automation should wait for `body.is-ready`.
- The catalog modal loads PDF.js from cdnjs at runtime (network required) and lazily renders `catalogo_neumaticos.pdf` (~13 MB). Only neumáticos has a real PDF; the other types are configured in `catalogTypes` in `script.js` and show "próximamente" content. Adding a catalog means adding the PDF and a `catalogTypes` entry.
- The first visit to the catalog scene runs a scripted ~8.5 s mascot tutorial that simulates clicks. It is gated by sessionStorage key `seoCatalogTutorialV1`; clear it or use a fresh tab to re-test.
- Some selectors are legacy and unused by current markup (e.g. `#cards`, `region-cities`, `map-hq-tag`, brand/product-card CSS blocks). The JS guards them; verify the current markup before debugging them.
- User-facing copy is Spanish (Chile). Keep new text Spanish and preserve brand/contact details.
