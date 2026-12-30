/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ICommandStarter, IPreparedCommand } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";
import { FakeCommand } from "./fake-command.fixture.js";

export class FakeCommandStarter implements ICommandStarter {
  public readonly started: FakeCommand[] = [];
  public readonly signals: AbortSignal[] = [];
  public refusal: string | null = null;
  public unprepared: unknown = null;
  public preparing: () => Promise<void> = () => Promise.resolve();

  public refusalOf(_command: string): string | null {
    return this.refusal;
  }

  public async prepareAsync(command: string): Promise<IPreparedCommand> {
    await this.preparing();
    if (!Object.isNull(this.unprepared))
      throw this.unprepared;
    return new FakePreparedCommand(this, command);
  }

  public start(command: string, directory: string, output: (text: string) => void, signal: AbortSignal): FakeCommand {
    const started = new FakeCommand(command, directory, output);
    this.started.push(started);
    this.signals.push(signal);
    ChangeSignal.notify();
    return started;
  }
}

class FakePreparedCommand implements IPreparedCommand {
  private readonly starter: FakeCommandStarter;
  private readonly command: string;

  public constructor(starter: FakeCommandStarter, command: string) {
    this.starter = starter;
    this.command = command;
  }

  public start(directory: string, output: (text: string) => void, signal: AbortSignal): FakeCommand {
    return this.starter.start(this.command, directory, output, signal);
  }
}
