// Reads one JSON record and keeps every number as the text it was written as, so 12345678901234567890.123456789
// is not rounded on the way in. Objects have no prototype, so a key called __proto__ is only a key.

export class Num {
  constructor(readonly text: string) {}
  toString() {
    return this.text;
  }
}

export type JsonValue = string | boolean | null | Num | JsonValue[] | { [key: string]: JsonValue };

export interface ParseLimits {
  maxDepth?: number;
  maxNumberDigits?: number;
}

export class JsonSyntaxError extends SyntaxError {
  constructor(
    message: string,
    readonly code: 'syntax' | 'depth' | 'number',
  ) {
    super(message);
  }
}

export function parseRecord(text: string, limits: ParseLimits = {}): JsonValue {
  const maxDepth = limits.maxDepth ?? 64;
  const maxDigits = limits.maxNumberDigits ?? 1000;
  const n = text.length;
  let i = 0;

  const skip = () => {
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 10 || c === 13 || c === 9) i++;
      else break;
    }
  };
  const fail = (message: string): never => {
    throw new JsonSyntaxError(`${message} at ${i}`, 'syntax');
  };

  function string(): string {
    const start = i;
    i++;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 34) {
        i++;
        return JSON.parse(text.slice(start, i)) as string; // validates escapes and control characters
      }
      i += c === 92 ? 2 : 1;
    }
    return fail('unterminated string');
  }

  function digits() {
    const start = i;
    while (i < n && text.charCodeAt(i) >= 48 && text.charCodeAt(i) <= 57) i++;
    if (i === start) fail('digit expected');
  }

  function number(): Num {
    const start = i;
    if (text[i] === '-') i++;
    if (text[i] === '0') i++;
    else digits();
    if (text[i] === '.') {
      i++;
      digits();
    }
    if (text[i] === 'e' || text[i] === 'E') {
      i++;
      if (text[i] === '+' || text[i] === '-') i++;
      digits();
    }
    const written = text.slice(start, i);
    // Only a long number needs its digits counted.
    if (written.length > maxDigits && written.replace(/[^0-9]/g, '').length > maxDigits) {
      throw new JsonSyntaxError(`a number longer than ${maxDigits} digits at ${start}`, 'number');
    }
    return new Num(written);
  }

  function value(depth: number): JsonValue {
    skip();
    if (i >= n) fail('unexpected end');
    const c = text[i]!;
    if (c === '{') {
      if (depth >= maxDepth) throw new JsonSyntaxError(`nested deeper than ${maxDepth}`, 'depth');
      i++;
      const object: { [key: string]: JsonValue } = Object.create(null);
      skip();
      if (text[i] === '}') {
        i++;
        return object;
      }
      for (;;) {
        skip();
        if (text[i] !== '"') fail('key expected');
        const key = string();
        skip();
        if (text[i] !== ':') fail('colon expected');
        i++;
        object[key] = value(depth + 1);
        skip();
        if (text[i] === ',') i++;
        else if (text[i] === '}') {
          i++;
          return object;
        } else fail('comma or brace expected');
      }
    }
    if (c === '[') {
      if (depth >= maxDepth) throw new JsonSyntaxError(`nested deeper than ${maxDepth}`, 'depth');
      i++;
      const array: JsonValue[] = [];
      skip();
      if (text[i] === ']') {
        i++;
        return array;
      }
      for (;;) {
        array.push(value(depth + 1));
        skip();
        if (text[i] === ',') i++;
        else if (text[i] === ']') {
          i++;
          return array;
        } else fail('comma or bracket expected');
      }
    }
    if (c === '"') return string();
    if (c === 't' && text.startsWith('true', i)) return ((i += 4), true);
    if (c === 'f' && text.startsWith('false', i)) return ((i += 5), false);
    if (c === 'n' && text.startsWith('null', i)) return ((i += 4), null);
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    return fail('unexpected character');
  }

  const result = value(0);
  skip();
  if (i < n) fail('unexpected data after the value');
  return result;
}

/** The text a cell shows: strings as they are, numbers as written, `null` as empty, and anything nested as JSON. */
export function valueText(value: JsonValue | undefined): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Num) return value.text;
  return stringify(value);
}

function stringify(value: JsonValue): string {
  if (value === null) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof Num) return value.text;
  if (Array.isArray(value)) return `[${value.map(stringify).join(',')}]`;
  return `{${Object.keys(value)
    .map((key) => `${JSON.stringify(key)}:${stringify(value[key]!)}`)
    .join(',')}}`;
}
