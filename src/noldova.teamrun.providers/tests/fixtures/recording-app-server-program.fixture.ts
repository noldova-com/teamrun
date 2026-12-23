/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CodexAppServerProgram, CommandRunner, NodeProcessStarter, type ProcessCommand, ProcessTerminator } from "@noldova/teamrun.providers";

import { HeldAppServerDownload } from "./held-app-server-download.fixture.js";
import { StampedVersionReader } from "./stamped-version-reader.fixture.js";

export class RecordingAppServerProgram extends CodexAppServerProgram {
  public readonly started: string[] = [];
  public readonly environments: NodeJS.ProcessEnv[] = [];

  public constructor() {
    super(new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))), new StampedVersionReader(), new HeldAppServerDownload(), 1);
  }

  public override startDownload(command: ProcessCommand, environment: NodeJS.ProcessEnv): Promise<void> {
    this.started.push(command.executable);
    this.environments.push(environment);
    return Promise.resolve();
  }
}
