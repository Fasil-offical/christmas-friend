# Christmas Friend

A general-purpose, cloud-ready **Christmas Friend** (Secret Santa) web app with festive animations, local accounts, wishlist hints, random live spinner draws, and gift meeting scheduling.

> **Local first, Cloud later:** Everything currently runs purely in the browser (`localStorage`) with zero external dependencies. Account and saved-event operations go through `auth-store.js`, ready to swap in Firebase Auth / Firestore or any backend API later.

## Features

- **Designs & Animations**
  - Dual festive themes: **Light Paper** and **Pine Night** (plus **System** default), synced via `<meta name="color-scheme">`
  - Gentle canvas snowfall animation (automatically respects `prefers-reduced-motion` and has a toggle in Settings)
  - Gift shuffle overlay during full draws, animated sealed wax-seal envelope reveals, slot-reel ticker for live random picks, and confetti bursts
- **Local Login & Saved Events (`auth-store.js`)**
  - Create account / Sign in / Profile / Sign out using salted Web Crypto SHA-256 hashing in local demo mode
  - Guest access works immediately without a login wall
  - Save, reload, and delete multiple Christmas Friend events per local account
- **Participant Options**
  - Add participants with **Name**, optional **Email/Phone**, and optional **Wishlist hint**
  - Bulk paste (`Name`, or `Name | Wishlist | Contact`)
  - Search/filter, shuffle order, and one-way (`A → B`) / two-way (`A ↔ B`) exclusion rules
- **Draw Modes (`christmas-friend.js`)**
  - **Full Group Draw**: Single closed loop (`A → B → C → A`) or general derangement with optional no-mutual-pairs rule
  - **Quick Random Pick Spinner**: Draw one friend at a time live—checks solvability at each step so the last person never gets stuck with themselves
  - **Pass & Reveal** sealed envelopes and guarded **Organizer View** (copy slips, CSV, JSON)
- **Gift Meeting Date & Time**
  - Schedule **Date**, **Time**, **Venue / Meeting Link**, **Budget** (e.g. `₹500`), and **Dress Code / Note**
  - Live **Countdown timer** (`Days : Hrs : Min : Sec`)
  - One-click **`.ics` calendar invite** download

## Run Locally

Open `index.html` directly in a browser, or start a quick local server:

```bash
python3 -m http.server 8000
```

## Run Tests

```bash
node --test test/christmas-friend.test.mjs
```

## Connecting to Cloud Later

Replace the implementation inside `auth-store.js` while keeping the same async contract:

- `getSession()`
- `signUp({ name, email, password })`
- `signIn({ email, password })`
- `signOut()`
- `listEvents()`
- `saveEvent(eventData)`
- `deleteEvent(eventId)`

Then deploy the static files to Cloud Run, Firebase Hosting, or GitHub Pages.