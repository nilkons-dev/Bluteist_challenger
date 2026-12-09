// Run after `npx cap add android`: permissions, icons, splash colour, orientation.
// Every step is defensive: a missing optional piece logs a warning instead of failing.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const main = path.join(root, 'android/app/src/main');
const res = path.join(main, 'res');
const manifestPath = path.join(main, 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) throw new Error('android project not found — run "npx cap add android" first');

const log = (m) => console.log('[patch]', m);

// 1) Manifest -----------------------------------------------------------
let m = fs.readFileSync(manifestPath, 'utf8');
const perms = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.ACTIVITY_RECOGNITION'
];
let add = '';
for (const p of perms) if (!m.includes(`"${p}"`)) add += `    <uses-permission android:name="${p}" />\n`;
if (!m.includes('sensor.stepcounter')) add += '    <uses-feature android:name="android.hardware.sensor.stepcounter" android:required="false" />\n';
if (add) m = m.replace('</manifest>', add + '</manifest>');

const actIdx = m.indexOf('<activity');
if (actIdx === -1) throw new Error('<activity> not found in manifest');
const actEnd = m.indexOf('>', actIdx);
let actTag = m.slice(actIdx, actEnd);
let extra = '';
if (!actTag.includes('android:screenOrientation')) extra += ' android:screenOrientation="portrait"';
if (!actTag.includes('android:windowSoftInputMode')) extra += ' android:windowSoftInputMode="adjustResize"';
if (extra) m = m.slice(0, actIdx) + '<activity' + extra + m.slice(actIdx + '<activity'.length);
fs.writeFileSync(manifestPath, m);
log('manifest patched');

// 2) Colours ------------------------------------------------------------
fs.mkdirSync(path.join(res, 'values'), { recursive: true });
fs.writeFileSync(path.join(res, 'values/oneday_colors.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="oneday_bg">#060911</color>\n</resources>\n');

// 3) Icons (remove same-name files with other extensions to avoid duplicate resources)
const iconSrc = path.join(root, 'resources/android');
if (!fs.existsSync(iconSrc)) throw new Error('resources/android is missing from the repository (check .gitignore / upload)');
let iconCount = 0;
for (const dir of fs.readdirSync(iconSrc)) {
  const destDir = path.join(res, dir);
  fs.mkdirSync(destDir, { recursive: true });
  for (const f of fs.readdirSync(path.join(iconSrc, dir))) {
    const base = path.parse(f).name;
    for (const existing of fs.readdirSync(destDir)) {
      if (path.parse(existing).name === base) fs.rmSync(path.join(destDir, existing), { force: true });
    }
    fs.copyFileSync(path.join(iconSrc, dir, f), path.join(destDir, f));
    iconCount++;
  }
}
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/oneday_bg"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
fs.mkdirSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), adaptive);
fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), adaptive);
log(`icons copied: ${iconCount}`);

// 4) Splash: dark background instead of the default white/blue image
const stylesPath = path.join(res, 'values/styles.xml');
if (fs.existsSync(stylesPath)) {
  let s = fs.readFileSync(stylesPath, 'utf8');
  s = s.replace(/@drawable\/splash\b/g, '@color/oneday_bg');
  const re = /(<style\s+name="AppTheme\.NoActionBarLaunch"\s+parent="Theme\.SplashScreen"\s*>)/;
  if (re.test(s) && !s.includes('windowSplashScreenBackground')) {
    s = s.replace(re, '$1\n        <item name="windowSplashScreenBackground">@color/oneday_bg</item>');
  }
  fs.writeFileSync(stylesPath, s);
  log('splash theme patched');
} else log('WARNING: styles.xml not found, splash left as default');

// 5) Native step-counter plugin (real hardware step sensor) ---------------
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const pkg = cfg.appId;
const javaSrc = path.join(root, 'native/android/java');
if (!fs.existsSync(javaSrc)) throw new Error('native/android/java is missing from the repository');
const javaDir = path.join(main, 'java', ...pkg.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
let javaCount = 0;
for (const f of fs.readdirSync(javaSrc)) {
  const body = fs.readFileSync(path.join(javaSrc, f), 'utf8').split('__PKG__').join(pkg);
  fs.writeFileSync(path.join(javaDir, f), body);
  javaCount++;
}
log(`java files written: ${javaCount} (package ${pkg})`);

const gradlePath = path.join(root, 'android/app/build.gradle');
let g = fs.readFileSync(gradlePath, 'utf8');
if (!g.includes('androidx.work:work-runtime')) {
  if (!/dependencies\s*\{/.test(g)) throw new Error('dependencies block not found in app/build.gradle');
  g = g.replace(/dependencies\s*\{/, 'dependencies {\n    implementation "androidx.work:work-runtime:2.9.1"');
  fs.writeFileSync(gradlePath, g);
}
log('gradle dependency added (WorkManager)');
