// Scrolling through more rows than a browser can make room for. An element can be about 33 million pixels
// tall in Chromium and WebKit and about 17 million in Firefox, which is 312,000 rows of 32 px at best. Past a
// limit the scroll area is capped, and the position of the scroll bar is mapped to a row by proportion instead
// of by pixels. Measured in milestone 0 (plan section 0a).

/** The tallest scroll area made, in pixels. Under every browser's limit. */
export const MAX_SPACER = 10_000_000;

export interface Geometry {
  /** Rows that match. */
  total: number;
  /** Height of one row, in pixels. */
  rowHeight: number;
  /** Height of the part of the scroller that shows rows (without the header), in pixels. */
  body: number;
  /** Height of the header, in pixels. */
  header: number;
}

/** True when the rows are too many to give each its own pixels. */
export const isScaled = ({ total, rowHeight }: Pick<Geometry, 'total' | 'rowHeight'>) => total * rowHeight > MAX_SPACER;

/** The height of the scroll area. */
export function spacerHeight(g: Geometry): number {
  const rows = Math.min(g.total * g.rowHeight, MAX_SPACER);
  return Math.max(rows + g.header, g.body + g.header);
}

/** How far the scroll area can move: its height less what is on screen. */
export const scrollRange = (g: Geometry) => Math.max(0, spacerHeight(g) - g.body - g.header);

/** Whole and part rows that fit in the body. */
export const rowsInBody = (g: Pick<Geometry, 'body' | 'rowHeight'>) => g.body / g.rowHeight;

/** The first row to show, and how many pixels of it are scrolled off the top. */
export function rowAt(scrollTop: number, g: Geometry): { first: number; offset: number } {
  if (g.total <= 0) return { first: 0, offset: 0 };
  const lastFirst = Math.max(0, g.total - rowsInBody(g));
  if (!isScaled(g)) {
    const top = Math.min(Math.max(0, scrollTop), scrollRange(g));
    const first = Math.min(Math.floor(top / g.rowHeight), g.total - 1);
    return { first, offset: first === Math.floor(lastFirst) && top >= scrollRange(g) ? Math.max(0, (lastFirst - first) * g.rowHeight) : top - first * g.rowHeight };
  }
  const range = scrollRange(g);
  const fraction = range === 0 ? 0 : Math.min(1, Math.max(0, scrollTop / range));
  return { first: Math.min(g.total - 1, Math.floor(fraction * lastFirst)), offset: 0 };
}

/** The scroll position that puts a row at the top of the body. The inverse of `rowAt`. */
export function scrollTopFor(row: number, g: Geometry): number {
  const lastFirst = Math.max(0, g.total - rowsInBody(g));
  const target = Math.min(Math.max(0, row), lastFirst);
  if (!isScaled(g)) return Math.min(target * g.rowHeight, scrollRange(g));
  return lastFirst === 0 ? 0 : Math.round((target / lastFirst) * scrollRange(g));
}

/** The scroll position that brings a row into view with the least movement, or null when it is already in view. */
export function scrollToShow(row: number, scrollTop: number, g: Geometry): number | null {
  const { first } = rowAt(scrollTop, g);
  const inBody = Math.max(1, Math.floor(rowsInBody(g)));
  if (row >= first && row < first + inBody) return null;
  return row < first ? scrollTopFor(row, g) : scrollTopFor(row - inBody + 1, g);
}
