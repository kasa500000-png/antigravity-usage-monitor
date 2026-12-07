const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withInfoPlist,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const NOTIFEE_MAVEN_LINE =
  'maven { url "$rootDir/../node_modules/@notifee/react-native/android/libs" }';

const REQUIRED_PERMISSIONS = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
  'android.permission.RECEIVE_BOOT_COMPLETED',
];

const REMOVED_PERMISSIONS = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
];

function ensureAndroidPermissionsAndService(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults;
    manifest.manifest.$ = manifest.manifest.$ || {};
    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    for (const permission of REQUIRED_PERMISSIONS) {
      AndroidConfig.Permissions.addPermission(manifest, permission);
    }

    manifest.manifest['uses-permission'] = manifest.manifest['uses-permission'] || [];
    for (const permission of REMOVED_PERMISSIONS) {
      const existing = manifest.manifest['uses-permission'].find(
        (item) => item?.$?.['android:name'] === permission
      );
      if (existing) {
        existing.$['tools:node'] = 'remove';
      } else {
        manifest.manifest['uses-permission'].push({
          $: {
            'android:name': permission,
            'tools:node': 'remove',
          },
        });
      }
    }

    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    app.$ = app.$ || {};
    app.$['android:usesCleartextTraffic'] = 'true';
    app.service = app.service || [];

    const serviceName = 'app.notifee.core.ForegroundService';
    const existing = app.service.find((item) => item?.$?.['android:name'] === serviceName);
    if (existing) {
      delete existing.$['android:foregroundServiceType'];
      delete existing.$['android:exported'];
      existing.$['tools:node'] = 'remove';
    } else {
      app.service.push({
        $: {
          'android:name': serviceName,
          'tools:node': 'remove',
        },
      });
    }

    return mod;
  });
}

function ensureNotifeeMavenRepo(config) {
  return withProjectBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    if (contents.includes('@notifee/react-native/android/libs')) {
      return mod;
    }
    const target = 'allprojects {\n  repositories {';
    const altTarget = 'allprojects {\n    repositories {';
    if (contents.includes(target)) {
      mod.modResults.contents = contents.replace(
        target,
        `${target}\n    ${NOTIFEE_MAVEN_LINE}`
      );
    } else if (contents.includes(altTarget)) {
      mod.modResults.contents = contents.replace(
        altTarget,
        `${altTarget}\n        ${NOTIFEE_MAVEN_LINE}`
      );
    } else {
      mod.modResults.contents = `${contents}\nallprojects {\n  repositories {\n    ${NOTIFEE_MAVEN_LINE}\n  }\n}\n`;
    }
    return mod;
  });
}

function ensureReleaseSigningConfig(config) {
  return withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    if (!contents.includes('keystorePropertiesFile')) {
      const propertiesSnippet = `def keystorePropertiesFile = rootProject.file("../credentials/keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

`;
      contents = contents.replace('android {', `${propertiesSnippet}android {`);
    }

    const releaseSigningBlock = `        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }`;

    if (!contents.includes("keystoreProperties['storeFile']")) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1\n${releaseSigningBlock}`
      );
    }

    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig (keystorePropertiesFile.exists() ? signingConfigs.release : signingConfigs.debug)'
    );

    mod.modResults.contents = contents;
    return mod;
  });
}

function ensureProguardRules(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const proguardPath = path.join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const marker = '# Antigravity Usage Monitor R8 Rules';
      const existing = fs.existsSync(proguardPath) ? fs.readFileSync(proguardPath, 'utf8') : '';
      if (!existing.includes(marker)) {
        const addition = `
${marker}
-keep class * extends androidx.room.RoomDatabase {
    <init>();
    *;
}
-keep class androidx.room.** { *; }
-keep class androidx.work.** { *; }
-keep class app.notifee.core.** { *; }
-keep class io.invertase.notifee.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class com.reactnativegooglesignin.** { *; }
-keep class **.UsageNotification** { *; }
`;
        fs.writeFileSync(proguardPath, `${existing.trimEnd()}\n${addition}`, 'utf8');
      }
      return mod;
    },
  ]);
}

function ensureIosLiveActivitiesPlist(config) {
  return withInfoPlist(config, (mod) => {
    mod.modResults.NSSupportsLiveActivities = true;
    mod.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return mod;
  });
}

module.exports = function withUsageMonitorNative(config) {
  config = ensureAndroidPermissionsAndService(config);
  config = ensureNotifeeMavenRepo(config);
  config = ensureReleaseSigningConfig(config);
  config = ensureProguardRules(config);
  config = ensureIosLiveActivitiesPlist(config);
  return config;
};
