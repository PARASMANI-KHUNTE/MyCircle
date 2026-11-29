import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { useTabPressScrollToTop } from '../src/hooks/useTabPressScrollToTop';

const createHarness = (navigation: any, ref: React.RefObject<any>) => {
    const Harness = () => {
        useTabPressScrollToTop(navigation, ref);
        return null;
    };

    let tree!: ReactTestRenderer.ReactTestRenderer;
    ReactTestRenderer.act(() => {
        tree = ReactTestRenderer.create(<Harness />);
    });
    return tree;
};

describe('useTabPressScrollToTop', () => {
    it('scrolls the focused tab back to the top on a repeated tab press', () => {
        let listener: ((event: any) => void) | undefined;
        const navigation = {
            addListener: jest.fn((_event: string, callback: (event: any) => void) => {
                listener = callback;
                return jest.fn();
            }),
            isFocused: () => true,
        };
        const ref = React.createRef<any>();
        ref.current = { scrollToOffset: jest.fn() };

        const tree = createHarness(navigation, ref);
        ReactTestRenderer.act(() => {
            listener?.({ data: { behavior: { scrollToTop: true } } });
        });

        expect(ref.current.scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
        ReactTestRenderer.act(() => tree.unmount());
    });

    it('ignores tab presses from unfocused screens', () => {
        let listener: ((event: any) => void) | undefined;
        const navigation = {
            addListener: jest.fn((_event: string, callback: (event: any) => void) => {
                listener = callback;
                return jest.fn();
            }),
            isFocused: () => false,
        };
        const ref = React.createRef<any>();
        ref.current = { scrollToTop: jest.fn() };

        const tree = createHarness(navigation, ref);
        ReactTestRenderer.act(() => {
            listener?.({ data: { behavior: { scrollToTop: true } } });
        });

        expect(ref.current.scrollToTop).not.toHaveBeenCalled();
        ReactTestRenderer.act(() => tree.unmount());
    });
});
