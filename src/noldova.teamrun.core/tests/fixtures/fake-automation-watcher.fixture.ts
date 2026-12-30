/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AutomationFindings, type AutomationEvent, type IAutomationWatcher } from "@noldova/teamrun.core";
import type { AutomationWatch } from "@noldova/teamrun.protocol";

export class FakeAutomationWatcher implements IAutomationWatcher {
  public events: readonly AutomationEvent[] = [];
  public failure: Error | null = null;
  public isRestarted: boolean = false;
  public isQuiet: boolean = false;
  public holdRead: ((signal: AbortSignal) => Promise<void>) | null = null;
  public readonly reads: string[] = [];

  public async readAsync(watch: AutomationWatch, cursor: string | null, signal: AbortSignal): Promise<AutomationFindings> {
    this.reads.push(`${watch.repository} ${cursor ?? "-"}`);
    const { events, isRestarted, failure } = this;
    const next = this.isQuiet ? cursor ?? "0" : String(this.reads.length);
    this.events = [];
    this.isRestarted = false;
    await this.holdRead?.(signal);
    if (failure instanceof Error)
      throw failure;
    return new AutomationFindings(events, next, isRestarted);
  }
}
