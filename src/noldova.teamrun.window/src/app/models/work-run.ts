/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { WorkEntryKind } from "../enums/work-entry-kind";
import { RequestEntry } from "./request-entry";
import { SearchMatch } from "./search-match";
import type { WaitingEntry } from "./waiting-entry";
import type { WorkEntry } from "./work-entry";

export class WorkRun {
  public readonly id: string;
  public readonly replies: readonly Message[];
  public readonly names: readonly string[];
  public readonly received: number;
  public readonly sent: number;
  public readonly commands: number;
  public readonly failedTasks: number;
  public readonly emptyReplies: readonly Message[];
  public readonly requests: readonly RequestEntry[];
  public readonly listed: readonly WorkEntry[];

  public constructor(public readonly first: Message, public readonly messages: readonly Message[], public readonly entries: readonly WorkEntry[],
    public readonly waiting: readonly WaitingEntry[] = [], public readonly follower: Message | null = null,
    public readonly host: Message = first) {
    this.id = first.id;
    this.replies = messages.filter(t => t.author === MessageAuthor.Provider);
    const received = entries.filter(t => t.kind === WorkEntryKind.From);
    this.names = [...new Set(received.flatMap(t => t.names))];
    this.received = received.length;
    this.sent = entries.filter(t => t.kind === WorkEntryKind.To).length;
    this.commands = new Set(entries.filter(t => t.kind === WorkEntryKind.Command).map(t => t.sourceKey)).size;
    this.failedTasks = new Set(entries.filter(t => t.isFailedTask).map(t => t.sourceKey)).size;
    this.emptyReplies = entries.filter(t => t.kind === WorkEntryKind.Empty).map(t => t.message);
    this.requests = entries.filter(t => t instanceof RequestEntry);
    const others = entries.filter(t => t.kind !== WorkEntryKind.Empty);
    this.listed = others.length > 0 ? others : entries;
  }

  public entryHolding(ids: readonly (string | null)[], step: number | null, text: string | null): WorkEntry | null {
    const own = ids.map(id => id === this.follower?.id ? [] : this.listedOf(id)).find(t => t.length > 0) ?? [];
    return own.find(t => !Object.isNull(step) && (t.loneStep === step || t.steps.some(u => u.detail.sequence === step)))
      ?? own.find(t => !Object.isNull(SearchMatch.rangeOf(t.text, text)))
      ?? own.find(t => !Object.isNull(t.text)) ?? own[0] ?? null;
  }

  private listedOf(id: string | null): readonly WorkEntry[] {
    const own = this.listed.filter(t => t.message.id === id);
    const empty = this.entries.findIndex(t => t.message.id === id && t.kind === WorkEntryKind.Empty);
    if (own.length > 0 || empty < 0)
      return own;
    const above = this.entries.slice(0, empty).filter(t => this.listed.includes(t));
    return above.length > 0 ? above.slice(-1) : this.listed.slice(0, 1);
  }
}
