/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { SourceMember } from "./source-member";
import type { SourceRow } from "./source-row";

export class SourceArrangement {
  private readonly emptyReplies: Map<string, readonly Message[]> = new Map();
  private readonly answered: Map<string, Message> = new Map();

  public readonly members: readonly SourceMember[];
  public readonly shape: string;

  public constructor(rows: readonly SourceRow[]) {
    const starts: number[] = [];
    let next = -1;
    for (const { message, answers } of rows) {
      if (message.sequence !== next)
        starts.push(message.sequence);
      next = message.sequence + 1;
      if (!Object.isNull(answers)) {
        this.answered.set(message.id, answers);
        this.emptyReplies.set(answers.id, [...this.emptyRepliesTo(answers.id), message]);
      }
    }
    this.members = rows.filter(t => !t.isPassed).map(t => t.member).filter(t => !Object.isNull(t));
    this.shape = [starts.join(), [...this.answered.keys()].join()].join(Resources.lineSeparator);
  }

  public emptyRepliesTo(messageId: string): readonly Message[] {
    return this.emptyReplies.get(messageId) ?? [];
  }

  public answeredBy(messageId: string): Message | null {
    return this.answered.get(messageId) ?? null;
  }
}
