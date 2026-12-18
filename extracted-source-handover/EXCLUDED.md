# Excluded files and why

| Pattern | Reason |
|---|---|
| `.env`, `.env.*` | Environment secrets. None exist; blocked preventively. |
| `*.pem`, `*.key`, `*.p12` | Private key material. |
| `*service-account*.json` | Firebase Admin credentials. Never requested, never present. |
| `.git-credentials`, `.firebase/` | Stored PAT / CLI session tokens (live in $HOME). |
| `node_modules/` | No runtime dependencies used. |
| `export/`, `lookmaxing-code-*.pdf/txt` | Generated bundles duplicating tracked source. |
| `lookmaxing-backup-*.json` | Personal user data (profile, records, notes). |
| `PUSH-INFO.txt`, `server.log`, `*.log` | Machine-specific runtime output. |

## Intentionally INCLUDED
`firebase-config.js` = Firebase **web** identifiers (apiKey, authDomain, projectId,
storageBucket, messagingSenderId, appId). Public by design in every Firebase web app;
access control is Firebase Auth + `firestore.rules`, not secrecy.
Hardening recommended: restrict the API key by HTTP referrer; keep rules published.

## Redactions
Owner email replaced with `<redacted-account>` in all docs.
No passwords, tokens, Cloudinary secrets or service-account material exist in this tree.
