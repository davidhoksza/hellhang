# HellHang

A small hangboard training app (installable PWA). No accounts, no server: everything is stored on the phone.

- Full-screen hang / rest timer with beeps, voice cues and vibration; keeps the screen awake.
- Choice of sound for the end of a hang: countdown beeps, one longer beep, double beep, falling tones, bell, whistle, buzzer or none (Settings → End of hang sound).
- Workouts made of exercises (hangs or pull-ups) with holds picked on a drawing of the board, grip, fingers per hand, timings and added weight.
- Drawn hands on the board show which fingers to use for each exercise.
- Colour themes: Lavender (default), Mint, Peach, Sky and Night (Settings → Colours).
- Boards: 2Climb Onsight (with a photo and hold depths) plus generic boards and a builder for your own.
- History: streak, 4-week calendar, session list, optional max-hang and pull-up logs.
- Import of HangTime profile exports (Settings → Import HangTime export).
- Updates from inside the app (Settings → App version). Workouts, boards, history and settings are kept.

## Run locally

Any static file server works, e.g. `python3 -m http.server` in this folder, then open http://localhost:8000.

## Deploy

Served by GitHub Pages from the `main` branch root. Bump `VERSION` in `sw.js` on each release: phones only see an update when that file changes, and they keep running the installed version until the user installs the new one or closes the app. Add any new file to `FILES` there too.

## Files

- `index.html`, `styles.css`, `app.js` – the app (vanilla JS modules, no build step)
- `data.js` – boards and starter workouts
- `seed.js` – workouts imported on first launch
- `update.js` – finds and installs new versions
- `sw.js`, `manifest.webmanifest`, `icon*` – offline and install support
