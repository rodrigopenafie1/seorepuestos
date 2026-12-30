# AGENTS.md

Static landing page and catalog for SEO Repuestos SpA (seorepuestos.cl). Plain HTML/CSS/JS, no build step, package manager, tests, lint, or CI. Compatible with GitHub Pages (`.nojekyll`) and local static servers.

## Run and verify

- `docker compose up -d` → http://localhost:8082. Edits are live; no rebuild or restart needed. Any static server works too.
- There is no automated verification. Check changes in a browser at desktop and <900 px widths, plus `prefers-reduced-motion: reduce`.
- `data/catalogo.json` is the single source of truth for categories and products. Both `index.html` and `catalogo.html` load it with `fetch()` and render it client-side.

## Layout

- `index.html` — landing markup and inline SVG symbols. `style.css` — landing styles. `script.js` — landing behavior in one IIFE; also renders the 5-category preview from `data/catalogo.json`.
- `catalogo.html` — public catalog markup (includes a prerendered snapshot of the current JSON as fallback). `catalogo.css` / `catalogo.js` — catalog styles and behavior; `catalogo.js` fetches `data/catalogo.json`, rebuilds the cards/detail/print document, handles search, `?cat=<id>` deep links and PDF printing.
- `admin.php`, `admin.css`, `admin.js` — PHP catalog dashboard (`admin.php`). Uses `lib/catalogo.php`, `catalogo-config.php` and the same `data/catalogo.json`; uploads go to `img/catalogo/`. Requires PHP and write permission on `data/` and `img/catalogo/` (docker-compose sets it on start). The old static-only limitation was reverted for this panel; the public catalog still works as static HTML.
- `data/catalogo.json` — category store with nested `productos` arrays. Each category has `id` (`c-` + 12 hex), `titulo`, `descripcion`, `imagen` and `productos`; each product has `id` (`p-` + 12 hex), `titulo`, `descripcion`, optional `precio` (empty shows "A cotizar") and optional `imagen`. Image paths must be local under `img/` (`img/fotos_seo/`, `img/productos/`, `img/catalogo/`).
- The catalog can be edited directly in `data/catalogo.json` or from `admin.php` when served with PHP (the Docker image is PHP 8.3; image paths must exist locally under `img/`). `img/productos/` holds the seed product photos and old catalog photos.
- The site is a 5-scene presentation, not a long scroll: `inicio`, `productos`, `cobertura`, `catalogo`, `contacto`. Scene order is the `names` array in `script.js`; it must match the dock's `data-go` indexes, the `body[data-s="N"]` theme rules in `style.css`, and the `updateTheme` color array.
- `go(index)` switches scenes. Triggers: `data-go` attributes, arrow keys, wheel, touch swipe, and URL hash. `html`/`body` are `overflow:hidden`; each `.scene-inner` scrolls internally, and wheel/swipe only change scenes when that inner scroll is exhausted. Mark horizontally scrolling areas `data-no-swipe`.
- Contact CTAs are WhatsApp deep links (`wa.me/56992550408`) with URL-encoded Spanish prefilled text. Keep the encoding when editing.
- In the brand marquee each logo appears twice (the second copy is `aria-hidden` for the loop); keep the pairs in sync.

## Gotchas

- `.split` headings are rewritten at runtime into per-letter `<span>`s and given an `aria-label`. Don't rely on their original DOM text or child structure.
- The intro loader keeps `body.is-loading`; `go()` is a no-op until it finishes (~1.5 s, fallback up to ~4.2 s). Browser automation should wait for `body.is-ready`.
- The hero wheel video (`#heroWheelVideo`) has no `loop`: `script.js` counts `ended` events, replays it twice and stops on the third at `currentTime = 0`, so the wheel ends in its initial position. There is no play/pause control; the SVG wheel is only the fallback.
- Scene 3 previews up to 5 categories from `data/catalogo.json`; each card links to `catalogo.html?cat=<id>`. With fewer than 3 categories the grid still uses 3 columns via `--cols`.
- `catalogo.js` normalizes/validates the JSON client-side (valid ids, non-empty title/description, local `img/` paths). `?cat=<id>` opens the category dialog; search matches category and product text and ignores accents.
- "Exportar PDF" calls `window.print()`. The printable document lives in `#catPrint` and is rebuilt by `catalogo.js` from `data/catalogo.json`; print CSS hides `.cat-shell`, `.cat-adminbar` and dialogs. Product rows use `break-inside: avoid` and show their photo when they have one.
- Some selectors are legacy and unused by current markup (e.g. `#cards`, `region-cities`, `map-hq-tag`, brand/product-card CSS blocks). The JS guards them; verify the current markup before debugging them.
- User-facing copy is Spanish (Chile). Keep new text Spanish and preserve brand/contact details.
