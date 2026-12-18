# LookMaxing — remaining work

## P0 — validate website refactor
1. Run `node --check app.js`, `node --check cloud.js`, `node --check photo-cloud.js`, `node --check tracking.js`.
2. Run `node --test test/*.test.js`.
3. Verify Firebase Console has Email/Password enabled and the site domain is authorized.
4. Verify Cloudinary unsigned preset `lookmaxing_unsigned`: raw uploads allowed, fixed folder, 30 MB maximum and overwrite disabled.
5. Test auth and photo upload/migration on the actual phone. Preserve existing originals if any migration step fails.

## P1 — finish photo-vault correctness
1. Add browser-level tests for IndexedDB CryptoKey persistence, AES-GCM encrypt/decrypt, failed-upload retention and successful migration.
2. Add a trusted server-side Cloudinary deletion endpoint before describing remote deletion as supported.
3. Verify storage behavior after app restart and in the eventual Capacitor WebView.
4. Update backup/import/reset acceptance around local-only photo metadata and key loss.

## P2 — website release
1. Decide and configure static website hosting.
2. Test on the Android browser and the Capacitor WebView target.
3. Do not claim photos are recoverable after clearing app data; there is deliberately no recovery path.

## P3 — Android APK
1. Add Capacitor dependencies and Android project.
2. Add GitHub Actions workflow to build a debug APK on a cloud runner.
3. Validate APK on the user's phone.
4. Add release signing only when a private keystore can be safely managed in GitHub Actions secrets.
