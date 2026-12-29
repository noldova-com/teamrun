/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { Provider } from "@noldova/teamrun.protocol";

export class PlanReads {
  private readonly read: (provider: Provider, isAgain: boolean) => Promise<void>;
  private readonly readAt: Map<string, number> = new Map();
  private readonly waiting: Map<string, Promise<void>> = new Map();
  private readonly runs: Map<string, Promise<void>> = new Map();
  private readonly accounts: Map<string, number> = new Map();
  private last: Promise<void> | null = null;

  public constructor(read: (provider: Provider, isAgain: boolean) => Promise<void>) {
    this.read = read;
  }

  public readOnce(provider: Provider, now: number): void {
    if (this.waiting.has(provider.id))
      return;
    if (!this.readAt.has(provider.id))
      this.note(provider.id, now);
    void this.run(provider, false);
  }

  public readIfOlder(provider: Provider, now: number, milliseconds: number): boolean {
    const readAt = this.readAt.get(provider.id);
    const isOlder = Object.isUndefined(readAt) || now - readAt >= milliseconds;
    if (isOlder)
      void this.readAgain(provider, now);
    return isOlder;
  }

  public readAgain(provider: Provider, now: number): Promise<void> {
    this.note(provider.id, now);
    return this.waiting.get(provider.id) ?? this.queue(provider);
  }

  public accountOf(providerId: string): number {
    return this.accounts.get(providerId) ?? 0;
  }

  public changeAccount(providerId: string): void {
    this.accounts.set(providerId, this.accountOf(providerId) + 1);
  }

  public async whenRead(providerId: string): Promise<void> {
    await Promise.allSettled([this.waiting.get(providerId)]);
    await this.runs.get(providerId);
  }

  public note(providerId: string, now: number): void {
    this.readAt.set(providerId, now);
  }

  private run(provider: Provider, isAgain: boolean): Promise<void> {
    const read = this.read(provider, isAgain);
    const ended: Promise<void> = Promise.allSettled([this.runs.get(provider.id), read]).then(() => {
      if (this.runs.get(provider.id) === ended)
        this.runs.delete(provider.id);
    });
    this.runs.set(provider.id, ended);
    return read;
  }

  private queue(provider: Provider): Promise<void> {
    const before = this.last;
    const read = Object.isNull(before) ? this.run(provider, true) : Promise.allSettled([before]).then(() => {
      this.waiting.delete(provider.id);
      return this.run(provider, true);
    });
    if (!Object.isNull(before))
      this.waiting.set(provider.id, read);
    this.last = read;
    void Promise.allSettled([read]).then(() => {
      if (this.last === read)
        this.last = null;
    });
    return read;
  }
}
