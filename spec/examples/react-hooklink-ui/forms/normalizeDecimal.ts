import { normalizeDecimal } from '@koiwu/react-hooklink-ui/forms';

// "12.5" with two digits is "12.50": text in, text out, so no float rounding.
export const cents = (text: string) => normalizeDecimal(text, 2);
