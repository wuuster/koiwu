import type { Column } from '@koiwu/react-hooklink-data';
import { useEffect, useId, useRef, useState } from 'react';
import { cx } from '../forms/shared';
import { MAX_PINNED, MAX_WIDTH, MIN_WIDTH, resolveColumns, type ColumnConfig, type ColumnState } from './columns';
import type { TableLabels } from './labels';

const STEP = 20;

/** The Columns button and its panel: show or hide a column, pin it, make it narrower or wider. */
export function ColumnsMenu({
  columns,
  state,
  configs,
  onChange,
  labels,
  className,
}: {
  columns: Column[];
  state: ColumnState;
  configs: Record<string, ColumnConfig>;
  onChange: (next: ColumnState) => void;
  labels: TableLabels;
  className?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const all = resolveColumns(columns, { ...state, hidden: [] }, configs);
  const hidden = new Set(state.hidden ?? columns.filter((c) => configs[c.key]?.hidden).map((c) => c.key));
  const pinned = new Set(state.pinned ?? columns.filter((c) => configs[c.key]?.pinned).map((c) => c.key));
  const shownCount = columns.length - hidden.size;

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const change = (patch: ColumnState) => onChange({ hidden: [...hidden], pinned: [...pinned], ...(state.widths ? { widths: state.widths } : {}), ...patch });
  const toggle = (set: Set<string>, key: string, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(key);
    else next.delete(key);
    return [...next];
  };
  const resize = (key: string, width: number, by: number) => change({ widths: { ...state.widths, [key]: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width + by)) } });

  return (
    <div
      data-hl-part="columns-menu"
      className={cx(className)}
      ref={root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button ref={button} type="button" data-hl-part="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
        {labels.columns}
      </button>
      <div id={panelId} role="group" aria-label={labels.columns} data-hl-part="menu" hidden={!open}>
        <ul data-hl-part="menu-list">
          {all.map((item) => {
            const key = item.column.key;
            const isHidden = hidden.has(key);
            return (
              <li key={key} data-hl-part="menu-item">
                <label data-hl-part="menu-show">
                  <input
                    type="checkbox"
                    data-hl-part="check"
                    aria-label={`${labels.show} ${item.header}`}
                    checked={!isHidden}
                    disabled={!isHidden && shownCount === 1}
                    onChange={(event) => change({ hidden: toggle(hidden, key, !event.target.checked) })}
                  />
                  <span>{item.header}</span>
                </label>
                {!isHidden && (
                  <>
                    <label data-hl-part="menu-pin">
                      <input
                        type="checkbox"
                        data-hl-part="check"
                        aria-label={`${labels.pin} ${item.header}`}
                        checked={pinned.has(key)}
                        disabled={!pinned.has(key) && pinned.size >= MAX_PINNED}
                        onChange={(event) => change({ pinned: toggle(pinned, key, event.target.checked) })}
                      />
                      <span>{labels.pin}</span>
                    </label>
                    <span data-hl-part="menu-width">
                      <button type="button" data-hl-part="step" disabled={item.width <= MIN_WIDTH} aria-label={`${labels.narrower}: ${item.header}`} onClick={() => resize(key, item.width, -STEP)}>
                        <span aria-hidden="true">−</span>
                      </button>
                      <output aria-label={item.header}>{item.width}px</output>
                      <button type="button" data-hl-part="step" disabled={item.width >= MAX_WIDTH} aria-label={`${labels.wider}: ${item.header}`} onClick={() => resize(key, item.width, STEP)}>
                        <span aria-hidden="true">+</span>
                      </button>
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
