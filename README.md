# Al-Maktabah (QuraanApp)

A calm, offline-ready **installable Progressive Web App** of the Holy Qur’an, the
99 Names of Allah, and duas — turning a multi-page website into an app.

> “Al-Maktabah” — the library — an interactive library of the Qur’an, 99 Names, and duas.

## What changed from the website

The original site was a static multi-page site (one HTML page per section: home, 99 Names,
Qur’an, Juz’, Surah, Duas, Admin). It has been transformed into a single-page, installable app:

- **Installable PWA** — a web app manifest, generated brand icons (192/512/maskable + Apple touch icon),
  and an `beforeinstallprompt`-driven **Install** button in the header. On supported browsers users can
  install it to the home screen and launch it standalone.
- **Offline-first** — a service worker (`sw.js`) precaches the app shell and all local assets, serves the
  shell as the navigation fallback, and falls back to cache for same-origin assets. The app works without a connection.
- **In-app navigation (SPA)** — navigation is now hash-based (`#/quran`, `#/surah?s=2`, …) with no
  full-page reloads, history-aware back/forward (`hashchange`), and deep links that survive a refresh.
  All in-app links are intercepted and routed without a reload; the original `.html` files remain as
  no-JS redirect stubs, so old bookmarks still land on the app.

## Running locally

```bash
# Node ≥ 18 — serve the static files (no build step)
node serve.js
# open http://localhost:8787  (or the live preview)
```

No dependencies, no build step. HTTPS is required for service workers / installability
(on a local network, browsers generally require localhost or HTTPS).

## Structure

```
index.html                # the app shell (single entry point)
manifest.webmanifest     # PWA manifest (standalone, portrait, brand colors)
sw.js                    # offline service worker
serve.js                 # tiny static server for local preview
css/styles.css           # all styles (brand palette, mobile bottom nav, etc.)
js/app.js                # routing + all app logic
js/data-names.js         # the 99 Names
js/data-quran.js         # Tanzil Uthmani text (gzip-compressed, decoded at runtime)
icons/                   # generated brand icons (any + maskable + Apple touch)
*.html (names/quran/...) # thin redirect stubs → index.html (legacy deep links)
```

## Notes

- The Qur’an text ships as a compressed base64 payload (`data-quran.js`) and is decoded at runtime —
  fully static, no server-side data.
- Fonts are embedded as base64 (self-contained, offline-friendly).
