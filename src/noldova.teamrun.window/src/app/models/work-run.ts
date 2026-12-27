/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { WorkEntryKind } from "../enums/work-entry-kind";
import type { RequestEntry } from "./request-entry";
import { SearchMatch } from "./search-match";
import type { WaitingEntry } from "./waiting-entry";
import type { WorkEntry } from "./work-entry";
import { WorkTally } from "./work-tally";

export class WorkRun {
  public readonly id: string;
  public readonly replies: readonly Message[];

  public constructor(public readonly first: Message, public readonly messages: readonly Message[], public readonly hasEntries: boolean,
    public readonly build: () => readonly WorkEntry[], public readonly waiting: readonly WaitingEntry[] = [], public readonly follower: Message | null = null,
    public readonly host: Message = first, private readonly read: (run: WorkRun) => readonly WorkEntry[] = run => run.build()) {
    this.id = first.id;
    this.replies = messages.filter(t => t.author === MessageAuthor.Provider);
  }

  public get entries(): readonly WorkEntry[] {
    return this.read(this);
  }

  public get requests(): readonly RequestEntry[] {
    return new WorkTally(this.entries).requests;
  }

  public get listed(): readonly WorkEntry[] {
    return new WorkTally(this.entries).listed;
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
