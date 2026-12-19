/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { WorkRun } from "./work-run";

export class NameLines {
  private readonly lines: Map<readonly (readonly Message[])[], WorkRun[]> = new Map();
  private passed: WorkRun[] = [];
  private run: readonly (readonly Message[])[] | null = null;
  private last: Message | null = null;

  public constructor(private readonly trails: (last: Message, line: WorkRun) => boolean) {
  }

  public of(run: readonly (readonly Message[])[]): readonly WorkRun[] {
    return this.lines.get(run) ?? [];
  }

  public pass(line: WorkRun): void {
    if (!Object.isNull(this.run) && !this.passed.includes(line))
      this.passed.push(line);
  }

  public join(run: readonly (readonly Message[])[], message: Message): void {
    if (run === this.run)
      this.keep(this.passed);
    else
      this.end();
    this.passed = [];
    this.run = run;
    this.last = message;
  }

  public end(): void {
    const last = this.last;
    if (!Object.isNull(last))
      this.keep(this.passed.filter(t => this.trails(last, t)));
    this.passed = [];
    this.run = null;
    this.last = null;
  }

  private keep(lines: readonly WorkRun[]): void {
    if (!Object.isNull(this.run) && lines.length > 0)
      this.lines.set(this.run, [...this.of(this.run), ...lines]);
  }
}
