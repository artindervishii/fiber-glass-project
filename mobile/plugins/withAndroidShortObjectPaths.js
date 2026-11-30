// Windows builds: CMake writes object files under paths that repeat the full source path. With
// react-native-gesture-handler 3's deep codegen folders these exceed 260 characters and the bundled
// ninja 1.10 cannot open them. CMAKE_OBJECT_PATH_MAX makes CMake hash over-long object paths.
// Harmless on macOS/Linux.
const { withAppBuildGradle } = require('expo/config-plugins');

const ARGUMENT = '-DCMAKE_OBJECT_PATH_MAX=250';

module.exports = function withAndroidShortObjectPaths(config) {
  return withAppBuildGradle(config, (modConfig) => {
    const gradle = modConfig.modResults;
    if (!gradle.contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      gradle.contents = gradle.contents.replace(
        /defaultConfig\s*\{/,
        (match) => `${match}\n        externalNativeBuild { cmake { arguments "${ARGUMENT}" } }`,
      );
    }
    return modConfig;
  });
};
