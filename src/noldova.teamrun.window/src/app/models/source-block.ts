/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { SourceMember } from "./source-member";
import type { SourceRow } from "./source-row";

export class SourceBlock {
  private readonly held: SourceMember[] = [];
  private lastRow: SourceRow;

  public next: SourceRow | null = null;
  public isContinued: boolean = false;

  public constructor(public readonly before: SourceBlock | null, public readonly first: SourceRow) {
    this.lastRow = first;
    this.add(first);
  }

  public get members(): readonly SourceMember[] {
    return this.held;
  }

  public get last(): SourceRow {
    return this.lastRow;
  }

  public get isFoldable(): boolean {
    return this.first.isFoldable;
  }

  public get sentCount(): number {
    return this.first.sentCount;
  }

  public get lineCount(): number {
    return this.held.reduce((sum, t) => sum + t.lineCount, 0);
  }

  public get lastAuthored(): Message | null {
    return this.lastRow.hasOwnWake ? null : this.lastRow.message;
  }

  public add(row: SourceRow): void {
    this.lastRow = row;
    if (!Object.isNull(row.member))
      this.held.push(row.member);
  }
}
