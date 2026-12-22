/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { StepsMember } from "./steps-member.fixture";
import { StepsWork } from "./steps-work.fixture";

export class StepsPart {
  private readonly texts: string[] = [];

  public readonly members: StepsMember[] = [];
  public readonly replies: StepsWork[] = [];
  public readonly workers: StepsWork[] = [];
  public end: number;
  public received: number = 0;

  public constructor(public readonly owner: string, public readonly start: number, public readonly isLine: boolean,
    public readonly command: StepsWork | null = null) {
    this.end = start;
  }

  public get isLive(): boolean {
    return this.members.some(t => t.isLive);
  }

  public get isCopyable(): boolean {
    return this.members.length > 0 && !this.isLive;
  }

  public get lineWorkers(): readonly StepsWork[] {
    return [...Object.isNull(this.command) ? [] : [this.command], ...this.workers];
  }

  public workTextAt(minute: number): string {
    const received = this.received === 0 ? [] : [`${this.received} message${this.received === 1 ? "" : "s"} from Bob`];
    return [StepsWork.wordsOf(this.workers, minute), ...received].join(" \u00b7 ");
  }

  public add(member: StepsMember, minute: number, text: string, work: StepsWork, check: StepsWork | null): void {
    this.members.push(member);
    this.end = minute;
    this.texts.push(text);
    this.replies.push(work);
    this.workers.push(work, ...Object.isNull(check) ? [] : [check]);
  }

  public textWith(separator: string): string {
    return this.texts.filter(t => t !== String.empty).join(separator);
  }
}
