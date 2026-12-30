/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Work } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IIdentified } from "../interfaces/i-identified";

export class FinishedRow implements IIdentified {
  public readonly id: string;
  public readonly works: readonly Work[];
  public readonly newest: Work;

  private constructor(id: string, newest: Work, works: readonly Work[]) {
    this.id = id;
    this.newest = newest;
    this.works = works;
  }

  public static ofAll(works: readonly Work[]): readonly FinishedRow[] {
    const others = works.filter(t => !t.isFromPerson);
    return works.flatMap(work => {
      const pieces = work.isFromPerson ? [work] : others.filter(t => t.teammateId === work.teammateId);
      if (pieces[0] !== work)
        return [];
      return [new FinishedRow(pieces.length === 1 ? work.id : Resources.formatSeveralWorksId(work.teammateId), work, pieces)];
    });
  }

  public get isSeveral(): boolean {
    return this.works.length > 1;
  }

  public get text(): string {
    return this.isSeveral ? Resources.formatPiecesOfWork(this.works.length) : Resources.formatWorkText(this.newest.text);
  }

  public get status(): string | null {
    return this.isSeveral ? null : Resources.messageStatusLabels[this.newest.status];
  }

  public get teammateIds(): readonly string[] {
    return this.isSeveral ? [] : this.newest.teammateIds;
  }

  public get chatCount(): number {
    return new Set(this.works.map(t => t.chatId)).size;
  }

  public get endedAt(): string {
    return this.newest.endedAt ?? this.newest.startedAt;
  }
}
