> HISTORICAL SNAPSHOT: This document predates the current Cloudinary photo-vault branch state. For current implementation and verification status, see [CURRENT-STATUS.md](CURRENT-STATUS.md).

# LookMaxing — Remaining work (ordered)

## P0 — restore Phase 3 (blocks everything cloud)
1. Apply the delivered fix package (full file replacements): sync.js, cloud.js, test/sync.test.js.
   Verify markers afterwards: `function sig(`, `appM,authM,fsM`, `removeEventListener('hashchange'`,
   `uidWS`, `applyGuest`, `curKeys`.
2. Republish rules: `firebase deploy --only firestore:rules` and capture "released ruleset".
3. Re-run Phase 3 acceptance A–F (auth, rules isolation, offline queue, conflict, recovery,
   non-destructive linking) and record real output.

## P1 — correctness hardening after the fix lands
4. Add `date` to tombstone/delete payloads so first-write deletes satisfy rules.
5. Add a rules test path (emulator or scripted two-account probe) — currently manual only.
6. Consider App Check / API-key referrer restriction before any public hosting.

## P2 — Phase 4 Cloudinary (NOT STARTED)
7. Create cloud + unsigned upload preset (restricted: formats, max size, fixed folder, no overwrite).
8. Implement client-side AES-GCM encryption of original bytes; upload as resource_type=raw.
9. Store per-photo wrapped key under the owner's Firestore path; never expose API secret.
10. Implement crypto-shred deletion (delete key + local blob + mapping) and replacement flow.
11. Migrate existing local-only photos; add cloud-backed retrieval + decrypt-for-display.

## P3 — Phase 5 PWA (NOT STARTED)
12. manifest.webmanifest + icons + service worker offline shell; install prompt; update flow.
13. Backup/restore hardening: photo-inclusive export option, conflict-aware import.

## P4 — Phase 6 Android (NOT STARTED)
14. Capacitor shell; local notifications for daily reminders (no server, no Blaze).
15. CI build (GitHub Actions) to produce an APK without a heavy Termux toolchain.

## Known bugs carried into handover
B1 Firestore module discarded in ensureSdk (all auth/sync dead)
B2 stale hashchange listener → account/sync routes throw
B3 sign-out does not clear account workspace (privacy)
B4 timestamp-only diff misses most local edits
B5 tombstoned days resurrect
B6 delete-op loop from unpruned baseline
B7 retryDelay(-Infinity) when outbox empty
B8 flush/pull no-op before ensureSdk
B9 no re-render after pull/link on other routes
B10 inflated conflict counter
B11 delete payload missing `date`
