/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { SourceLine } from "./source-line";
import type { SourceRow } from "./source-row";

export class SourceTally {
  public readonly count: number;
  public readonly sentCount: number;
  public readonly names: readonly string[];
  public readonly first: Message;
  public readonly last: Message;

  public constructor(lines: readonly SourceLine[], replies: readonly SourceRow[]) {
    const messages = [...lines, ...replies].map(t => t.message).sort((a, b) => a.sequence - b.sequence);
    this.count = lines.length;
    this.sentCount = replies.reduce((sum, t) => sum + t.sentCount, 0);
    this.names = [...new Set(lines.map(t => t.name))];
    this.first = messages.reduce(t => t);
    this.last = messages.reduce((_, t) => t);
  }
}
