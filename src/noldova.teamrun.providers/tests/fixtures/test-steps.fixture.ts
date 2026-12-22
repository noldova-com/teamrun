/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Wait } from "./wait.fixture.js";

export class TestSteps {
  private readonly begun: number = performance.now();
  private readonly marks: string[] = [];
  private readonly times: Map<string, number> = new Map();
  private readonly events: Map<string, PromiseWithResolvers<void>> = new Map();
  private readonly detail: () => string;

  public constructor(detail: () => string) {
    this.detail = detail;
  }

  public get seen(): string {
    return `${JSON.stringify(this.marks)} ${this.detail()}`;
  }

  public mark(what: string, note: string = String.empty): void {
    const now = Math.round(performance.now() - this.begun);
    this.marks.push(`${String(now)} ms ${what}${note}`);
    if (!this.times.has(what))
      this.times.set(what, now);
    this.eventOf(what).resolve();
  }

  public between(first: string, second: string): string {
    const [from, to] = [this.times.get(first), this.times.get(second)];
    return Object.isUndefined(from) || Object.isUndefined(to) ? "never" : `${String(to - from)} ms`;
  }

  public async withinAsync<T>(name: string, work: Promise<T>, limit: number): Promise<T> {
    this.mark(name);
    const failed = work.catch((error: unknown) => {
      throw new Error(`${name} failed: ${String(error)} ${this.seen}`, { cause: error });
    });
    const done = await Wait.within(failed, limit, () => `${name} had not ended after ${String(limit)} ms: ${this.seen}`);
    this.mark(`${name} ended`);
    return done;
  }

  public async reachAsync(what: string, during: Promise<unknown>, limit: number): Promise<void> {
    const early = during.then(ended => {
      throw new Error(`the turn ended before it: ${JSON.stringify(ended)}`);
    });
    await this.withinAsync(`the wait for ${what}`, Promise.race([this.eventOf(what).promise, early]), limit);
  }

  private eventOf(what: string): PromiseWithResolvers<void> {
    const event = this.events.get(what) ?? Promise.withResolvers<void>();
    this.events.set(what, event);
    return event;
  }
}
