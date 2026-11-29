jest.mock('../src/services/updateService', () => ({
    checkForAppUpdate: jest.fn(),
}));

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({ logout: jest.fn(), isAdmin: false }),
}));

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        theme: 'light',
        toggleTheme: jest.fn(),
        colors: new Proxy({}, { get: () => '#ffffff' }),
        shadow: { md: {} },
    }),
}));

jest.mock('../src/services/api', () => ({
    __esModule: true,
    default: { delete: jest.fn() },
}));

jest.mock('react-native-reanimated', () => {
    const React = require('react');
    const { View, Text, Image, ScrollView } = require('react-native');
    const chain: any = {
        delay: () => chain,
        duration: () => chain,
        springify: () => chain,
    };
    const AnimatedView = ({ entering: _entering, children, ...props }: any) =>
        React.createElement(View, props, children);
    return {
        __esModule: true,
        default: {
            View: AnimatedView,
            Text,
            Image,
            ScrollView,
            createAnimatedComponent: (Component: any) => Component,
        },
        FadeInDown: chain,
    };
});

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import appConfig from '../app.json';
import { checkForAppUpdate } from '../src/services/updateService';
import SettingsScreen from '../src/screens/SettingsScreen';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

describe('SettingsScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('shows only settings with real effects and a version from app config', async () => {
        (checkForAppUpdate as jest.Mock).mockResolvedValue({
            success: true,
            message: 'App is up to date',
        });

        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<SettingsScreen navigation={{ goBack: jest.fn() }} />);
            await flush();
        });

        const textContains = (value: string) => tree.root.findAllByType(Text)
            .some((node) => JSON.stringify(node.props.children).includes(value));

        expect(textContains('Push Notifications')).toBe(false);
        expect(textContains('Dark Mode')).toBe(true);
        expect(textContains('Forgot Password?')).toBe(false);

        const darkModeRow = tree.root.findAllByType(TouchableOpacity)
            .find((node) => node.props.accessibilityLabel === 'Dark Mode')!;
        expect(darkModeRow.props.accessibilityRole).toBe('switch');
        expect(darkModeRow.props.accessibilityState).toEqual({ checked: false, disabled: false });

        const updateRow = tree.root.findAllByType(TouchableOpacity)
            .find((node) => node.props.testID === 'settings-update-row')!;
        expect(updateRow.props.accessibilityRole).toBe('button');
        expect(updateRow.props.accessibilityLabel).toBe('Check for Updates');
        expect(updateRow.props.accessibilityState).toEqual({ disabled: false });

        const version = tree.root.findByProps({ testID: 'settings-version' });
        expect(version.props.children.join('')).toBe(`MyCircle v${appConfig.expo.version}`);

        await ReactTestRenderer.act(async () => {
            tree.unmount();
        });
    });

    it('keeps the update action label stable and shows an info-only result dialog', async () => {
        let resolveCheck!: (value: any) => void;
        (checkForAppUpdate as jest.Mock).mockReturnValue(
            new Promise((resolve) => { resolveCheck = resolve; })
        );

        let tree!: ReactTestRenderer.ReactTestRenderer;
        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<SettingsScreen navigation={{ goBack: jest.fn() }} />);
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            tree.root.findByProps({ testID: 'settings-update-row' }).props.onPress();
        });

        expect(checkForAppUpdate).toHaveBeenCalledWith(expect.objectContaining({ isManual: true }));
        expect(tree.root.findByProps({ testID: 'settings-update-label' }).props.children)
            .toBe('Check for Updates');
        expect(tree.root.findByProps({ testID: 'settings-update-status' }).props.children)
            .toBe('Checking for updates...');
        expect(tree.root.findAllByType(TouchableOpacity)
            .find((node) => node.props.testID === 'settings-update-row')!
            .props.accessibilityState).toEqual({ disabled: true });

        await ReactTestRenderer.act(async () => {
            resolveCheck({
                success: true,
                message: 'Update installed. It will apply the next time the app starts.',
            });
            await flush();
        });

        expect(tree.root.findByProps({ testID: 'settings-update-label' }).props.children)
            .toBe('Check for Updates');
        expect(tree.root.findByProps({ testID: 'settings-update-status' }).props.children)
            .toBe('Update installed. It will apply the next time the app starts.');
        const alertButtons = tree.root.findAllByType(TouchableOpacity)
            .filter((node) => String(node.props.testID || '').startsWith('themed-alert-'));
        expect(alertButtons.some((node) => node.props.testID === 'themed-alert-cancel')).toBe(false);
        expect(alertButtons.some((node) => node.props.testID === 'themed-alert-confirm')).toBe(true);

        await ReactTestRenderer.act(async () => {
            tree.unmount();
        });
    });
});
