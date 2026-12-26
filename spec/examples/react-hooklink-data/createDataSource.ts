import { createDataSource } from '@koiwu/react-hooklink-data';

// Call in the browser, such as from an event handler: it starts a Web Worker.
export function open(files: File[]) {
  const source = createDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const stop = source.subscribe(() => console.log(source.getSnapshot().rowCount));
  return () => {
    stop();
    source.dispose();
  };
}
