/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { fileURLToPath } from "node:url";

import { type IProviderAdapter, ProviderKindRegistry } from "@noldova/teamrun.core";
import { AppServerClientInfo, CodexAdapter, CommandRunner, ExecutableVersionReader, GrokAdapter, type IProcessStarter, ProcessCommand,
  ProviderTimings } from "@noldova/teamrun.providers";
import type { IProviderKindRegistryFactory } from "@noldova/teamrun.runtime";

import { SkippedToolsWaitTimer } from "./skipped-tools-wait-timer.fixture.js";
import type { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class SilentRegistries implements IProviderKindRegistryFactory {
  private static readonly LONG: number = 600_000;

  private readonly kind: string;
  private readonly directory: TemporaryDirectory;
  private readonly programs: string;

  public constructor(kind: string, directory: TemporaryDirectory, programs: string) {
    this.kind = kind;
    this.directory = directory;
    this.programs = programs;
  }

  public create(_productVersion: string, _dataDirectory: string, starter: IProcessStarter): ProviderKindRegistry {
    const registry = new ProviderKindRegistry();
    registry.register(this.createAdapter(starter));
    return registry;
  }

  private createAdapter(starter: IProcessStarter): IProviderAdapter {
    const environment = { ...process.env, HOME: this.directory.path, USERPROFILE: this.directory.path };
    const command = new ProcessCommand(process.execPath, [fileURLToPath(new URL("./silent-agent-program.fixture.js", import.meta.url)), this.programs]);
    const client = new AppServerClientInfo("teamrun-tests", "TeamRun tests", "0.0.1");
    const timings = new ProviderTimings(20_000, 20_000, 20_000, 20_000, 1000, SilentRegistries.LONG, 100, 4000, 200, 1, 20);
    return this.kind === "codex"
      ? new CodexAdapter(command, environment, client, starter, timings, new ExecutableVersionReader(new CommandRunner(starter), timings.versionTimeout))
      : new GrokAdapter(command, environment, this.directory.resolve("grok-profile"), client, starter, timings, new SkippedToolsWaitTimer());
  }
}
