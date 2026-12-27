/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class TailBuffer {
  private readonly maximumCount: number;
  private readonly chunks: string[] = [];
  private readonly readers: Set<() => void> = new Set();

  public constructor(maximumCount: number) {
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(maximumCount, Resources.maximumCountParameterName);

    this.maximumCount = maximumCount;
  }

  public get isEmpty(): boolean {
    return this.chunks.length === 0;
  }

  public push(chunk: string): void {
    this.chunks.push(chunk);
    if (this.chunks.length > this.maximumCount)
      this.chunks.shift();
    for (const read of this.readers)
      read();
  }

  public async holdsAsync(pattern: RegExp, limit: number, signal: AbortSignal): Promise<boolean> {
    if (pattern.test(this.toString()) || signal.aborted)
      return pattern.test(this.toString());
    const ended = Promise.withResolvers<void>();
    const end = (): void => ended.resolve();
    const read = (): void => {
      if (pattern.test(this.toString()))
        end();
    };
    const timer = setTimeout(end, limit);
    this.readers.add(read);
    signal.addEventListener(Resources.abortEvent, end, { once: true });
    await ended.promise;
    clearTimeout(timer);
    this.readers.delete(read);
    signal.removeEventListener(Resources.abortEvent, end);
    return pattern.test(this.toString());
  }

  public toString(): string {
    return this.chunks.join(String.empty);
  }
}
