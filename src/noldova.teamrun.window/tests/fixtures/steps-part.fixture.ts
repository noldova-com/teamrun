/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { StepsMember } from "./steps-member.fixture";

export class StepsPart {
  private readonly texts: string[] = [];

  public readonly members: StepsMember[] = [];
  public end: number;

  public constructor(public readonly owner: string, public readonly start: number, public readonly isLine: boolean, public readonly isCommand: boolean = false) {
    this.end = start;
  }

  public get isRunning(): boolean {
    return this.members.some(t => t.isRunning);
  }

  public get isCopyable(): boolean {
    return this.members.length > 0 && !this.isRunning;
  }

  public add(member: StepsMember, minute: number, text: string): void {
    this.members.push(member);
    this.end = minute;
    this.texts.push(text);
  }

  public textWith(separator: string): string {
    return this.texts.filter(t => t !== String.empty).join(separator);
  }
}
