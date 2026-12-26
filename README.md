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


## Asma ul Husna — 99 names audio (topic player + per-name players)

The Names page has **one player at the top** (plays the full reading of all 99 names) and a
**small play icon on each name card**. The audio is a **local file** at
`assets/names/asma-ul-husna.mp3` — it plays in the website and the installed PWA alike.

To enable offline audio:

1. Place the recording at `assets/names/asma-ul-husna.mp3` (e.g. extracted from the YouTube
   reading).
2. Add the path to `PRECACHE` in `sw.js` (one line — see the comment there) and bump `VERSION`.

**If that file is missing**, the topic player and per-name buttons remain tappable, but pressing play
shows a "Audio is not available yet" toast — nothing breaks, the rest of the app works normally.

## Setting up the free backend (Supabase) — syncs duas across your devices

By default the app saves duas **on each device only** (browser storage). To sync
them across every device you use, connect the app to a free **Supabase** project.
No server or code hosting required — it's a managed free backend.

**Total setup: ~5 minutes.**

1. **Create the project**
   - Go to <https://supabase.com> → sign up (free, no credit card).
   - Click **New project** → give it a name (e.g. `al-maktabah`) → create a database password.
   - Wait ~1–2 minutes for the project to finish provisioning.

2. **Create the table**
   - In your project, open **SQL Editor** → **New query**.
   - Paste the contents of `supabase-schema.sql` from this repo → click **Run**.

3. **Get the two values**
   - Open **Project Settings → API**.
   - Copy the **Project URL** (looks like `https://abcdefghij.supabase.co`).
   - Copy the **anon public** key (a long `eyJ...` string starting with `eyJ`).
   - Paste both into `js/config.js`:
     ```js
     window.ALM_CONFIG = {
       supabaseUrl: 'https://abcdefghij.supabase.co',
       supabaseAnonKey: 'eyJ...your-anon-key...'
     };
     ```

4. **Done.** Reload the app on one device, add a dua in **Admin → Add dua**, then
   open the app on another device — the dua appears there automatically (and every ~45s while the app is open).

**⚠️ Never paste a Supabase service-role key here.** Only use the **anon** (public) key above —
the anon key is designed to be embedded in the browser by design. The service-role key bypasses
Row Level Security and must never appear in client-side code or a public repo. Keep `js/config.js`
out of your public commits, or use it only in a private/personal repo. Behind an RLS-enabled table
the anon key is enough; for a strictly personal app the policies in `supabase-schema.sql` are fine.

Notes & honest limitations:
- The anon key is part of the public app by design (see the warning in `supabase-schema.sql`).
  For a strictly personal single-user app this is fine. For shared/multi-user, use Supabase Auth
  instead.
- If the backend is unreachable (offline, wrong key), the app falls back to local storage with a
  banner-free "offline" indicator — everything still works.
- To go back to local-only: empty the `supabaseUrl`/`supabaseAnonKey` in `js/config.js`.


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
