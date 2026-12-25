/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventChannel } from "@noldova/desktop.runtime";
import type { IEventListener, ILog } from "@noldova/teamrun.core";
import { type Event, EventName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { HeldRuntime } from "./held-runtime.js";
import { WireContent } from "./wire-content.js";

export class EventForwarder implements IEventListener {
  private readonly channels: ReadonlyMap<string, EventChannel>;
  private readonly log: ILog;
  private readonly held: HeldRuntime;

  public constructor(channels: ReadonlyMap<string, EventChannel>, log: ILog, held: HeldRuntime = new HeldRuntime()) {
    this.channels = channels;
    this.log = log;
    this.held = held;
  }

  public onEvent(event: Event): void {
    const channel = this.channels.get(event.name);
    if (!Object.isUndefined(channel))
      this.held.measure(event.name, () => this.publish(channel, event));
  }

  private publish(channel: EventChannel, event: Event): void {
    const payload = WireContent.eventOf(event.payload);
    const length = WireContent.lengthOf(payload);
    const limit = ProtocolResources.frameLength - Resources.frameMargin;
    if (length > limit) {
      this.log.write(Resources.formatEventTooLarge(event.name, length, limit));
      this.channels.get(EventName.StateInvalidated)?.publish(null);
      return;
    }
    channel.publish(payload);
  }
}
