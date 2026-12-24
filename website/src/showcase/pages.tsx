import type { ReactNode } from 'react';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';
import type { ComponentName } from '../components';
import { aiDataDemos, aiDemos, AiChat } from './ai';
import { ChartsLab } from './charts';
import { DashboardLab } from './dashboard';
import { dataDemos, plainDemos } from './docs';
import { DataLab, Lab } from './Lab';
import { EngineLab } from './engine';
export { EvalsPage } from './evals';
import { FormsLab } from './forms';
import { ShowcaseProvider, SourcePanel } from './Showcase';
import { TableLab } from './table';

/** Each page of live demos. They are loaded on demand: the packages they use are large, and most visitors read hook pages. */
export function Components() {
  return <div className="labs lib"><FormsLab /></div>;
}

function WithData({ children, own = false }: { children: ReactNode; own?: boolean }) {
  return (
    <ShowcaseProvider allowOwn={own}>
      <SourcePanel />
      <div className="labs">{children}</div>
    </ShowcaseProvider>
  );
}

export const DataTablePage = () => <WithData own><TableLab /></WithData>;
export const ChartsPage = () => <WithData><ChartsLab /></WithData>;
export const EnginePage = () => <WithData own><EngineLab /></WithData>;
export const DashboardPage = () => <WithData own><DashboardLab /></WithData>;

/** The AI overview's demo: a scripted chat with a tool call, and what a screen reader is told. */
export const AiOverview = () => (
  <div className="labs lib">
    <Lab id="ai-chat" title="A chat, built from the AI pieces" hint="Ask, then approve or deny the tool call. The model and the tool are scripted: no AI call is made, and nothing is deleted." wide>
      <AiChat />
    </Lab>
  </div>
);

/** Give every example a concrete task before readers open the source. */
const hints: Record<ComponentName, string> = {
  TextField: 'Enter two letters in Full name, then add a third to clear the validation message.',
  PasswordField: 'Use a sample password and toggle its visibility. Avoid entering a real password.',
  TextArea: 'Type a short message and watch the character count change.',
  SearchField: 'Enter a query and press Enter. Clear the input with Escape.',
  DateField: 'Pick a delivery day and compare the displayed date with its stored value.',
  NumberField: 'Try the arrow keys to change the guest count, then clear the field.',
  CurrencyField: 'Enter 19.9 and press Tab to see how the amount is formatted.',
  Select: 'Choose a plan to see the value your form would receive.',
  Combobox: 'Type “p” to filter the fruit. Use ↑ and ↓ to move, Enter to select or Escape to close.',
  Slider: 'Drag the handle or focus it and use the arrow keys to change the volume.',
  FileDrop: 'Choose a sample PNG or PDF. Try a different file type to see the validation message.',
  Checkbox: 'Focus the checkbox and press Space to change the selection.',
  Switch: 'Turn notifications off and on to compare the two states.',
  RadioGroup: 'Focus the selected size and use the arrow keys to change it.',
  StateSwitch: 'Change the heating mode and watch the selected value update.',
  CheckboxGroup: 'Select multiple options, then clear one without changing the others.',
  Field: 'Pick a colour to see a native control connected to a label and hint.',
  SubmitButton: 'Press Save twice quickly. The counter should increase only once.',
  ErrorSummary: 'Press Send with both fields empty, then follow a link to the field that needs attention.',
  ProgressBar: 'Compare a moving percentage with an unknown duration and a fixed file count.',
  Skeleton: 'Compare the placeholder shapes for text, an avatar and other loading content.',
  Pagination: 'Jump to a different page. The current page number follows your selection.',
  Steps: 'Move forward and back to see how completed and current steps differ.',
  Tooltip: 'Hover over the button or focus it with Tab. Press Escape to dismiss the hint.',
  DataTable: 'Sort a column, then move to another page to see the order carry over.',
  DataFilters: 'Filter by city and status together, then remove one filter to widen the results.',
  ColumnFilter: 'Set a quantity filter and inspect the filter object below it.',
  BarChart: 'Compare total revenue across product categories.',
  DonutChart: 'Compare each channel’s share of the total order count.',
  LineChart: 'Follow revenue over time and look for peaks in the sample orders.',
  AreaChart: 'Compare the number of items sold across dates.',
  Histogram: 'Find the most common order size. Each bar counts orders in one amount range.',
  ScatterChart: 'Compare individual orders by unit price and total amount.',
  CandlestickChart: 'Compare each period’s opening and closing prices with its high and low.',
  Sparkline: 'See how a small revenue trend fits inside a line of text.',
  StatCard: 'Compare a sum with a mean computed from the same set of orders.',
  useDataSource: 'Change the sample size and watch the row count and import status update.',
  useDataViewState: 'Filter to Paris, add a search, then reset the view.',
  useDataView: 'Compare the five largest orders with the total number of rows.',
  useDataSummary: 'Read the minimum, maximum and mean from a single column.',
  useDataSummaries: 'Compare the counts and means for amount, quantity and rating.',
  useDataGroups: 'Compare order counts and revenue grouped by city.',
  useChartData: 'Inspect the eight amount ranges that would become histogram bars.',
  useChartDataSet: 'Check which chart results come back from one pass over the data.',
  useSavedView: 'Sort by amount, save the view, change the sort and restore the saved view.',
  useDataHistory: 'Increase the quantity, then undo and redo the edit.',
  useTextStream: 'Press Ask, then Stop halfway. The text that arrived stays, and the status says it was stopped. The model is scripted: no AI call is made.',
  StreamingText: 'Press Ask and read the panel: each sentence is told once it is complete. Switch to end or off and ask again. The model is scripted.',
  useStickToBottom: 'Scroll the log up while it runs. It stays where you are, and Jump to latest takes you back and follows again.',
  MessageList: 'Ask, then approve or deny the tool call. The panel lists what a screen reader is told. The model and the tool are scripted: nothing is deleted.',
  fromAISDK: 'Approve or deny the call on the right, and watch the AI SDK’s part on the left change. The conversation is scripted.',
  useStreamAnnouncer: 'Press Ask. The paragraph has no live region; the panel shows what the hook tells screen readers, sentence by sentence.',
  ToolCall: 'Read the inputs, then approve or deny. The tool log stays empty until you approve. Nothing is sent: the tool is scripted.',
  useDataAnswer: 'Ask a question. The scripted model writes the query shown, and the data engine computes every figure from the sample orders.',
  useFormSuggestions: 'Press Suggest, then accept one value at a time or all of them. Nothing is written into the form until you accept. The model is scripted.',
};

/** The "Try it" card of a component page: its demo, and the code behind it. */
export function ComponentDemo({ name }: { name: ComponentName }) {
  const Plain = plainDemos[name] ?? aiDemos[name];
  const WithDataDemo = dataDemos[name] ?? aiDataDemos[name];
  const hint = hints[name];
  if (Plain) return <div className="labs lib"><Lab single id={`c-${name}`} title={name} hint={hint}><Plain /></Lab></div>;
  if (!WithDataDemo) return null;
  return (
    <ShowcaseProvider>
      <SourcePanel />
      <div className="labs">
        <DataLab single id={`c-${name}`} wide title={name} hint={hint}>{(data) => <WithDataDemo data={data} />}</DataLab>
      </div>
    </ShowcaseProvider>
  );
}
