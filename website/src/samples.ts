import * as hooklink from '@koiwu/react-hooklink';
import { buildSamples } from './buildSamples';

// Include new demo groups automatically so the Code tab always uses the running example.
const sources = import.meta.glob<string>('./demos/*.tsx', { eager: true, query: '?raw', import: 'default' });
export const samples = buildSamples(Object.values(sources), Object.keys(hooklink));
