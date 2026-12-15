# VoiceOver check for 1.1.0

Automated tests cannot hear a screen reader. This is the manual pass that has to happen before the 1.1.0 tag. It takes about 15 minutes with macOS and Safari.

## Set up

1. In a terminal, in `react-hooklink`:

   ```bash
   npm run build && npx vite build --config e2e/app/vite.config.ts && npx vite preview --config e2e/app/vite.config.ts
   ```

2. Open Safari. Turn VoiceOver on with Cmd+F5. Move with VO keys (Control+Option) and the arrow keys.
3. For the Tab key to visit buttons in Safari, turn on Settings > Advanced > "Press Tab to highlight each item on a webpage" (or use Option+Tab).

For each line below, write **pass**, **fail** or **unsure**, and what VoiceOver said when it was not what is expected.

## A. A custom modal: `http://localhost:4179/?case=dialog`

| # | Do this | Expected | Result |
|---|---|---|---|
| A1 | Go to "Open first" and press VO+Space | VoiceOver says a dialog called "First" opened, and focus is in the "Name" field | |
| A2 | With VO+Right and VO+Left, move all around inside the dialog | You can reach every control in it, and nothing from the page behind ("Before", "A link", "After", "Open first") | |
| A3 | Press Tab and Shift+Tab ten times | Focus never leaves the dialog | |
| A4 | Press Escape | The dialog closes and VoiceOver is back on "Open first" | |
| A5 | Open it again, press "Announce" once | VoiceOver says "Saved", and focus stays on the "Announce" button | |
| A6 | Press "Announce" three times quickly | Say what you hear: "Saved" three times, once, or something else | |
| A7 | Press "Remove me" | The button goes away and focus lands on another control in the dialog, not on the page behind | |
| A8 | Press "Open second" | A dialog called "Second" opens with focus in "Nickname". The first dialog is no longer reachable | |
| A9 | Press "Close second" | Back in the first dialog, on "Open second" | |

## B. A native dialog with an announcer: `http://localhost:4179/?case=native-dialog`

| # | Do this | Expected | Result |
|---|---|---|---|
| B1 | Press "Open" | VoiceOver says a dialog called "Native" opened | |
| B2 | Press "Announce" | VoiceOver says "Hello from the dialog" | |
| B3 | Press "Alert" | VoiceOver says "Something went wrong", and interrupts what it was saying if it was still speaking | |
| B4 | Press "Announce" then "Alert" straight after | Say what you hear, and in what order | |

## C. Keyboard navigation in a group: `http://localhost:4179/?case=toolbar`

| # | Do this | Expected | Result |
|---|---|---|---|
| C1 | Tab to the "Formatting" toolbar | VoiceOver says "Formatting, toolbar" and then "Bold" | |
| C2 | Press the Right arrow | "Italic", then "Strike". "Underline" is skipped | |
| C3 | Tab out and Shift+Tab back | You land on the item you left | |
| C4 | Go to the "Actions" menu and press the Down arrow | "Cut", then "Paste" (said to be dimmed or unavailable), then "Delete". "Paste" is reachable | |
| C5 | Go to the "Strict" toolbar | Tab lands on "Two", and "One" (dimmed) is skipped by the arrow keys | |

## D. Reduced motion: `http://localhost:4179/?case=motion`

| # | Do this | Expected | Result |
|---|---|---|---|
| D1 | Turn on System Settings > Accessibility > Display > "Reduce motion", then reload | "Reduced motion: true" | |
| D2 | Turn it off, reload | "Reduced motion: false" | |

Stop the preview with Ctrl-C when done.

Tell me the results, and I will not tag 1.1.0 until you say this pass is done.
