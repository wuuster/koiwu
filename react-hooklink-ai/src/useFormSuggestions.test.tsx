import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useFormSuggestions, type SuggestionRequest } from './useFormSuggestions';

const fields = { city: { label: 'City' }, size: { label: 'Size', options: ['S', 'M'] }, note: { label: 'Note' } };
const said = () => [...document.querySelectorAll('[role="status"]')].map((el) => el.textContent).join('');

function setup(model: (request: SuggestionRequest) => Promise<unknown>) {
  const onAccept = vi.fn();
  return { onAccept, hook: renderHook(() => useFormSuggestions(fields, { model, onAccept, getValue: () => '' }), { wrapper: StrictMode }) };
}

describe('useFormSuggestions', () => {
  it('offers only what was asked for, and writes nothing until accepted', async () => {
    const model = vi.fn<(request: SuggestionRequest) => Promise<unknown>>(async () => ({ city: 'Oslo', size: 'XL', note: '  ', admin: 'true', toString: 'x' }));
    const { hook, onAccept } = setup(model);
    await act(() => hook.result.current.suggest('I live in Oslo'));
    expect(hook.result.current.suggestions).toEqual({ city: 'Oslo' });
    expect(onAccept).not.toHaveBeenCalled();
    const { tool, context } = model.mock.calls[0]![0];
    expect(context).toBe('I live in Oslo');
    expect(tool.inputSchema).toMatchObject({ properties: { size: { enum: ['S', 'M'] } } });
    await waitFor(() => expect(said()).toContain('1 suggestion ready'));
  });

  it('accepts one once, all, or dismisses', async () => {
    const { hook, onAccept } = setup(async () => ({ city: 'Oslo', size: 'M', note: 'Hi' }));
    await act(() => hook.result.current.suggest(''));
    const props = hook.result.current.acceptProps('city');
    expect(props).toMatchObject({ type: 'button', 'aria-label': 'Use Oslo for City' });
    act(() => {
      props.onClick();
      props.onClick();
    });
    expect(onAccept.mock.calls).toEqual([['city', 'Oslo']]);
    act(() => hook.result.current.dismiss('note'));
    act(() => hook.result.current.acceptAll());
    expect(onAccept.mock.calls).toEqual([['city', 'Oslo'], ['size', 'M']]);
    expect(hook.result.current.suggestions).toEqual({});
  });

  it('reports failure, keeps only the latest request and resets', async () => {
    const waiting: Array<{ signal: AbortSignal; give: (value: unknown) => void }> = [];
    const { hook } = setup(({ signal }) => new Promise((give) => waiting.push({ signal, give })));
    act(() => void hook.result.current.suggest('one'));
    act(() => void hook.result.current.suggest('two'));
    expect(waiting[0]!.signal.aborted).toBe(true);
    await act(async () => waiting[1]!.give('not an object'));
    await act(async () => waiting[0]!.give({ city: 'Old' }));
    expect(hook.result.current.status).toBe('error');
    expect(hook.result.current.suggestions).toEqual({});
    act(() => hook.result.current.reset());
    expect(hook.result.current.status).toBe('idle');
    const failing = setup(() => Promise.reject('offline'));
    await act(() => failing.hook.result.current.suggest(''));
    expect(failing.hook.result.current.error!.message).toBe('offline');
  });

  it('announces a failure and takes its own button label', async () => {
    const failing = setup(() => Promise.reject(new Error('offline')));
    await act(() => failing.hook.result.current.suggest(''));
    await waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toContain('The suggestions failed'));
    const { result } = renderHook(() =>
      useFormSuggestions(fields, { model: async () => ({ city: 'Oslo' }), onAccept: () => {}, getValue: () => '', labels: { accept: (field, value) => `Bruk ${value} i ${field}` } }),
    );
    await act(() => result.current.suggest(''));
    expect(result.current.acceptProps('city')['aria-label']).toBe('Bruk Oslo i City');
    expect(result.current.acceptProps('gone' as 'city')['aria-label']).toBe('Bruk  i gone');
  });

  it('asks nothing on the server', () => {
    const model = vi.fn();
    function Page() {
      return <p>{useFormSuggestions(fields, { model, onAccept: () => {}, getValue: () => '' }).status}</p>;
    }
    expect(renderToString(<Page />)).toContain('idle');
    expect(model).not.toHaveBeenCalled();
  });

  it('accepts all without writing over what a field already holds', async () => {
    const form: Record<string, string> = { city: '', size: '', note: '' };
    const onAccept = vi.fn((name: string, value: string) => {
      form[name] = value;
    });
    const model = async () => ({ city: 'Oslo', size: 'M', note: 'Ring twice' });
    const hook = renderHook(() => useFormSuggestions(fields, { model, onAccept, getValue: (name) => form[name] }), { wrapper: StrictMode });
    await act(() => hook.result.current.suggest('x'));
    // Typed after the suggestions arrived.
    form.city = 'Paris';
    form.note = '  ';
    act(() => hook.result.current.acceptAll());
    expect(form).toEqual({ city: 'Paris', size: 'M', note: 'Ring twice' });
    expect(hook.result.current.suggestions).toEqual({ city: 'Oslo' });
    // Asked for by name, it replaces.
    act(() => hook.result.current.accept('city'));
    expect(form.city).toBe('Oslo');
  });
});
