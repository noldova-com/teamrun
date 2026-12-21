/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { ILaunchGate } from "@noldova/teamrun.core";

export class ScriptedLaunchGate implements ILaunchGate {
  public readonly started: string[] = [];
  private readonly looks: boolean[];
  private readonly confirms: boolean;
  private current: boolean;

  public constructor(current: boolean, looks: readonly boolean[] = [], confirms: boolean = true) {
    this.current = current;
    this.looks = [...looks];
    this.confirms = confirms;
  }

  public get looksLeft(): number {
    return this.looks.length;
  }

  public isCurrent(): boolean {
    return this.current;
  }

  public restrictsAsync(): Promise<boolean> {
    const restricts = this.looks.shift() === true;
    this.current = this.looks.length === 0;
    return Promise.resolve(restricts);
  }

  public startedAsync(session: string): Promise<boolean> {
    this.started.push(session);
    return Promise.resolve(this.confirms);
  }
}
