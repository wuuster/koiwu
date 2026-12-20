import { Combobox } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

const countries = [
  { value: 'fr', label: 'France' },
  { value: 'de', label: 'Germany' },
  { value: 'jp', label: 'Japan' },
  { value: 'ke', label: 'Kenya' },
  { value: 'pe', label: 'Peru' },
];

export function CountryPicker({ onChange }: { onChange: (code: string) => void }) {
  return <Combobox label="Country" options={countries} onValueChange={onChange} />;
}
