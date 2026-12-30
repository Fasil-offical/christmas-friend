# Christmas Friend

A festive, real-time **Christmas Friend** (Secret Santa) web app powered by **Firebase Auth (Google Sign-In)**, **Cloud Firestore Enterprise**, and **Google Cloud Run**.

## Features

- **Google Sign-In with Admin Controls**
  - Admin (`fasildeathshot@gmail.com`, verified email) gets the **Admin Controls** tab
  - Set **Login / Join Window** (open & close date/time)
  - Set **Spin & Reveal Date/Time** — matches stay locked **server-side in Firestore Security Rules** until this timestamp arrives
  - Set **Gift Meeting Date/Time**, **Venue / Meeting Link**, **Budget** (e.g. `₹500`), and **Dress Code / Note**
  - Manage private **exclusion rules** (one-way or both ways)
  - Run the fair draw (single closed loop or general derangement), view private contacts, export pairings as CSV, or reset the draw
- **Participant Experience**
  - Sign in with Google, enter display name, optional private phone, and **wishlist hint**
  - Live 3-stage schedule timeline & countdowns (**Login Window**, **Spin Unlock**, **Gift Meeting**)
  - One-click **`.ics` calendar invite** export for the gift meeting
  - Animated sealed envelope & slot-reel **Spin & Reveal** with confetti burst once unlocked
- **Design & Accessibility**
  - Dual festive themes: **Light Paper** and **Pine Night** (plus **System** default)
  - Gentle snowfall canvas (with Settings toggle & `prefers-reduced-motion` support)
  - Animated native `<dialog>` modals and accessible clipboard copy buttons
- **Security (`firestore.rules`)**
  - Independently audited (**4/5** score)
  - PII (email, phone) isolated in `users_private` and `participants_private`
  - Single verified admin email bootstrapped for event/draw/exclusion management
  - Server-side `request.time` gating on login window and spin reveal unlocks
  - Cross-document atomic `getAfter()` checks coupling `participants.hasRevealed` and `assignments.revealedAt`

## Files

- `src/firebase.js` — Firebase Auth, Google provider, named Firestore DB (`christmas-friend-db`), and structured error handling
- `src/main.js` — Real-time UI controller for participants, admin schedule, exclusions, draw execution, animations, and `.ics` export
- `christmas-friend.js` — Pure ESM matching and verification engine (`generateAssignments`, `verifyAssignments`, `pickRandomFriend`)
- `server.mjs` — Zero-dependency static server for Cloud Run (`dist/` on `$PORT`)
- `firebase-blueprint.json` & `firestore.rules` — Data model blueprint and least-privilege Firestore Security Rules
- `test/christmas-friend.test.mjs` — Unit tests for core matching invariants and sequential live draws

## Local Development

```bash
npm install
npm run dev      # starts Vite on http://localhost:5173
npm run build    # builds production bundle into dist/
npm test         # runs unit tests (10/10)
```