/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../src/resources";
import { HistoryReadQueue } from "../../../src/app/models/history-read-queue";

describe("HistoryReadQueue", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));

  afterEach(() => vi.useRealTimers());

  it("runs two reads at a time, the middle one of those waiting first, and drops the ones whose place was left while they waited", async () => {
    const queue = new HistoryReadQueue();
    const started: number[] = [];
    const gates = new Map<number, () => void>();
    const left = new AbortController();
    const read = (start: number, abort: AbortSignal = new AbortController().signal): Promise<number> => queue.runAsync(start, abort, () => {
      started.push(start);
      return new Promise<number>(resolve => gates.set(start, () => resolve(start)));
    });

    const reads = Promise.allSettled([read(0, left.signal), read(50), read(100), read(150)]);
    await vi.advanceTimersByTimeAsync(0);
    const first = [...started];
    left.abort();
    gates.get(50)?.();
    await vi.advanceTimersByTimeAsync(0);
    const second = [...started];
    gates.get(100)?.();
    gates.get(150)?.();
    const outcomes = await reads;

    expect([Resources.historyReadsAtOnce, first, second]).toEqual([2, [100, 50], [100, 50, 150]]);
    expect(outcomes.map(t => t.status === "fulfilled" ? t.value : t.reason instanceof DOMException ? t.reason.name : "other"))
      .toEqual(["AbortError", 50, 100, 150]);
  });

  it("runs the read that holds the message asked for first, then the middle one of the others", async () => {
    const queue = new HistoryReadQueue();
    const started: number[] = [];

    await Promise.all([0, 50, 100, 150].map(start =>
      queue.runAsync(start, new AbortController().signal, () => Promise.resolve(started.push(start)), () => start === 0)));

    expect(started).toEqual([0, 100, 150, 50]);
  });

  it("starts the next read as soon as a running read's place is left, without waiting for its answer", async () => {
    const queue = new HistoryReadQueue();
    const left = new AbortController();
    const started: number[] = [];

    void queue.runAsync(0, left.signal, () => new Promise<number>(() => started.push(0)));
    void queue.runAsync(25, new AbortController().signal, () => new Promise<number>(() => started.push(25)));
    await vi.advanceTimersByTimeAsync(0);
    const next = queue.runAsync(50, new AbortController().signal, () => Promise.resolve(started.push(50)));
    await vi.advanceTimersByTimeAsync(0);
    const before = [...started];
    left.abort();

    expect([before, await next, started]).toEqual([[25, 0], 3, [25, 0, 50]]);
  });

  it("lets the next read start once the running ones have taken longer than their patience, and still gives the slow ones their answers", async () => {
    const queue = new HistoryReadQueue();
    const started: number[] = [];
    const gates = new Map<number, () => void>();
    const read = (start: number): Promise<number> => queue.runAsync(start, new AbortController().signal, () => {
      started.push(start);
      return new Promise<number>(resolve => gates.set(start, () => resolve(start)));
    });

    const slow = Promise.all([read(0), read(25)]);
    await vi.advanceTimersByTimeAsync(0);
    const next = read(50);
    await vi.advanceTimersByTimeAsync(Resources.historyReadPatienceMilliseconds - 1);
    const waited = [...started];
    await vi.advanceTimersByTimeAsync(1);
    for (const start of [0, 25, 50])
      gates.get(start)?.();

    expect([waited, started, await slow, await next]).toEqual([[25, 0], [25, 0, 50], [0, 25], 50]);
  });

  it("starts the next read after one fails, and never starts one whose place was left before its turn", async () => {
    const queue = new HistoryReadQueue();
    const started: number[] = [];
    const left = new AbortController();
    left.abort();

    const failed = queue.runAsync(0, new AbortController().signal, () => Promise.reject(new Error("Busy.")));
    const dropped = queue.runAsync(50, left.signal, () => Promise.resolve(started.push(50)));

    await expect(failed).rejects.toThrow("Busy.");
    await expect(dropped).rejects.toMatchObject({ name: "AbortError" });
    expect([started, await queue.runAsync(100, new AbortController().signal, () => Promise.resolve(100))]).toEqual([[], 100]);
  });
});
