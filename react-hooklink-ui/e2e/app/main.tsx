import '@koiwu/react-hooklink-ui/forms.css';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';
import { useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { Gallery } from '../../src/forms/Gallery';

const states = (count: number) => Array.from({ length: count }, (_, i) => ({ value: `s${i}`, label: `State ${i + 1}` }));

/** Every count from 2 to 7, each with its first, a middle and its last state chosen in turn. */
function Matrix() {
  const [picked, setPicked] = useState<Record<string, string>>({});
  return (
    <div>
      {[2, 3, 4, 5, 6, 7].map((count) => (
        <StateSwitch
          key={count}
          label={`${count} states`}
          options={states(count)}
          value={picked[count] ?? 's0'}
          onValueChange={(value) => setPicked({ ...picked, [count]: value })}
          name={`m${count}`}
        />
      ))}
    </div>
  );
}

const cases: Record<string, ComponentType> = {
  gallery: Gallery,
  invalid: () => <Gallery invalid />,
  matrix: Matrix,
};

const params = new URLSearchParams(location.search);
const Case = cases[params.get('case') ?? ''];
const theme = params.get('theme');
if (theme) document.documentElement.dataset.hlTheme = theme;
const dir = params.get('dir');
if (dir) document.documentElement.dir = dir;
document.body.style.margin = '1rem';
// The page paints its own background from the same tokens as the text that sits on it.
document.body.style.background = 'var(--hl-color-surface)';
document.body.style.color = 'var(--hl-color-text)';
createRoot(document.getElementById('root')!).render(Case ? <Case /> : <p>No such case</p>);
