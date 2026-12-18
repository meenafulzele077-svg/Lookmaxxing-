# LookMaxing — test report

## Commands to run on Android / Termux
```sh
node --check app.js
node --check cloud.js
node --check photo-cloud.js
node --check tracking.js
node --test test/*.test.js
```

## Refactor status
Firebase Authentication has been reduced to email/password only. The Firestore sync engine is no longer loaded by `index.html`. The photo module is being refactored for encrypted Cloudinary storage with a phone-only key and safe migration of legacy IndexedDB originals.

## Not yet verified
- Syntax checks and test suite after the current refactor.
- Firebase sign-up, sign-in, password reset and sign-out on the live project.
- Cloudinary encrypted upload and ciphertext-only behavior.
- Existing-photo migration and failure retention.
- Gallery, slideshow and original download after migration.
- Restart persistence of the local CryptoKey.
- Capacitor WebView behavior and APK build.

No live network or device acceptance result should be claimed until the owner supplies the actual output.
