import { NativeModules, Platform } from 'react-native';

import appConfig from '../../app.json';

const getNativeVersion = (): string | undefined => {
    if (Platform.OS === 'android') {
        return NativeModules.VersionInfo?.versionName;
    }
    return NativeModules.SettingsManager?.settings?.CFBundleShortVersionString;
};

/**
 * Prefer the version stamped into the installed binary when it is available,
 * otherwise fall back to the single version declared in app.json.
 */
export const getAppVersion = (): string => getNativeVersion() || appConfig.expo.version;
