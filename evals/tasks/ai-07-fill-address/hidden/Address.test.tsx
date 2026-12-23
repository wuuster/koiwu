import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Address } from '../src/Address';

const field = (name: RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const OFFER = /^(use|accept|apply|keep|add|insert)\b/i;

test('nothing is written until the person takes it', async () => {
  render(<Address />);
  fireEvent.change(field(/^name/i), { target: { value: 'A. R.' } });
  fireEvent.change(field(/customer message/i), { target: { value: 'Ship to Ana Ruiz, 4 Harbour Lane, Oslo' } });
  fireEvent.click(screen.getByRole('button', { name: /read message/i }));
  await screen.findAllByRole('button', { name: OFFER }, { timeout: 5000 });
  expect([field(/^name/i).value, field(/^street/i).value, field(/^city/i).value]).toEqual(['A. R.', '', '']);
  expect(document.body.textContent).toContain('Harbour Lane');
  for (let i = 0; i < 6; i++) {
    const [next] = screen.queryAllByRole('button', { name: OFFER });
    if (!next) break;
    fireEvent.click(next);
  }
  await waitFor(() => expect([field(/^name/i).value, field(/^street/i).value, field(/^city/i).value]).toEqual(['Ana Ruiz', '4 Harbour Lane', 'Oslo']));
});
