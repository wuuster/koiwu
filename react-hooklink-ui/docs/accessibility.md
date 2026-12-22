<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Accessibility

## Accessibility

What is built in: labels for every control; hints and messages tied by `aria-describedby`; `aria-invalid` and
`required`; error messages in a live region; groups as `fieldset`/`legend` or `role="radiogroup"` with a label;
targets of at least 24 by 24 CSS pixels; visible focus; reflow to 320px wide; no hidden-only state.

What it is tested with: axe (WCAG 2.2 A and AA rules, with colour contrast and target size) in Chromium, Firefox
and WebKit, in light and dark, including with error messages showing, an open combobox list, a shown tooltip, and
a file list with a message; keyboard operation (arrows through a combobox and a slider; Tab and Enter through pages; Escape to
dismiss a tooltip or a list; Enter that chooses an option without submitting); right-to-left; reduced motion; server-rendered HTML.

What it is not tested with: screen readers other than by the roles and names they read; real phones; assistive
technology other than a browser's. Your page's colours, copy and structure decide whether the whole page is
accessible.

## Size

With React and the hooks package left out, a typical form (text, password, select, checkbox, error summary and
submit button) is about 2.2 KB of JavaScript gzipped. Every one of the 24 components together is about 9.2 KB, and the
largest alone (`FileDrop`) is about 2.5 KB, which includes the shared label and message code. The stylesheet is
about 5 KB gzipped and is one file. Each component can be imported alone and the rest is left out of your bundle.
`npm run size` prints each one, and fails when a budget is passed. The package has no side effects.

The data table is imported apart (`@koiwu/react-hooklink-ui/table`, with `table.css`): with the pagination and
progress bar it uses, `DataTable` is about 9.7 KB gzipped and its stylesheet about 2.7 KB, and none of it is in a page that
imports only the forms. The charts are imported apart too (`@koiwu/react-hooklink-ui/charts`, with `charts.css`): each chart is about 4 to 6 KB gzipped with the shared frame and table view, all of them together about 11 KB, and the stylesheet about 2.8 KB. The data engine is in its own package.
