# Pre-flight Checklist ✈️

> A pre-flight checklist & flight-day timeline planner for GA pilots — a static web app; your data stays on your device.

A pre-flight checklist built for your phone. It walks you from planning, through the day before, leaving home, engine start and taxi, and run-up, all the way to after shutdown. Enter your route and rental window, and it estimates each leg's time plus when to wake up and when to leave.

> The app interface is currently in Traditional Chinese.

## Features

- **Timeline checklist**: Planning → Day before → Before leaving home → Arrival, engine start & taxi → Run-up → After shutdown
- Built-in PAVE, NWKRAFT (FAR 91.103), AV1ATE, IMSAFE, ARROW, ATOMATOFLAMES / FLAPS / GRABCARD
- **VFR / IFR and day / night filters** — only the items that apply are shown
- **FAR 91.213(d) inoperative-equipment flowchart** (for aircraft without an MEL)
- **Add a flight**: departure/arrival airports, stops, and rental window → automatic leg-time estimates, wake-up / leave / takeoff / parked times, and how much margin remains before the rental ends
- Add, edit, reorder and delete your own checklist items
- **Settings**: home label, default airport, cruise speed, drive time (separate values before/after a cutoff time), wake-to-door time, and more
- **Air Fleet (KCDW) preset** (Air Fleet Training Systems, Caldwell, NJ): weather minimums, practice area, fuel reserves, FRAT link, emergency phone. If you don't rent there, just turn it off in Settings

## How to open it

Open this repo's GitHub Pages URL in your phone's browser:

```
https://<your-github-username>.github.io/<repo-name>/
```

### Add to Home Screen (use it like an app)

- **iPhone (Safari)**: Share button → "Add to Home Screen"
- **Android (Chrome)**: menu (top right) → "Add to Home screen" / "Install app"

Once added, it opens full-screen with its own icon.

## Where is my data stored?

**Only in your own browser (localStorage).** Nothing is uploaded to any server, and there are no accounts. That means:

- Each phone and each browser keeps its own separate data
- Clearing browser data erases it. Before switching phones, go to Settings → Export backup to save a file, then Import backup on the new phone
- If you share the URL with a friend, they get a fresh, empty copy and can't see your data

## Make your own copy (Fork + GitHub Pages)

1. Click **Fork** at the top right of this repo
2. In your forked repo, go to **Settings → Pages**
3. Under **Source**, choose **Deploy from a branch**, set Branch to **`main`** and folder to **`/docs`**, then click **Save**
4. Wait a minute or two; the URL appears on the same page: `https://<your-username>.github.io/<repo-name>/`

`docs/` already contains the built site, so it goes live without a separate build.

### Editing the source (optional)

Source code is in `src/` (React + TypeScript + Tailwind, built with Vite). Requires Node.js 20+:

```bash
npm install
npm run dev      # local preview
npm run build    # regenerate docs/
```

After making changes, commit and push `docs/` too, and GitHub Pages will update.

- Default checklist content: `src/store.ts` (`SEED`)
- Default settings: `src/store.ts` (`DEFAULT_SETTINGS`)
- Time calculations: `src/flightPlan.ts`
- Airport data: `src/airports.ts` (public-domain OurAirports data, limited to US airports within about 350 nm of KCDW; for airports not in the database, enter each leg's minutes manually)

## License

[MIT](LICENSE)

## ⚠️ Safety disclaimer

This is a **personal aid**. It does not replace the POH/AFM, FAR/AIM, your rental operator's rules, or your instructor's judgment. Content may be wrong or out of date. Leg times are rough estimates from straight-line distance and cruise speed, with no allowance for wind, altitude, routing or airspace. Always rely on a proper flight plan, official weather sources and applicable regulations. The pilot in command is directly responsible for, and is the final authority as to, the operation of the aircraft (FAR 91.3).
