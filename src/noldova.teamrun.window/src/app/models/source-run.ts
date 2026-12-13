/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";

import type { SourceMember } from "./source-member";

export class SourceRun {
  public readonly count: number;
  public readonly names: readonly string[];

  public constructor(public readonly first: SourceMember, public readonly last: SourceMember, public readonly members: readonly SourceMember[],
    public readonly answeredId: string | null) {
    this.count = members.reduce((sum, t) => sum + t.lineCount, 0);
    this.names = [...new Set(members.flatMap(t => t.received.replies.map(u => u.name)))];
  }

  public get id(): string {
    return this.first.message.id;
  }
}
