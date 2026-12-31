<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Without React, and in tests

## Without React, and in tests

```tsx
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function firstCity() {
  const source = createInlineSource([new File(['id,city\n1,Osaka\n2,Lima\n'], 'cities.csv')]);
  await new Promise<void>((resolve) => {
    const stop = source.subscribe(() => {
      if (source.getSnapshot().status === 'ready') {
        stop();
        resolve();
      }
    });
  });
  const { rows } = await source.getRows({ sort: [{ column: 'city' }] }, { offset: 0, limit: 1 });
  source.dispose();
  return rows[0]?.cells[1];
}
```

The hooks accept your own source: pass `create` to `useDataSource` (`createInlineSource` for a test, or a function that
returns anything implementing `DataSource`, such as a client for a server).

Every prop and return value: [api.md](api.md).
