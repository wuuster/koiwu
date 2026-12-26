import { Skeleton } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Loading() {
  return <Skeleton lines={3} label="Loading orders" />;
}
