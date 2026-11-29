const mockSocket = { on: jest.fn(), off: jest.fn() };

jest.mock('@react-navigation/bottom-tabs', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        createBottomTabNavigator: () => ({
            Navigator: ({ children }: any) => React.createElement(View, null, children),
            Screen: () => null,
        }),
    };
});

jest.mock('../src/context/SocketContext', () => ({ useSocket: () => ({ socket: mockSocket }) }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
jest.mock('../src/services/api', () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock('react-native-sound', () => {
    const SoundMock = jest.fn();
    (SoundMock as any).setCategory = jest.fn();
    (SoundMock as any).MAIN_BUNDLE = 'main';
    return { __esModule: true, default: SoundMock };
});

jest.mock('../src/navigation/ModernTabBar', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { __esModule: true, default: () => React.createElement(View) };
});

jest.mock('../src/screens/FeedScreen', () => () => null);
jest.mock('../src/screens/RequestsScreen', () => () => null);
jest.mock('../src/screens/ProfileScreen', () => () => null);
jest.mock('../src/screens/CreatePostScreen', () => () => null);

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import api from '../src/services/api';
import Sound from 'react-native-sound';
import MainTabs from '../src/navigation/MainTabs';

describe('MainTabs', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('does not install unread fetching, socket listeners, or sound playback', () => {
        ReactTestRenderer.act(() => {
            ReactTestRenderer.create(<MainTabs />);
        });

        expect(api.get).not.toHaveBeenCalled();
        expect(mockSocket.on).not.toHaveBeenCalled();
        expect(mockSocket.off).not.toHaveBeenCalled();
        expect(Sound).not.toHaveBeenCalled();
    });
});
