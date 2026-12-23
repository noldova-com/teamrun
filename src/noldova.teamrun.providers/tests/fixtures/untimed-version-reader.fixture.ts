/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRunner, ExecutableVersionReader, type IProcessStarter, NodeProcessStarter, ProcessTerminator } from "@noldova/teamrun.providers";

import { HeldDelayTimer } from "./held-delay-timer.fixture.js";

export class UntimedVersionReader extends ExecutableVersionReader {
  private static readonly LIMIT: number = 5000;

  public constructor(starter: IProcessStarter = new NodeProcessStarter(new ProcessTerminator(process.platform))) {
    super(new CommandRunner(starter, undefined, new HeldDelayTimer(UntimedVersionReader.LIMIT)), UntimedVersionReader.LIMIT);
  }
}
