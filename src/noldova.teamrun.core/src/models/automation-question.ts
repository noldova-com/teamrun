/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { AutomationWatch } from "@noldova/teamrun.protocol";

import type { AutomationEvent } from "./automation-event.js";
import type { AutomationOrigin } from "./automation-origin.js";
import type { StoredAutomation } from "./stored-automation.js";

export class AutomationQuestion {
  public readonly automation: StoredAutomation;
  public readonly watch: AutomationWatch;
  public readonly origin: AutomationOrigin;
  public readonly askedAt: number;
  public readonly stopped: AbortSignal;
  private readonly keys: ReadonlySet<string>;
  private readonly firstKeys: ReadonlySet<string>;

  public constructor(automation: StoredAutomation, watch: AutomationWatch, origin: AutomationOrigin, askedAt: number, stopped: AbortSignal) {
    this.automation = automation;
    this.watch = watch;
    this.origin = origin;
    this.askedAt = askedAt;
    this.stopped = stopped;
    this.keys = new Set(automation.events.map(t => t.key));
    this.firstKeys = new Set(automation.events.filter(t => Object.isNull(t.waitsSince)).map(t => t.key));
  }

  public get isFirst(): boolean {
    return this.firstKeys.size > 0;
  }

  public get actorIds(): readonly string[] {
    return [...new Set(this.automation.events.map(t => t.actorId))];
  }

  public get asked(): StoredAutomation {
    return this.automation.with({ events: this.automation.events.map(t => t.waiting(this.askedAt)) });
  }

  public isAbout(automation: StoredAutomation): boolean {
    return automation.watchKey === this.automation.watchKey;
  }

  public includes(event: AutomationEvent): boolean {
    return this.keys.has(event.key);
  }

  public withdrawnFrom(automation: StoredAutomation): StoredAutomation {
    return automation.with({ events: automation.events.map(t => this.firstKeys.has(t.key) ? t.answered() : t) });
  }
}
