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
import { WorkWords } from "./work-words";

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
      return [new FinishedRow(work.isFromPerson ? work.id : Resources.formatSeveralWorksId(work.teammateId), work, pieces)];
    });
  }

  public get isSeveral(): boolean {
    return this.works.length > 1;
  }

  public get text(): string {
    return this.isSeveral ? Resources.formatPiecesOfWork(this.works.length) : this.words;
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
    return this.newest.endedAt;
  }

  private get words(): string {
    return [this.newest.answer, this.newest.text].map(t => WorkWords.lineOf(t)).find(t => t.length > 0) ?? Resources.todayFilesLabel;
  }
}
