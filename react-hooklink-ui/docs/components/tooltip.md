<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Tooltip

A short description shown on hover and on focus. You render the element, and the tooltip gives you what it needs:

```tsx
import { Tooltip } from '@koiwu/react-hooklink-ui/forms';

export function Save() {
  return (
    <Tooltip content="Saves the form without sending it" placement="bottom">
      {(trigger) => (
        <button type="button" {...trigger}>
          Save draft
        </button>
      )}
    </Tooltip>
  );
}
```

The tooltip is wired as a **description** (`aria-describedby`), not a name: a control still needs its own name.
The element you render is yours, so its size is yours: keep it at least 24 by 24 CSS pixels (WCAG 2.5.8).
Hover shows it after `delay` (300 ms), focus shows it at once, Escape hides it without moving focus, and the pointer
can move onto the tooltip without it closing. A touch screen may not show it in time, or at all, so put nothing in it that is needed to
use the page. The tooltip is placed by CSS from `placement` (`top`, `bottom`, `start`, `end`), with no measuring
and no collision detection: it can be cut off at the edge of the page, so choose the side with room.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function Tooltip({ content, children, placement, delay, open, onOpenChange, className, classNames }: TooltipProps): react.JSX.Element

interface TooltipProps {
    /** The text of the tooltip. Keep it short, and put nothing in it that is needed to use the page: a touch screen may not show it in time, or at all. */
    content: ReactNode;
    /** Renders the element that has the tooltip, with what it needs: `{(trigger) => <button {...trigger}>Save</button>}`. */
    children: (trigger: TooltipTrigger) => ReactNode;
    /** Which side of the element. Default `'top'`. There is no collision detection: choose the side with room. */
    placement?: 'top' | 'bottom' | 'start' | 'end';
    /** Milliseconds before a hover shows it. Focus shows it at once. Default 300. */
    delay?: number;
    /** Control it yourself. */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    className?: string;
    classNames?: ClassNames<TooltipPart>;
}

interface TooltipTrigger {
    'aria-describedby': string;
    onMouseEnter: MouseEventHandler;
    onMouseLeave: MouseEventHandler;
    onFocus: FocusEventHandler;
    onBlur: FocusEventHandler;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type TooltipPart = 'root' | 'popup'
```
