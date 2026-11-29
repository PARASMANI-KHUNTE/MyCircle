import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';

const flush = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

let latest: ReturnType<typeof useTheme> | undefined;
const Probe = () => {
    latest = useTheme();
    return null;
};

describe('ThemeProvider bootstrap', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        latest = undefined;
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue('dark');
    });

    it('holds children until the saved theme resolves, then renders with it', async () => {
        let resolveTheme!: (value: string | null) => void;
        (AsyncStorage.getItem as jest.Mock).mockImplementation(() => new Promise((resolve) => {
            resolveTheme = resolve;
        }));
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <ThemeProvider>
                    <Probe />
                </ThemeProvider>
            );
        });

        expect(AsyncStorage.getItem).toHaveBeenCalledWith('app_theme');
        expect(tree.root.findAllByType(Probe)).toHaveLength(0);
        expect(latest).toBeUndefined();

        await ReactTestRenderer.act(async () => {
            resolveTheme('dark');
            await flush();
        });

        expect(latest?.theme).toBe('dark');
        expect(tree.root.findAllByType(Probe)).toHaveLength(1);

        await ReactTestRenderer.act(async () => {
            tree.unmount();
        });
    });

    it('applies a saved light preference instead of the system default', async () => {
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue('light');
        let tree!: ReactTestRenderer.ReactTestRenderer;

        await ReactTestRenderer.act(async () => {
            tree = ReactTestRenderer.create(
                <ThemeProvider>
                    <Probe />
                </ThemeProvider>
            );
            await flush();
        });

        expect(latest?.theme).toBe('light');

        await ReactTestRenderer.act(async () => {
            tree.unmount();
        });
    });
});
