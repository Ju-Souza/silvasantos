// Gera o APK (debug) localmente. Requer Node 18+, JDK 17 e Android SDK (ANDROID_HOME).
const { execSync } = require('child_process'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), run = (c, cwd) => execSync(c, { stdio: 'inherit', cwd: cwd || root });
run('node scripts/prepare-www.js');
if (!fs.existsSync(path.join(root, 'android'))) run('npx cap add android');
run('node scripts/apply-android.js');
run('npx cap sync android');
const win = process.platform === 'win32';
run(win ? 'gradlew.bat assembleDebug' : 'chmod +x gradlew && ./gradlew assembleDebug', path.join(root, 'android'));
console.log('\nAPK pronto em: android/app/build/outputs/apk/debug/app-debug.apk');
