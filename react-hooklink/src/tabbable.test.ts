import { afterEach, describe, expect, it } from 'vitest';
import { tabbable } from './tabbable';

function page(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

const names = (root: HTMLElement) =>
  tabbable(root).map((element) => element.getAttribute('data-name') ?? element.id);

describe('tabbable', () => {
  afterEach(() => void (document.body.innerHTML = ''));

  it('lists what Tab stops on, in order', () => {
    const root = page(`
      <a href="#" id="link"></a>
      <a id="no-href"></a>
      <button id="button"></button>
      <input id="input" />
      <select id="select"></select>
      <textarea id="textarea"></textarea>
      <details><summary id="summary">more</summary></details>
      <div contenteditable id="editable"></div>
      <div contenteditable="false" id="not-editable"></div>
      <div tabindex="0" id="tabindex-0"></div>
      <div tabindex="3" id="positive"></div>
      <audio controls id="audio"></audio>
      <audio id="no-controls"></audio>
    `);

    expect(names(root)).toEqual([
      'link',
      'button',
      'input',
      'select',
      'textarea',
      'summary',
      'editable',
      'tabindex-0',
      'positive',
      'audio',
    ]);
  });

  it('leaves out what Tab skips', () => {
    const root = page(`
      <button id="disabled" disabled></button>
      <fieldset disabled><input id="in-disabled-fieldset" /></fieldset>
      <input type="hidden" id="hidden-input" />
      <div tabindex="-1" id="script-only"></div>
      <button id="ok"></button>
    `);

    expect(names(root)).toEqual(['ok']);
  });

  it('treats a tabindex that is not a number as none', () => {
    const root = page(`
      <button id="odd" tabindex="abc"></button>
      <button id="empty" tabindex=""></button>
      <button id="negative" tabindex="-2"></button>
    `);

    expect(names(root)).toEqual(['odd', 'empty']);
  });

  it('leaves out what is hidden or inert', () => {
    const root = page(`
      <button id="attribute" hidden></button>
      <div hidden><button id="inside-hidden"></button></div>
      <div style="display: none"><button id="inside-none"></button></div>
      <button id="invisible" style="visibility: hidden"></button>
      <div inert><button id="inside-inert"></button></div>
      <div style="visibility: hidden"><button id="shown-again" style="visibility: visible"></button></div>
      <button id="ok"></button>
    `);

    expect(names(root)).toEqual(['shown-again', 'ok']);
  });

  it('counts a group of radio buttons once: the checked one, else the first', () => {
    const root = page(`
      <input type="radio" name="size" data-name="small" />
      <input type="radio" name="size" data-name="medium" checked />
      <input type="radio" name="size" data-name="large" />
      <input type="radio" name="colour" data-name="red" />
      <input type="radio" name="colour" data-name="blue" />
      <input type="radio" data-name="unnamed" />
      <form><input type="radio" name="size" data-name="in-form" /></form>
    `);

    expect(names(root)).toEqual(['medium', 'red', 'unnamed', 'in-form']);
  });

  // HL-34: only radios with the same, non-empty name are a group.
  it('counts radio buttons without a name one by one', () => {
    const root = page(`
      <input type="radio" data-name="one" />
      <input type="radio" data-name="two" checked />
      <input type="radio" name="" data-name="three" />
      <input type="radio" name="size" data-name="small" />
      <input type="radio" name="size" data-name="large" />
    `);

    expect(names(root)).toEqual(['one', 'two', 'three', 'small']);
  });

  it('does not count a disabled or hidden radio as its group', () => {
    const root = page(`
      <input type="radio" name="size" data-name="off" disabled checked />
      <input type="radio" name="size" data-name="first" />
      <input type="radio" name="size" data-name="second" />
    `);

    expect(names(root)).toEqual(['first']);
  });
});
