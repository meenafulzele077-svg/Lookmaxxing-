# LookMaxing

Local-first habit + photo-journal tracker. Vanilla HTML/CSS/JS, no bundler, no npm runtime deps.

## Read this first
- `HANDOVER.md` — full technical handover: phase status, architecture, known bugs B1–B11.
- `HANDOVER-CODE.txt` — EVERY source file concatenated into one text file (for AI review).
- `EXCLUDED.md` — what is not in this repo and why.
- `lookmaxing-handover.zip` — complete project archive.

## Run
    node --check app.js && node --check cloud.js
    node test/tracking.test.js
    node test/sync.test.js
    node server.js        # http://localhost:8080

## Deploy Firestore rules
    npm install -g firebase-tools
    firebase login --no-localhost
    firebase use lookmaxxing-b34c6
    firebase deploy --only firestore:rules

## Status
Phases 1–2 verified on device. Phase 3 (Firebase) present but BROKEN at this commit.
Phases 4–6 (Cloudinary / PWA / Android) NOT implemented. All photos are device-local.
