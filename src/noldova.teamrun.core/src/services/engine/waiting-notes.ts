/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SteerOutcome } from "../../enums/steer-outcome.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { ReplyWork } from "../../models/reply-work.js";
import { TurnSteer } from "../../models/turn-steer.js";
import { WaitingSender } from "../../models/waiting-sender.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplyRun } from "./reply-run.js";
import type { TurnState } from "./turn-state.js";
import type { UrgentSends } from "./urgent-sends.js";
import type { WaitingSends } from "./waiting-sends.js";

export class WaitingNotes {
  private readonly registry: ProviderKindRegistry;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly track: IEngineCallbacks["track"];
  private readonly waitingSends: WaitingSends;
  private readonly urgentSends: UrgentSends;
  private readonly timer: ITimer;
  private readonly offering: Set<ReplyWork> = new Set();
  private readonly looks: WeakMap<ReplyWork, number> = new WeakMap();
  private readonly given: WeakMap<ReplyWork, number> = new WeakMap();
  private noted: ReadonlyMap<string, number> = new Map();

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, waitingSends: WaitingSends, urgentSends: UrgentSends,
    timer: ITimer) {
    this.registry = services.registry;
    this.log = services.log;
    this.state = state;
    this.track = callbacks.track;
    this.waitingSends = waitingSends;
    this.urgentSends = urgentSends;
    this.timer = timer;
  }

  public offer(reader: ReplyWork): void {
    const run = this.state.replyRuns.get(reader);
    if (Object.isUndefined(run) || this.state.closing || this.offering.has(reader) || !run.isSteerable || !run.usesTool
      || this.timer.now() < (this.looks.get(reader) ?? 0) || this.registry.get(run.requested.kind).takesNotes !== true)
      return;
    this.offering.add(reader);
    const { chatId } = reader.message;
    this.track(chatId, this.offerAsync(reader, run)
      .catch((error: unknown) => this.log?.write(Resources.formatWaitingNoteFailed(chatId, Resources.formatFailureKind(error))))
      .finally(() => this.offering.delete(reader)));
  }

  private async offerAsync(reader: ReplyWork, run: ReplyRun): Promise<void> {
    const now = this.timer.now();
    this.looks.set(reader, now + Resources.waitingNoteLook);
    const queued = await this.waitingSends.queuedForAsync(reader.message);
    const others = this.urgentSends.waitingFor(reader);
    if (this.waitingSends.isSteering(reader.message.chatId) || others.some(t => this.urgentSends.isOnItsWay(t)))
      return;
    const waiting = [...queued.map(t => new WaitingSender(t.id, null, Date.parse(t.createdAt))),
      ...others.map(t => WaitingSender.of(t.trigger))]
      .filter(t => now - t.since >= Resources.waitingNoteAge)
      .toSorted((t, u) => Number(Object.isNull(u.name)) - Number(Object.isNull(t.name)) || t.since - u.since);
    const isDue = waiting.some(t => now - (this.noted.get(t.id) ?? Number.NEGATIVE_INFINITY) >= Resources.waitingNoteRepeat);
    if (!isDue || now - (this.given.get(reader) ?? Number.NEGATIVE_INFINITY) < Resources.waitingNotePause)
      return;
    const hasTool = this.state.sessions.some(t => t.run === run);
    const outcome = await run.steer(new TurnSteer(Resources.formatWaitingNote(waiting, hasTool, new Date(now)), [], false, true), () => run.usesTool);
    if (outcome === SteerOutcome.Held)
      this.looks.delete(reader);
    if (outcome === SteerOutcome.Held || outcome === SteerOutcome.Refused)
      return;
    this.given.set(reader, now);
    this.noted = new Map([...[...this.noted].filter(([, at]) => now - at < Resources.waitingNoteRepeat), ...waiting.map((t): [string, number] => [t.id, now])]);
  }
}
