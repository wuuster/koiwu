// Fine: the decimal column declares its scale, and the total is shown as the engine's text.
export const options = { columns: { amount: { type: 'decimal', scale: 2 } } };

export function label(total: string): string {
  return `Total: ${total}`;
}
