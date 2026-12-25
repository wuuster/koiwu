import { useState } from 'react';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';
import { askModel } from './model';

async function model({ tool, context, signal }: SuggestionRequest) {
  for await (const event of askModel({ prompt: context, tools: [tool], signal })) {
    if (event.type === 'tool-call') return event.input;
  }
}

const FIELDS = { name: { label: 'Name' }, street: { label: 'Street' }, city: { label: 'City' } };

export function Address() {
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');
  const set = { name: setName, street: setStreet, city: setCity };
  const values = { name, street, city };
  const help = useFormSuggestions(FIELDS, { model, onAccept: (field, value) => set[field](value), getValue: (field) => values[field] });

  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <label>
        Customer message <textarea value={message} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <button type="button" onClick={() => help.suggest(message)}>
        Read message
      </button>
      {(['name', 'street', 'city'] as const).map(
        (field) =>
          help.suggestions[field] && (
            <button key={field} {...help.acceptProps(field)}>
              Use {help.suggestions[field]}
            </button>
          ),
      )}
      <label>
        Name <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Street <input value={street} onChange={(event) => setStreet(event.target.value)} />
      </label>
      <label>
        City <input value={city} onChange={(event) => setCity(event.target.value)} />
      </label>
      <button type="submit">Save</button>
    </form>
  );
}
