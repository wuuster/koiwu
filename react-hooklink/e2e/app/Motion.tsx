import { useReducedMotion } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

export function Motion() {
  const reduced = useReducedMotion();

  return (
    <main>
      <Styles />
      <h1>Motion</h1>
      <p>
        Reduced motion: <output id="reduced">{String(reduced)}</output>
      </p>
    </main>
  );
}
