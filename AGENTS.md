# AGENTS.md

Landing page and small administrable catalog for SEO Repuestos SpA (seorepuestos.cl). Plain PHP/Apache, no build step, package manager, tests, lint, or CI.

## Run and verify

- `docker compose up -d` → http://localhost:8082 (`php:8.3-apache`, repo mounted as document root). Edits are live; no rebuild or restart needed.
- There is no automated verification. Check changes in a browser at desktop and <900 px widths, plus `prefers-reduced-motion: reduce`.
- `index.php` reads the catalog JSON at render time (the landing preview) and `catalogo.php` exposes the public catalog plus its admin API. Both need PHP; Apache serves them directly.
- PHP syntax check: `docker exec seo-repuestos-web php -l catalogo.php` (repeat for `lib/catalogo.php`, `catalogo-config.php`, `index.php`).

## Layout

- `index.php` — landing markup and inline SVG symbols. `style.css` — landing styles. `script.js` — landing behavior in one IIFE; no modules or bundler.
- `catalogo.php` — public catalog, category dialog, admin login/editor and JSON endpoints (`?action=login|logout|save|delete`). `catalogo.css` / `catalogo.js` — its styles and behavior.
- `lib/catalogo.php` — catalog data helpers (JSON load/save, validation, uploads, auth, CSRF, rate limit). No output.
- `data/catalogo.json` — category store (no database); each category holds its `productos` array. `img/catalogo/` — images uploaded from the admin panel (JPG/PNG/WebP/AVIF, ≤6 MB). `img/productos/` — seed product photos imported from the old PDF; the admin can replace them from the panel.
- `catalogo-config.php` — admin password hash and session name. Do not commit a plaintext password.
- The site is a 5-scene presentation, not a long scroll: `inicio`, `productos`, `cobertura`, `catalogo`, `contacto`. Scene order is the `names` array in `script.js`; it must match the dock's `data-go` indexes, the `body[data-s="N"]` theme rules in `style.css`, and the `updateTheme` color array.
- `go(index)` switches scenes. Triggers: `data-go` attributes, arrow keys, wheel, touch swipe, and URL hash. `html`/`body` are `overflow:hidden`; each `.scene-inner` scrolls internally, and wheel/swipe only change scenes when that inner scroll is exhausted. Mark horizontally scrolling areas `data-no-swipe`.
- Contact CTAs are WhatsApp deep links (`wa.me/56992550408`) with URL-encoded Spanish prefilled text. Keep the encoding when editing.
- In the brand marquee each logo appears twice (the second copy is `aria-hidden` for the loop); keep the pairs in sync.

## Gotchas

- `.split` headings are rewritten at runtime into per-letter `<span>`s and given an `aria-label`. Don't rely on their original DOM text or child structure.
- The intro loader keeps `body.is-loading`; `go()` is a no-op until it finishes (~1.5 s, fallback up to ~4.2 s). Browser automation should wait for `body.is-ready`.
- The hero wheel video (`#heroWheelVideo`) has no `loop`: `script.js` counts `ended` events, replays it twice and stops on the third at `currentTime = 0`, so the wheel ends in its initial position. There is no play/pause control; the SVG wheel is only the fallback.
- Scene 3 previews up to 5 categories from `data/catalogo.json`; each card links to `catalogo.php?cat=<id>`. With fewer than 3 categories the grid still uses 3 columns via `--cols`.
- The catalog writes JSON atomically (temp file + rename) and deletes an image only when it lives under `img/catalogo/`. Apache runs as `www-data`, so `data/` and `img/catalogo/` must stay writable by it.
- Admin access is password-only (`catalogo.php?admin=1`), with a per-session attempt limit. Change the hash in `catalogo-config.php`; generate it with `docker exec seo-repuestos-web php -r "echo password_hash('NUEVA_CLAVE', PASSWORD_DEFAULT), PHP_EOL;"`.
- `?cat=<id>` opens the category server-side (works without JS); `catalogo.js` upgrades it to a native `<dialog>`. Search matches category and product text and ignores accents, and the admin create/edit/delete actions use `fetch` with the CSRF token in `meta[name="csrf-token"]`.
- Categories own their products: each product needs `titulo` and `descripcion`, may have an empty `precio` (shown as "A cotizar") and an optional `imagen`. The editor posts products as a JSON string in the `productos` field; the server revalidates and assigns ids.
- Product photos upload immediately to `catalogo.php?action=upload` (admin + CSRF) and the response path is kept in the row, so the category save stays JSON. Submit stays disabled while an upload is in flight.
- `catalogo_sweep_uploads()` removes `img/catalogo/cat-*` files that no category or product references any more (only after a grace period, to protect uploads in progress). It runs after save and delete.
- "Exportar PDF" calls `window.print()`. The printable document lives in `#catPrint` (rendered server-side at page load) and print CSS hides `.cat-shell`, `.cat-adminbar` and dialogs, so the site banner/header never appear in the PDF. Product rows use `break-inside: avoid` and show their photo when they have one.
- Some selectors are legacy and unused by current markup (e.g. `#cards`, `region-cities`, `map-hq-tag`, brand/product-card CSS blocks). The JS guards them; verify the current markup before debugging them.
- User-facing copy is Spanish (Chile). Keep new text Spanish and preserve brand/contact details.
