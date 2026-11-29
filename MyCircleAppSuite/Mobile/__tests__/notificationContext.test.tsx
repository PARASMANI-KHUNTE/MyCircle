jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { get: jest.fn(), put: jest.fn() },
}));

jest.mock('../src/context/SocketContext', () => ({
    useSocket: () => ({ socket: null }),
}));

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}));

jest.mock('../src/services/notificationService', () => ({
    __esModule: true,
    default: {
        initialize: jest.fn(),
        registerDeviceToken: jest.fn(),
        unregisterDeviceToken: jest.fn(),
    },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import api from '../src/services/api';
import { NotificationProvider, useNotifications } from '../src/context/NotificationContext';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

const unreadNotification = {
    _id: 'notification-1',
    title: 'New request',
    message: 'Alice wants to contact you',
    type: 'request_received',
    read: false,
    createdAt: '2026-01-01T00:00:00.000Z',
};

let latest: ReturnType<typeof useNotifications>;
let firstMarkAsRead: ((id: string) => Promise<void>) | undefined;

const Probe = () => {
    latest = useNotifications();
    if (!firstMarkAsRead) firstMarkAsRead = latest.markAsRead;
    return null;
};

describe('NotificationContext markAsRead', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        latest = undefined as unknown as ReturnType<typeof useNotifications>;
        firstMarkAsRead = undefined;

        (api.get as jest.Mock).mockImplementation((url: string) => {
            if (url === '/notifications') {
                return Promise.resolve({
                    data: [unreadNotification],
                    headers: { 'x-has-more': 'false', 'x-total-count': '1' },
                });
            }
            if (url === '/notifications/unread-count') {
                return Promise.resolve({ data: { count: 1 } });
            }
            return Promise.resolve({ data: [] });
        });
        (api.put as jest.Mock).mockResolvedValue({});
    });

    it('keeps a stable callback when notifications change and applies a single read update', async () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(
                <NotificationProvider><Probe /></NotificationProvider>
            );
            await flush();
        });

        expect(latest.unreadCount).toBe(1);
        expect(latest.notifications[0].read).toBe(false);
        expect(firstMarkAsRead).toBeDefined();

        await ReactTestRenderer.act(async () => {
            await firstMarkAsRead!('notification-1');
            await flush();
        });

        expect(api.put).toHaveBeenCalledWith('/notifications/notification-1/read');
        expect(latest.unreadCount).toBe(0);
        expect(latest.notifications[0].read).toBe(true);

        await ReactTestRenderer.act(async () => {
            tree.update(<NotificationProvider><Probe /></NotificationProvider>);
            await flush();
        });

        expect(latest.markAsRead).toBe(firstMarkAsRead);
    });
});
