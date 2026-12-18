# LookMaxing — current technical handover

Source branch: `feature/cloudinary-encrypted-photo-vault`

## Product scope
Website first, Android APK second. Existing vanilla HTML/CSS/JavaScript interface and tracking logic are retained.

## Target architecture
- Firebase Authentication: email/password only.
- Cloudinary: encrypted raw photo files only.
- Phone-local: progress, settings, photo index and AES-GCM key.
- No Firestore, no progress sync, no cross-device recovery and no recovery password.
- Existing photo blobs are migrated safely: upload ciphertext, persist local index, then delete the old local original. A failed step leaves the original available for retry.

## Security and data-loss limits
- Cloudinary API secret must never be placed in client code.
- The AES key is non-extractable and stored locally in IndexedDB.
- Clearing app/browser data or uninstalling can permanently lose the key and local photo index. Cloud objects are not recoverable without them.
- Local delete/reset does not physically delete Cloudinary objects. Remote deletion needs a trusted server endpoint.

## Current branch changes
- `cloud.js` replaced with Firebase Auth-only implementation.
- `photo-cloud.js` replaced with Cloudinary AES-GCM storage and legacy photo migration.
- `app.js` photo-vault UI updated to describe phone-only storage and deletion limits.
- `index.html` no longer loads `sync.js`.

## Still required
Run syntax checks and tests, verify Firebase Auth and Cloudinary preset configuration, then test migration and gallery flows on the actual phone. Only after website acceptance should Capacitor and GitHub Actions APK packaging begin.
