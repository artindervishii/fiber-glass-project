/* global describe, it, expect */
const fs = require('fs');
const os = require('os');
const path = require('path');
const withWorkManagerKeepRules = require('../withWorkManagerKeepRules');

const { addWorkManagerKeepRules } = withWorkManagerKeepRules;

// The end of Expo SDK 58's generated android/app/proguard-rules.pro.
const TEMPLATE = `# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Add any project specific keep options here:
`;

describe('withWorkManagerKeepRules', () => {
  it("keeps the no-argument constructor Room calls on WorkManager's database", () => {
    const result = addWorkManagerKeepRules(TEMPLATE);

    expect(result).toContain('\n-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }\n');
  });

  it('keeps the template rules and appends after them', () => {
    const result = addWorkManagerKeepRules(TEMPLATE);

    expect(result.startsWith(TEMPLATE)).toBe(true);
    expect(result.endsWith('\n')).toBe(true);
  });

  it('starts on a new line when the file does not end with one', () => {
    const result = addWorkManagerKeepRules('-keep class a.B');

    expect(result).toMatch(/^-keep class a\.B\n\n# WorkManager/);
  });

  it('changes nothing on a second prebuild', () => {
    const once = addWorkManagerKeepRules(TEMPLATE);
    expect(addWorkManagerKeepRules(once)).toBe(once);
  });

  describe('during prebuild', () => {
    // Runs the plugin's Android mod against a generated project in a temporary folder.
    async function runMod(platformProjectRoot) {
      const config = withWorkManagerKeepRules({ name: 'app', slug: 'app' });
      await config.mods.android.dangerous({ name: 'app', slug: 'app', modRequest: { platformProjectRoot } });
    }

    it('writes the rule into the generated app/proguard-rules.pro', async () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-rules-'));
      const file = path.join(root, 'app', 'proguard-rules.pro');
      fs.mkdirSync(path.dirname(file));
      fs.writeFileSync(file, TEMPLATE);
      try {
        await runMod(root);
        expect(fs.readFileSync(file, 'utf8')).toBe(addWorkManagerKeepRules(TEMPLATE));
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });

    it('fails the prebuild when the template no longer has the rules file', async () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-rules-'));
      try {
        await expect(runMod(root)).rejects.toThrow(/proguard-rules\.pro/);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  });
});
