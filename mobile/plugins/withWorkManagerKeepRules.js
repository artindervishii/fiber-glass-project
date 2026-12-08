// Release builds shrink the Java/Kotlin code with R8 (android.enableMinifyInReleaseBuilds in the
// generated gradle.properties). expo-background-task schedules its work with WorkManager, which opens
// its Room database at app start. Room 2.6 creates the generated WorkDatabase_Impl by reflection with
// its no-argument constructor. Room's own consumer rule (-keep class * extends RoomDatabase) keeps the
// class but names no members, and R8 in full mode then removes the constructor, so the release app
// crashed at launch. This keeps that one constructor in the generated proguard-rules.pro.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = 'plugins/withWorkManagerKeepRules.js';
const RULES = [
  `# WorkManager's Room database, created by reflection (${MARKER}).`,
  '-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }',
];

/** Appends the keep rule to the contents of android/app/proguard-rules.pro. Idempotent. */
function addWorkManagerKeepRules(contents) {
  if (contents.includes(MARKER)) return contents;
  const separator = contents.endsWith('\n') ? '\n' : '\n\n';
  return `${contents}${separator}${RULES.join('\n')}\n`;
}

function withWorkManagerKeepRules(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const file = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      if (!fs.existsSync(file)) {
        throw new Error(`${MARKER}: the generated project has no app/proguard-rules.pro`);
      }
      const contents = await fs.promises.readFile(file, 'utf8');
      await fs.promises.writeFile(file, addWorkManagerKeepRules(contents));
      return modConfig;
    },
  ]);
}

module.exports = withWorkManagerKeepRules;
module.exports.addWorkManagerKeepRules = addWorkManagerKeepRules;
