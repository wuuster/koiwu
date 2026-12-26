import { Tooltip } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function SaveDraft() {
  // Spread the trigger props onto the element the tooltip describes, which must be focusable.
  return (
    <Tooltip content="Saves without sending">
      {(trigger) => (
        <button type="button" {...trigger}>
          Save draft
        </button>
      )}
    </Tooltip>
  );
}
