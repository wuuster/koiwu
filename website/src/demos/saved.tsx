import { useState } from 'react';
import { type StorageProvider, usePersistedState, useSessionStorage, useURLState } from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useSessionStorage
function SessionStorageDemo() {
  const [step, setStep, forgetStep] = useSessionStorage('hooklink-docs-step', 1);

  return (
    <Card name="useSessionStorage" hint="Survives a reload, but not closing the tab.">
      <button onClick={() => setStep((s) => s + 1)}>Next step</button>
      <button onClick={forgetStep}>Start over</button>
      <p>Step {step}</p>
    </Card>
  );
}
// #endregion

// #region usePersistedState
/** Any object with these three methods works. This one lives in memory. */
const memory = new Map<string, string>();
const memoryStorage: StorageProvider = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => void memory.set(key, value),
  removeItem: (key) => void memory.delete(key),
};

function PersistedStateDemo() {
  const [draft, setDraft, discard] = usePersistedState('draft', '', { storage: memoryStorage });

  return (
    <Card name="usePersistedState" hint="Your own storage. Restart the demo: the draft is still here.">
      <input
        aria-label="draft"
        placeholder="Write a draft"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button onClick={discard}>Discard</button>
      <p>Saved: {draft || '(nothing)'}</p>
    </Card>
  );
}
// #endregion

// #region useURLState
function URLStateDemo() {
  const [plan, setPlan, removePlan] = useURLState('plan', 'free');
  const [address, setAddress] = useState('');

  return (
    <Card name="useURLState" hint="The choice lives in the address bar, so it can be shared.">
      <button onClick={() => setPlan('free')} aria-pressed={plan === 'free'}>Free</button>
      <button onClick={() => setPlan('pro')} aria-pressed={plan === 'pro'}>Pro</button>
      <button onClick={removePlan}>Remove</button>
      <p>Plan: {plan}</p>
      <button onClick={() => setAddress(window.location.search || '(no query)')}>Read the address</button>
      <p>{address}</p>
    </Card>
  );
}
// #endregion

export { SessionStorageDemo, PersistedStateDemo, URLStateDemo };
