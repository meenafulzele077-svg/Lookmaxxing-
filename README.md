# LookMaxing

Local-first habit + photo-journal tracker. Vanilla HTML/CSS/JS, no bundler or runtime npm dependencies.

## Run
```sh
node --check app.js
node --check cloud.js
node --check photo-cloud.js
node test/tracking.test.js
node test/sync.test.js
node server.js
```

## Firebase
Project: `lookmaxxing-b34c6`.

Deploy rules after reviewing them:
```sh
firebase deploy --only firestore:rules --project lookmaxxing-b34c6
```

## Encrypted Cloudinary photo backup (new branch)
- Cloud name: `jwjxljxm`; unsigned preset: `lookmaxing_unsigned`.
- Browser encrypts each original with AES-256-GCM before sending it to Cloudinary as a raw asset.
- Key is derived locally from a Photo Recovery Password using PBKDF2-SHA-256; the password is never sent to Firebase or Cloudinary.
- Firestore stores only vault verification parameters and encrypted-photo metadata.
- The same recovery password is required on another device to decrypt and restore originals.
- Unlock from Settings → Photo vault & data → Unlock / sync photo vault.
- HTTPS hosting is required for Web Crypto.

## Important deployment checks / limitations
1. Confirm the Cloudinary unsigned preset allows **raw** uploads and has an appropriate maximum file size. Do not change it to signed or expose an API secret in browser code.
2. Deploy the updated Firestore rules before testing.
3. Cloudinary assets are encrypted but currently use public delivery URLs; only ciphertext is exposed. Treat the recovery password as irreplaceable.
4. Deletion currently tombstones Firestore metadata; it does **not** physically delete old Cloudinary raw assets. A trusted Admin API cleanup task is still required for physical deletion.
5. Verify upload and cross-device restore on two real devices before relying on cloud backup. The live Firebase/Cloudinary path has not yet been device-tested.
6. PWA installation, offline service worker, Android packaging, and remote asset cleanup remain future phases.

The existing local IndexedDB photo vault remains the source of truth when cloud backup is locked or unavailable.
