/** Expands isolated icon-only controls to a 44x44 touch target. */
export const ACCESSIBILITY_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

/** Smaller expansion for adjacent controls so neighbouring touch targets do not overlap. */
export const COMPACT_HIT_SLOP = { top: 3, bottom: 3, left: 3, right: 3 } as const;

export const accessibilityState = (selected?: boolean, disabled?: boolean) => ({
    ...(selected === undefined ? {} : { selected }),
    ...(disabled === undefined ? {} : { disabled }),
});
