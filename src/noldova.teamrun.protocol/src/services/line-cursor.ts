/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";

export class LineCursor {
  private readonly text: string;
  private start: number = 0;
  private end: number = -1;
  private leadEnd: number | null = null;

  public constructor(text: string) {
    this.text = text;
  }

  public startOf(position: number): number {
    this.moveTo(position);
    return this.start;
  }

  public endOf(position: number): number {
    this.moveTo(position);
    return this.end;
  }

  public leadEndOf(position: number): number {
    this.moveTo(position);
    this.leadEnd ??= this.readLead();
    return this.leadEnd;
  }

  private moveTo(position: number): void {
    if (position >= this.start && position <= this.end)
      return;
    const end = this.text.indexOf(Resources.lineSeparator, position);
    this.start = position === 0 ? 0 : this.text.lastIndexOf(Resources.lineSeparator, position - 1) + 1;
    this.end = end < 0 ? this.text.length : end;
    this.leadEnd = null;
  }

  private readLead(): number {
    const lead = new RegExp(Resources.mentionFenceLeadPattern.source, Resources.mentionFenceLeadPattern.flags);
    lead.lastIndex = this.start;
    lead.test(this.text);
    return lead.lastIndex;
  }
}
