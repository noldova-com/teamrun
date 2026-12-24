/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate as nextTurnOfLoop } from "node:timers/promises";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import "@noldova/context.core";
import type { IProviderAdapter, TurnRequest, TurnResult } from "@noldova/teamrun.core";

import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";

export class FinishedReplies {
  private static readonly COLLECTIONS: number = 50;

  private readonly listeners: WeakRef<RecordingTurnListener>[] = [];
  private readonly collect: () => void;

  public constructor() {
    setFlagsFromString("--expose-gc");
    this.collect = runInNewContext("gc");
  }

  public async runAsync(adapter: IProviderAdapter, request: TurnRequest): Promise<TurnResult> {
    const listener = new RecordingTurnListener();
    this.listeners.push(new WeakRef(listener));
    return await adapter.runTurn(request, listener, new AbortController().signal);
  }

  public async stopTaskOfAsync(reply: number): Promise<number> {
    const listener = this.listeners[reply - 1]?.deref();
    await listener?.untilAsync(() => listener.taskStarts.length === 1);
    await listener?.taskStarts[0]?.stop();
    await listener?.untilAsync(() => listener.taskEnds.length === 1);
    return listener?.taskEnds.length ?? 0;
  }

  public async reachableAsync(expected: string): Promise<string> {
    let reachable = this.reachable;
    for (let i = 0; i < FinishedReplies.COLLECTIONS && reachable !== expected; i++) {
      await nextTurnOfLoop();
      this.collect();
      reachable = this.reachable;
    }
    return reachable;
  }

  private get reachable(): string {
    return this.listeners.flatMap((t, index) => Object.isUndefined(t.deref()) ? [] : [index + 1]).join();
  }
}
