# LookMaxing — Data & Security Rules

## Firestore tree (owner-scoped; photos NEVER stored)
users/{uid}                         profile: name, height, updatedAt, deviceId, date, deletedAt
users/{uid}/goals/{track}           track = daily | challenge | unlimited
                                    daily/unlimited: {goal:{title,target,unit}, updatedAt, deviceId}
                                    challenge: {goal, days, start, id, status, recorded, updatedAt, deviceId}
users/{uid}/dayRecords/{YYYY-MM-DD} shared Daily + active challenge chain
                                    {date, count, photos:{front,left,right}, lighting, note,
                                     updatedAt, deviceId, deletedAt}
users/{uid}/sessionRecords/{date}   Unlimited chain (independent), same shape
users/{uid}/notes/{noteId}          {title, body, author, updatedAt, deviceId, deletedAt}
users/{uid}/history/{runId}         {name, days, start, end, outcome, achieved, updatedAt, deviceId}
users/{uid}/settings/prefs          {sound, accent, motion, slideInterval, pinnedNote, views[],
                                     notif:{master,quotes,reminders,progress,offers,time}, updatedAt}
users/{uid}/meta/{docId}            permitted by rules; not written by current code
users/{uid}/photoVault/config       PBKDF2 salt + encrypted verification value; no recovery password
users/{uid}/photoAssets/{photoId}   encrypted Cloudinary asset URL + IV + photo metadata; ciphertext lives in Cloudinary

`dayRecords/sessionRecords.photos` hold local IndexedDB IDs only (strings). Original image bytes remain in IndexedDB. Encrypted ciphertext is uploaded to Cloudinary; Firestore stores only the per-user metadata and vault verification record.
Document ID equals the date for dayRecords/sessionRecords; rules enforce this.

## Local storage map
localStorage
  lm.mode                    'real' | 'demo'
  lm.state.real              guest workspace state (schema v2)
  lm.state.demo              demo sandbox state
  lm.state.u.<uid>           per-account workspace state
  lm.deviceId                stable per-install id used for conflict tie-break
  lm.outbox.<workspace>      pending sync ops
  lm.cursors.<uid>           per-collection incremental pull cursors
  lm.linked.<uid>            first-link dialog completed flag
  lm.snapshot.<ws>.<ts>      pre-merge / pre-reset safety snapshot
  lm.errors                  last 12 runtime errors (message + stack)
IndexedDB
  db lm-photos-real / lm-photos-demo, store 'photos', keyPath 'id'
  {id, blob(original bytes), date, view, size, name}

## State schema v2 (records use scope, not track)
records[]: {id, scope:'day'|'unlimited', date, count, photos{}, lighting, note, ts, updatedAt?, deletedAt?}
Migration v1→v2 (tracking.js migrateState): daily+challenge records collapse into one `day`
record per date (front photo preserved, side photos absorbed, max count, latest ts);
unlimited records become scope 'unlimited'. Idempotent.

## Security rules (firestore.rules, verbatim)
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow write: if request.auth != null && request.auth.uid == uid
                   && request.resource.data.updatedAt is number;
      match /goals/{track} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number;
      }
      match /dayRecords/{date} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number
                     && request.resource.data.count is number
                     && request.resource.data.count >= 0
                     && date == request.resource.data.date;
      }
      match /sessionRecords/{date} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number
                     && request.resource.data.count is number
                     && date == request.resource.data.date;
      }
      match /notes/{noteId} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number
                     && request.resource.data.title is string;
      }
      match /history/{runId} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number;
      }
      match /settings/{docId} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid
                     && request.resource.data.updatedAt is number;
      }
      match /meta/{docId} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow write: if request.auth != null && request.auth.uid == uid;
      }
    }
    match /{document=**} { allow read, write: if false; }
  }
}

## Rules notes for the incoming developer
- Owner-only subtree + default deny. No admin/role paths exist.
- Every write must carry numeric updatedAt; day/session writes must carry matching `date` and
  numeric `count` (day count >= 0).
- Deletes are tombstone writes (set merge:true), not deleteDoc, so incremental cursors see them.
  The current delete payload omits `date`; it passes only because merge retains the existing
  document's date. Add `date` to delete payloads for correctness on first-write deletes.
- No composite index required: inequality and orderBy are both on `updatedAt`.
- Publication status: UNVERIFIED. Publish with `firebase deploy --only firestore:rules`.
