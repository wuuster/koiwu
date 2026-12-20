<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# StateSwitch

A switch with more than two states, for a setting such as Off / Auto / On. The `switch` role has only on and
off, so this is a labelled group of 2 to 7 radio buttons drawn as a track with a sliding thumb. Arrow keys move
between states, and Tab leaves the group in one step.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';

export function Heating() {
  const form = useForm({ initialValues: { mode: 'auto' } });
  return (
    <StateSwitch
      form={form}
      name="mode"
      label="Heating"
      hint="Auto follows the schedule"
      options={[
        { value: 'off', label: 'Off' },
        { value: 'auto', label: 'Auto' },
        { value: 'on', label: 'On' },
      ]}
    />
  );
}
```

Fewer than 2 or more than 7 options throws a `RangeError`. The thumb is placed by CSS from `data-count` and
`data-index`, so there is no inline style and no measuring; with reduced motion it jumps instead of sliding.
