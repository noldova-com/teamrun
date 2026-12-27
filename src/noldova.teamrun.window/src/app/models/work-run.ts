/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal } from "@angular/core";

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
  private readonly tally: Signal<WorkTally> = computed(() => new WorkTally(this.built()));

  public constructor(public readonly first: Message, public readonly messages: readonly Message[], private readonly built: Signal<readonly WorkEntry[]>,
    public readonly waiting: readonly WaitingEntry[] = [], public readonly follower: Message | null = null,
    public readonly host: Message = first, public readonly hasEntries: Signal<boolean> = computed(() => built().length > 0)) {
    this.id = first.id;
    this.replies = messages.filter(t => t.author === MessageAuthor.Provider);
  }

  public get entries(): readonly WorkEntry[] {
    return this.built();
  }

  public get names(): readonly string[] {
    return this.tally().names;
  }

  public get received(): number {
    return this.tally().received;
  }

  public get sent(): number {
    return this.tally().sent;
  }

  public get commands(): number {
    return this.tally().commands;
  }

  public get failedTasks(): number {
    return this.tally().failedTasks;
  }

  public get requests(): readonly RequestEntry[] {
    return this.tally().requests;
  }

  public get listed(): readonly WorkEntry[] {
    return this.tally().listed;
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
