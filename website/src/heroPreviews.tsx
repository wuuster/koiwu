// The live parts of the home page banner's Core, AI, Data and UI slides. This module loads in the browser,
// the first time one of those slides is shown, so the home page does not carry the packages' code up front.
import { type ReactNode, useEffect, useState } from 'react';
import { useAsync, useForm } from '@koiwu/react-hooklink';
import { StreamingText, ToolCall, useTextStream, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';
import { useDataSource, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { StateSwitch, SubmitButton, Switch, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';
import { DataTable, type ColumnConfig } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css';
import { useSlide } from './HeroSlider';
import { makeOrders, orderColumns } from './showcase/sample';

// ---- Data: one small sample, built in the browser, shared by the Data and UI slides ----

const ROWS = 5_000;
let sample: Promise<File> | undefined;
/** Built once per page: the same 5,000 orders the docs' demos use. Nothing is downloaded. */
const orders = () => (sample ??= makeOrders(ROWS, 'csv'));

function useOrders(): UseDataSource {
  const file = useAsync(orders, []);
  return useDataSource(file.data ? [file.data] : null, { columns: orderColumns, idColumn: 'id' });
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const shown = ['id', 'date', 'city', 'amount'];
const hidden = ['category', 'channel', 'customer', 'status', 'quantity', 'unit_price', 'discount', 'rating', 'express'];
const columns: Record<string, ColumnConfig> = {
  id: { header: 'Order', width: 80, align: 'end' },
  date: { header: 'Date', width: 110 },
  city: { header: 'City', width: 100 },
  amount: { header: 'Amount', width: 120, align: 'end', render: (text) => (text ? money.format(Number(text)) : '') },
};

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
      <dl className="slide-stats">
        <div><dt>Rows</dt><dd>{ready ? rowCount.toLocaleString() : '…'}</dd></div>
        <div><dt>Columns</dt><dd>{ready ? fileColumns.length : '…'}</dd></div>
        <div><dt>Memory used</dt><dd>{ready ? `${megabytes(memory.used)} MB` : '…'}</dd></div>
      </dl>
      <DataTable
        data={data}
        label="Orders, largest first"
        columns={Object.fromEntries(shown.map((key) => [key, columns[key]!]))}
        defaultColumnState={{ hidden }}
        initialState={{ pageSize: 6, sort: [{ column: 'amount', direction: 'desc' }] }}
        pageSizes={[6]}
      />
      <p className="slide-note">Built in your browser and sorted in a worker. Nothing is uploaded.</p>
    </Window>
  );
}

// ---- UI: a form bound to core's useForm, and a chart over the same orders ----

const digest = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'off', label: 'Off' },
];

/** Slide 5: real form components and a chart. The form only checks what you type; it sends nothing. */
export function UIPreview() {
  const data = useOrders();
  const [done, setDone] = useState('');
  const form = useForm({
    initialValues: { email: '', updates: true, digest: 'weekly' },
    fields: {
      email: { validate: (value) => (/^\S+@\S+\.\S+$/.test(String(value)) ? undefined : 'Enter an email address like you@example.com') },
    },
    onSubmit: async ({ email }) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      setDone(`Checked ${email}. This is a demo, so nothing was sent.`);
    },
  });

  return (
    <Window title="SignUp.tsx · preview" tag="forms · charts">
      <form {...form.formProps} className="slide-form">
        <TextField form={form} name="email" type="email" label="Email" autoComplete="off" required />
        <Switch form={form} name="updates" label="Product updates" />
        <StateSwitch form={form} name="digest" label="Digest" options={digest} />
        <SubmitButton form={form}>{form.submitting ? 'Checking…' : 'Sign up'}</SubmitButton>
        <p role="status" className="slide-note">{done}</p>
      </form>
      <BarChart
        data={data}
        label="Sales by city, top five"
        groupBy="city"
        measures={[{ column: 'amount', fn: 'sum', label: 'Sales' }]}
        limit={5}
        height={170}
      />
    </Window>
  );
}

// ---- AI: a streamed answer screen readers hear in sentences, and a tool call that waits for a person ----

const QUESTION = 'Email the Q4 summary to the finance team.';
const REPLY =
  'I’ve drafted the summary for the finance team. The totals come from your orders file, added up by the data engine and not by me. ' +
  'I’ll send it once you approve.';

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
  id: 'q4',
  name: 'send_email',
  state: 'awaiting-approval',
  input: { to: 'finance@example.com', subject: 'Q4 summary', attach: 'q4-summary.pdf' },
};

/** Slide 3: the answer streams in when the slide is first shown; the email waits for Approve, and is never sent. */
export function AIPreview() {
  const { active, chosen } = useSlide();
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
      <p className="slide-bubble">{QUESTION}</p>
      {/* Read out in sentences only when the person chose this slide; a slide the timer brings in stays quiet. */}
      <StreamingText className="slide-answer" text={text} status={status} announce={chosen ? 'sentence' : 'off'} />
      {status === 'done' && (
        <ToolCall
          call={call}
          describe={() => 'send the Q4 summary to finance@example.com'}
          onApprove={() => setCall((c) => ({ ...c, state: 'running' }))}
          onDeny={() => setCall((c) => ({ ...c, state: 'denied' }))}
        />
      )}
      <p className="slide-note">Scripted: no model is called and no email is sent.</p>
    </Window>
  );
}
