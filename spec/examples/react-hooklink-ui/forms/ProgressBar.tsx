import { ProgressBar } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Upload({ percent = 40 }: { percent?: number }) {
  return <ProgressBar label="Uploading" value={percent} max={100} />;
}
