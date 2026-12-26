import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { CandlestickChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function Prices({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  return <CandlestickChart data={data} label="Daily price" time="date" open="open" high="high" low="low" close="close" bucket="day" />;
}
