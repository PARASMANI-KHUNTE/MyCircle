const mockFocusEffects: Array<() => void> = [];
const mockColors: Record<string, string> = {
    background: '#ffffff',
    card: '#ffffff',
    border: '#e2e8f0',
    borderSoft: '#e2e8f0',
    text: '#0f172a',
    textSecondary: '#64748b',
    textMuted: '#94a3b8',
    primary: '#7c3aed',
    white: '#ffffff',
    info: '#3b82f6',
    success: '#10b981',
    successSoft: 'rgba(16,185,129,0.10)',
    warning: '#f59e0b',
    warningSoft: 'rgba(245,158,11,0.10)',
    danger: '#ef4444',
    dangerSoft: 'rgba(239,68,68,0.10)',
    elevated: '#f1f5f9',
};
let mockNotifications: any[] = [];
let mockMarkAsRead: jest.Mock;

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (effect: () => void) => {
        mockFocusEffects.push(effect);
    },
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({ colors: mockColors, isDark: false }),
}));

jest.mock('../src/context/NotificationContext', () => ({
    useNotifications: () => ({ notifications: mockNotifications, markAsRead: mockMarkAsRead }),
}));

jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: {
        get: jest.fn(),
        put: jest.fn(),
        post: jest.fn(),
        delete: jest.fn(),
    },
}));

jest.mock('../src/services/chat', () => ({ ensureConversationWithUser: jest.fn() }));
jest.mock('../src/utils/location', () => ({ getCurrentLocation: jest.fn() }));
jest.mock('../src/components/ui/RateRequestModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/ui/ThemedAlert', () => ({ __esModule: true, default: () => null }));

jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    const chain: any = { delay: () => chain, springify: () => chain };
    return {
        __esModule: true,
        default: { View, createAnimatedComponent: (Component: any) => Component },
        FadeInDown: chain,
    };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import api from '../src/services/api';
import RequestsScreen from '../src/screens/RequestsScreen';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

const request = {
    _id: 'request-1',
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    requester: { _id: 'user-1', displayName: 'Alice' },
    post: { _id: 'post-1', title: 'Bike repair', type: 'service' },
};

const makeNavigation = (canGoBack = false) => ({
    canGoBack: () => canGoBack,
    goBack: jest.fn(),
    reset: jest.fn(),
    navigate: jest.fn(),
});

const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

const renderScreen = async (navigation = makeNavigation()) => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<RequestsScreen navigation={navigation} />);
        await flush();
    });
    mountedTrees.push(tree);
    return tree;
};

const runFocusEffect = async () => {
    const effect = mockFocusEffects.pop();
    if (!effect) throw new Error('Expected a focus effect to be registered');
    await ReactTestRenderer.act(async () => {
        effect();
        await flush();
    });
};

describe('RequestsScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFocusEffects.length = 0;
        mockNotifications = [];
        mockMarkAsRead = jest.fn().mockResolvedValue(undefined);
        (api.get as jest.Mock).mockImplementation((url: string) =>
            Promise.resolve({ data: url.includes('/received') ? [request] : [] })
        );
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(async () => {
        for (const tree of mountedTrees.splice(0)) {
            await ReactTestRenderer.act(async () => {
                tree.unmount();
            });
        }
        jest.restoreAllMocks();
    });

    it('fetches on focus and marks request notifications without refetching on notification changes', async () => {
        mockNotifications = [{
            _id: 'notification-1',
            type: 'request_received',
            read: false,
            title: 'New request',
            message: 'Alice wants to contact you',
            createdAt: '2026-01-01T00:00:00.000Z',
        }];

        const tree = await renderScreen();
        expect(mockMarkAsRead).toHaveBeenCalledWith('notification-1');

        await runFocusEffect();
        expect(api.get).toHaveBeenCalledTimes(2);

        mockNotifications = [{ ...mockNotifications[0], read: true }];
        await ReactTestRenderer.act(async () => {
            tree.update(<RequestsScreen navigation={makeNavigation()} />);
            await flush();
        });

        expect(api.get).toHaveBeenCalledTimes(2);
    });

    it('shows a back button that uses navigation history when available', async () => {
        const navigation = makeNavigation(true);
        const tree = await renderScreen(navigation);

        const backButton = tree.root.findAllByType(TouchableOpacity)
            .find((node) => node.props.testID === 'requests-back-button');
        expect(backButton).toBeDefined();

        ReactTestRenderer.act(() => {
            backButton!.props.onPress();
        });
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
        expect(navigation.reset).not.toHaveBeenCalled();
    });

    it('uses theme text colors instead of white-on-white styles in light mode', async () => {
        const tree = await renderScreen();
        await runFocusEffect();

        const title = tree.root.findByProps({ testID: 'requests-post-title' }).findByType(Text);
        const userName = tree.root.findByProps({ testID: 'requests-user-name' }).findByType(Text);

        expect(StyleSheet.flatten(title.props.style).color).toBe(mockColors.info);
        expect(StyleSheet.flatten(userName.props.style).color).toBe(mockColors.text);
    });
});
