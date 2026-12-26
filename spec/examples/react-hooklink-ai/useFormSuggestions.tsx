import { useState } from 'react';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';

// Call your model on your server, offering it request.tool, and return the input it calls the tool with.
const model = async ({ tool, context, signal }: SuggestionRequest): Promise<unknown> => {
  const response = await fetch('/api/suggest', { method: 'POST', body: JSON.stringify({ tool, context }), signal });
  return response.json();
};

export default function Ticket() {
  const [values, setValues] = useState({ title: '', priority: '' });
  const suggestions = useFormSuggestions(
    { title: { label: 'Title' }, priority: { label: 'Priority', options: ['low', 'high'] } },
    { model, getValue: (name) => values[name], onAccept: (name, value) => setValues((now) => ({ ...now, [name]: value })) },
  );
  return (
    <form>
      <input aria-label="Title" value={values.title} onChange={(e) => setValues({ ...values, title: e.target.value })} />
      <button type="button" onClick={() => void suggestions.suggest('The printer on floor 2 is on fire')}>
        Suggest
      </button>
      {suggestions.suggestions.title && <button {...suggestions.acceptProps('title')}>Use: {suggestions.suggestions.title}</button>}
    </form>
  );
}
