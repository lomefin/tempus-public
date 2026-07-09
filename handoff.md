# Roller Temp Log — Project Handoff

## Objective
Log temperature measurements for conveyor rollers, tagged with their positional info, working fully offline, with a one-tap JSON export.

## Source requirements
- **Conveyors:** CV18, CV19
- **Frames:** 0001–0100
- **Roller positions within a frame:** A, B, C
- **Temperature points per measurement:** closest edge, mantle, environment (all °C)
- **Per measurement:** timestamp, three temperatures, comment, picture — all fields optional
- **Storage:** local database (no server), plus a button to export all data as JSON

## What was built
A single-page Progressive Web App (PWA):

| File | Purpose |
|---|---|
| `index.html` | Form (conveyor/frame/position/temps/comment/photo) + saved-entries list |
| `styles.css` | Dark, industrial-style theme; mobile-first layout |
| `app.js` | IndexedDB read/write, form logic, list rendering, JSON export, SW registration |
| `manifest.json` | PWA metadata (name, icons, start_url, standalone display) |
| `sw.js` | Service worker — caches the app shell for offline load |
| `icons/icon-192.png`, `icons/icon-512.png` | App icons |

## Data model (IndexedDB store: `measurements`)
```
id           auto-increment
conveyor     "CV18" | "CV19" | null
frame        "0001"–"0100" (zero-padded string) | null
position     "A" | "B" | "C" | null
timestamp    ISO string, set automatically on save
edgeTemp     number (°C) | null
mantleTemp   number (°C) | null
envTemp      number (°C) | null
comment      string | null
photo        base64 data URL | null
```

## How it works
- **Offline-first:** all reads/writes go to IndexedDB in the browser — no network calls needed for core function.
- **Service worker:** caches HTML/CSS/JS/manifest/icons on install, so the app loads with no connection after the first visit.
- **Export:** reads every record from IndexedDB and triggers a browser download (`roller-temp-export-<timestamp>.json` / `.csv`). JSON carries every field including photos; CSV omits the photo and carries a `hasPhoto` column instead, because a base64 data URL overflows a spreadsheet cell.
- **Photos:** stored inline as base64 inside IndexedDB (not a separate file store).
- **Save keeps context:** conveyor and frame stay selected after a save; position, temperatures, comment and photo reset. Logging A→B→C on one frame needs no re-entry.
- **Theme:** dark by default, with a high-contrast daylight theme for outdoor sun. Toggle in the header, remembered in `localStorage`, falling back to the OS setting.

## Deployment status
**Hosted on GitHub Pages:** https://lomefin.github.io/tempus-public/

Served from branch `main`, root folder; any push to `main` republishes. All asset paths are
relative, so the app works from the `/tempus-public/` subpath. A `.nojekyll` file keeps Pages
from running the files through Jekyll.

The app must be served over HTTPS (or localhost) for the service worker and install prompt to
work — it will not function correctly opened directly as a local file (`file://`).

⚠️ **Bump `CACHE_NAME` in `sw.js` whenever a shell asset changes.** The service worker serves
cached assets first; without a new cache name, devices that already visited keep the old copy.

## Known limitations / things to watch
- Photos stored as base64 will grow the IndexedDB size — fine for normal use, but heavy for large volumes of photographed entries.
- No cloud sync/backup — data lives only in the browser's local storage on that device. The JSON export is the only backup path currently.
- No edit function for saved entries — only add and delete.
- No authentication/multi-user separation — single local dataset per device.

## Possible next steps
- Finish hosting on GitHub Pages (or another static host) and confirm install/offline behavior on a real device.
- Add an edit option for existing entries.
- Add an "import JSON" counterpart to the export, for restoring/merging data across devices.
