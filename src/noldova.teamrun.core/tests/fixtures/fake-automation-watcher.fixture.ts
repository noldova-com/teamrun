/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AutomationCheck, AutomationFindings, AutomationOrigin, AutomationPlace, type AutomationEvent, type IAutomationWatcher } from "@noldova/teamrun.core";
import type { AutomationWatch } from "@noldova/teamrun.protocol";

export class FakeAutomationWatcher implements IAutomationWatcher {
  public events: readonly AutomationEvent[] = [];
  public failure: Error | null = null;
  public place: AutomationPlace = AutomationPlace.Same;
  public origin: AutomationOrigin = new AutomationOrigin("repository-1", "account-1");
  public isQuiet: boolean = false;
  public holdRead: ((signal: AbortSignal) => Promise<void>) | null = null;
  public checkFailure: Error | null = null;
  public checkPlace: AutomationPlace = AutomationPlace.Same;
  public strangers: readonly string[] = [];
  public holdCheck: ((signal: AbortSignal) => Promise<void>) | null = null;
  public readonly reads: string[] = [];
  public readonly checks: string[] = [];

  public async readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings> {
    this.reads.push(`${watch.repository} ${cursor ?? "-"}`);
    const { events, place, origin, failure } = this;
    const next = this.isQuiet ? cursor ?? "0" : String(this.reads.length);
    this.events = [];
    this.place = AutomationPlace.Same;
    await this.holdRead?.(signal);
    if (failure instanceof Error)
      throw failure;
    return new AutomationFindings(events, next, place, origin);
  }

  public async checkAsync(watch: AutomationWatch, origin: AutomationOrigin, actorIds: readonly string[], signal: AbortSignal): Promise<AutomationCheck> {
    this.checks.push(`${watch.repository} ${origin.repositoryId} ${origin.accountId} ${actorIds.join("+")}`);
    const { checkFailure, checkPlace, strangers } = this;
    await this.holdCheck?.(signal);
    if (checkFailure instanceof Error)
      throw checkFailure;
    return new AutomationCheck(checkPlace, checkPlace === AutomationPlace.Same ? actorIds.filter(t => !strangers.includes(t)) : []);
  }
}
