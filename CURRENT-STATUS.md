# LookMaxing — current status

Branch: `feature/cloudinary-encrypted-photo-vault`

## Architecture now targeted in source
- Website remains vanilla HTML/CSS/JavaScript.
- Firebase Authentication only: email/password signup, sign-in, sign-out and password reset.
- Cloudinary receives encrypted raw photo files only.
- Progress, settings, local photo index and the AES-GCM key stay on this phone.
- No Firestore, progress sync, cross-device recovery, recovery password or remote photo listing.
- Existing local photo migration uploads ciphertext and saves local metadata before deleting each local original.
- APK packaging with Capacitor and GitHub Actions is future work, after website validation.

## Important limitations
- Clearing browser/app data or uninstalling can remove the only copy of the encryption key and local photo index. Encrypted Cloudinary files would then be unrecoverable.
- Local delete/reset removes local photo references only. Cloudinary objects remain until a trusted deletion endpoint is implemented.
- Cloudinary unsigned preset `lookmaxing_unsigned` must be verified as raw-only, fixed-folder, maximum 30 MB and no-overwrite.
- Firebase Auth configuration and Cloudinary upload have not yet been verified live.

## Current verification
The Auth-only and Cloudinary phone-only refactor has been committed. Syntax checks, existing Node tests and real-device flows are still pending after this refactor. Do not treat the website as finished or build the APK yet.

## Next acceptance sequence
1. Run Node syntax checks and the existing test suite.
2. Open the website and confirm Firebase email/password sign-up, sign-in, password reset and sign-out.
3. Sign in and migrate existing photos. Confirm a local original is removed only after its encrypted Cloudinary upload and local metadata write succeed.
4. Add a new photo; verify the Cloudinary asset is not directly viewable as an image, then test gallery, slideshow and original download.
5. Confirm progress and settings remain available after sign-out and remain local to this phone.
6. Only after these pass, begin Capacitor + GitHub Actions APK packaging.
