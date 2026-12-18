import { describe, expect, it } from 'vitest';
import { FormPathError, getIn, isEqual, isIndex, parsePath, requirePath, setIn } from './formPath';

describe('parsePath', () => {
  it('splits on dots', () => {
    expect(parsePath('a.b.0.c')).toEqual(['a', 'b', '0', 'c']);
    expect(parsePath('name')).toEqual(['name']);
  });

  it('refuses paths that could reach into object prototypes', () => {
    for (const path of ['__proto__', '__proto__.x', 'a.__proto__.x', 'constructor.prototype.x', 'a.constructor', 'prototype']) {
      expect(parsePath(path), path).toBeUndefined();
    }
  });

  it('refuses empty segments, empty paths and non-strings', () => {
    for (const path of ['', '.', 'a.', '.a', 'a..b']) expect(parsePath(path), path).toBeUndefined();
    expect(parsePath(undefined as never)).toBeUndefined();
    expect(parsePath(5 as never)).toBeUndefined();
  });

  it('refuses a path that is too long or too deep', () => {
    expect(parsePath('a'.repeat(512))).toBeDefined();
    expect(parsePath('a'.repeat(513))).toBeUndefined();
    expect(parsePath(Array(32).fill('a').join('.'))).toBeDefined();
    expect(parsePath(Array(33).fill('a').join('.'))).toBeUndefined();
  });

  it('requirePath throws a FormPathError for a refused path', () => {
    expect(() => requirePath('__proto__.x')).toThrow(FormPathError);
    expect(requirePath('a.b')).toEqual(['a', 'b']);
  });
});

describe('isIndex', () => {
  it('accepts plain non-negative integers only', () => {
    for (const ok of ['0', '1', '42', '999999999']) expect(isIndex(ok), ok).toBe(true);
    for (const no of ['', '-1', '01', '1.5', 'a', '1e3', '9999999999']) expect(isIndex(no), no).toBe(false);
  });
});

describe('getIn', () => {
  const root = { a: { b: [{ c: 1 }, { c: 2 }] }, flag: false };

  it('reads nested values', () => {
    expect(getIn(root, ['a', 'b', '1', 'c'])).toBe(2);
    expect(getIn(root, ['flag'])).toBe(false);
    expect(getIn(root, [])).toBe(root);
  });

  it('gives undefined for anything missing', () => {
    expect(getIn(root, ['x', 'y'])).toBeUndefined();
    expect(getIn(root, ['a', 'b', '5', 'c'])).toBeUndefined();
    expect(getIn(root, ['a', 'b', 'length'])).toBeUndefined(); // lists answer to indexes only
    expect(getIn(root, ['flag', 'x'])).toBeUndefined();
    expect(getIn(null, ['x'])).toBeUndefined();
  });

  it('never reads inherited properties', () => {
    expect(getIn({}, ['toString'])).toBeUndefined();
    expect(getIn({}, ['hasOwnProperty'])).toBeUndefined();
  });
});

describe('setIn', () => {
  it('returns a copy and leaves the original alone', () => {
    const root = { a: { b: 1, keep: [1, 2] }, other: { x: 1 } };
    const next = setIn(root, ['a', 'b'], 2);
    expect(next).toEqual({ a: { b: 2, keep: [1, 2] }, other: { x: 1 } });
    expect(root.a.b).toBe(1);
    expect(next.other).toBe(root.other); // untouched branches are shared
    expect(next.a.keep).toBe(root.a.keep);
  });

  it('writes into lists by index and can add the next item', () => {
    const root = { items: [{ n: 1 }] };
    expect(setIn(root, ['items', '0', 'n'], 9).items).toEqual([{ n: 9 }]);
    expect(setIn(root, ['items', '1'], { n: 2 }).items).toEqual([{ n: 1 }, { n: 2 }]);
    expect(root.items).toEqual([{ n: 1 }]);
  });

  it('creates containers that are missing: a list for a number, an object for a word', () => {
    expect(setIn({}, ['a', '0', 'b'], 1)).toEqual({ a: [{ b: 1 }] });
    expect(setIn({}, ['a', 'b'], 1)).toEqual({ a: { b: 1 } });
  });

  it('replaces the root when the path is empty', () => {
    expect(setIn({ a: 1 }, [], { b: 2 } as never)).toEqual({ b: 2 });
  });

  it('refuses to leave a hole in a list, or to write where it cannot', () => {
    expect(() => setIn({ items: [] }, ['items', '3'], 1)).toThrow(FormPathError);
    expect(() => setIn({ a: 5 }, ['a', 'b'], 1)).toThrow(FormPathError);
    expect(() => setIn({ items: [1] }, ['items', 'x'], 1)).toThrow(FormPathError);
    expect(() => setIn({ d: new Date(0) }, ['d', 'x'], 1)).toThrow(FormPathError);
  });

  it('cannot be used to change an object prototype', () => {
    expect(() => requirePath('__proto__.polluted')).toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // Even a segment list that skipped the parser is only ever an own property of a copy.
    const next = setIn({}, ['safe'], 1);
    expect(Object.getPrototypeOf(next)).toBe(Object.prototype);
  });
});

describe('isEqual', () => {
  it('compares plain data by content', () => {
    expect(isEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(isEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(isEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(isEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(isEqual([1], { 0: 1 })).toBe(false);
  });

  it('compares dates by time, primitives by Object.is, and other objects by identity', () => {
    expect(isEqual(new Date(5), new Date(5))).toBe(true);
    expect(isEqual(new Date(5), new Date(6))).toBe(false);
    expect(isEqual(NaN, NaN)).toBe(true);
    expect(isEqual(0, -0)).toBe(false);
    expect(isEqual(null, undefined)).toBe(false);
    const file = new Blob(['x']);
    expect(isEqual(file, file)).toBe(true);
    expect(isEqual(new Blob(['x']), new Blob(['x']))).toBe(false);
  });
});
