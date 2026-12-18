# Excluded files and why

| Pattern | Reason |
|---|---|
| `.env`, `.env.*` | Environment secrets. |
| `*.pem`, `*.key`, `*.p12` | Private key material. |
| `*service-account*.json` | Firebase Admin credentials. |
| `.git-credentials`, `.firebase/` | Local credentials and CLI session state. |
| `node_modules/` | Installed dependencies. |
| `export/`, generated source bundles | Duplicated build artifacts. |
| `lookmaxing-backup-*.json` | Personal profile, progress and notes. |
| `*.log` | Machine-specific runtime output. |

## Public client configuration
`firebase-config.js` contains Firebase web identifiers. These are public client identifiers, not server secrets. Security depends on Firebase Authentication and authorized domains.

## Secrets
Never commit a Cloudinary API secret, Firebase service-account file, private signing keystore or password. The unsigned Cloudinary upload preset is public by design and must be restricted in Cloudinary settings.
