/** Expands small icon-only controls to a 44x44 touch target. */
export const ACCESSIBILITY_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export const accessibilityState = (selected?: boolean, disabled?: boolean) => ({
    ...(selected === undefined ? {} : { selected }),
    ...(disabled === undefined ? {} : { disabled }),
});
