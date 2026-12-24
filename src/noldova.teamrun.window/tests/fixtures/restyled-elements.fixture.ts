/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import "@noldova/context.core";

import { Required } from "./required.fixture";

export class RestyledElements {
  public static isPrepared: boolean = false;

  private static readonly categories: string = "devtools.timeline,blink.user_timing";
  private static readonly pass: string = "UpdateLayoutTree";
  private static readonly readSize: number = 16_777_216;
  private static readonly steps: string[] = [];
  private static step: string = "nothing yet";
  private static since: number = 0;

  public static get progress(): string {
    return [...RestyledElements.steps, `waiting for ${RestyledElements.step} since ${RestyledElements.elapsed()} ms`].join(", ");
  }

  public static async prepareAsync(): Promise<void> {
    await RestyledElements.startAsync();
    await RestyledElements.endAsync();
    RestyledElements.isPrepared = true;
  }

  public static async countAsync(runAsync: () => Promise<unknown>): Promise<number> {
    const id = crypto.randomUUID();
    let events: readonly unknown[] = [];
    await RestyledElements.startAsync();
    try {
      RestyledElements.enter("the measured work");
      performance.mark(`start-${id}`);
      await runAsync();
      performance.mark(`end-${id}`);
    }
    finally {
      events = await RestyledElements.endAsync();
    }
    const markOf = (name: string): unknown => Required.of(events.find(t => RestyledElements.field(t, "name") === `${name}-${id}`));
    const start = markOf("start");
    const at = (event: unknown): number => Number(RestyledElements.field(event, "ts"));
    const last = at(markOf("end"));
    return events
      .filter(t => RestyledElements.field(t, "name") === RestyledElements.pass && at(t) >= at(start) && at(t) <= last
        && ["pid", "tid"].every(key => RestyledElements.field(t, key) === RestyledElements.field(start, key)))
      .reduce<number>((sum, t) => sum + Number(RestyledElements.field(RestyledElements.field(t, "args"), "elementCount") ?? 0), 0);
  }

  private static async startAsync(): Promise<void> {
    RestyledElements.steps.length = 0;
    RestyledElements.step = String.empty;
    RestyledElements.enter("the trace's start");
    await cdp().send("Tracing.start", { categories: RestyledElements.categories, transferMode: "ReturnAsStream" });
  }

  private static enter(step: string): void {
    if (RestyledElements.step.length > 0)
      RestyledElements.steps.push(`${RestyledElements.step} took ${RestyledElements.elapsed()} ms`);
    RestyledElements.step = step;
    RestyledElements.since = performance.now();
  }

  private static elapsed(): number {
    return Math.round(performance.now() - RestyledElements.since);
  }

  private static async endAsync(): Promise<readonly unknown[]> {
    const session = cdp();
    let complete: (stream: string) => void = () => undefined;
    const completed = new Promise<string>(resolve => complete = resolve);
    const finish = (payload: { readonly stream?: string }): void => complete(Required.of(payload.stream));
    session.on("Tracing.tracingComplete", finish);
    try {
      RestyledElements.enter("the trace's end");
      await session.send("Tracing.end");
      const handle = await completed;
      RestyledElements.enter("the trace's events");
      const parts: string[] = [];
      for (let isEnded = false; !isEnded;) {
        const read = await session.send("IO.read", { handle, size: RestyledElements.readSize });
        parts.push(read.data);
        isEnded = read.eof;
      }
      await session.send("IO.close", { handle });
      RestyledElements.enter("nothing more");
      const events = RestyledElements.field(JSON.parse(parts.join(String.empty)), "traceEvents");
      return Array.isArray(events) ? events : [];
    }
    finally {
      session.off("Tracing.tracingComplete", finish);
    }
  }

  private static field(value: unknown, key: string): unknown {
    return typeof value === "object" && !Object.isNull(value) && key in value ? Reflect.get(value, key) : undefined;
  }
}
