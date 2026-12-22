import type { Column, Filter, FilterOp } from '@koiwu/react-hooklink-data';
import type { UseDataSource, UseDataViewState } from '@koiwu/react-hooklink-data/react';
import { useEffect, useRef, useState } from 'react';
import { cx, type ClassNames } from '../forms/shared';
import { defaultLabels, type TableLabels } from './labels';

type Operator = readonly [FilterOp, string];

const TEXT: readonly Operator[] = [
  ['contains', 'contains'],
  ['equals', 'equals'],
  ['startsWith', 'starts with'],
  ['endsWith', 'ends with'],
  ['isMissing', 'is empty'],
  ['isPresent', 'is not empty'],
];
const NUMBER: readonly Operator[] = [
  ['eq', 'equals'],
  ['ne', 'is not'],
  ['gt', 'greater than'],
  ['gte', 'at least'],
  ['lt', 'less than'],
  ['lte', 'at most'],
  ['between', 'between'],
  ['isMissing', 'is empty'],
  ['isPresent', 'is not empty'],
  ['isInvalid', 'is not valid'],
];
const BOOLEAN: readonly Operator[] = [
  ['isTrue', 'is true'],
  ['isFalse', 'is false'],
  ['isMissing', 'is empty'],
  ['isPresent', 'is not empty'],
];

/**
 * The ways a column of this type can be filtered.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/table.md
 */
export const operatorsFor = (type: Column['type']): readonly Operator[] => (type === 'text' ? TEXT : type === 'boolean' ? BOOLEAN : NUMBER);

const NO_VALUE = new Set<FilterOp>(['isMissing', 'isPresent', 'isInvalid', 'isTrue', 'isFalse']);
const DELAY = 300;

export type ColumnFilterPart = 'root' | 'operator' | 'value' | 'clear';
export interface ColumnFilterProps {
  column: Column;
  /** The name of the column in the page's words. Default: its header. */
  header?: string;
  /** The filter now in force on this column, if any. */
  filter: Filter | undefined;
  /** Called, after a short pause in typing, with the filter, or with null when there is none. */
  onChange: (filter: Omit<Filter, 'column'> | null) => void;
  labels?: Partial<TableLabels>;
  className?: string;
  classNames?: ClassNames<ColumnFilterPart>;
}

/**
 * A filter for one column: how to compare, and what to compare with. The comparison offered fits the column's
 * type. Typing waits for a pause before the table is asked, so that a long file is not searched for every key.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/table.md
 */
export function ColumnFilter({ column, header = column.header, filter, onChange, labels, className, classNames }: ColumnFilterProps) {
  const text = { ...defaultLabels, ...labels };
  const operators = operatorsFor(column.type);
  const [op, setOp] = useState<FilterOp>(filter?.op ?? operators[0]![0]);
  const [value, setValue] = useState(filter?.value ?? '');
  const [value2, setValue2] = useState(filter?.value2 ?? '');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const build = (nextOp: FilterOp, a: string, b: string): Omit<Filter, 'column'> | null => {
    if (NO_VALUE.has(nextOp)) return { op: nextOp };
    if (a.trim() === '') return null;
    if (nextOp === 'between') return b.trim() === '' ? null : { op: nextOp, value: a, value2: b };
    return { op: nextOp, value: a };
  };
  const send = (nextOp: FilterOp, a: string, b: string, wait: number) => {
    clearTimeout(timer.current);
    const go = () => onChange(build(nextOp, a, b));
    if (wait === 0) go();
    else timer.current = setTimeout(go, wait);
  };
  const clear = () => {
    clearTimeout(timer.current);
    setValue('');
    setValue2('');
    onChange(null);
  };
  const active = filter !== undefined || value !== '' || value2 !== '';
  const needsValue = !NO_VALUE.has(op);

  return (
    <div data-hl-part="filter" className={cx(className, classNames?.root)}>
      <select
        data-hl-part="filter-operator"
        className={classNames?.operator}
        aria-label={text.filterOperator(header)}
        value={op}
        onChange={(event) => {
          const next = event.target.value as FilterOp;
          setOp(next);
          send(next, value, value2, NO_VALUE.has(next) || value !== '' ? 0 : DELAY);
        }}
      >
        {operators.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
      {needsValue && (
        <input
          data-hl-part="filter-value"
          className={classNames?.value}
          type="text"
          inputMode={column.type === 'text' || column.type === 'date' ? 'text' : 'decimal'}
          autoComplete="off"
          aria-label={text.filterValue(header)}
          placeholder={column.type === 'date' ? '2026-01-31' : undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            send(op, event.target.value, value2, DELAY);
          }}
        />
      )}
      {needsValue && op === 'between' && (
        <input
          data-hl-part="filter-value"
          className={classNames?.value}
          type="text"
          inputMode={column.type === 'date' ? 'text' : 'decimal'}
          autoComplete="off"
          aria-label={text.filterValueTo(header)}
          placeholder={column.type === 'date' ? '2026-12-31' : undefined}
          value={value2}
          onChange={(event) => {
            setValue2(event.target.value);
            send(op, value, event.target.value, DELAY);
          }}
        />
      )}
      {active && (
        <button type="button" data-hl-part="filter-clear" className={classNames?.clear} aria-label={text.clearFilter(header)} onClick={clear}>
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}

export type DataFiltersPart = 'root' | 'legend' | 'item' | 'label';
export interface DataFiltersProps {
  data: UseDataSource;
  /** The same state the table uses. */
  state: Pick<UseDataViewState, 'filters' | 'setColumnFilter' | 'setFilters'>;
  /** Keys of the columns to offer. Default: all. */
  columns?: string[];
  /** The group's name. Default: "Filters". */
  label?: string;
  labels?: Partial<TableLabels>;
  className?: string;
  classNames?: ClassNames<DataFiltersPart>;
}

/**
 * The column filters of the table, on their own, for a page that puts them somewhere else.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/table.md
 */
export function DataFilters({ data, state, columns, label, labels, className, classNames }: DataFiltersProps) {
  const text = { ...defaultLabels, ...labels };
  const [round, setRound] = useState(0);
  const offered = data.snapshot.columns.filter((c) => !columns || columns.includes(c.key));
  return (
    <fieldset data-hl="data-filters" className={cx(className, classNames?.root)}>
      <legend data-hl-part="legend" className={classNames?.legend}>
        {label ?? text.filters}
      </legend>
      {offered.map((column) => (
        <div key={`${column.key}:${round}`} data-hl-part="item" className={classNames?.item}>
          <span data-hl-part="label" className={classNames?.label}>
            {column.header}
          </span>
          <ColumnFilter column={column} filter={state.filters.find((f) => f.column === column.key)} onChange={(filter) => state.setColumnFilter(column.key, filter)} labels={labels} />
        </div>
      ))}
      {state.filters.length > 0 && (
        <button
          type="button"
          data-hl-part="clear-all"
          onClick={() => {
            state.setFilters([]);
            setRound((r) => r + 1);
          }}
        >
          {text.clearFilters}
        </button>
      )}
    </fieldset>
  );
}
