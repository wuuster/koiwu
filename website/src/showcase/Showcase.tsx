import { type ReactNode, useState } from 'react';
import { createStrictContext, useAsync, useLocalStorage } from '@koiwu/react-hooklink';
import { useDataSource, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { FileDrop, ProgressBar, StateSwitch } from '@koiwu/react-hooklink-ui/forms';
import { makeOrders, orderColumns, sampleSizes, type SampleSize } from './sample';

interface ShowcaseValue {
  data: UseDataSource;
  size: SampleSize;
  setSize: (size: SampleSize) => void;
  /** True when the rows are the built-in orders, so charts can name their columns. */
  isSample: boolean;
  building: boolean;
  ownFiles: File[];
  setOwnFiles: (files: File[]) => void;
  allowOwn: boolean;
}

const [Provider, useShowcase] = createStrictContext<ShowcaseValue>('Showcase');
export { useShowcase };

const sizeOptions = sampleSizes.map(({ value, label }) => ({ value, label }));
const isSize = (value: string): value is SampleSize => sampleSizes.some((size) => size.value === value);

/**
 * One data source for every demo on a page: the built-in orders at the size you pick, or your own file.
 * The sample is made in your browser and opened by the worker; nothing is downloaded or uploaded.
 */
export function ShowcaseProvider({ children, allowOwn = false }: { children: ReactNode; allowOwn?: boolean }) {
  const [size, setSize] = useLocalStorage<SampleSize>('hooklink-sample-size', 'small');
  const [ownFiles, setOwnFiles] = useState<File[]>([]);
  const rows = (sampleSizes.find((option) => option.value === size) ?? sampleSizes[0]).rows;
  const usingOwn = allowOwn && ownFiles.length > 0;

  const sample = useAsync((signal) => (usingOwn ? Promise.resolve(null) : makeOrders(rows, 'csv', signal)), [rows, usingOwn]);
  const files = usingOwn ? ownFiles : sample.data ? [sample.data] : null;
  const data = useDataSource(files, usingOwn ? { idColumn: undefined } : { columns: orderColumns, idColumn: 'id' });

  return (
    <Provider
      value={{
        data,
        size,
        setSize,
        isSample: !usingOwn,
        building: !usingOwn && sample.loading,
        ownFiles,
        setOwnFiles,
        allowOwn,
      }}
    >
      {children}
    </Provider>
  );
}

/** The panel at the top of a data page: pick a size or open a file, and see how far reading has got. */
export function SourcePanel() {
  const { data, size, setSize, building, isSample, ownFiles, setOwnFiles, allowOwn } = useShowcase();
  const { status, progress, rowCount, columns } = data.snapshot;
  const reading = building || status === 'opening';
  const percent = building ? 0 : Math.round(progress * 100);

  return (
    <section className="lab data-source" aria-label="Data source">
      <div className="lab-head"><h3>Sample size</h3></div>
      <p className="lab-hint">Built in your browser and read by a worker. Nothing is uploaded.</p>
      <div className="source-panel lib">
      <div className="source-controls">
        <StateSwitch
          label="Sample size"
          options={sizeOptions}
          value={size}
          disabled={!isSample}
          onValueChange={(value) => isSize(value) && setSize(value)}
        />
        {allowOwn && (
          <FileDrop
            label="Or open your own file"
            hint="CSV, TSV, NDJSON or JSON. It stays on your computer."
            accept=".csv,.tsv,.json,.ndjson,.jsonl"
            multiple
            files={ownFiles}
            onFilesChange={setOwnFiles}
          />
        )}
      </div>
      <div className="source-status" role="status">
        {reading ? (
          <ProgressBar label={building ? 'Building the sample' : 'Reading the file'} value={percent} />
        ) : status === 'error' ? (
          <p className="error">{data.snapshot.error?.message ?? 'The file could not be opened.'}</p>
        ) : (
          <p>
            <strong>{rowCount.toLocaleString()}</strong> rows, <strong>{columns.length}</strong> columns,{' '}
            {isSample ? 'built-in sample' : `${ownFiles.length} file${ownFiles.length === 1 ? '' : 's'} of yours`}
          </p>
        )}
      </div>
      </div>
    </section>
  );
}
