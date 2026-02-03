# Land Size Measure Web App

A production-ready browser app to measure land area by:

- walking the boundary with phone GPS,
- importing drone tracks (`.geojson`, `.json`, `.gpx`),
- drawing manually, or
- simulating boundary movement without leaving your spot.

## Implemented features

- Accurate geodesic area/perimeter (Turf.js)
- Full manual polygon control (add/remove nearest/drag vertex handles)
- Multi-point selection tools (select points, nudge, rotate, scale)
- Polygon templates (free, rectangle, circle)
- Custom polygon styling (boundary color, fill color, opacity)
- Plot code assignment + lookup by code
- Basemap picker (road, satellite, topographic, light)
- Street View launch at current map center (with popup-block fallback)
- Map location search (type place/address and move map there)
- Collapsible side panel with tabbed sections + on-map legend
- GPS smoothing + noisy sample rejection + speed jump filtering
- Calibration controls (accuracy threshold, smoothing, min spacing, max speed)
- Unit modes: metric, acres+ft², imperial
- Plot metadata: name, owner, notes
- Save/load/delete measurements (local storage)
- Export report as PDF/image (with metadata + coordinate table)
- Export option: include or hide edit handles in report captures
- Backup export/import (JSON) and current boundary export (CSV)
- Optional cloud sync (push/pull to your endpoint)
- PWA support (installable + offline core caching)
- Mobile-responsive UI optimized for touch

## Run locally

```bash
python3 -m http.server 8080
# Open http://localhost:8080/land-measure-app/
```

## Automated tests

```bash
node --test /Users/lexistudio/land-measure-app/tests/measure-utils.test.mjs
```

## Cloud sync endpoint contract

- **Push** (`POST`): app sends `{ schemaVersion, deviceId, sentAt, measurements }`
- **Pull** (`GET`): endpoint returns either `[{...measurement}]` or `{ measurements: [...] }`
- Merge strategy is by `id`, newest `updatedAt` wins.

## Notes

- For GPS mode on mobile, use HTTPS or localhost.
- Walking workflow: Start Recording -> walk boundary -> Stop GPS -> Close Polygon -> Save.
- Install prompt appears when browser supports PWA install.
- Map snapshots inside report use a fallback card; boundary data and metrics remain accurate.
