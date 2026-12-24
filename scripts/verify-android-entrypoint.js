#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const index = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
const activity = fs.readFileSync(
  path.join(root, 'android/app/src/main/java/com/pocketpalai/MainActivity.kt'),
  'utf8',
);
const nativeName = activity.match(
  /override\s+fun\s+getMainComponentName\(\):\s*String\s*=\s*"([^"]+)"/,
)?.[1];

if (!app.name || !nativeName || app.name !== nativeName) {
  console.error(
    'Android launch mismatch: app.json registers "' + app.name +
      '", MainActivity requests "' + nativeName + '".',
  );
  process.exit(1);
}
if (!index.includes('AppRegistry.registerComponent(appName, () => App)')) {
  console.error('index.js no longer registers the app.json component name.');
  process.exit(1);
}
console.log('Android launch component verified: ' + app.name);
