// Internal. Attributes that Hooklink's accessibility hooks agree on.

/** An element that `useInert` leaves alone and `useFocusTrap` counts as inside. */
export const KEEP = '[data-hooklink-keep]';

/** Marks a live region made by `useAnnouncer`, which `useInert` must never silence. */
export const LIVE_ATTRIBUTE = 'data-hooklink-live';
export const LIVE = `[${LIVE_ATTRIBUTE}]`;
