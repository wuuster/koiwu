import { STATE_SWITCH_MAX } from '@koiwu/react-hooklink-ui/forms';

// More choices than this need a Select or a RadioGroup, not a StateSwitch.
export const useASelect = (options: readonly unknown[]) => options.length > STATE_SWITCH_MAX;
