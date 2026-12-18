import type { MemoryBudget } from './budget';
import { AbortError } from './errors';

type TypedConstructor<T> = { new (length: number): T; BYTES_PER_ELEMENT: number };
type Typed = Float64Array | Uint32Array | Int32Array | Uint8Array;

/** A typed array that grows by doubling. Growth is reserved from the budget before it is allocated. */
export class NumberList<T extends Typed> {
  data: T;
  length = 0;
  private reserved: number;

  constructor(
    private readonly Type: TypedConstructor<T>,
    private readonly budget?: MemoryBudget,
    private readonly what = 'a list',
    initial = 1 << 14,
  ) {
    this.reserved = initial * Type.BYTES_PER_ELEMENT;
    budget?.reserve(this.reserved, what);
    this.data = new Type(initial);
  }

  push(value: number) {
    if (this.length === this.data.length) this.grow(this.data.length * 2);
    this.data[this.length++] = value;
  }

  /** Removes the last value. */
  pop() {
    this.length--;
  }

  private grow(capacity: number) {
    const bytes = capacity * this.Type.BYTES_PER_ELEMENT;
    // The old array and the new one exist together while the values are copied.
    this.budget?.reserve(bytes, this.what);
    const next = new this.Type(capacity);
    (next as Uint8Array).set(this.data as Uint8Array);
    this.budget?.release(this.reserved);
    this.reserved = bytes;
    this.data = next;
  }

  /** An exact-size copy. The list should be dropped afterwards. */
  finish(): T {
    const bytes = this.length * this.Type.BYTES_PER_ELEMENT;
    this.budget?.reserve(bytes, this.what);
    const exact = (this.data as Uint8Array).slice(0, this.length) as unknown as T;
    this.budget?.release(this.reserved);
    this.reserved = 0;
    this.data = new this.Type(0);
    return exact;
  }

  /** Gives back what the list still holds, when it is abandoned part way. */
  discard() {
    this.budget?.release(this.reserved);
    this.reserved = 0;
  }
}

const waiting: Array<() => void> = [];
let channel: MessageChannel | null = null;

/** Lets the event loop run (messages, painting) without the clamp `setTimeout` has. */
export function yieldNow(): Promise<void> {
  if (typeof setImmediate === 'function') return new Promise((resolve) => setImmediate(resolve));
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => waiting.shift()?.();
  }
  const port = channel.port2;
  return new Promise((resolve) => {
    waiting.push(resolve);
    port.postMessage(0);
  });
}

/** Keeps long work in slices: call `await slicer.tick()` often, and it yields about every `sliceMs`. */
export class Slicer {
  private started = performance.now();
  constructor(
    private readonly signal?: AbortSignal,
    private readonly sliceMs = 12,
  ) {}

  throwIfAborted() {
    if (this.signal?.aborted) throw new AbortError();
  }

  async tick() {
    if (performance.now() - this.started <= this.sliceMs) return;
    this.throwIfAborted();
    await yieldNow();
    this.throwIfAborted();
    this.started = performance.now();
  }
}
