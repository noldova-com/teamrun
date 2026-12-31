/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus, type Work } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IIdentified } from "../interfaces/i-identified";
import { WorkWords } from "./work-words";

export class FinishedRow implements IIdentified {
  public readonly work: Work;
  public readonly text: string;

  public constructor(work: Work) {
    this.work = work;
    this.text = [work.answer, work.text].map(t => WorkWords.lineOf(t)).find(t => t.length > 0) ?? Resources.todayFilesLabel;
  }

  public get id(): string {
    return this.work.id;
  }

  public get status(): string | null {
    return Resources.messageStatusLabels[this.work.status];
  }

  public get isFailed(): boolean {
    return this.work.status === MessageStatus.Failed;
  }
}
