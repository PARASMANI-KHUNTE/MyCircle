const mockReset = jest.fn();

jest.mock('../src/services/navigationService', () => ({
    navigationRef: {
        isReady: () => true,
        reset: (...args: any[]) => mockReset(...args),
    },
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import ErrorBoundary from '../src/components/ui/ErrorBoundary';

const Bomb = (): never => {
    throw new Error('boom');
};

describe('ErrorBoundary', () => {
    let consoleError: jest.SpyInstance;
    let consoleWarn: jest.SpyInstance;

    beforeEach(() => {
        mockReset.mockClear();
        consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
        consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        consoleError.mockRestore();
        consoleWarn.mockRestore();
    });

    it('renders a themed fallback and returns anonymous users to Landing', () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <ErrorBoundary colors={{ background: '#ffffff', text: '#111111' }}>
                    <Bomb />
                </ErrorBoundary>
            );
        });

        const fallback = tree.root.findByProps({ testID: 'error-boundary-fallback' });
        expect(fallback.props.style).toEqual(
            expect.arrayContaining([expect.objectContaining({ backgroundColor: '#ffffff' })])
        );

        ReactTestRenderer.act(() => {
            tree.root.findByProps({ testID: 'error-boundary-home-button' }).props.onPress();
        });

        expect(mockReset).toHaveBeenCalledWith({
            index: 0,
            routes: [{ name: 'Landing' }],
        });
    });

    it('returns authenticated users to MainTabs', () => {
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <ErrorBoundary homeRoute="MainTabs">
                    <Bomb />
                </ErrorBoundary>
            );
        });

        ReactTestRenderer.act(() => {
            tree.root.findByProps({ testID: 'error-boundary-home-button' }).props.onPress();
        });

        expect(mockReset).toHaveBeenCalledWith({
            index: 0,
            routes: [{ name: 'MainTabs' }],
        });
    });

    it('remounts children when Try Again is pressed', () => {
        let shouldThrow = true;
        let renderCount = 0;
        const Flaky = () => {
            renderCount += 1;
            if (shouldThrow) {
                throw new Error('temporary');
            }
            return null;
        };
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(
                <ErrorBoundary>
                    <Flaky />
                </ErrorBoundary>
            );
        });

        const initialRenderCount = renderCount;
        expect(initialRenderCount).toBeGreaterThan(0);
        expect(tree.root.findAllByProps({ testID: 'error-boundary-fallback' }).length).toBeGreaterThan(0);

        ReactTestRenderer.act(() => {
            shouldThrow = false;
            tree.root.findByProps({ testID: 'error-boundary-retry-button' }).props.onPress();
        });

        expect(renderCount).toBeGreaterThan(initialRenderCount);
        expect(tree.root.findAllByProps({ testID: 'error-boundary-fallback' })).toHaveLength(0);
    });
});
