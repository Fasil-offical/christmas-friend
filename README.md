# Christmas Friend

A general-purpose **Christmas Friend** (Secret Santa) generator and web app built with zero external dependencies.

## The Logic

A valid **Christmas Friend** draw is a random **derangement** of all participants:

1. **Everyone gives once** — each participant is paired with one recipient.
2. **Everyone receives once** — no person is left out or assigned twice.
3. **No self-assignment** — nobody draws their own name (`giver ≠ receiver`).
4. **No mutual pairs (optional, recommended)** — prevents `A → B` and `B → A` from happening at the same time (requires 3+ people).
5. **Single closed loop (default)** — shuffles everyone into one cycle (`A → B → C → D → A`), which automatically satisfies all rules above when there are no exclusions.
6. **Custom exclusions (optional)** — supports one-way (`A → B`) and two-way (`A ↔ B`) exclusions (e.g., partners, roommates, or last year’s match). When exclusions are present, a randomized backtracking solver with Warnsdorff / MRV heuristics finds a valid assignment or reports clearly if the constraints are impossible.
7. **Fairness & verification** — uses `crypto.getRandomValues` with Fisher–Yates shuffling and self-verifies every draw before displaying it.

## Files

- `christmas-friend.js` — Reusable matching and verification module (works in both browsers and Node.js).
- `index.html`, `styles.css`, `app.js` — Responsive web app with:
  - Single-name entry or bulk paste
  - Optional exclusion rules and event details (title, budget, date)
  - Private **Pass & Reveal** dialog so each friend only sees their own match
  - Guarded **Organizer View** with copy-all, CSV, and JSON export
  - Local-only persistence (`localStorage`) — no backend or tracking
- `test/christmas-friend.test.mjs` — Unit tests covering core invariants, exclusions, edge cases, and distribution fairness.

## Run Locally

### Web app
Open `index.html` directly in any browser, or serve it locally:

```bash
python3 -m http.server 8000
```

### Logic module (Node.js)

```js
const { generateAssignments, verifyAssignments } = require('./christmas-friend.js');

const result = generateAssignments(['Asha', 'Ben', 'Diya', 'Joel'], {
  singleCycle: true,
  exclusions: [{ from: 'Asha', to: 'Ben', mutual: true }]
});

console.log(result.pairs);
console.log(verifyAssignments(['Asha', 'Ben', 'Diya', 'Joel'], result.pairs, {
  singleCycle: true,
  exclusions: [{ from: 'Asha', to: 'Ben', mutual: true }]
}));
```

### Run tests

```bash
node --test test/christmas-friend.test.mjs
```