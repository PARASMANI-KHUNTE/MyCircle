jest.mock('../src/context/ThemeContext', () => ({
    useTheme: () => ({
        colors: {
            background: '#000000',
            cardSoft: '#111111',
            borderSoft: '#222222',
            text: '#ffffff',
            accent: '#ff00aa',
        },
    }),
}));

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import StartupAnimation from '../src/components/animations/StartupAnimation';

describe('StartupAnimation', () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it('completes once with the latest callback without restarting on prop changes', () => {
        const first = jest.fn();
        const second = jest.fn();
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(<StartupAnimation onComplete={first} />);
        });
        ReactTestRenderer.act(() => {
            jest.advanceTimersByTime(1000);
        });
        ReactTestRenderer.act(() => {
            tree.update(<StartupAnimation onComplete={second} />);
        });
        ReactTestRenderer.act(() => {
            jest.advanceTimersByTime(2100);
        });

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);

        ReactTestRenderer.act(() => {
            jest.advanceTimersByTime(5000);
        });

        expect(second).toHaveBeenCalledTimes(1);
    });

    it('clears both timers when unmounted before completion', () => {
        const onComplete = jest.fn();
        let tree!: ReactTestRenderer.ReactTestRenderer;

        ReactTestRenderer.act(() => {
            tree = ReactTestRenderer.create(<StartupAnimation onComplete={onComplete} />);
        });
        ReactTestRenderer.act(() => {
            jest.advanceTimersByTime(2500);
        });
        ReactTestRenderer.act(() => {
            tree.unmount();
        });
        ReactTestRenderer.act(() => {
            jest.advanceTimersByTime(1000);
        });

        expect(onComplete).not.toHaveBeenCalled();
    });
});
