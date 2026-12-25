import { buildLabSamples } from './labSamples';
// `?raw` imports a file as plain text, so each sample is the code that is running.
import aiSource from './ai.tsx?raw';
import chartsSource from './charts.tsx?raw';
import dashboardSource from './dashboard.tsx?raw';
import docsSource from './docs.tsx?raw';
import engineSource from './engine.tsx?raw';
import evalsSource from './evals.tsx?raw';
import formsSource from './forms.tsx?raw';
import tableSource from './table.tsx?raw';

export const samples = buildLabSamples([formsSource, tableSource, chartsSource, engineSource, dashboardSource, docsSource, evalsSource, aiSource]);
