import { checkValue } from '@koiwu/react-hooklink-ui/table';

// What the editor says about text for a money cell, or undefined when it will do.
export const problem = (text: string) => checkValue({ type: 'decimal', scale: 2 }, text);
