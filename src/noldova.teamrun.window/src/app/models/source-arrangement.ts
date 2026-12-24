/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import "@noldova/context.core";

import { Resources } from "../../resources";
import type { SourceMember } from "./source-member";
import type { SourceRow } from "./source-row";

export class SourceArrangement {
  public readonly members: readonly SourceMember[];
  public readonly shape: string;

  public constructor(rows: readonly SourceRow[]) {
    const starts: number[] = [];
    const answered: string[] = [];
    let next = -1;
    for (const { message, answers } of rows) {
      if (message.sequence !== next)
        starts.push(message.sequence);
      next = message.sequence + 1;
      if (!Object.isNull(answers))
        answered.push(message.id);
    }
    this.members = rows.filter(t => !t.isPassed).map(t => t.member).filter(t => !Object.isNull(t));
    this.shape = [starts.join(), answered.join()].join(Resources.lineSeparator);
  }
}
