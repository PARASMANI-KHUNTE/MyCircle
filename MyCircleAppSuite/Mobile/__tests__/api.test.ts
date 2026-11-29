jest.mock('axios', () => {
    const requestUse = jest.fn();
    const responseUse = jest.fn();
    const instance = {
        interceptors: {
            request: { use: requestUse },
            response: { use: responseUse },
        },
    };

    return {
        __esModule: true,
        default: { create: jest.fn(() => instance) },
        __mockRequestUse: requestUse,
        __mockResponseUse: responseUse,
    };
});

jest.mock('react-native-toast-message', () => ({
    __esModule: true,
    default: { show: jest.fn() },
}));

import * as Keychain from 'react-native-keychain';
import Toast from 'react-native-toast-message';
import { normalizeBaseUrl, setUnauthorizedHandler } from '../src/services/api';

const axiosMock = jest.requireMock('axios') as any;
const requestHandler = axiosMock.__mockRequestUse.mock.calls[0][0] as (config: any) => Promise<any>;
const responseErrorHandler = axiosMock.__mockResponseUse.mock.calls[0][1] as (error: any) => Promise<any>;
const getGenericPassword = Keychain.getGenericPassword as jest.Mock;
const showToast = Toast.show as jest.Mock;

const makeError = (status: number): any => ({
    config: { method: 'get', url: '/test' },
    response: { status, data: {} },
    message: `Request failed with status code ${status}`,
});

const makeConnectionError = (): any => ({
    config: { method: 'get', url: '/test' },
    request: {},
    message: 'Network Error',
});

describe('api interceptors', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
        getGenericPassword.mockReset();
        getGenericPassword.mockResolvedValue(false);
        showToast.mockClear();
    });

    afterEach(() => {
        setUnauthorizedHandler(null);
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    it('adds the stored token to requests and omits it when no credentials exist', async () => {
        getGenericPassword.mockResolvedValueOnce({
            service: 'mycircle',
            username: 'user@example.com',
            password: 'auth-token',
        });

        const withToken = { headers: {} as Record<string, string>, method: 'get', url: '/posts' };
        await expect(requestHandler(withToken)).resolves.toBe(withToken);
        expect(withToken.headers['x-auth-token']).toBe('auth-token');

        const withoutToken = { headers: {} as Record<string, string>, method: 'get', url: '/posts' };
        await expect(requestHandler(withoutToken)).resolves.toBe(withoutToken);
        expect(withoutToken.headers['x-auth-token']).toBeUndefined();
    });

    it('throttles the unauthorized handler while still rejecting 401 responses', async () => {
        jest.setSystemTime(10_000);
        const unauthorized = jest.fn();
        setUnauthorizedHandler(unauthorized);

        const first = makeError(401);
        await expect(responseErrorHandler(first)).rejects.toBe(first);
        expect(first.userFriendlyMessage).toBe('Your session has expired. Please sign in again to continue.');
        expect(unauthorized).toHaveBeenCalledTimes(1);

        jest.setSystemTime(12_000);
        await expect(responseErrorHandler(makeError(401))).rejects.toMatchObject({ response: { status: 401 } });
        expect(unauthorized).toHaveBeenCalledTimes(1);

        jest.setSystemTime(13_001);
        await expect(responseErrorHandler(makeError(401))).rejects.toMatchObject({ response: { status: 401 } });
        expect(unauthorized).toHaveBeenCalledTimes(2);
    });

    it('throttles the server-error toast while still rejecting 500 responses', async () => {
        jest.setSystemTime(100_000);

        const first = makeError(500);
        await expect(responseErrorHandler(first)).rejects.toBe(first);
        expect(first.userFriendlyMessage).toBe('Something went wrong on our end. Please try again in a moment.');
        expect(showToast).toHaveBeenCalledTimes(1);
        expect(showToast).toHaveBeenCalledWith(expect.objectContaining({
            type: 'error',
            text1: 'Server Error',
        }));

        jest.setSystemTime(104_000);
        await expect(responseErrorHandler(makeError(500))).rejects.toMatchObject({ response: { status: 500 } });
        expect(showToast).toHaveBeenCalledTimes(1);

        jest.setSystemTime(105_001);
        await expect(responseErrorHandler(makeError(500))).rejects.toMatchObject({ response: { status: 500 } });
        expect(showToast).toHaveBeenCalledTimes(2);
    });

    it('throttles server and connection toasts independently', async () => {
        jest.setSystemTime(200_000);
        await expect(responseErrorHandler(makeError(500))).rejects.toMatchObject({ response: { status: 500 } });
        expect(showToast).toHaveBeenCalledTimes(1);
        expect(showToast).toHaveBeenLastCalledWith(expect.objectContaining({ text1: 'Server Error' }));

        jest.setSystemTime(200_100);
        await expect(responseErrorHandler(makeConnectionError())).rejects.toMatchObject({ message: 'Network Error' });
        expect(showToast).toHaveBeenCalledTimes(2);
        expect(showToast).toHaveBeenLastCalledWith(expect.objectContaining({ text1: 'Connection Error' }));

        jest.setSystemTime(204_000);
        await expect(responseErrorHandler(makeConnectionError())).rejects.toMatchObject({ message: 'Network Error' });
        expect(showToast).toHaveBeenCalledTimes(2);

        jest.setSystemTime(205_101);
        await expect(responseErrorHandler(makeConnectionError())).rejects.toMatchObject({ message: 'Network Error' });
        expect(showToast).toHaveBeenCalledTimes(3);
    });
});

describe('normalizeBaseUrl', () => {
    it('appends /api once for plain, trailing-slash and padded values', () => {
        expect(normalizeBaseUrl()).toBe('');
        expect(normalizeBaseUrl('https://example.com')).toBe('https://example.com/api');
        expect(normalizeBaseUrl('https://example.com/')).toBe('https://example.com/api');
        expect(normalizeBaseUrl('https://example.com/api')).toBe('https://example.com/api');
        expect(normalizeBaseUrl('https://example.com/api/')).toBe('https://example.com/api');
        expect(normalizeBaseUrl('https://example.com/api//')).toBe('https://example.com/api');
        expect(normalizeBaseUrl('  https://example.com/api/  ')).toBe('https://example.com/api');
    });
});
