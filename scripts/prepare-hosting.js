'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'public');
const files = [
  'index.html',
  'styles.css',
  'app.js',
  'tracking.js',
  'cloud.js',
  'photo-cloud.js',
  'firebase-config.js',
  'notifications.js',
  'OneSignalSDKWorker.js'
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const file of files) {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) {
    throw new Error('Required website file missing: ' + file);
  }
  fs.copyFileSync(source, path.join(out, file));
}

console.log('Firebase Hosting site prepared:', files.join(', '));
