import { ACCESSIBILITY_HIT_SLOP, COMPACT_HIT_SLOP, accessibilityState } from '../src/utils/accessibility';

describe('accessibility helpers', () => {
    it('keeps grouped hit slop small enough to avoid overlapping adjacent controls', () => {
        expect(ACCESSIBILITY_HIT_SLOP).toEqual({ top: 10, bottom: 10, left: 10, right: 10 });
        expect(COMPACT_HIT_SLOP).toEqual({ top: 3, bottom: 3, left: 3, right: 3 });
        expect(Math.max(COMPACT_HIT_SLOP.left, COMPACT_HIT_SLOP.right)).toBeLessThanOrEqual(3);
    });

    it('maps only provided accessibility state values', () => {
        expect(accessibilityState(true, false)).toEqual({ selected: true, disabled: false });
        expect(accessibilityState(undefined, true)).toEqual({ disabled: true });
        expect(accessibilityState()).toEqual({});
    });
});
