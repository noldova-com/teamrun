/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Event, EventName, type ModelListSource } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ISecretWait } from "../../interfaces/i-secret-wait.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";
import { ModelListWait } from "./model-list-wait.js";

export class ModelListWaits {
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly waits: ModelListSource[] = [];

  public constructor(events: IEventSink, timer: ITimer = new NodeTimer()) {
    this.events = events;
    this.timer = timer;
  }

  public list(): readonly ModelListSource[] {
    return [...new Map(this.waits.map(t => [t.key, t])).values()];
  }

  public waitOf(source: ModelListSource): ISecretWait {
    return new ModelListWait(read => void this.followAsync(source, read));
  }

  private async followAsync(source: ModelListSource, read: Promise<unknown>): Promise<void> {
    const answered = new AbortController();
    const end = (): void => answered.abort();
    void read.then(end, end);
    try {
      await this.timer.delayAsync(Resources.secretWaitDelay, answered.signal);
    }
    catch {
      return;
    }
    this.change(() => this.waits.push(source));
    await Promise.allSettled([read]);
    this.change(() => this.waits.splice(this.waits.indexOf(source), 1));
  }

  private change(apply: () => unknown): void {
    const before = this.list().length;
    apply();
    const listed = this.list();
    if (listed.length !== before)
      this.events.publish(new Event(EventName.ModelListWaitsChanged, listed.map(t => t.toJson())));
  }
}
