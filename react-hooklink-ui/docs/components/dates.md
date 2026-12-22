<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Dates

`DateField` is the browser's own picker (`type` is `date`, `datetime-local`, `time`, `month` or `week`), so it
brings the phone's date wheel and the browser's keyboard support. Its value is the text the browser gives
(`"2026-12-17"`), **not a `Date`**: a `Date` carries a time zone that a calendar day does not have. `min` and `max`
are strings of the same form. The pickers look different in each browser, and the part of the control that opens
the calendar is the browser's, so the stylesheet cannot change it.
