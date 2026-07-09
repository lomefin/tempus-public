# Roller Temp Log

An offline-first web app for logging temperature measurements on conveyor rollers.

Built for walking a conveyor line with a phone and an infrared thermometer: pick the conveyor
and frame, tap a roller position, punch in three temperatures, optionally add a note and a
photo, and save. Everything is stored on the device — no server, no account, no signal
required. When you're back at a desk, export the whole log as JSON or CSV.

## What it does

**Records a measurement** consisting of:

| Field | Values |
|---|---|
| Conveyor | `CV18` or `CV19` |
| Frame | `0001`–`0100` |
| Position | `A`, `B`, or `C` (roller position within the frame) |
| Edge temp | °C, closest edge |
| Mantle temp | °C |
| Environment temp | °C |
| Comment | free text |
| Photo | taken with the camera, stored inline |
| Timestamp | ISO 8601, stamped automatically on save |

Every field is optional — a partially filled measurement still saves.

**Keeps you in flow.** Saving a measurement clears the position, temperatures, comment, and
photo, but *keeps* the conveyor and frame selected, so logging positions A, B, and C on the
same frame is three taps and six numbers rather than a full re-entry each time.

**Works with no connection.** A service worker caches the app shell, so it loads and runs with
the phone in airplane mode. Measurements go straight to IndexedDB on the device.

**Installs like an app.** It's a PWA — "Add to Home Screen" gives it its own icon and a
standalone window with no browser chrome.

**Reads in direct sunlight.** A theme button in the header switches between the dark industrial
theme and a high-contrast daylight theme. The choice is remembered; on first run it follows the
phone's system setting.

**Exports on one tap:**

- **JSON** — every field, including photos as base64 data URLs. This is the complete backup.
- **CSV** — one row per measurement, opens directly in Excel or Sheets. Photos are *not*
  included (a base64 image would overflow a spreadsheet cell); instead a `hasPhoto` column
  records whether one exists. Use the JSON export when you need the images.

## Using it

Open the site once with a connection, then it works offline forever after.

On iOS, Safari → Share → **Add to Home Screen**. On Android, Chrome → menu → **Install app**.

## Data and backups

Measurements live in the browser's IndexedDB, scoped to that device and that browser. They are
not synced anywhere. Clearing site data, or uninstalling the PWA, deletes them.

The JSON export is the only backup path — there is currently no import. Export regularly if the
data matters.

## Development

There is no build step, no dependencies, and no bundler. It is plain HTML, CSS, and JavaScript.

The service worker requires a secure context, so it will not work over `file://`. Serve it over
HTTP instead:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. `localhost` counts as a secure context, so the service worker
and the install prompt both behave as they would in production.

> **When you change `styles.css`, `app.js`, or `index.html`, bump `CACHE_NAME` in `sw.js`.**
> The service worker serves cached assets first; without a new cache name, devices that already
> visited the site keep the old copy.

### Files

| File | Purpose |
|---|---|
| `index.html` | Markup, plus an inline script that applies the saved theme before first paint |
| `styles.css` | Theme tokens, dark + daylight palettes, mobile-first layout |
| `app.js` | IndexedDB access, form logic, list rendering, theme toggle, JSON/CSV export |
| `sw.js` | Service worker; caches the app shell, stale-while-revalidate |
| `manifest.json` | PWA metadata — icons, `start_url`, standalone display |
| `icons/` | App icons (192px, 512px) |

All asset paths are relative, so the app runs correctly from a subdirectory (for example a
GitHub Pages project site at `/<repo-name>/`) as well as from a domain root.

## Deployment

Hosted on GitHub Pages from the `main` branch, root folder. Any push to `main` republishes.

Because the service worker needs HTTPS, `file://` will not work — the app must be served over
HTTPS or from `localhost`.
