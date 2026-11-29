jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: {
            card: '#111111',
            borderSoft: '#333333',
            overlay: 'rgba(0,0,0,0.5)',
            text: '#ffffff',
            textSecondary: '#cccccc',
            danger: '#ff0000',
            primary: '#6600ff',
            white: '#ffffff',
        },
        shadow: { md: {} },
    }),
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import AlertProvider from '../src/components/ui/AlertProvider';
import { Alert } from '../src/utils/alert';

describe('AlertProvider', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('keeps an alert shown from a button callback instead of replacing it', () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(<AlertProvider>{null}</AlertProvider>);
        });

        ReactTestRenderer.act(() => {
            Alert.alert('First', 'first message', [
                {
                    text: 'Chain',
                    onPress: () => Alert.alert('Second', 'second message'),
                },
            ]);
        });

        const getTexts = () => tree.root.findAllByType(Text).map((node) => node.props.children);
        expect(getTexts()).toContain('First');

        const chainButton = tree.root.findAllByType(TouchableOpacity).find((node) =>
            node.findAllByType(Text).some((text) => text.props.children === 'Chain')
        );
        expect(chainButton).toBeDefined();

        ReactTestRenderer.act(() => {
            chainButton!.props.onPress();
        });
        ReactTestRenderer.act(() => {
            jest.runOnlyPendingTimers();
        });

        expect(getTexts()).not.toContain('First');
        expect(getTexts()).toContain('Second');
    });
});
