/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { StartedProcess } from "@noldova/teamrun.providers";

export class PlayedCommand extends StartedProcess {
  private static readonly ECHO: string = "echo ";
  private static readonly WAIT: string = "wait ";

  public constructor(text: string, signalAsync: (name: string) => Promise<void>) {
    super();
    void this.playAsync(text, signalAsync);
  }

  public override kill(signal: NodeJS.Signals = "SIGTERM"): boolean {
    if (!this.hasExited)
      this.end(null, signal);
    return super.kill(signal);
  }

  private async playAsync(text: string, signalAsync: (name: string) => Promise<void>): Promise<void> {
    await Promise.resolve();
    for (const step of text.split("; ")) {
      if (step.startsWith(PlayedCommand.WAIT))
        await signalAsync(step.slice(PlayedCommand.WAIT.length));
      else if (step.startsWith(PlayedCommand.ECHO) && !this.hasExited)
        this.stdout.write(`${step.slice(PlayedCommand.ECHO.length)}\n`);
      else if (!this.hasExited)
        this.end(127, null);
    }
    if (!this.hasExited)
      this.end(0, null);
  }
}
