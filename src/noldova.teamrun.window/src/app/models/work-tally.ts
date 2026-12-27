/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkEntryKind } from "../enums/work-entry-kind";
import { RequestEntry } from "./request-entry";
import type { WorkEntry } from "./work-entry";

export class WorkTally {
  public readonly names: readonly string[];
  public readonly received: number;
  public readonly sent: number;
  public readonly commands: number;
  public readonly failedTasks: number;
  public readonly requests: readonly RequestEntry[];
  public readonly listed: readonly WorkEntry[];

  public constructor(entries: readonly WorkEntry[]) {
    const received = entries.filter(t => t.kind === WorkEntryKind.From);
    this.names = [...new Set(received.flatMap(t => t.names))];
    this.received = received.length;
    this.sent = entries.filter(t => t.kind === WorkEntryKind.To).length;
    this.commands = new Set(entries.filter(t => t.kind === WorkEntryKind.Command).map(t => t.sourceKey)).size;
    this.failedTasks = new Set(entries.filter(t => t.isFailedTask).map(t => t.sourceKey)).size;
    this.requests = entries.filter(t => t instanceof RequestEntry);
    const others = entries.filter(t => t.kind !== WorkEntryKind.Empty);
    this.listed = others.length > 0 ? others : entries;
  }
}
