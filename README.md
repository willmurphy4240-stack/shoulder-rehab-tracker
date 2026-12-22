# Shoulder Rehab Tracker

A personal, local-first app for tracking recovery after shoulder labral repair:
days post-op, a typical-phase estimate (confirmed by your PT), exercise logs,
pain, range of motion, strength side-to-side, milestones, and a printable
two-week summary for PT.

Everything is stored on the device in IndexedDB. There are no accounts,
analytics or cloud sync. Phase names are labels only, not medical advice.

## Logging a session

The app opens on today's page, laid out like a printed workout log.

- Grey numbers are what you did last time. Tap a box to type over one, or tap
  **Next** to accept it and move on.
- Tick an exercise's box to record it exactly as last time.
- Every set has its own weight (lb, band or bodyweight) and reps or seconds.
- Changes save as you make them. Tap another day in the week strip, or the big
  date, to fill in or fix a past day.

## Run it on your laptop

You need Node.js 20 or newer.

```powershell
cd shoulder-rehab-tracker
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm test` | Unit tests (date math, phases, stats, database, backup, CSV) |
| `npm run build` | Type-check and build the installable app into `dist/` |
| `npm run preview` | Serve the built app locally |

## Use it on your iPhone

The app is hosted on GitHub Pages (see `.github/workflows/deploy.yml`).

1. Open the site in **Safari** on the iPhone.
2. Tap **Share → Add to Home Screen**.
3. Open it from the Home Screen icon from then on. It works offline, and iOS
   keeps an installed app's data; data in a plain Safari tab can be cleared
   after a few weeks of not visiting.

## Phone → laptop

Data lives on each device separately. To see your phone's logs on the laptop:

1. On the phone: **Settings → Back up (JSON)**, then save it to OneDrive or
   email it to yourself.
2. On the laptop: open the app, **Settings → Restore from backup**, and pick
   the file. Restoring **replaces** what's on the laptop.

Back up now and then anyway: it's your only copy if the phone is lost.

## How the numbers work

- **Day N post-op**: the surgery date is day 0. Dates are stored as plain
  calendar dates (`YYYY-MM-DD`) and "today" is taken in America/Chicago, so
  daylight saving time and travel never shift the count.
- **Week W, day D**: week 0 is days 0-6, week 1 is days 7-13, and so on.
- **Typical phase**: each phase in the (editable) table runs from its start
  week until the next one starts. Defaults: 1 Protection (weeks 0-3),
  2 Protected motion (4-5), 3 Early strength (6-8), 4 Transitional (9-11),
  5 Strengthening (12-16), 6 Return to sport (17+). The original plan had
  week 12 in two phases and "months 4-6" for phase 6; those were resolved this
  way. A "PT cleared me" date overrides the estimate.
- **Where others typically are**: reference ranges taken from published
  Hospital for Special Surgery guidelines (SLAP II repair and anterior
  stabilization), with links. Shown for comparison only.
- **Streak**: consecutive post-op weeks that hit the weekly target. The
  current week only counts once it hits the target and never breaks the streak
  while it's in progress.
- **Pain during exercise**: the highest entry for that day.
- **Strength %**: repaired-side load ÷ other-side load for one-arm external
  rotation. Bands are converted with the approximate lb in **Settings → Bands**
  (TheraBand-style order by default, where yellow is lighter than red). Edit
  them to match your bands.

## Project layout

```
src/
  lib/          dates, phases, stats, planner page logic, database (Dexie), backup/CSV, demo data, tests
  screens/      Setup, Day page (log), Progress (Dashboard.tsx), Check-in, History, Exercises, Settings, PT summary
  components/
    ui/         shadcn components, including fitness-bento-grid.tsx (the design source)
    app/        app building blocks (cards, scales, charts)
```

The look follows `components/ui/fitness-bento-grid.tsx`: near-black page,
#121212 cards with 16px corners, neon lime accent and pill buttons, with its
light theme available in Settings. The font is Geist, bundled with the app, in
place of the component's Satoshi, which loads from an online font service.

Stack: React, TypeScript, Vite, Tailwind CSS v4, shadcn, Dexie (IndexedDB),
Recharts, vite-plugin-pwa, Vitest.

## Example data

First-run setup can add three weeks of example logs so the dashboard isn't
empty. They're labeled "Example" and removed with **Clear examples** on the
dashboard (or in Settings). Your own logs are never touched by that.
