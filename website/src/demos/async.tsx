import { useState } from 'react';
import { createReducerHook, useAsync, useAsyncReducer } from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useAsync useAsyncReducer
/** Stands in for a server, so the demo needs no network. */
function fakeRequest<T>(value: T, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(value), 700);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}
// #endregion

// #region useAsync
const users: Record<string, string> = { '1': 'Ada', '2': 'Grace' };

function AsyncDemo() {
  const [id, setId] = useState('1');
  const { data, error, loading, reload } = useAsync(
    async (signal) => {
      const name = await fakeRequest(users[id], signal);
      if (!name) throw new Error(`No user ${id}`);
      return name;
    },
    [id],
  );

  return (
    <Card name="useAsync" hint="Loads again when the choice changes. User 3 does not exist.">
      <select
        aria-label="user"
        value={id}
        onChange={(e) => setId(e.target.value)}
      >
        <option value="1">User 1</option>
        <option value="2">User 2</option>
        <option value="3">User 3</option>
      </select>
      <button onClick={reload}>Reload</button>
      {loading ? (
        <p>Loading…</p>
      ) : error ? (
        <p className="error">Error: {(error as Error).message}</p>
      ) : (
        <p>Name: {data}</p>
      )}
    </Card>
  );
}
// #endregion

// #region useAsyncReducer
interface Inbox {
  messages: string[];
}

type InboxAction = { type: 'received'; text: string };

const inboxReducer = (state: Inbox, action: InboxAction): Inbox => ({
  messages: [...state.messages, action.text],
});

function AsyncReducerDemo() {
  const [inbox, dispatch, pending] = useAsyncReducer(inboxReducer, { messages: [] });

  const receive = () =>
    dispatch(async (dispatch, getState) => {
      const text = await fakeRequest(`Message ${getState().messages.length + 1}`);
      dispatch({ type: 'received', text });
    });

  return (
    <Card name="useAsyncReducer" hint="Dispatch an async action and track its pending state.">
      <button onClick={receive} disabled={pending}>
        {pending ? 'Fetching…' : 'Fetch message'}
      </button>
      <p>{inbox.messages.join(', ') || 'No messages.'}</p>
    </Card>
  );
}
// #endregion

// #region createReducerHook
const useCounter = createReducerHook(0, {
  add: (count, amount: number) => count + amount,
  reset: () => 0,
});

function ReducerHookDemo() {
  const [count, actions] = useCounter();

  return (
    <Card name="createReducerHook" hint="Typed actions with no switch statement.">
      <button onClick={() => actions.add(1)}>+1</button>
      <button onClick={() => actions.add(10)}>+10</button>
      <button onClick={actions.reset}>Reset</button>
      <p>Total: {count}</p>
    </Card>
  );
}
// #endregion

export { AsyncDemo, AsyncReducerDemo, ReducerHookDemo };
