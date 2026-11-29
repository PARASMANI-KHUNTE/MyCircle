import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';

jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: new Proxy({}, { get: () => '#ffffff' }),
    }),
}));

jest.mock('react-native-safe-area-context', () => {
    const ReactModule = require('react');
    const { View: MockView } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: unknown }) =>
            ReactModule.createElement(MockView, null, children),
    };
});

import ActionSheet from '../src/components/ui/ActionSheet';

describe('ActionSheet', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('runs the isCancel action when the cancel button is pressed', () => {
        const onClose = jest.fn();
        const onCancel = jest.fn();
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <ActionSheet
                    visible
                    onClose={onClose}
                    actions={[{ label: 'Cancel', onPress: onCancel, isCancel: true }]}
                />
            );
        });

        const cancelButton = tree.root
            .findAllByType(TouchableOpacity)
            .find((node) => node.props.accessibilityLabel === 'Cancel');

        expect(cancelButton).toBeDefined();

        ReactTestRenderer.act(() => {
            cancelButton!.props.onPress();
            jest.advanceTimersByTime(100);
        });

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onCancel).toHaveBeenCalledTimes(1);
    });
});
