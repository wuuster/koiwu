// Enough styling for the accessibility cases to be a fair test of WCAG 2.2 AA:
// controls at least 24 by 24 CSS pixels (2.5.8), and a modal that is on screen.
const css = `
  button, input, [tabindex="0"] { min-height: 32px; min-width: 32px; margin: 4px; }
  [role="dialog"], dialog { position: fixed; top: 16px; left: 16px; padding: 16px; z-index: 10; background: Canvas; color: CanvasText; border: 2px solid; }
`;

export function Styles() {
  return <style>{css}</style>;
}
