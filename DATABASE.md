# LookMaxing — storage and security design

## Remote services
### Firebase Authentication
Email/password identity only. The app does not write user progress, photo metadata or keys to Firestore or any other Firebase database.

### Cloudinary
Stores encrypted photo ciphertext as raw assets. The client uses the unsigned upload preset `lookmaxing_unsigned` in cloud `jwjxljxm`. The API secret must never appear in client code.

## Phone-local data
- `localStorage`: progress records, goals, profile, notes, preferences and app mode.
- Legacy IndexedDB `lm-photos-<mode>`: existing original photo blobs awaiting migration; successful migration deletes each original only after verified upload and local metadata save.
- IndexedDB `lm-photo-cloud-<mode>`: local photo index and non-exportable AES-GCM CryptoKey.
- Photo bytes are transiently held in memory during encryption, upload, download and decryption. New real-mode originals are not persisted locally after upload.

## Encryption
A random 256-bit AES-GCM key is generated on this phone and stored as a non-extractable CryptoKey in IndexedDB. Each photo uses a fresh 96-bit IV. Ciphertext alone is uploaded. The key and metadata are not synchronized or exported.

## Deliberate single-device limitation
Clearing app/browser storage or uninstalling can destroy the only copy of the key and index. Encrypted Cloudinary files cannot then be restored. There is no recovery password, Firestore metadata, second-device restore or cross-device sync.

## Deletion limitation
Deleting a photo removes its local index and local references. The remote Cloudinary asset is not physically deleted by the current client. A trusted server-side endpoint holding the Cloudinary API secret is required for secure remote deletion.
