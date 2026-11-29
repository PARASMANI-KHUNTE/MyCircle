jest.mock('react-native/Libraries/Components/Keyboard/KeyboardAvoidingView', () => {
    const React = require('react');
    const Mock = (props: any) => {
        const { View } = require('react-native');
        return React.createElement(View, props, props.children);
    };
    Mock.displayName = 'KeyboardAvoidingView';
    return { __esModule: true, default: Mock };
});

const mockSocket = {
    on: jest.fn(),
    off: jest.fn(),
    emit: jest.fn(),
};

jest.mock('../src/context/SocketContext', () => ({ useSocket: () => ({ socket: mockSocket }) }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: { _id: 'me' } }) }));

jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
}));

jest.mock('../src/services/chat', () => ({
    ensureConversationWithUser: jest.fn(),
    getConversationById: jest.fn(),
}));

jest.mock('../src/utils/alert', () => ({ Alert: { alert: jest.fn() } }));
jest.mock('../src/utils/avatar', () => ({ getAvatarUrl: () => 'https://example.com/avatar.png' }));
jest.mock('../src/utils/smartSuggestions', () => ({ getSmartSuggestions: () => [] }));

jest.mock('../src/components/ui/PaginationFooter', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { __esModule: true, default: () => React.createElement(View) };
});

jest.mock('react-native-reanimated', () => {
    const { View, Text } = require('react-native');
    const chain: any = {
        delay: () => chain,
        duration: () => chain,
        springify: () => chain,
    };
    return {
        __esModule: true,
        default: {
            View,
            Text,
            createAnimatedComponent: (Component: any) => Component,
        },
        FadeInDown: chain,
    };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import api from '../src/services/api';
import { getConversationById } from '../src/services/chat';
import ChatWindowScreen from '../src/screens/ChatWindowScreen';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
const platformOsDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');

const conversation = {
    _id: 'c1',
    postId: 'p1',
    participants: [
        { _id: 'me', displayName: 'Me' },
        { _id: 'other', displayName: 'Alice' },
    ],
    lastMessage: { text: 'Hi' },
};

const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

const renderScreen = async (params: any) => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
            <ChatWindowScreen
                route={{ params }}
                navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
            />
        );
        await flush();
    });
    mountedTrees.push(tree);
    return tree;
};

describe('ChatWindowScreen', () => {
    beforeAll(() => {
        Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    });

    afterAll(() => {
        if (platformOsDescriptor) Object.defineProperty(Platform, 'OS', platformOsDescriptor);
    });

    beforeEach(() => {
        jest.clearAllMocks();
        (getConversationById as jest.Mock).mockResolvedValue(conversation);
        (api.get as jest.Mock).mockResolvedValue({
            data: [],
            headers: { 'x-has-more': 'false' },
        });
        (api.put as jest.Mock).mockResolvedValue({});
        (api.post as jest.Mock).mockResolvedValue({
            data: {
                _id: 'message-1',
                sender: 'me',
                text: 'hello',
                createdAt: '2026-01-01T00:00:00.000Z',
                status: 'sent',
            },
        });
    });

    afterEach(async () => {
        for (const tree of mountedTrees.splice(0)) {
            await ReactTestRenderer.act(async () => {
                tree.unmount();
            });
        }
    });

    it('initializes a conversation opened by id only once', async () => {
        await renderScreen({ id: 'c1' });

        expect(getConversationById).toHaveBeenCalledTimes(1);
        expect(api.get).toHaveBeenCalledTimes(1);
        expect(api.put).toHaveBeenCalledTimes(1);
    });

    it('uses keyboard avoidance on Android', async () => {
        const tree = await renderScreen({ conversation });

        const avoidingView = tree.root.findByType(KeyboardAvoidingView);
        expect(avoidingView.props.testID).toBe('chat-keyboard-avoiding-view');
        expect(avoidingView.props.behavior).toBe('height');
    });

    it('stops typing on send and on unmount', async () => {
        const tree = await renderScreen({ conversation });

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'chat-message-input' }).props.onChangeText('hello');
            await flush();
        });
        expect(mockSocket.emit).toHaveBeenCalledWith('typing_start', {
            conversationId: 'c1',
            userId: 'me',
            recipientId: 'other',
        });

        await ReactTestRenderer.act(async () => {
            tree.root.findAllByType(TouchableOpacity)
                .find((node) => node.props.testID === 'chat-send-button')!
                .props.onPress();
            await flush();
        });
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(mockSocket.emit).toHaveBeenCalledWith('typing_stop', {
            conversationId: 'c1',
            userId: 'me',
            recipientId: 'other',
        });

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'chat-message-input' }).props.onChangeText('again');
            await flush();
        });

        const stopCallsBeforeUnmount = mockSocket.emit.mock.calls
            .filter(([event]) => event === 'typing_stop').length;
        await ReactTestRenderer.act(async () => {
            tree.unmount();
            await flush();
        });
        mountedTrees.length = 0;
        expect(mockSocket.emit.mock.calls.filter(([event]) => event === 'typing_stop'))
            .toHaveLength(stopCallsBeforeUnmount + 1);
    });
});
