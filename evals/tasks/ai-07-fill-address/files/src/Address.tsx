import { useState } from 'react';

export function Address() {
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');

  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <label>
        Customer message <textarea value={message} onChange={(event) => setMessage(event.target.value)} />
      </label>
      <button type="button">Read message</button>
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
