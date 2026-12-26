import { MAX_SUMMARY_COLUMNS } from '@koiwu/react-hooklink-data/react';

// useDataSummaries takes at most this many columns at once.
export const columnsToSummarise = (all: string[]) => all.slice(0, MAX_SUMMARY_COLUMNS);
