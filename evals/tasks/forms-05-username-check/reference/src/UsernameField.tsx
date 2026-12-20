import { useState } from 'react';
import { useValidation } from '@koiwu/react-hooklink';

export function UsernameField({ isTaken }: { isTaken: (name: string, signal: AbortSignal) => Promise<boolean> }) {
  const [name, setName] = useState('');
  const { error, validating, valid } = useValidation(name, {
    validate: (value) => (value.length > 0 && value.length < 3 ? 'Use at least 3 characters' : undefined),
    validateAsync: async (value, signal) => (value && (await isTaken(value, signal)) ? 'That name is taken' : undefined),
  });

  return (
    <>
      <label>
        Username
        <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error ? true : undefined} />
      </label>
      <p aria-live="polite">{validating ? 'Checking…' : error ? error : valid && name ? 'Available' : ''}</p>
    </>
  );
}
