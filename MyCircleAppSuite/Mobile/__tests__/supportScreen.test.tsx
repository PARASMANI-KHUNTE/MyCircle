jest.mock('react-native/Libraries/Components/Keyboard/KeyboardAvoidingView', () => {
    const React = require('react');
    const { View } = require('react-native');
    const Mock = (props: any) => React.createElement(View, props, props.children);
    Mock.displayName = 'KeyboardAvoidingView';
    return { __esModule: true, default: Mock };
});

jest.mock('../src/services/supportService', () => ({
    submitSupportRequest: jest.fn(),
}));

jest.mock('../src/utils/alert', () => ({ Alert: { alert: jest.fn() } }));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: new Proxy({}, { get: () => '#ffffff' }),
    }),
}));

jest.mock('../src/components/layout/AppScreen', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { __esModule: true, default: ({ children }: any) => React.createElement(View, null, children) };
});

jest.mock('../src/components/layout/ScreenHeader', () => {
    const React = require('react');
    const { Text } = require('react-native');
    return {
        __esModule: true,
        default: ({ title }: any) => React.createElement(Text, { testID: 'support-screen-title' }, title),
    };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity } from 'react-native';
import { submitSupportRequest } from '../src/services/supportService';
import SupportScreen from '../src/screens/SupportScreen';
import { ACCESSIBILITY_HIT_SLOP } from '../src/utils/accessibility';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
const getButton = (tree: ReactTestRenderer.ReactTestRenderer, testID: string) =>
    tree.root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID)!;
const platformOsDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');
const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

const renderScreen = async (params: any) => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
            <SupportScreen
                route={{ params }}
                navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
            />
        );
        await flush();
    });
    mountedTrees.push(tree);
    return tree;
};

describe('SupportScreen', () => {
    beforeAll(() => {
        Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    });

    afterAll(() => {
        if (platformOsDescriptor) Object.defineProperty(Platform, 'OS', platformOsDescriptor);
    });

    beforeEach(() => {
        jest.clearAllMocks();
        (submitSupportRequest as jest.Mock).mockResolvedValue({});
    });

    afterEach(async () => {
        for (const tree of mountedTrees.splice(0)) {
            await ReactTestRenderer.act(async () => {
                tree.unmount();
            });
        }
    });

    it('keeps the submit button reachable with the keyboard open', async () => {
        const tree = await renderScreen({ type: 'help' });

        const avoidingView = tree.root.findByType(KeyboardAvoidingView);
        expect(avoidingView.props.behavior).toBe('height');
        expect(tree.root.findByType(ScrollView).props.keyboardShouldPersistTaps).toBe('handled');

        const submitButton = getButton(tree, 'support-submit-button');
        expect(submitButton).toBeDefined();
        expect(tree.root.findAllByType(ScrollView)[0].findAllByType(TouchableOpacity)
            .some((node) => node.props.testID === 'support-submit-button')).toBe(false);
    });

    it('locks report context so it cannot be stripped by switching type', async () => {
        const tree = await renderScreen({
            subjectType: 'post',
            subjectId: 'p1',
            reportedUserId: 'u1',
        });

        expect(tree.root.findByProps({ testID: 'support-screen-title' }).props.children).toBe('Report');
        expect(tree.root.findByProps({ testID: 'support-context-note' })).toBeDefined();
        expect(getButton(tree, 'support-type-help').props.disabled).toBe(true);
        expect(getButton(tree, 'support-type-feedback').props.disabled).toBe(true);
        expect(getButton(tree, 'support-type-report').props.disabled).toBe(false);

        const helpChip = getButton(tree, 'support-type-help');
        expect(helpChip.props.accessibilityRole).toBe('button');
        expect(helpChip.props.accessibilityLabel).toBe('help request type');
        expect(helpChip.props.accessibilityState).toEqual({ selected: false, disabled: true });
        expect(helpChip.props.hitSlop).toBe(ACCESSIBILITY_HIT_SLOP);
        expect(getButton(tree, 'support-type-report').props.accessibilityState)
            .toEqual({ selected: true, disabled: false });

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'support-message-input' }).props.onChangeText('This post is spam.');
            await flush();
        });
        await ReactTestRenderer.act(async () => {
            getButton(tree, 'support-submit-button').props.onPress();
            await flush();
        });

        expect(submitSupportRequest).toHaveBeenCalledWith(expect.objectContaining({
            type: 'report',
            subjectType: 'post',
            subjectId: 'p1',
            reportedUserId: 'u1',
        }));
    });

    it('still allows switching type when no report context is supplied', async () => {
        const tree = await renderScreen({ type: 'help' });

        expect(getButton(tree, 'support-type-help').props.disabled).toBe(false);
        expect(getButton(tree, 'support-type-feedback').props.disabled).toBe(false);

        await ReactTestRenderer.act(async () => {
            getButton(tree, 'support-type-feedback').props.onPress();
            await flush();
        });

        expect(tree.root.findByProps({ testID: 'support-screen-title' }).props.children).toBe('Feedback');
        expect(getButton(tree, 'support-type-feedback').props.accessibilityState)
            .toEqual({ selected: true, disabled: false });
    });
});
