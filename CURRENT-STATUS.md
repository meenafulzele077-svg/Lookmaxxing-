# LookMaxing — current branch status

Branch: `feature/cloudinary-encrypted-photo-vault`

## Implemented in source
- Local-first tracker, Daily/Challenge shared chain, independent Unlimited chain, progress gallery and IndexedDB photo storage.
- Firebase Auth + Firestore sync code with owner-scoped data paths and sign-out workspace teardown.
- Browser-side encrypted Cloudinary photo backup code. Ciphertext is uploaded as a raw asset; Firestore stores vault verification data and per-photo metadata.
- Cloudinary photo backup is separate from normal account sync and requires the same Photo Recovery Password on each device.

## Evidence and limits
- The owner reported 60/60 automated tests passing for the existing tracking and sync suites.
- Those suites do not exercise `photo-cloud.js`; there is no dedicated photo-vault automated test yet.
- Live Firebase authentication, deployed Firestore rules, Cloudinary upload, cross-device restore, and deletion behaviour have not been proven by a two-device acceptance test.
- The current deletion implementation marks Firestore metadata deleted; it does not physically remove Cloudinary assets.
- The unsigned Cloudinary preset is a public upload endpoint. Restrict it in Cloudinary Console (format, maximum size, folder and overwrite settings). Do not expose an API secret.
- The Photo Recovery Password cannot be reset by this app. Keep it private and backed up safely.
- PWA installation, service worker/offline shell, Android packaging and native notifications are still future work.

## Required acceptance before relying on cloud photos
1. Confirm the Cloudinary unsigned preset is restricted to the intended raw uploads, fixed folder and 30 MB maximum.
2. Confirm Firestore rules are deployed and test that one signed-in account cannot read another account's documents.
3. Upload a non-sensitive test image, verify Cloudinary stores ciphertext (not a directly viewable image), and confirm its metadata appears only under the owner UID.
4. Restore the image on a second browser/device using the same recovery password; verify the original opens and the local record still points to it.
5. Test wrong password, offline upload, retry, sign-out/account switch, deletion and restore after deletion.
6. Keep an independent local/exported copy until the above checks pass.

## Source bundle
The repository contains `lookmaxing-source-handover.zip`, but that archive is the earlier handover snapshot and has not been regenerated after the latest source fixes. The branch source files are the current source of truth; generated handover reports may describe an earlier snapshot.
