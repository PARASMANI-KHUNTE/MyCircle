import { useEffect, type RefObject } from 'react';

type ScrollTarget = {
    scrollToTop?: () => void;
    scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void;
    scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

/**
 * Makes a repeated press on the currently focused tab scroll its screen back
 * to the top. `navigation` is passed in so screens can opt in without needing
 * a NavigationContainer in unit tests.
 */
export const useTabPressScrollToTop = (
    navigation: any,
    ref: RefObject<ScrollTarget | null>,
) => {
    useEffect(() => {
        const addListener = navigation?.addListener;
        if (typeof addListener !== 'function') return;

        const unsubscribe = addListener.call(navigation, 'tabPress', (event: any) => {
            if (typeof navigation?.isFocused === 'function' && !navigation.isFocused()) return;
            if (event?.data?.behavior?.scrollToTop === false) return;

            const target = ref.current;
            if (!target) return;

            if (typeof target.scrollToTop === 'function') {
                target.scrollToTop();
            } else if (typeof target.scrollToOffset === 'function') {
                target.scrollToOffset({ offset: 0, animated: true });
            } else if (typeof target.scrollTo === 'function') {
                target.scrollTo({ y: 0, animated: true });
            }
        });

        return unsubscribe;
    }, [navigation, ref]);
};
