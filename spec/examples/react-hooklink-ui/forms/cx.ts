import { cx } from '@koiwu/react-hooklink-ui/forms';

// Joins class names, leaving out the false ones.
export const buttonClass = (active: boolean) => cx('button', active && 'button-active');
