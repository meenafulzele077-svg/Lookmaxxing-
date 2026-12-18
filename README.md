# LookMaxing

Mobile-first vanilla HTML/CSS/JavaScript progress tracker. Website first; Android APK packaging with Capacitor + GitHub Actions comes after the website is validated.

## Run locally
```sh
node --check app.js
node --check cloud.js
node --check photo-cloud.js
node --check tracking.js
node --test test/*.test.js
node server.js
```

## Current architecture
- **Firebase Authentication:** email/password signup, sign-in, sign-out and password reset only.
- **Cloudinary:** encrypted photo files only. Browser Web Crypto encrypts image bytes with AES-256-GCM before raw upload.
- **This phone:** progress, settings, photo index and non-exportable encryption key.
- **No Firestore, no progress sync, no photo metadata database, no recovery password and no second-device restore.**
- Demo sample photos remain local to the separate demo sandbox.

## Cloudinary configuration
- Cloud name: `jwjxljxm`
- Unsigned upload preset: `lookmaxing_unsigned`
- The preset must allow raw uploads and should enforce a fixed folder, a 30 MB maximum and no overwrite. Verify these settings in Cloudinary before testing uploads.
- Never put the Cloudinary API secret in frontend code, GitHub or the APK. The unsigned preset is public by design.

## Photo migration and limits
Existing IndexedDB photos are migrated one at a time. The app uploads encrypted bytes, saves the local Cloudinary index, and only then deletes that original local blob. If upload or index storage fails, the original remains on the phone for retry.

The AES key and photo index stay on this phone. Clearing browser/app data or uninstalling can permanently make encrypted cloud photos unrecoverable. This is intentionally a single-device design.

Removing a photo deletes its local index and references. Physical Cloudinary deletion is not implemented; it needs a trusted server-side endpoint. The app must not claim the remote file was deleted.

## Verification status
The refactor is committed but has **not yet passed device validation**. Run the commands above and test Firebase email/password auth, a new encrypted upload, existing-photo migration, gallery viewing and original download before treating the website as complete. APK packaging is not started.
