/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { fileURLToPath } from "node:url";

import type { IProviderAdapter } from "@noldova/teamrun.core";
import { AppServerClientInfo, CodexAdapter, CommandRunner, ExecutableVersionReader, GrokAdapter, NodeProcessStarter, ProcessCommand, ProcessTerminator,
  ProviderTimings } from "@noldova/teamrun.providers";

import { SilentAgent } from "./silent-agent.fixture.js";
import type { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class SilentAdapters {
  private static readonly LONG: number = 600_000;

  public static create(kind: string, directory: TemporaryDirectory, programs: string): IProviderAdapter {
    const environment = { ...process.env, HOME: directory.path, USERPROFILE: directory.path, [SilentAgent.programsVariable]: programs };
    const command = new ProcessCommand(process.execPath, [fileURLToPath(new URL("./silent-agent-program.fixture.js", import.meta.url))]);
    const client = new AppServerClientInfo("teamrun-tests", "TeamRun tests", "0.0.1");
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));
    const timings = new ProviderTimings(20_000, 20_000, 20_000, 20_000, 1000, SilentAdapters.LONG, 100, 5000, 200, 1, 20);
    return kind === "codex"
      ? new CodexAdapter(command, environment, client, starter, timings, new ExecutableVersionReader(new CommandRunner(starter), timings.versionTimeout))
      : new GrokAdapter(command, environment, directory.resolve("grok-profile"), client, starter, timings);
  }
}
