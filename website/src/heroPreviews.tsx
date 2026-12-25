// The live parts of the home page banner's Core, AI, Data and UI slides. This module loads in the browser,
// the first time one of those slides is shown, so the home page does not carry the packages' code up front.
import { type ReactNode, useEffect, useState } from 'react';
import { useAsync, useForm } from '@koiwu/react-hooklink';
import { StreamingText, ToolCall, useTextStream, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';
import { useDataSource, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { StateSwitch, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';
import { DataTable, type ColumnConfig } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css';
import { MAYA, makeOrders, orderColumns } from './heroOrders';
import { OrderLine, useSlide } from './HeroSlider';

// ---- Data: one small sample, built in the browser, shared by the Data and UI slides ----

let sample: Promise<File> | undefined;
/** Built once per page: 5,000 made-up kitchen orders (heroOrders.ts). Nothing is downloaded. */
const orders = () => (sample ??= Promise.resolve(makeOrders()));

function useOrders(): UseDataSource {
  const file = useAsync(orders, []);
  return useDataSource(file.data ? [file.data] : null, { columns: orderColumns, idColumn: 'id' });
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const columns: Record<string, ColumnConfig> = {
  // The marked number lights up the row of the order the slides follow (hero-slider.css).
  id: { header: 'Order', width: 76, render: (text) => (text === String(MAYA.id) ? <b className="slide-mine">{text}</b> : text) },
  dish: { header: 'Dish', width: 112 },
  status: { header: 'Status', width: 88 },
  amount: { header: 'Total', width: 72, align: 'end', render: (text) => (text ? money.format(Number(text)) : '') },
};
const hidden = ['date', 'customer', 'quantity', 'unit_price', 'channel'];

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0);

function Window({ title, tag, children }: { title: string; tag: string; children: ReactNode }) {
  return (
    <div className="slide-window">
      <p className="slide-window-bar"><span aria-hidden="true"><i /><i /><i /></span>{title}<b>{tag}</b></p>
      {children}
    </div>
  );
}

/** Slide 4: the orders sample, opened by the data engine in a Web Worker and drawn by the data table. */
export function DataPreview() {
  const data = useOrders();
  const { status, rowCount, columns: fileColumns, memory } = data.snapshot;
  const ready = status === 'ready';
  return (
    <Window title="orders.csv" tag="Read in a Web Worker">
      <OrderLine status="On its way" />
      <dl className="slide-stats">
        <div><dt>Rows</dt><dd>{ready ? rowCount.toLocaleString() : '…'}</dd></div>
        <div><dt>Columns</dt><dd>{ready ? fileColumns.length : '…'}</dd></div>
        {ready && memory.used >= 100_000 && <div><dt>Memory used</dt><dd>{megabytes(memory.used)} MB</dd></div>}
      </dl>
      <DataTable
        data={data}
        label="Orders, newest first"
        columns={columns}
        defaultColumnState={{ hidden }}
        initialState={{ pageSize: 4, sort: [{ column: 'id', direction: 'desc' }] }}
        pageSizes={[4]}
      />
    </Window>
  );
}

// ---- UI: a form bound to core's useForm, and a chart over the same orders ----

const mealOptions = ['2', '3', '5'].map((value) => ({ value, label: value }));

/** Slide 5: real form components and a chart. The form only checks what you type; it sends nothing. */
export function UIPreview() {
  const data = useOrders();
  const [meals, setMeals] = useState<string>();
  const form = useForm({
    initialValues: { email: 'maya@example.com', meals: '3' },
    fields: {
      email: { validate: (value) => (/^\S+@\S+\.\S+$/.test(String(value)) ? undefined : 'Enter an email address like you@example.com') },
    },
    onSubmit: async (values) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      setMeals(values.meals);
    },
  });

  return (
    <Window title="WeeklyPlan.tsx" tag="forms · charts">
      <OrderLine status={meals ? 'Weekly plan' : 'Delivered'} />
      <form {...form.formProps} className="slide-form">
        <TextField form={form} name="email" type="email" label="Email" autoComplete="off" required />
        <StateSwitch form={form} name="meals" label="Meals a week" options={mealOptions} />
        <SubmitButton form={form}>{form.submitting ? 'Signing up…' : 'Sign up'}</SubmitButton>
        <p role="status" className="slide-note">{meals ? `Signed up: ${meals} meals a week. (Demo)` : 'Demo: nothing is sent.'}</p>
      </form>
      <BarChart
        data={data}
        label="Orders by dish, top three"
        groupBy="dish"
        limit={3}
        height={66}
      />
    </Window>
  );
}

// ---- AI: a streamed answer screen readers hear in sentences, and a tool call that waits for a person ----

const REPLY = 'Maya’s order is running late. I’ve written her a text with a new time. I’ll send it once you approve.';

/** A scripted model: a fixed answer, a few words at a time. No AI call is made. */
const scripted = (text: string, signal: AbortSignal): ReadableStream<string> => {
  const words = text.split(/(?<= )/);
  let index = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new ReadableStream<string>({
    start(controller) {
      const next = () => {
        if (signal.aborted) return;
        if (index >= words.length) return controller.close();
        controller.enqueue(words[index++]!);
        timer = setTimeout(next, 60);
      };
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      next();
    },
    cancel: () => clearTimeout(timer),
  });
};

const firstCall: ToolCallData = {
  id: 'late-order',
  name: 'send_text',
  state: 'awaiting-approval',
  input: { to: MAYA.customer, message: 'Your miso bowls will arrive at 7:05 pm.' },
};

/** Slide 3: the answer streams in when the slide is first shown; the text waits for Approve, and is never sent. */
export function AIPreview() {
  const { active } = useSlide();
  const { text, status, start } = useTextStream();
  const [call, setCall] = useState<ToolCallData>(firstCall);

  useEffect(() => {
    if (active && status === 'idle' && !text) start((signal) => scripted(REPLY, signal));
  }, [active, status, text, start]);

  useEffect(() => {
    if (call.state !== 'running') return;
    // The scripted tool sends nothing: it waits, then reports.
    const timer = setTimeout(() => setCall((c) => ({ ...c, state: 'done', output: { sent: false, note: 'demo: nothing was sent' } })), 700);
    return () => clearTimeout(timer);
  }, [call.state]);

  return (
    <Window title="assistant" tag="Your model, your SDK">
      <OrderLine status={call.state === 'done' ? 'Maya texted' : 'Running late'} />
      {/* Not read out: the timer brings this slide in, so nobody asked for it. */}
      <StreamingText className="slide-answer" text={text} status={status} announce="off" />
      {status === 'done' && (
        <ToolCall
          call={call}
          describe={() => 'Text Maya the new time'}
          onApprove={() => setCall((c) => ({ ...c, state: 'running' }))}
          onDeny={() => setCall((c) => ({ ...c, state: 'denied' }))}
        />
      )}
      <p className="slide-note">Scripted: no model is called and no text is sent.</p>
    </Window>
  );
}
