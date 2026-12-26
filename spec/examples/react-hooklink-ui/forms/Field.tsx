import { Field } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Nickname() {
  // A label, hint and error wired to a control of your own: spread what it gives you onto the control.
  return (
    <Field label="Nickname" hint="Shown to others">
      {(control) => <input {...control} />}
    </Field>
  );
}
