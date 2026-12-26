import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { defaultChartLabels, LineChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

// The words a chart says, in English: replace the ones you need.
const labels = { ...defaultChartLabels, empty: 'No sales yet' };

export default function Sales({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  return <LineChart data={data} label="Sales" x="date" y="amount" labels={labels} />;
}
