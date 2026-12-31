// Keep the overview and the release guide on the same 1.6 → 1.7 comparison.
// Headlines use unrounded measurements. Each pair of bars has its own scale.
export const releaseMetrics = [
  { change: '30×', label: 'faster repeat search', measure: 'Median repeat search, 100,000 sorted rows', detail: '100,000 sorted rows · median', before: 54.9, after: 1.8, unit: 'ms', page: 'whats-new' },
  { change: '39%', label: 'smaller core package', measure: 'Core package, unpacked', detail: 'Unpacked npm files', before: 770, after: 472, unit: 'kB', page: 'whats-new' },
  { change: '15.3%', label: 'lower cost per pass', measure: 'Claude Code cost per pass', detail: 'Claude Code · 54/54 on both', before: 14.3, after: 12.1, unit: '¢', page: 'agent-evals' },
] as const;
