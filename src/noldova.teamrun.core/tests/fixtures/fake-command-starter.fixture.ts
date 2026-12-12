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
  public refusal: string | null = null;
  public unprepared: unknown = null;

  public refusalOf(_command: string): string | null {
    return this.refusal;
  }

  public prepareAsync(command: string): Promise<IPreparedCommand> {
    if (!Object.isNull(this.unprepared))
      return Promise.reject(this.unprepared);
    return Promise.resolve(new FakePreparedCommand(this, command));
  }

  public start(command: string, directory: string, output: (text: string) => void): FakeCommand {
    const started = new FakeCommand(command, directory, output);
    this.started.push(started);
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

  public start(directory: string, output: (text: string) => void): FakeCommand {
    return this.starter.start(this.command, directory, output);
  }
}
