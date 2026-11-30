import * as Application from 'expo-application';

/** "1.0.0 (124)": marketing version and build number of the installed app. */
export function appVersionLabel(): string {
  const version = Application.nativeApplicationVersion ?? '0.0.0';
  const build = Application.nativeBuildVersion;
  return build ? `${version} (${build})` : version;
}
