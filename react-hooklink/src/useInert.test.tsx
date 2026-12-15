import { act, render } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useInert, type InertOptions } from './useInert';

const settle = () => act(async () => {});

function Modal({
  active = true,
  options,
  id = 'modal',
  children,
}: {
  active?: boolean;
  options?: InertOptions;
  id?: string;
  children?: ReactNode;
}) {
  const ref = useInert<HTMLDivElement>(active, options);

  return (
    <div ref={ref} id={id}>
      {children}
    </div>
  );
}

const $ = (id: string) => document.getElementById(id)!;
const inert = (id: string) => $(id).hasAttribute('inert');

// body
//   #app
//     #header
//     #main
//       #before
//       (modal)
//       #after
//     #footer
//   #toast
function Page({ active = true, options }: { active?: boolean; options?: InertOptions }) {
  return (
    <>
      <div id="app">
        <header id="header" />
        <main id="main">
          <p id="before" />
          <Modal active={active} options={options}>
            <button>inside</button>
          </Modal>
          <p id="after" />
        </main>
        <footer id="footer" />
      </div>
      <aside id="toast" />
    </>
  );
}

describe('useInert', () => {
  afterEach(() => void (document.body.innerHTML = ''));

  it('makes everything beside the modal inert, and nothing it sits inside', () => {
    render(<Page />);

    // Render puts the page in a container of its own, a sibling of nothing, so look at the page.
    for (const id of ['header', 'footer', 'before', 'after', 'toast']) expect(inert(id)).toBe(true);
    for (const id of ['app', 'main', 'modal']) expect(inert(id)).toBe(false);
    expect(document.querySelector('button')!.closest('[inert]')).toBeNull();
  });

  it('lets go of everything it made inert, and only that', () => {
    const { rerender, unmount } = render(<Page active={false} />);
    // Made inert by the page itself, before any modal.
    $('after').setAttribute('inert', '');

    rerender(<Page />);
    expect(inert('header')).toBe(true);

    rerender(<Page active={false} />);
    expect(inert('header')).toBe(false);
    expect(inert('toast')).toBe(false);
    expect(inert('after')).toBe(true);

    rerender(<Page />);
    unmount();
    expect(document.querySelectorAll('[inert]')).toHaveLength(0);
  });

  it('leaves alone what is kept: by marker, by selector, and live regions', () => {
    render(
      <>
        <div id="marked" data-hooklink-keep />
        <div id="named" className="pop-up" />
        <div id="announcer" data-hooklink-live />
        <div id="other" />
        <Modal options={{ keep: '.pop-up' }} />
      </>,
    );

    expect(inert('marked')).toBe(false);
    expect(inert('named')).toBe(false);
    expect(inert('announcer')).toBe(false);
    expect(inert('other')).toBe(true);
  });

  it('skips elements that cannot be interacted with anyway', () => {
    render(
      <>
        <script id="script" />
        <style id="style" />
        <Modal />
      </>,
    );

    expect(inert('script')).toBe(false);
    expect(inert('style')).toBe(false);
  });

  describe('content added while the modal is open', () => {
    it('is made inert', async () => {
      render(<Page />);
      const late = document.createElement('div');
      late.id = 'late';

      document.body.append(late);
      await settle();

      expect(inert('late')).toBe(true);
    });

    it('is left alone when it is marked, or named', async () => {
      render(<Page options={{ keep: '.menu' }} />);
      const marked = document.body.appendChild(document.createElement('div'));
      marked.setAttribute('data-hooklink-keep', '');
      const named = document.body.appendChild(document.createElement('div'));
      named.className = 'menu';

      await settle();

      expect(marked.hasAttribute('inert')).toBe(false);
      expect(named.hasAttribute('inert')).toBe(false);
    });

    it('is left alone when told not to observe', async () => {
      render(<Page options={{ observe: false }} />);
      expect(inert('header')).toBe(true);

      const late = document.body.appendChild(document.createElement('div'));
      await settle();

      expect(late.hasAttribute('inert')).toBe(false);
    });

    it('is not affected once the modal has closed', async () => {
      const { rerender } = render(<Page />);
      rerender(<Page active={false} />);

      const late = document.body.appendChild(document.createElement('div'));
      await settle();

      expect(late.hasAttribute('inert')).toBe(false);
    });

    it('is made inert beside the modal too, not only at the top of the page', async () => {
      render(<Page />);
      const late = $('main').appendChild(document.createElement('p'));

      await settle();

      expect(late.hasAttribute('inert')).toBe(true);
    });
  });

  describe('when modals are open one on top of another', () => {
    // Two modals, each in its own root beside the page, as portals are.
    function Stack({ first, second }: { first: boolean; second: boolean }) {
      return (
        <>
          <div id="page" />
          <div id="root-a">{first && <Modal id="a" />}</div>
          <div id="root-b">{second && <Modal id="b" />}</div>
        </>
      );
    }

    it('keeps the top modal live, and the ones beneath it inert', () => {
      const { rerender } = render(<Stack first second={false} />);
      expect(inert('page')).toBe(true);
      expect(inert('root-b')).toBe(true);
      expect(inert('root-a')).toBe(false);

      rerender(<Stack first second />);
      expect(inert('root-a')).toBe(true);
      expect(inert('root-b')).toBe(false);
      expect(inert('page')).toBe(true);
    });

    // HL-31: changing an older modal's options must not make it the newest again.
    it('keeps the newest modal live when the options of an older one change', () => {
      function Options({ keep }: { keep?: string }) {
        return (
          <>
            <div id="page" />
            <div id="root-a">
              <Modal id="a" options={{ keep }} />
            </div>
            <div id="root-b">
              <Modal id="b" />
            </div>
          </>
        );
      }
      const { rerender } = render(<Options />);
      expect(inert('root-a')).toBe(true);
      expect(inert('root-b')).toBe(false);

      rerender(<Options keep=".pop-up" />);

      expect(inert('root-a')).toBe(true);
      expect(inert('root-b')).toBe(false);
      expect(inert('page')).toBe(true);
    });

    it('uses the new options straight away', () => {
      function Options({ keep }: { keep?: string }) {
        return (
          <>
            <div id="named" className="pop-up" />
            <Modal options={{ keep }} />
          </>
        );
      }
      const { rerender } = render(<Options />);
      expect(inert('named')).toBe(true);

      rerender(<Options keep=".pop-up" />);
      expect(inert('named')).toBe(false);

      rerender(<Options />);
      expect(inert('named')).toBe(true);
    });

    it.each([
      ['the one beneath first', { first: false, second: true }],
      ['the top one first', { first: true, second: false }],
    ])('is right when %s is closed', (_name, left) => {
      const { rerender, unmount } = render(<Stack first second />);

      rerender(<Stack {...left} />);
      expect(inert('page')).toBe(true);
      const live = left.first ? 'root-a' : 'root-b';
      const other = left.first ? 'root-b' : 'root-a';
      expect(inert(live)).toBe(false);
      expect(inert(other)).toBe(true);

      unmount();
      expect(document.querySelectorAll('[inert]')).toHaveLength(0);
    });

    it('does not make a modal inert that opens in a root added while another is open', async () => {
      function Late() {
        const [open, setOpen] = useState(false);

        return (
          <>
            <div id="page" />
            <div id="root-a">
              <Modal id="a">
                <button onClick={() => setOpen(true)}>open another</button>
              </Modal>
            </div>
            {open && (
              <div id="root-b">
                <Modal id="b" />
              </div>
            )}
          </>
        );
      }
      const { getByText } = render(<Late />);

      act(() => getByText('open another').click());
      await settle();

      expect(inert('root-b')).toBe(false);
      expect(inert('root-a')).toBe(true);
      expect(inert('page')).toBe(true);
    });
  });
});
