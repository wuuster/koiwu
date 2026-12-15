import { useCookie } from '@koiwu/react-hooklink';

export function Cookie() {
  const [value, setValue, remove] = useCookie('choice');

  return (
    <>
      <p id="value">{value ?? 'none'}</p>
      {/* A fraction, as worked out from two dates, and text that needs encoding. */}
      <button onClick={() => setValue('kept; a=b', { maxAge: 90.7 })}>keep</button>
      <button onClick={() => remove()}>remove</button>
    </>
  );
}
