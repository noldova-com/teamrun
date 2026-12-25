/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class RunningShell {
  private static readonly LINE: RegExp = /^(\d+) (\d+) (\d+) (session|command) (powershell|pwsh)\.exe$/iu;
  private static readonly SESSION: string = "session";

  public readonly name: string;
  public readonly pid: number;
  public readonly seconds: number;
  public readonly processorSeconds: number;
  public readonly isSession: boolean;

  public constructor(name: string, pid: number, seconds: number, processorSeconds: number, isSession: boolean) {
    this.name = name;
    this.pid = pid;
    this.seconds = seconds;
    this.processorSeconds = processorSeconds;
    this.isSession = isSession;
  }

  public static listOf(text: string): readonly RunningShell[] {
    return text.split(/\r?\n/u).flatMap(line => {
      const [, pid, age, processor, kind, name] = RunningShell.LINE.exec(line) ?? [];
      return Object.isUndefined(name) ? [] : [new RunningShell(name.toLowerCase(), Number(pid), Number(age) / 1000, Number(processor) / 1000, kind === RunningShell.SESSION)];
    });
  }
}
