'use strict';
const fs = require('fs');
const path = require('path');

const root = __dirname;
const files = [
  'index.html', 'styles.css', 'app.js', 'tracking.js', 'cloud.js',
  'photo-cloud.js', 'notifications.js', 'firebase-config.js',
  'firestore.rules', 'firebase.json', '.firebaserc',
  'OneSignalSDKWorker.js', 'package.json', 'server.js',\n  'make-bundle.js', 'make-handover.js', 'make-qwen-bundle.js',
  'scripts/prepare-hosting.js', 'scripts/prepare-web.js',
  'test/tracking.test.js',
  '.github/workflows/validate.yml',
  '.github/workflows/validate-recovery.yml',
  '.github/workflows/build-android.yml',
  'README.md', 'CURRENT-STATUS.md', 'HANDOVER.md',
  'REMAINING-WORK.md', 'TEST-REPORT.md', 'DATABASE.md', 'EXCLUDED.md'
];

const branch = 'feature/cloud-recovery-trash';
const commit = require('child_process').execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const stamp = new Date().toISOString();
const outDir = fs.existsSync(path.join(process.env.HOME || root, 'storage', 'downloads'))
  ? path.join(process.env.HOME || root, 'storage', 'downloads') : root;
const out = path.join(outDir, 'LOOKMAXING-CODE-BUNDLE.md');
const parts = [
  '# LookMaxing — complete code bundle',
  '',
  '> Generated from the checked-out repository. This file contains source/configuration/docs for Qwen review.',
  '',
  '- Generated: ' + stamp,
  '- Branch expected: ' + branch,
  '- Checked-out commit: ' + commit,
  '- Repository: https://github.com/meenafulzele077-svg/Lookmaxxing-',
  '- Live website: https://lookmaxxing-b34c6.web.app',
  '',
  '## Handover notes for Qwen',
  '',
  '- Website-first vanilla HTML/CSS/JavaScript project.',
  '- Firebase project: `lookmaxxing-b34c6`; Firebase Auth is used for account sign-in.',
  '- Cloudinary stores encrypted photo blobs; the encryption key and photo index are device-local. Clearing browser/app data or uninstalling may make those cloud photos unrecoverable.',
  '- Progress/settings are primarily local. Do not assume full Firestore progress sync or cross-device recovery exists.',
  '- OneSignal web-push integration exists in the source, but delivery and scheduling must be tested; do not claim push is fully operational without a real delivery test.',
  '- The preferred notification time was recently patched to save on change (commit 895538b or newer). Verify the actual event handler and persistence behavior before further edits.',
  '- Firestore rules in the repo must be audited and deployed deliberately; do not assume they are deployed or tested.',
  '- Some older status docs may conflict with newer code/branch state. Trust the checked-out source, git history and test results; update stale docs after audit.',
  '- Do not add paid Firebase Blaze dependencies. User wants to stay on the free Spark plan.',
  '- Preserve existing functionality. Make minimal, evidence-based changes; run syntax checks and tests before committing.',
  '',
  '## File manifest',
  ''
];

const existing = files.filter(f => fs.existsSync(path.join(root, f)));
for (const f of files.filter(f => !fs.existsSync(path.join(root, f)))) {
  parts.push('- MISSING: `' + f + '`');
}
for (const f of existing) {
  const content = fs.readFileSync(path.join(root, f), 'utf8');
  const ext = path.extname(f).toLowerCase();
  const lang = ({
    '.js': 'javascript', '.json': 'json', '.html': 'html', '.css': 'css',
    '.rules': 'javascript', '.yml': 'yaml', '.md': 'markdown'
  })[ext] || (path.basename(f) === '.firebaserc' ? 'json' : 'text');
  let fence = '```';
  const runs = content.match(/`{3,}/g) || [];
  const longest = runs.reduce((n, x) => Math.max(n, x.length), 0);
  fence = '`'.repeat(Math.max(3, longest + 1));
  parts.push('## FILE: `' + f + '`', '', fence + lang, content.replace(/\s*$/, ''), fence, '');
}
fs.writeFileSync(out, parts.join('\n') + '\n', 'utf8');
console.log('Created: ' + out);
console.log('Included files: ' + existing.length + '/' + files.length);
console.log('Bundle size: ' + fs.statSync(out).size + ' bytes');
