const mockPagedList = {
    items: [] as any[],
    loading: false,
    loadingMore: false,
    refreshing: false,
    error: null as string | null,
    hasMore: false,
    refresh: jest.fn(),
    sync: jest.fn(),
    loadMore: jest.fn(),
};

const mockFocusEffects: Array<() => void> = [];

jest.mock('../src/hooks/usePagedList', () => ({
    usePagedList: () => mockPagedList,
}));

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => {
        mockFocusEffects.push(effect);
    },
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: new Proxy({}, { get: () => '#ffffff' }),
        isDark: false,
    }),
}));

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({ user: { _id: 'me' } }),
}));

jest.mock('../src/context/SocketContext', () => ({ useSocket: () => ({ socket: null }) }));
jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { get: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));
jest.mock('../src/utils/alert', () => ({ Alert: { alert: jest.fn() } }));

jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const chain: any = {
        delay: () => chain,
        duration: () => chain,
        springify: () => chain,
    };
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: (Component: any) => Component },
        FadeInDown: chain,
    };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ActivityIndicator, Image, RefreshControl, TouchableOpacity } from 'react-native';
import { Alert } from '../src/utils/alert';
import api from '../src/services/api';
import ChatListScreen from '../src/screens/ChatListScreen';

const mockAlert = Alert as { alert: jest.Mock };
const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

const conversation = (id: string, other: any = {}) => ({
    _id: id,
    participants: [
        { _id: 'me', displayName: 'Me' },
        { _id: 'other', displayName: 'Alice', ...other },
    ],
    lastMessage: { text: 'Hello' },
    unreadCount: 1,
    updatedAt: '2026-01-01T00:00:00.000Z',
});

const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

const renderScreen = async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
            <ChatListScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />
        );
        await flush();
    });
    mountedTrees.push(tree);
    return tree;
};

describe('ChatListScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFocusEffects.length = 0;
        mockPagedList.items = [];
        mockPagedList.loading = false;
        mockPagedList.loadingMore = false;
        mockPagedList.refreshing = false;
        mockPagedList.error = null;
        mockPagedList.hasMore = false;
        mockPagedList.refresh.mockResolvedValue(undefined);
        mockAlert.alert.mockImplementation(() => {});
    });

    afterEach(async () => {
        for (const tree of mountedTrees.splice(0)) {
            await ReactTestRenderer.act(async () => {
                tree.unmount();
            });
        }
    });

    it('keeps the list mounted and uses refreshing for the pull-to-refresh spinner', async () => {
        mockPagedList.items = [conversation('c1')];
        mockPagedList.refreshing = true;

        const tree = await renderScreen();

        expect(tree.root.findAllByType(RefreshControl)[0].props.refreshing).toBe(true);
        expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    });

    it('shows an error banner with retry when a refresh fails with existing items', async () => {
        mockPagedList.items = [conversation('c1')];
        mockPagedList.error = 'Network is unavailable';

        const tree = await renderScreen();
        const banner = tree.root.findByProps({ testID: 'chat-list-refresh-error' });
        expect(banner.findAllByProps({ children: 'Network is unavailable' }).length).toBeGreaterThan(0);

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'chat-list-refresh-retry' }).props.onPress();
            await flush();
        });
        expect(mockPagedList.refresh).toHaveBeenCalledTimes(1);
    });

    it('shows a retry state instead of an empty state when the initial load fails', async () => {
        mockPagedList.error = 'Failed to load conversations';

        const tree = await renderScreen();
        expect(tree.root.findByProps({ testID: 'chat-list-error' })).toBeDefined();

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'chat-list-retry-button' }).props.onPress();
            await flush();
        });
        expect(mockPagedList.refresh).toHaveBeenCalledTimes(1);
    });

    it('reports partial mark-as-read failures and keeps failed items selected', async () => {
        mockPagedList.items = [conversation('c1'), conversation('c2')];
        (api.put as jest.Mock)
            .mockResolvedValueOnce({})
            .mockRejectedValueOnce(new Error('Network Error'));

        const tree = await renderScreen();
        const findLongPressItems = () => tree.root.findAllByType(TouchableOpacity)
            .filter((node) => typeof node.props.onLongPress === 'function');
        expect(findLongPressItems()).toHaveLength(2);

        await ReactTestRenderer.act(async () => {
            findLongPressItems()[0].props.onLongPress();
            await flush();
        });
        const selectableItems = tree.root.findAllByType(TouchableOpacity)
            .filter((node) => typeof node.props.onLongPress === 'function');
        await ReactTestRenderer.act(async () => {
            selectableItems[1].props.onPress();
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'chat-mark-read-button' }).props.onPress();
            await flush();
        });

        expect(mockPagedList.refresh).toHaveBeenCalledTimes(1);
        expect(mockAlert.alert).toHaveBeenCalledWith(
            'Partial Update',
            expect.stringContaining('1 could not be updated')
        );
        expect(tree.root.findAllByType(TouchableOpacity)
            .some((node) => node.props.testID === 'chat-mark-read-button')).toBe(true);
    });

    it('encodes the display name used as a generated avatar seed', async () => {
        mockPagedList.items = [conversation('c1', { displayName: 'Ada Lovelace & Co' })];
        const tree = await renderScreen();

        const avatarUri = tree.root.findAllByType(Image)
            .map((node) => node.props.source?.uri)
            .find((uri) => typeof uri === 'string' && uri.includes('dicebear'));

        expect(avatarUri).toContain('seed=Ada%20Lovelace%20%26%20Co');
    });
});
