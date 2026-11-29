# My Strength Plan

A small, offline workout website for a 3-day or 4-day strength plan using dumbbells,
loop bands, a band platform and an over-the-door anchor. No bench or table needed.

Open `dist/my-workout-plan.html` in any browser, or install the hosted site to your home screen as a PWA.
It works offline (only the YouTube links need internet).

## Features
- **Two programs:** 3 days a week (full body A/B/C) or 4 days a week (upper/lower split). The choice is remembered.
- **Special days:** two extra workouts outside the programs, done on top of a plan or in place of one of its days.
  They count toward the week but never change "Next up".
  - *Chest & back focus:* chest, lats, mid-back and rear shoulders: the muscles under the bra line, front and back.
  - *Bone builder:* for people on GLP-1 medicines. Heavier lifts (6–8 reps), jumps with soft landings, back extensions
    and heavy carries to load the hips and spine. It remembers its heavier weights separately from the plan days.
- **Guided workouts & supersets:** a checkable warm-up and 7 exercises per day with a step jump bar, one-tap pair switching (`1A` ↔ `1B`), and keyboard shortcuts (`←`/`→`, `P` switch pair, `1–3` tick sets, `Space` pause animation).
- **Built-in timers & wake lock:** one-tap rest timer after ticking a set, hold countdown timers (with a 3-second get-ready lead-in and gentle chime) for timed moves like planks and carries, and Screen Wake Lock while working out.
- **Progress & weight history:** ticked sets, what you used ("10 lb", "green band"), per-exercise weight history from past check-ins, and automatic mid-workout resume. Weights are only saved for exercises you actually perform or edit.
- **Check-ins & history:** finishing a workout logs it with how it felt. View or edit past entries, inspect any calendar day, filter through paginated history, or log other activities (a walk, a class) for any past date.
- **Cloud sync:** sign in with a username and password to sync across devices. Changes merge without losing data (program choice and active workout merge independently), and signing into a different account on a shared device prompts before merging.
- **Backup & offline PWA:** export/import JSON backups, and install the hosted site for true offline use via its Web App Manifest and Service Worker.
- **Visuals & dark mode:** battery-friendly animated SVG demos (pausing automatically when paused, hidden, or viewing photos), real start/finish photos, and automatic light/dark mode.

Data is always saved in the browser's local storage first, so the page works offline. When you're signed in it is
also kept in Firestore as one document per account (`users/{uid}`).

Sign-in uses Firebase Authentication (email/password). A username like `roy` is stored as `roy@workout-plan-3a087.firebaseapp.com`.
No email is ever sent, so a forgotten password is reset from the Firebase console (Authentication → Users).
The Firestore rules (`firestore.rules`) only let each account read and write its own document and validate the document shape and size.
Cloud sync is off when the page is opened as a local file.

## Project layout
| Path | What it is |
|---|---|
| `src/template.html` | HTML page shell |
| `src/styles.css` | Light/dark styles and responsive layouts |
| `src/exercises.js` | Exercise library and warm-up routines |
| `src/programs.js` | 3-day, 4-day, and special day programs |
| `src/state.js` | Pure state normalization, sync merge engine, and workout helpers |
| `src/app.js` | UI rendering, timers, wake lock, history, routing, and Firebase sync |
| `src/figures.js` | Animation engine: poses for each exercise, drawn as SVG |
| `src/figtest.html` | Preview sheet showing each animation at five points in the movement |
| `test/state.test.js` | Unit tests for sync merging, weights, timers, and SVG/data integrity |
| `assets/photos/` | Start/finish photos for each exercise |
| `assets/band-platform.png` | Photo of the band platform |
| `build.py` | Validates content and builds `dist/my-workout-plan.html` + PWA files (WebP when Pillow is installed, JPEG fallback on macOS) |
| `firestore.rules` | Firestore security rules (deploy changes with `npx firebase-tools deploy --only firestore:rules`) |

## Building & testing
```bash
pip install pillow        # optional on macOS (falls back to sips JPEG); enables smaller WebP bundle
python3 build.py
node --test test/state.test.js
```

## Publishing (Firebase Hosting)
The site is built, tested, and published to the Firebase project `workout-plan-3a087` by GitHub Actions
(`.github/workflows/firebase-hosting.yml`) on every push to `main`, or on demand from the Actions tab.
It serves `dist/my-workout-plan.html` at https://workout-plan-3a087.web.app.

One-time setup: add a repository secret named `FIREBASE_SERVICE_ACCOUNT_WORKOUT_PLAN_3A087` containing a
service account key for the project (Firebase console → Project settings → Service accounts → Generate new private key).

To deploy by hand instead: `npx firebase-tools deploy --only hosting` from the repo root.

## Credits
Exercise photos are from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain, Unlicense).
Animations were drawn for this project. Form cues are general guidance, not medical advice.
