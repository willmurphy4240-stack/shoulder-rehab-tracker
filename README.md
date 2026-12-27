# Shoulder Rehab Tracker

A personal, local-first app for tracking recovery after shoulder labral repair:
days post-op, a typical-phase estimate (confirmed by your PT), exercise logs,
pain, range of motion, strength side-to-side, milestones, and a printable
two-week summary for PT.

Everything is stored on the device in IndexedDB, so it works offline. An optional
Supabase project backs it up and keeps devices in step (see below). No analytics. Phase names are labels only, not medical advice.

## The daily page

The app opens on today's page: PT, then the day's lift or run, then abs or neck.

| Day | PT | Workout |
| --- | --- | --- |
| Mon | Strength | Legs, abs |
| Tue | Mobility | Speed run, neck |
| Wed | Off | Upper body, abs |
| Thu | Strength | Easy run, neck |
| Fri | Mobility | Back, abs |
| Sat | Off | Long run |
| Sun | Off | Rest |

- Grey numbers are today's target. Tap a box to type over one, or tap **Next**
  to accept it. Tick an exercise to record it as planned.
- Tap an exercise to swap it, just today or from now on. **Change** switches the
  day's PT or workout.
- **Add a tempo run** puts one under a lifting day. Each is a step up from the last.
- **Push the rest of the week back a day** moves that day and everything after it.
- Every set has its own weight and reps, and changes save as you make them.
- Last time's sets sit under today's. Progress shows whether each lift's best set
  went up.
- Every 4th week is for recovery: fewer sets and shorter runs.

The PT lists follow the University Orthopedics (Brown) Bankart repair protocol,
phases V to VII. Your own PT has the final say.

The plan lives in `src/lib/plan.ts`: exercises, rep ranges, the weight rules and
the 13-week build to the Bearathon (March 20, 2027). Edits made in the app are
saved on the device and included in backups.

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

## Cloud backup (Supabase)

1. Create a Supabase project and run the SQL in `supabase/migrations`.
2. Put the project URL and **publishable** key in `src/lib/cloud-config.ts`. Both
   are public by design. Never add the secret or `service_role` key.
3. In the app, open **Settings** and create an account.

This is already done for the live app. With no URL or key, the feature is hidden. Each save adds a version to
`tracker_versions`; the app has no permission to change or delete one. The newest
50 are kept, plus the last from each earlier day. When two devices differ,
`src/lib/snapshot.ts` combines them, and a device that suddenly lost its workouts
gets them back instead of deleting them from the cloud.

## Phone → laptop

With cloud backup on, sign in on both devices. Without it:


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
