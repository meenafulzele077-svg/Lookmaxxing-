> HISTORICAL SNAPSHOT: This document predates the current Cloudinary photo-vault branch state. For current implementation and verification status, see [CURRENT-STATUS.md](CURRENT-STATUS.md).

# LookMaxing — Technical Handover

Source of truth: the working tree at this commit. Planned work is NOT described as done.

## 0. Executive state
- Local-first app (guest + demo) works; accepted on device.
- Firebase cloud layer exists in code but is NON-FUNCTIONAL at this commit (B1/B2/B3).
- A corrective package for sync.js / cloud.js / test/sync.test.js was authored but is NOT applied here.
- Cloudinary, PWA and Android were never started.

## 1. Phase report
### Phase 1 — Local-first build — IMPLEMENTED AND VERIFIED
SPA shell + SVG sprite; lavender/purple design system; responsive mobile bottom-nav + desktop
sidebar; welcome/onboarding; home; Log Today; Progress (calendar, gallery, slideshow, lightbox,
before/after, saved views, search); Challenges; Motivation (notes CRUD, JSON import, pin, reorder,
bulk delete); Notifications prefs; Settings; Goals; Vault & Data (export/import/reset with undo);
demo sandbox with canvas-generated sample photos; IndexedDB original-quality vault;
zero-dependency Node static server.
Evidence: owner-reported "Baseline: OK" (syntax all files, both Node suites, HTTP 200).
Repaired earlier: truncated paste (SyntaxError line 1240) -> chunked writes; busybox absent -> server.js.

### Phase 2 — Tracking consolidation — IMPLEMENTED AND VERIFIED
tracking.js pure engine. One shared `day` scope for Daily + active fixed challenge (shared records,
shared streak, break together). `unlimited` fully independent. v1->v2 migration merges duplicate day
records (keeps front photo, absorbs side photos, max count, latest ts), idempotent. Streak/best/total;
challengeInfo active|broken|completed|none; restart/abandon archive to history; calendar
done/partial/missed/today/future; month-crossing, leap-year, midnight handling.
Evidence: owner-reported "PHASE 2 ACCEPTED — ALL 7 ON-DEVICE ACCEPTANCE TESTS PASSED".

### Phase 3 — Firebase Auth + Firestore — BROKEN (cloud) / IMPLEMENTED BUT NOT VERIFIED (rest)
Present: firebase-config.js; sync.js entity engine (LWW updatedAt, deviceId tie-break, tombstone
precedence, coalesce, chunk, backoff, cursors, state<->entities, diff); cloud.js (email/password,
Google popup + redirect fallback, reset, sign-out, per-uid workspaces, Merge/Keep/Load link dialog
with snapshot, 1200ms debounced outbox, writeBatch groups of 20, incremental pull
`where updatedAt > cursor orderBy updatedAt limit 300`, no onSnapshot, status chip, Account + Sync
screens, runtime-error recorder, demo gate); firestore.rules; firebase.json; .firebaserc.
Not verified: rules publication, all auth flows, cross-account isolation, offline queue, conflict
resolution, second-device recovery.

### Phase 4 — Cloudinary — NOT IMPLEMENTED
No cloud name, no preset, no upload/retrieval/deletion code, no Web Crypto. All photos local-only.

### Phase 5 — PWA — NOT IMPLEMENTED
No manifest, no service worker, no icons, no offline shell. (JSON backup/restore exists from Phase 1.)

### Phase 6 — Android — NOT IMPLEMENTED
No Capacitor project, no native shell, no notification plugin, no CI workflow.

## 2. Known bugs at this commit
B1 cloud.js:24 `const[A,F]=await Promise.all([app,auth,firestore])` — three modules imported, two
   destructured. Firestore module discarded; `F.getFirestore` undefined; ensureSdk() throws.
   ALL auth and ALL sync dead. Highest priority.
B2 app.js:1177 binds `hashchange` to the ORIGINAL `render`. cloud.js reassigns `render` without
   removing/rebinding that listener, so #/account and #/sync run the original render whose `views`
   map lacks those routes -> TypeError -> "Something hiccuped" + stale DOM.
B3 Sign-out leak: workspace access gated only on `App.workspace`, never on an authenticated user;
   sign-out performs no teardown. Account progress remains visible after logout. Privacy issue.
B4 sync.js diff is timestamp-only. app.js mutations (prefs, notes, goals, profile, quick-add `ts`)
   never bump `updatedAt`, so most local edits never enter the outbox.
B5 entitiesToState re-materialises tombstoned day/session records with original count/photos.
B6 Baseline keeps keys absent locally -> missing-key branch re-emits the same delete every sync.
B7 `retryDelay(Math.max(...outbox.map(...)))` yields -Infinity when outbox empty in catch path.
B8 flush/pull early-return when `!Cloud.sdk`; "Retry failed" before ensureSdk can no-op.
B9 No render() after pull/link on non-account routes -> merged data invisible until navigation.
B10 Conflict counter increments on timestamp differences even when content is identical.
B11 Delete payload omits `date`; day/session rules require `date == request.resource.data.date`.
   Passes only because merge:true retains an existing doc's date; first-write deletes would fail.

