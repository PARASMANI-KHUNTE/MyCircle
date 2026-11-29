jest.mock('react-native-code-push', () => {
    const sync = jest.fn();
    const CodePush: any = (_app: any) => _app;
    CodePush.sync = sync;
    CodePush.checkForUpdate = jest.fn();
    CodePush.getUpdateMetadata = jest.fn();
    CodePush.restartApp = jest.fn();
    CodePush.notifyAppReady = jest.fn();
    CodePush.allowRestart = jest.fn();
    CodePush.disallowRestart = jest.fn();
    CodePush.CheckFrequency = { ON_APP_START: 0, ON_APP_RESUME: 1, MANUAL: 2 };
    CodePush.InstallMode = {
        IMMEDIATE: 0,
        ON_NEXT_RESTART: 1,
        ON_NEXT_RESUME: 2,
        ON_NEXT_SUSPEND: 3,
    };
    CodePush.SyncStatus = {
        UP_TO_DATE: 0,
        UPDATE_INSTALLED: 1,
        UPDATE_IGNORED: 2,
        UNKNOWN_ERROR: 3,
        SYNC_IN_PROGRESS: 4,
        CHECKING_FOR_UPDATE: 5,
        AWAITING_USER_ACTION: 6,
        DOWNLOADING_PACKAGE: 7,
        INSTALLING_UPDATE: 8,
    };
    return {
        __esModule: true,
        default: CodePush,
        CheckFrequency: CodePush.CheckFrequency,
        InstallMode: CodePush.InstallMode,
        SyncStatus: CodePush.SyncStatus,
    };
});

import CodePush, { InstallMode, SyncStatus } from 'react-native-code-push';
import { checkForAppUpdate } from '../src/services/updateService';

const mockSync = CodePush.sync as jest.Mock;
const originalDev = (globalThis as any).__DEV__;

describe('updateService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (globalThis as any).__DEV__ = false;
        mockSync.mockResolvedValue(SyncStatus.UP_TO_DATE);
    });

    afterAll(() => {
        (globalThis as any).__DEV__ = originalDev;
    });

    it('defers manual and mandatory installs until the next restart', async () => {
        await checkForAppUpdate({ isManual: true });

        const options = mockSync.mock.calls[0][0];
        expect(options.installMode).toBe(InstallMode.ON_NEXT_RESTART);
        expect(options.mandatoryInstallMode).toBe(InstallMode.ON_NEXT_RESTART);
        expect(options.installMode).not.toBe(InstallMode.IMMEDIATE);
    });

    it('tells the user that an installed update applies only after restart', async () => {
        mockSync.mockResolvedValueOnce(SyncStatus.UPDATE_INSTALLED);

        const result = await checkForAppUpdate({ isManual: true });

        expect(result.success).toBe(true);
        expect(result.message).toContain('next time the app starts');
        expect(result.message).toContain('The app was not restarted.');
    });
});
