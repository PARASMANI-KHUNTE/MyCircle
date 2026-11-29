const mockSoundInstances: any[] = [];

jest.mock('react-native-sound', () => {
    const SoundMock = jest.fn().mockImplementation(function (this: any, _name: string, _base: string, callback: (error: null) => void) {
        this.play = jest.fn((done: (success: boolean) => void) => {
            done(true);
            this.release();
        });
        this.stop = jest.fn();
        this.release = jest.fn(() => { this.released = true; });
        mockSoundInstances.push(this);
        Promise.resolve().then(() => callback(null));
    });
    (SoundMock as any).setCategory = jest.fn();
    (SoundMock as any).MAIN_BUNDLE = 'main';
    return { __esModule: true, default: SoundMock };
});

const mockListeners: Record<string, Array<() => void>> = {};
const mockSocket = {
    on: jest.fn((event: string, handler: () => void) => {
        mockListeners[event] = [...(mockListeners[event] || []), handler];
    }),
    off: jest.fn((event: string, handler: () => void) => {
        mockListeners[event] = (mockListeners[event] || []).filter((item) => item !== handler);
    }),
};

let mockIsAuthenticated = true;

jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { get: jest.fn() },
}));

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

jest.mock('../src/context/SocketContext', () => ({
    useSocket: () => ({ socket: mockSocket }),
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import Sound from 'react-native-sound';
import api from '../src/services/api';
import { ChatUnreadProvider, useChatUnread } from '../src/context/ChatUnreadContext';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

let latest: ReturnType<typeof useChatUnread>;
const Probe = () => {
    latest = useChatUnread();
    return null;
};

describe('ChatUnreadProvider', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Object.keys(mockListeners).forEach((key) => delete mockListeners[key]);
        mockSoundInstances.length = 0;
        mockIsAuthenticated = true;
        (api.get as jest.Mock).mockResolvedValue({ data: { count: 3 } });
    });

    it('installs one listener set and one unread fetch per authenticated session', async () => {
        await ReactTestRenderer.act(async () => {
            ReactTestRenderer.create(
                <ChatUnreadProvider><Probe /></ChatUnreadProvider>
            );
            await flush();
        });

        expect(api.get).toHaveBeenCalledTimes(1);
        expect(api.get).toHaveBeenCalledWith('/chat/unread/count');
        expect(latest.unreadCount).toBe(3);
        expect(Object.keys(mockListeners).sort()).toEqual([
            'messages_read',
            'receive_message',
            'unread_count_update',
        ]);
        Object.values(mockListeners).forEach((handlers) => expect(handlers).toHaveLength(1));
    });

    it('refreshes and releases the notification sound for each incoming message', async () => {
        await ReactTestRenderer.act(async () => {
            ReactTestRenderer.create(
                <ChatUnreadProvider><Probe /></ChatUnreadProvider>
            );
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            mockListeners.receive_message[0]();
            await flush();
        });

        expect(api.get).toHaveBeenCalledTimes(2);
        expect(Sound).toHaveBeenCalledTimes(1);
        expect(mockSoundInstances[0].play).toHaveBeenCalledTimes(1);
        expect(mockSoundInstances[0].release).toHaveBeenCalled();
    });

    it('removes listeners and clears the count on logout', async () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(
                <ChatUnreadProvider><Probe /></ChatUnreadProvider>
            );
            await flush();
        });
        expect(mockSocket.on).toHaveBeenCalledTimes(3);

        mockIsAuthenticated = false;
        await ReactTestRenderer.act(async () => {
            tree.update(<ChatUnreadProvider><Probe /></ChatUnreadProvider>);
            await flush();
        });

        expect(mockSocket.off).toHaveBeenCalledTimes(3);
        expect(Object.values(mockListeners).every((handlers) => handlers.length === 0)).toBe(true);
        expect(latest.unreadCount).toBe(0);
    });
});
