/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { MessageHeaders } from "./message-headers";
import { NameLine } from "./name-line";
import type { WorkRun } from "./work-run";

export class NameLines {
  private readonly lines: Map<readonly (readonly Message[])[], readonly NameLine[]> = new Map();
  private passed: WorkRun[] = [];
  private run: readonly (readonly Message[])[] | null = null;
  private last: Message | null = null;

  public constructor(private readonly headers: MessageHeaders) {
  }

  public of(run: readonly (readonly Message[])[]): readonly NameLine[] {
    return this.lines.get(run) ?? [];
  }

  public pass(line: WorkRun): void {
    if (!Object.isNull(this.run) && !this.passed.includes(line))
      this.passed.push(line);
  }

  public join(run: readonly (readonly Message[])[], message: Message): void {
    const last = this.last;
    if (run !== this.run)
      this.end();
    else if (!Object.isNull(last))
      this.keep(this.passed.map(t => new NameLine(t, t.replies.filter(u => this.headers.isSameAuthor(last, u)))));
    this.passed = [];
    this.run = run;
    this.last = message;
  }

  public end(): void {
    const last = this.last;
    if (!Object.isNull(last))
      this.keep(this.passed.map(t => new NameLine(t, t.replies.filter(u => !this.headers.keepsName(last, u)))).filter(t => t.replies.length > 0));
    this.passed = [];
    this.run = null;
    this.last = null;
  }

  private keep(lines: readonly NameLine[]): void {
    if (!Object.isNull(this.run) && lines.length > 0)
      this.lines.set(this.run, [...this.of(this.run), ...lines]);
  }
}
