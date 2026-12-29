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
  private readonly waiting: Map<string, Provider> = new Map();
  private readonly runs: Map<string, Promise<void>> = new Map();
  private reading: Promise<void> | null = null;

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

  public async readAgain(provider: Provider, now: number): Promise<void> {
    this.note(provider.id, now);
    this.waiting.set(provider.id, provider);
    this.reading ??= this.readWaiting();
    await this.reading;
  }

  public async whenRead(providerId: string): Promise<void> {
    if (this.waiting.has(providerId))
      await this.reading;
    await this.runs.get(providerId);
  }

  public note(providerId: string, now: number): void {
    this.readAt.set(providerId, now);
  }

  private async run(provider: Provider, isAgain: boolean): Promise<void> {
    const read = this.read(provider, isAgain);
    const ended: Promise<void> = Promise.allSettled([this.runs.get(provider.id), read]).then(() => {
      if (this.runs.get(provider.id) === ended)
        this.runs.delete(provider.id);
    });
    this.runs.set(provider.id, ended);
    await read;
  }

  private async readWaiting(): Promise<void> {
    try {
      for (const [id, provider] of this.waiting) {
        this.waiting.delete(id);
        await this.run(provider, true);
      }
    }
    finally {
      this.reading = null;
    }
  }
}
