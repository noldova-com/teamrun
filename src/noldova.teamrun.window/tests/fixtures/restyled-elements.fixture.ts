/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import type { TestContext } from "vitest";
import { cdp } from "vitest/browser";

import "@noldova/context.core";

import { Required } from "./required.fixture";

export class RestyledElements {
  private static readonly categories: string = "devtools.timeline,blink.user_timing";
  private static readonly pass: string = "UpdateLayoutTree";
  private readonly works: Map<string, string> = new Map();
  private readonly steps: string[] = [];
  private step: string = "nothing yet";
  private since: number = 0;

  public get progress(): string {
    return [...this.steps, `waiting for ${this.step} since ${this.elapsed()} ms`].join(", ");
  }

  public async workAsync(name: string, runAsync: () => Promise<unknown>): Promise<void> {
    const id = crypto.randomUUID();
    this.works.set(name, id);
    this.enter(`the work "${name}"`);
    performance.mark(`start-${id}`);
    await runAsync();
    performance.mark(`end-${id}`);
    this.enter("what follows the work");
  }

  public async countAsync({ onTestFailed, onTestFinished }: TestContext, runAsync: () => Promise<void>): Promise<ReadonlyMap<string, number>> {
    onTestFailed(() => console.error(`Counting the restyled elements: ${this.progress}.`));
    this.enter("the trace's start");
    const started = cdp().send("Tracing.start", { categories: RestyledElements.categories, transferMode: "ReportEvents" });
    let ended: Promise<readonly unknown[]> | null = null;
    const endOnceAsync = (): Promise<readonly unknown[]> => ended ??= started.then(() => this.endAsync());
    onTestFinished(async () => {
      await endOnceAsync();
    });
    await started;
    this.enter("the work's preparation");
    try {
      await runAsync();
    }
    finally {
      await endOnceAsync();
    }
    const events = await endOnceAsync();
    return new Map([...this.works].map(([name, id]) => [name, this.restyledIn(events, id)]));
  }

  private restyledIn(events: readonly unknown[], id: string): number {
    const markOf = (name: string): unknown => Required.of(events.find(t => RestyledElements.field(t, "name") === `${name}-${id}`));
    const start = markOf("start");
    const at = (event: unknown): number => Number(RestyledElements.field(event, "ts"));
    const last = at(markOf("end"));
    return events
      .filter(t => RestyledElements.field(t, "name") === RestyledElements.pass && at(t) >= at(start) && at(t) <= last
        && ["pid", "tid"].every(key => RestyledElements.field(t, key) === RestyledElements.field(start, key)))
      .reduce<number>((sum, t) => sum + Number(RestyledElements.field(RestyledElements.field(t, "args"), "elementCount") ?? 0), 0);
  }

  private enter(step: string): void {
    if (this.since > 0)
      this.steps.push(`${this.step} took ${this.elapsed()} ms`);
    this.step = step;
    this.since = performance.now();
  }

  private elapsed(): number {
    return Math.round(performance.now() - this.since);
  }

  private async endAsync(): Promise<readonly unknown[]> {
    const session = cdp();
    const events: unknown[] = [];
    let complete: (isLossy: boolean) => void = () => undefined;
    const completed = new Promise<boolean>(resolve => complete = resolve);
    const collect = (payload: { readonly value: readonly unknown[] }): void => {
      for (const event of payload.value)
        events.push(event);
    };
    const finish = (payload: { readonly dataLossOccurred: boolean }): void => complete(payload.dataLossOccurred);
    session.on("Tracing.dataCollected", collect);
    session.on("Tracing.tracingComplete", finish);
    try {
      this.enter("the trace's end");
      await session.send("Tracing.end");
      this.enter("the trace's events");
      const isLossy = await completed;
      this.enter("nothing more");
      if (isLossy)
        throw new Error("The browser lost some of the trace's events, so its restyled elements can't be counted.");
      return events;
    }
    finally {
      session.off("Tracing.dataCollected", collect);
      session.off("Tracing.tracingComplete", finish);
    }
  }

  private static field(value: unknown, key: string): unknown {
    return typeof value === "object" && !Object.isNull(value) && key in value ? Reflect.get(value, key) : undefined;
  }
}
