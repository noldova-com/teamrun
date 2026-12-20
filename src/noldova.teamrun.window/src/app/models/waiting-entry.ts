/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { WorkEntry } from "./work-entry";

export class WaitingEntry {
  public constructor(public readonly entry: WorkEntry, public readonly reply: Message, public readonly others: readonly WorkEntry[] = []) {
  }

  public get entries(): readonly WorkEntry[] {
    return [this.entry, ...this.others];
  }

  public get lead(): string {
    const entries = this.entries;
    return entries.length === 1 ? this.entry.lead : Resources.formatTasksWakeLabel(entries.length, entries.filter(t => t.isFailedTask).length);
  }
}