## 3. Architecture
Classic scripts, no bundler. Load order: firebase-config.js -> sync.js -> tracking.js -> app.js -> cloud.js.
app.js owns state, hash routing, views, delegated events. tracking.js and sync.js are UMD
(browser + Node). cloud.js wraps app.js globals (save, loadState, render, renderTop, vSettings,
toggleDemo) instead of editing app.js; app.js is byte-for-byte the Phase 2 build.
localStorage keys: lm.mode, lm.state.real, lm.state.demo, lm.state.u.<uid>, lm.deviceId,
lm.outbox.<ws>, lm.cursors.<uid>, lm.linked.<uid>, lm.snapshot.<ws>.<ts>, lm.errors.
IndexedDB: `lm-photos-<mode>`, store `photos`, keyPath `id`, value {id, blob, date, view, size, name}.
Original bytes stored untouched; object URLs cached, revoked on workspace/demo switch.
Sync: local write -> save() wrapper -> markDirty diff vs baseline -> persisted outbox -> debounce
-> coalesce per document -> writeBatch <=20 (set merge:true; deletes as tombstones) -> incremental
pull per collection with stored cursors -> LWW merge -> apply -> reset baseline. No realtime listeners.
Backup: JSON export of state only (no blobs); import validates + migrates + Undo; Reset requires
typing RESET, snapshots, defers photo purge 8s so Undo can cancel.

## 4. Firestore
users/{uid}                         profile {name,height,updatedAt,deviceId,date}
users/{uid}/goals/{daily|challenge|unlimited}
users/{uid}/dayRecords/{YYYY-MM-DD} shared chain {date,count,photos{front,left,right},lighting,note,...}
users/{uid}/sessionRecords/{date}   Unlimited chain, same shape
users/{uid}/notes/{noteId}
users/{uid}/history/{runId}
users/{uid}/settings/prefs
users/{uid}/meta/{docId}            permitted by rules; not written by code
`photos` carries local IndexedDB IDs only. No image bytes ever leave the device.
Rules: owner-only subtree (request.auth.uid == uid) + field validation + default deny.
day/session writes require numeric updatedAt, numeric count, matching `date`; day count >= 0.
No composite index needed (inequality and orderBy both on updatedAt). Full text: firestore.rules.

## 5. Firebase handover
projectId lookmaxxing-b34c6 · authDomain lookmaxxing-b34c6.firebaseapp.com
storageBucket lookmaxxing-b34c6.firebasestorage.app (declared, UNUSED — Cloud Storage for Firebase
requires Blaze and is deliberately not used)
messagingSenderId 124273915458 · appId 1:124273915458:web:7c8d81b7e7a74d4dabdfdb
Analytics OFF (measurementId omitted, module never loaded).
Providers (owner-confirmed): Email/Password ON, Google ON. Firestore Native, production rules,
region asia-south1 (Mumbai). Authorized domains include localhost.
Rules publication: UNVERIFIED — no `released ruleset` output was ever supplied.
Console work outstanding: publish rules; keep providers on; add any future hosting domain;
restrict the web API key by referrer.

## 6. Cloudinary handover
Connected: NO. Cloud name: none. Preset: none. Upload code: none.
Retrieval: local IndexedDB -> object URL. Naming: photo IDs `p_<base36>`; downloads
`lookmaxing-<date>-<view>.<ext>`. Originals byte-for-byte, 30MB cap, type validated.
Demo samples are synthetic canvas JPEG q0.92 labelled SAMPLE. Deletion is local purge after the
8s Undo window. All photos local-only; zero cloud-backed. API secret never requested or present.

## 7. Testing evidence (provenance-explicit)
Commands: node --check {tracking,sync,cloud,app,firebase-config,server}.js;
node test/tracking.test.js; node test/sync.test.js; node make-handover.js.
PASS (owner-reported on Android): Phase 1 baseline; Phase 2 acceptance 7/7; shared-chain behaviour;
demo seed 12/30 · streak 12 · 68% today.
FAIL (owner-reported): Account screen opens (#/account shows error toast + stale DOM);
sign-out does not clear account data.
NOT RUN: email/password sign-up/in, Google, reset email, rules enforcement, cross-account isolation,
offline queue, conflict resolution, second-device recovery, quota behaviour.
NOT APPLICABLE: Cloudinary, PWA, Android.
No test here was executed by the authoring assistant; all results are device-reported.

## 8. Remaining work (ordered)
P0 apply the Phase 3 fix package (sync.js, cloud.js, test/sync.test.js); verify markers
   `function sig(`, `appM,authM,fsM`, `removeEventListener('hashchange'`, `uidWS`, `applyGuest`,
   `curKeys`; publish rules and capture `released ruleset`; re-run Phase 3 acceptance A–F.
P1 add `date` to delete payloads; add a real rules test path; API-key referrer restriction.
P2 Phase 4 Cloudinary: restricted unsigned preset, client-side AES-GCM, resource_type=raw,
   per-photo wrapped key under owner path, crypto-shred deletion, migrate local photos.
P3 Phase 5 PWA: manifest, icons, service worker, offline shell, photo-inclusive export.
P4 Phase 6 Android: Capacitor shell, local notifications, CI-built APK.
