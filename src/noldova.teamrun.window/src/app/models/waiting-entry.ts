/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { WorkEntryKind } from "../enums/work-entry-kind";
import type { WorkEntry } from "./work-entry";

export class WaitingEntry {
  public constructor(public readonly entry: WorkEntry, public readonly reply: Message, public readonly others: readonly WorkEntry[] = []) {
  }

  public get entries(): readonly WorkEntry[] {
    return [this.entry, ...this.others];
  }

  public get waitsByName(): boolean {
    return this.entry.kind !== WorkEntryKind.Note;
  }

  public get lead(): string {
    const entries = this.entries;
    if (entries.length === 1)
      return this.entry.lead;
    if (entries.every(t => t.kind === WorkEntryKind.Command))
      return Resources.formatTasksWakeLabel(entries.length, entries.filter(t => t.isFailedTask).length,
        entries.filter(t => t.wakeKind === ProtocolResources.wakeSubAgentTask).length);
    return `${Resources.formatGroupedCount(entries.length)}${Resources.groupedFrom}${Resources.formatNames([...new Set(entries.flatMap(t => t.names))])}`;
  }

  public static sendersOf(waiting: readonly WaitingEntry[]): readonly string[] {
    const entries = waiting.flatMap(t => t.entries);
    return entries.some(t => t.names.length === 0) ? [] : [...new Set(entries.flatMap(t => t.names))];
  }
}
