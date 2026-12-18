import { useForm } from '@koiwu/react-hooklink';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pagination, ProgressBar, Skeleton, Slider, Steps, Tooltip, pageItems } from './index';

describe('Slider', () => {
  it('is a native range with a visible, silent value and the min, max and step you give it', () => {
    render(<Slider label="Volume" min={0} max={10} step={2} defaultValue={4} />);
    const input = screen.getByRole('slider', { name: 'Volume' }) as HTMLInputElement;
    expect(input.type).toBe('range');
    expect([input.min, input.max, input.step, input.value]).toEqual(['0', '10', '2', '4']);
    const output = document.querySelector('[data-hl-part="output"]') as HTMLElement;
    expect(output.textContent).toBe('4');
    expect(output.getAttribute('aria-hidden')).toBe('true');
    expect(input.hasAttribute('aria-valuetext')).toBe(false);
  });

  it('says its value in words when you format it, and reports numbers', () => {
    const onValueChange = vi.fn();
    render(<Slider label="Opacity" formatValue={(n) => `${n} percent`} onValueChange={onValueChange} />);
    const input = screen.getByRole('slider') as HTMLInputElement;
    expect(input.getAttribute('aria-valuetext')).toBe('0 percent');
    fireEvent.change(input, { target: { value: '30' } });
    expect(onValueChange).toHaveBeenCalledWith(30);
    expect(input.getAttribute('aria-valuetext')).toBe('30 percent');
    expect(document.querySelector('[data-hl-part="output"]')?.textContent).toBe('30 percent');
  });

  it('can hide the number, is controlled when given a value, and keeps a value inside its range', () => {
    const { rerender } = render(<Slider label="V" value={50} showValue={false} onValueChange={() => {}} />);
    expect(document.querySelector('[data-hl-part="output"]')).toBeNull();
    const input = screen.getByRole('slider') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '70' } });
    expect(input.value).toBe('50');
    rerender(<Slider label="V" value={500} onValueChange={() => {}} />);
    expect(input.value).toBe('100');
  });

  it('bound to a form, holds a number and shows the form’s message', async () => {
    let form!: ReturnType<typeof useForm<{ level: number }>>;
    function Probe() {
      form = useForm<{ level: number }>({ initialValues: { level: 5 }, fields: { level: { validate: (v) => ((v as number) >= 3 ? undefined : 'At least 3') } } });
      return <Slider form={form} name="level" label="Level" min={0} max={10} />;
    }
    render(<Probe />);
    const input = screen.getByRole('slider') as HTMLInputElement;
    expect(input.value).toBe('5');
    fireEvent.change(input, { target: { value: '2' } });
    expect(form.getValue('level')).toBe(2);
    fireEvent.blur(input);
    await act(async () => {});
    expect(screen.getByText('At least 3')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('ProgressBar', () => {
  it('is a progress element with a visible name and the percentage', () => {
    render(<ProgressBar label="Uploading" value={42} />);
    const bar = screen.getByRole('progressbar', { name: 'Uploading' }) as HTMLProgressElement;
    expect(bar.value).toBe(42);
    expect(bar.max).toBe(100);
    expect(document.querySelector('[data-hl-part="value"]')?.textContent).toBe('42%');
    expect(document.querySelector('[data-hl-part="value"]')?.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('[data-hl="progress"]')?.hasAttribute('data-indeterminate')).toBe(false);
  });

  it('is indeterminate with no value, and clamps a value out of range', () => {
    const { rerender } = render(<ProgressBar label="Working" />);
    const bar = screen.getByRole('progressbar') as HTMLProgressElement;
    expect(bar.hasAttribute('value')).toBe(false);
    expect(document.querySelector('[data-hl="progress"]')?.hasAttribute('data-indeterminate')).toBe(true);
    expect(document.querySelector('[data-hl-part="value"]')).toBeNull();
    rerender(<ProgressBar label="Working" value={250} max={200} />);
    expect(bar.value).toBe(200);
    rerender(<ProgressBar label="Working" value={-5} />);
    expect(bar.value).toBe(0);
  });

  it('can read its progress its own way, or not show it', () => {
    const { rerender } = render(<ProgressBar label="Files" value={3} max={8} formatValue={(v, m) => `${v} of ${m}`} />);
    expect(document.querySelector('[data-hl-part="value"]')?.textContent).toBe('3 of 8');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('3 of 8');
    rerender(<ProgressBar label="Files" value={3} max={8} showValue={false} className="mine" classNames={{ bar: 'b', root: 'r', label: 'l' }} />);
    expect(document.querySelector('[data-hl-part="value"]')).toBeNull();
    expect(document.querySelector('[data-hl="progress"]')?.className).toBe('mine r');
    expect(screen.getByRole('progressbar').className).toBe('b');
  });
});

describe('Skeleton', () => {
  it('is hidden from screen readers unless it has a label', () => {
    const { container, rerender } = render(<Skeleton />);
    const root = container.querySelector('[data-hl="skeleton"]') as HTMLElement;
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.hasAttribute('role')).toBe(false);
    expect(root.querySelectorAll('[data-hl-part="block"]')).toHaveLength(3);
    rerender(<Skeleton label="Loading comments" />);
    expect(screen.getByRole('status').textContent).toBe('Loading comments');
    expect(root.hasAttribute('aria-hidden')).toBe(false);
    expect(root.querySelector('[data-hl-part="blocks"]')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws the lines you ask for, or one block for a rectangle or circle', () => {
    const { container, rerender } = render(<Skeleton lines={5} />);
    expect(container.querySelectorAll('[data-hl-part="block"]')).toHaveLength(5);
    rerender(<Skeleton lines={0} />);
    expect(container.querySelectorAll('[data-hl-part="block"]')).toHaveLength(1);
    rerender(<Skeleton shape="circle" lines={9} className="avatar" />);
    expect(container.querySelectorAll('[data-hl-part="block"]')).toHaveLength(1);
    const root = container.querySelector('[data-hl="skeleton"]') as HTMLElement;
    expect(root.dataset.shape).toBe('circle');
    expect(root.className).toBe('avatar');
    expect(container.querySelector('[style]')).toBeNull();
  });
});

describe('pageItems', () => {
  it('shows every page when there are few', () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('puts a gap where several pages are left out, and a page where a gap would hide only one', () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 'gap', 20]);
    expect(pageItems(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
    expect(pageItems(20, 20)).toEqual([1, 'gap', 19, 20]);
    expect(pageItems(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageItems(3, 20)).toEqual([1, 2, 3, 4, 'gap', 20]);
  });

  it('takes the number of siblings and boundary pages', () => {
    expect(pageItems(10, 30, 2, 2)).toEqual([1, 2, 'gap', 8, 9, 10, 11, 12, 'gap', 29, 30]);
    expect(pageItems(10, 30, 0, 0)).toEqual([10]); // no neighbours and no ends: only the current page
  });
});

describe('Pagination', () => {
  it('is a labelled navigation with the current page marked', () => {
    render(<Pagination page={3} pageCount={10} onPageChange={() => {}} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    const current = nav.querySelector('[aria-current="page"]') as HTMLElement;
    expect(current.textContent).toBe('3');
    expect(current.getAttribute('aria-label')).toBe('Page 3');
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Previous/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next/ })).toBeTruthy();
    // The gap is not read out.
    expect(nav.querySelector('[data-hl-part="gap"]')?.closest('li')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('asks for the page the person chooses, and for next and previous', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={5} pageCount={10} onPageChange={onPageChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Page 6' }));
    expect(onPageChange).toHaveBeenLastCalledWith(6);
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }));
    expect(onPageChange).toHaveBeenLastCalledWith(4);
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(onPageChange).toHaveBeenLastCalledWith(6);
  });

  it('keeps Previous and Next focusable at the ends but does nothing, so focus is not lost', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageCount={4} onPageChange={onPageChange} />);
    const previous = screen.getByRole('button', { name: /Previous/ }) as HTMLButtonElement;
    expect(previous.disabled).toBe(false);
    expect(previous.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(previous);
    expect(onPageChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Next/ }).hasAttribute('aria-disabled')).toBe(false);
  });

  it('clamps a page out of range and shows nothing for a single page', () => {
    const { container, rerender } = render(<Pagination page={99} pageCount={5} />);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('5');
    rerender(<Pagination page={0} pageCount={5} />);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('1');
    rerender(<Pagination page={1} pageCount={1} />);
    expect(container.querySelector('nav')).toBeNull();
  });

  it('can be links, which keep their address for new tabs and search engines', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageCount={5} href={(page) => `/list?page=${page}`} onPageChange={onPageChange} />);
    const three = screen.getByRole('link', { name: 'Page 3' });
    expect(three.getAttribute('href')).toBe('/list?page=3');
    const plain = fireEvent.click(three);
    expect(plain).toBe(false); // the app handles it, so the browser does not navigate
    expect(onPageChange).toHaveBeenCalledWith(3);
    const modified = fireEvent.click(three, { ctrlKey: true });
    expect(modified).toBe(true); // a new tab is the browser's
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it('a link at the end has no address and is not a link', () => {
    render(<Pagination page={1} pageCount={3} href={(page) => `/p/${page}`} />);
    expect(screen.queryByRole('link', { name: /Previous/ })).toBeNull();
    expect(screen.getByText(/Previous/).closest('a')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('takes its words from props, and class names for each part', () => {
    render(
      <Pagination
        page={2}
        pageCount={6}
        label="Résultats"
        previousLabel="Précédent"
        nextLabel="Suivant"
        pageLabel={(n) => `Page ${n} sur 6`}
        classNames={{ root: 'r', list: 'l', item: 'i', link: 'k', previous: 'p', next: 'n' }}
        className="mine"
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Résultats' });
    expect(nav.className).toBe('mine r');
    expect(screen.getByRole('button', { name: 'Page 3 sur 6' }).className).toBe('k');
    expect(screen.getByText(/Précédent/).closest('button')?.className).toBe('k p');
    expect(screen.getByText(/Suivant/).closest('button')?.className).toBe('k n');
  });
});

describe('Steps', () => {
  const steps = [{ label: 'Account' }, { label: 'Payment', description: 'Card or invoice' }, { label: 'Review' }];

  it('is an ordered list in a navigation, with the current step marked and finished steps said', () => {
    render(<Steps steps={steps} current={1} />);
    const nav = screen.getByRole('navigation', { name: 'Progress' });
    const items = nav.querySelectorAll('li');
    expect([...items].map((item) => item.dataset.state)).toEqual(['complete', 'current', 'upcoming']);
    expect(nav.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(items[1]?.querySelector('[aria-current="step"]')?.textContent).toContain('Payment');
    expect(items[0]?.textContent).toContain('Account (completed)');
    expect(items[1]?.textContent).toContain('Card or invoice');
    expect(items[2]?.textContent).not.toContain('completed');
    expect(nav.querySelectorAll('[data-hl-part="marker"][aria-hidden="true"]')).toHaveLength(3);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('makes finished steps buttons that go back, when you handle it', () => {
    const onStepChange = vi.fn();
    render(<Steps steps={steps} current={2} onStepChange={onStepChange} completedLabel="done" label="Checkout" orientation="vertical" />);
    expect(screen.getByRole('navigation', { name: 'Checkout' }).getAttribute('data-orientation')).toBe('vertical');
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]?.textContent).toContain('Account (done)');
    fireEvent.click(buttons[1] as HTMLElement);
    expect(onStepChange).toHaveBeenCalledWith(1);
  });
});

describe('Tooltip', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (props: Partial<React.ComponentProps<typeof Tooltip>> = {}) =>
    render(
      <Tooltip content="Save your changes" {...props}>
        {(trigger) => (
          <button type="button" {...trigger}>
            Save
          </button>
        )}
      </Tooltip>,
    );

  it('describes the element, and is not in the way until it is wanted', () => {
    setup();
    const button = screen.getByRole('button', { name: 'Save' });
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    expect(button.getAttribute('aria-describedby')).toBe(popup.id);
    expect(popup.hidden).toBe(true);
    expect(popup.textContent).toBe('Save your changes');
    expect(document.querySelector('[data-hl="tooltip"]')?.hasAttribute('data-open')).toBe(false);
  });

  it('shows at once on focus and hides on blur', () => {
    setup();
    const button = screen.getByRole('button');
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    fireEvent.focus(button);
    expect(popup.hidden).toBe(false);
    expect(document.querySelector('[data-hl="tooltip"]')?.hasAttribute('data-open')).toBe(true);
    fireEvent.blur(button);
    expect(popup.hidden).toBe(true);
  });

  it('shows after a delay on hover, and a quick pass over it shows nothing', () => {
    setup({ delay: 300 });
    const button = screen.getByRole('button');
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    fireEvent.mouseEnter(button);
    act(() => void vi.advanceTimersByTime(299));
    expect(popup.hidden).toBe(true);
    act(() => void vi.advanceTimersByTime(1));
    expect(popup.hidden).toBe(false);
    fireEvent.mouseLeave(button);
    act(() => void vi.advanceTimersByTime(100));
    expect(popup.hidden).toBe(true);
    fireEvent.mouseEnter(button);
    act(() => void vi.advanceTimersByTime(100));
    fireEvent.mouseLeave(button);
    act(() => void vi.advanceTimersByTime(1000));
    expect(popup.hidden).toBe(true);
  });

  it('stays while the pointer is on the tooltip itself (WCAG 1.4.13 hoverable)', () => {
    setup({ delay: 0 });
    const button = screen.getByRole('button');
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    fireEvent.mouseEnter(button);
    act(() => void vi.advanceTimersByTime(0));
    expect(popup.hidden).toBe(false);
    fireEvent.mouseLeave(button);
    act(() => void vi.advanceTimersByTime(50));
    fireEvent.mouseEnter(popup);
    act(() => void vi.advanceTimersByTime(1000));
    expect(popup.hidden).toBe(false);
    fireEvent.mouseLeave(popup);
    act(() => void vi.advanceTimersByTime(100));
    expect(popup.hidden).toBe(true);
  });

  it('stays while the element has focus even if the pointer leaves', () => {
    setup({ delay: 0 });
    const button = screen.getByRole('button');
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    fireEvent.mouseEnter(button);
    act(() => void vi.advanceTimersByTime(0));
    fireEvent.focus(button);
    fireEvent.mouseLeave(button);
    act(() => void vi.advanceTimersByTime(500));
    expect(popup.hidden).toBe(false);
    fireEvent.blur(button);
    expect(popup.hidden).toBe(true);
  });

  it('Escape dismisses it without moving focus (WCAG 1.4.13 dismissible)', () => {
    setup();
    const button = screen.getByRole('button');
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    button.focus();
    fireEvent.focus(button);
    expect(popup.hidden).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(popup.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
    // Other keys leave it alone.
    fireEvent.focus(button);
    fireEvent.keyDown(document, { key: 'a' });
    expect(popup.hidden).toBe(false);
  });

  it('can be controlled, and says when it wants to change', () => {
    const onOpenChange = vi.fn();
    const { rerender } = setup({ open: false, onOpenChange });
    const popup = document.querySelector('[role="tooltip"]') as HTMLElement;
    fireEvent.focus(screen.getByRole('button'));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(popup.hidden).toBe(true); // the parent has not said yes
    rerender(
      <Tooltip content="Save your changes" open onOpenChange={onOpenChange}>
        {(trigger) => (
          <button type="button" {...trigger}>
            Save
          </button>
        )}
      </Tooltip>,
    );
    expect(popup.hidden).toBe(false);
  });

  it('puts the placement and class names where CSS can use them, and clears its timer when removed', () => {
    const { unmount } = setup({ placement: 'end', className: 'mine', classNames: { root: 'r', popup: 'p' } });
    const root = document.querySelector('[data-hl="tooltip"]') as HTMLElement;
    expect(root.dataset.placement).toBe('end');
    expect(root.className).toBe('mine r');
    expect(document.querySelector('[role="tooltip"]')?.className).toBe('p');
    fireEvent.mouseEnter(screen.getByRole('button'));
    unmount();
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
  });
});
