/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Event, EventName } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ISecretWait } from "../../interfaces/i-secret-wait.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";
import { ModelListWait } from "./model-list-wait.js";

export class ModelListWaits {
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly waits: Map<string, number> = new Map();

  public constructor(events: IEventSink, timer: ITimer = new NodeTimer()) {
    this.events = events;
    this.timer = timer;
  }

  public list(): readonly string[] {
    return [...this.waits.keys()];
  }

  public waitOf(providerId: string): ISecretWait {
    return new ModelListWait(read => void this.followAsync(providerId, read));
  }

  private async followAsync(providerId: string, read: Promise<unknown>): Promise<void> {
    const answered = new AbortController();
    const end = (): void => answered.abort();
    void read.then(end, end);
    try {
      await this.timer.delayAsync(Resources.secretWaitDelay, answered.signal);
    }
    catch {
      return;
    }
    this.count(providerId, 1);
    await Promise.allSettled([read]);
    this.count(providerId, -1);
  }

  private count(providerId: string, change: number): void {
    const before = this.waits.get(providerId) ?? 0;
    const after = before + change;
    if (after === 0)
      this.waits.delete(providerId);
    else
      this.waits.set(providerId, after);
    if (before === 0 || after === 0)
      this.events.publish(new Event(EventName.ModelListWaitsChanged, [...this.list()]));
  }
}
