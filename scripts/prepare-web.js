'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const files = [
  'index.html',
  'styles.css',
  'app.js',
  'tracking.js',
  'cloud.js',
  'photo-cloud.js',
  'firebase-config.js'
];
for (const file of files) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) throw new Error('Required website file missing: ' + file);
  fs.copyFileSync(src, path.join(out, file));
}
console.log('Prepared Android web bundle:', files.join(', '));
