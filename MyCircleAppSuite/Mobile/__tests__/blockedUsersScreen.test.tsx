jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { get: jest.fn(), post: jest.fn() },
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: new Proxy({}, { get: () => '#ffffff' }),
    }),
}));

jest.mock('../src/utils/alert', () => ({ Alert: { alert: jest.fn() } }));
jest.mock('../src/utils/avatar', () => ({ getAvatarUrl: () => 'https://example.com/avatar.png' }));

jest.mock('../src/components/layout/AppScreen', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { __esModule: true, default: ({ children }: any) => React.createElement(View, null, children) };
});

jest.mock('../src/components/layout/ScreenHeader', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { __esModule: true, default: () => React.createElement(View) };
});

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
import { Text } from 'react-native';
import api from '../src/services/api';
import BlockedUsersScreen from '../src/screens/BlockedUsersScreen';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
const user = { _id: 'u1', displayName: 'Bob' };

describe('BlockedUsersScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('shows an error with retry instead of an empty state when loading fails', async () => {
        (api.get as jest.Mock)
            .mockRejectedValueOnce(new Error('Network Error'))
            .mockResolvedValueOnce({ data: [user] });

        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(
                <BlockedUsersScreen navigation={{ goBack: jest.fn() }} />
            );
            await flush();
        });

        expect(tree.root.findByProps({ testID: 'blocked-users-error' })).toBeDefined();
        expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'No Blocked Users')).toBe(false);

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'blocked-users-retry-button' }).props.onPress();
            await flush();
        });

        expect(api.get).toHaveBeenCalledTimes(2);
        expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'Bob')).toBe(true);
        expect(tree.root.findAllByProps({ testID: 'blocked-users-error' })).toHaveLength(0);

        await ReactTestRenderer.act(async () => {
            tree.unmount();
        });
    });
});
