# LookMaxing

Mobile-first, local-first progress tracker built with vanilla HTML/CSS/JavaScript. No bundler or runtime npm dependencies.

## Run locally
```sh
node --check app.js
node --check cloud.js
node --check photo-cloud.js
node --test test/*.test.js
node server.js
```

## Current implementation
- Phase 1–2: local tracking, shared Daily/active Challenge chain, independent Unlimited chain, IndexedDB photo storage, progress gallery and JSON data backup.
- Phase 3: Firebase email/Google authentication and owner-scoped Firestore sync are implemented in source. Live authentication, deployed rules, offline recovery and two-account isolation still require acceptance testing.
- Phase 4: encrypted Cloudinary photo backup code is present. Photo files are encrypted in the browser with AES-GCM before raw upload; Firestore stores owner-scoped vault parameters and metadata. The photo vault is a separate action from normal account sync.
- PWA and Android packaging are not implemented in this branch.

## Firebase
Project: `lookmaxxing-b34c6`. The web config is public client configuration, not a secret. Access control depends on Firebase Authentication and correctly deployed Firestore rules.

Review and publish rules only after checking the Firebase project:
```sh
firebase deploy --only firestore:rules --project lookmaxxing-b34c6
```
Do not assume the rules in this repository are already deployed.

## Encrypted photo backup
- Cloud name: `jwjxljxm`; unsigned preset: `lookmaxing_unsigned`.
- Browser-side PBKDF2-SHA256 derives an AES-256-GCM key from the Photo Recovery Password.
- The password is not sent to Firebase or Cloudinary. Losing it makes the encrypted cloud photos unrecoverable.
- Cloudinary receives encrypted raw assets; Firestore stores the verification parameters and per-photo metadata under the signed-in user's UID.
- Restore accepts only HTTPS Cloudinary raw-asset URLs and enforces the app's 30 MB per-photo limit.
- Photo backup is not automatically equivalent to normal Firestore sync. Sign in, then unlock/sync the photo vault on each device with the same recovery password.
- The current deletion path tombstones Firestore metadata. It does **not** physically delete the Cloudinary asset; old encrypted assets may remain stored.
- An unsigned upload preset is public by design. Restrict its allowed formats, maximum file size, fixed folder and overwrite behaviour in Cloudinary. Never put the Cloudinary API secret in browser code or GitHub.

## Verification status
- User-reported Node suite: 60 tests passed across `test/tracking.test.js` and `test/sync.test.js`.
- There are currently no dedicated automated photo-vault integration tests.
- Live Firebase auth/rules and Cloudinary upload + cross-device restore have not been independently verified on two devices.
- Do not treat cloud photo backup as the only copy until those real-device checks pass.

The uploaded `lookmaxing-source-handover.zip` is the earlier handover snapshot and has not been regenerated after the latest source fixes. Use the branch files as the current source of truth. See [CURRENT-STATUS.md](CURRENT-STATUS.md) for remaining acceptance checks.
