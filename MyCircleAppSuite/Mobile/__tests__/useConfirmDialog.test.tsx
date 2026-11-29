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

jest.mock('../src/utils/alert', () => ({
    Alert: { alert: jest.fn() },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Modal, Text, TouchableOpacity } from 'react-native';
import { Alert } from '../src/utils/alert';
import { useConfirmDialog } from '../src/hooks/useConfirmDialog';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

type DialogApi = ReturnType<typeof useConfirmDialog>;
let api: DialogApi;

const Probe = () => {
    api = useConfirmDialog();
    return <>{api.dialog}</>;
};

describe('useConfirmDialog', () => {
    beforeEach(() => {
        api = undefined as unknown as DialogApi;
        (Alert.alert as jest.Mock).mockClear();
    });

    it('keeps the dialog visible with a loading state until async confirmation finishes', async () => {
        let resolveConfirm!: () => void;
        const onConfirm = jest.fn(() => new Promise<void>((resolve) => { resolveConfirm = resolve; }));
        let tree!: ReactTestRenderer.ReactTestRenderer;

        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<Probe />);
            await flush();
        });
        expect(tree.root.findByType(Modal).props.visible).toBe(false);

        await ReactTestRenderer.act(async () => {
            api.confirm({ title: 'Remove', message: 'Are you sure?', confirmText: 'Remove', onConfirm });
            await flush();
        });
        expect(tree.root.findByType(Modal).props.visible).toBe(true);

        const confirmButton = tree.root.findAllByType(TouchableOpacity).find((node) =>
            node.findAllByType(Text).some((text) => text.props.children === 'Remove')
        );
        expect(confirmButton).toBeDefined();

        await ReactTestRenderer.act(async () => {
            confirmButton!.props.onPress();
            await flush();
        });

        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(api.submitting).toBe(true);
        expect(tree.root.findByType(Modal).props.visible).toBe(true);
        expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'Working…')).toBe(true);

        await ReactTestRenderer.act(async () => {
            resolveConfirm();
            await flush();
        });

        expect(api.submitting).toBe(false);
        expect(tree.root.findByType(Modal).props.visible).toBe(false);
    });

    it('reports a failed confirmation and closes the dialog', async () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;

        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(<Probe />);
            await flush();
        });

        await ReactTestRenderer.act(async () => {
            api.confirm({
                title: 'Ban',
                message: 'Ban this user?',
                confirmText: 'Ban',
                onConfirm: () => Promise.reject(new Error('permission denied')),
            });
            await flush();
        });

        const confirmButton = tree.root.findAllByType(TouchableOpacity).find((node) =>
            node.findAllByType(Text).some((text) => text.props.children === 'Ban')
        );

        await ReactTestRenderer.act(async () => {
            confirmButton!.props.onPress();
            await flush();
        });

        expect(Alert.alert).toHaveBeenCalledWith('Error', expect.any(String));
        expect(tree.root.findByType(Modal).props.visible).toBe(false);
    });
});
