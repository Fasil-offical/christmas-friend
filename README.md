# Christmas Friend

A simple, strictly private **Christmas Friend** web app powered by **Firebase Auth (Google Sign-In)**, **Cloud Firestore Enterprise**, **`firebase-admin`**, and **Google Cloud Run**.

## How it works

1. **Sign in with Google** and join the draw with your name and optional wishlist hint.
2. **Admin only sets dates** — `Spin date & time` and `Gift meeting date & time` (plus optional budget/note).
3. **Automated 1-to-1 & onto matching at spin time** — when spin time arrives, the trusted server endpoint (`POST /api/auto-draw`) runs a Firestore transaction that assigns every joined participant to exactly one unique random friend (**bijection**: one-to-one, onto, every friend in the codomain has exactly one preimage in the domain, zero self-matches).
4. **Total privacy (even from admin)** — `firestore.rules` blocks **everybody** (including the admin) from reading, listing, creating, overwriting, or deleting anyone else's assignment. Each person can only open their own match after spin time.
5. **Everything on one page** — live countdowns, gift date `.ics` export, animated snowfall & confetti reveal, and Light Paper / Pine Night themes.

## Local Development

```bash
npm install
npm run dev      # Vite dev server on http://localhost:5173
npm run build    # Builds dist/
npm test         # Runs unit tests (10/10)
```