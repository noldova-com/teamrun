/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ITimer, TurnRequest } from "@noldova/teamrun.core";
import { AuthStatus, type MessageAttachment, Provider, RequestedSettings } from "@noldova/teamrun.protocol";
import { AppServerClientInfo, NodeProcessStarter, FxAdapter, type IProcessStarter, ProcessCommand, ProcessTerminator, ProviderTimings }
  from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { HeldDelayTimer } from "./held-delay-timer.fixture.js";
import { IsolatedPath } from "./isolated-path.fixture.js";
import { ProgramRecorder } from "./program-recorder.fixture.js";
import { SettledProcessTree } from "./settled-process-tree.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class FxTestHost implements AsyncDisposable {
  public readonly directory = new TemporaryDirectory();
  public readonly home: string = this.directory.resolve("home");
  public readonly environment: NodeJS.ProcessEnv = { ...IsolatedPath.environment(this.directory.path), HOME: this.home, USERPROFILE: this.home, TEAMRUN_FAKE_ACP_AGENT: "fx" };
  public readonly command = new ProcessCommand(process.execPath, [fileURLToPath(new URL("./fake-acp-agent.fixture.js", import.meta.url))]);
  public readonly programs = new ProgramRecorder();
  public readonly terminator = new ProcessTerminator(process.platform);
  public readonly timings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 100, 100, 4000, 100, 1, 10);
  public readonly timer = new HeldDelayTimer(this.timings.killWait, this.timings.requestTimeout, this.timings.initializeTimeout);
  public readonly info = new AppServerClientInfo("teamrun-tests", "TeamRun tests", "test");
  public readonly provider = new Provider("f", "fx", "Work", this.directory.resolve("profile"), AuthStatus.Unknown, null, null, null, null, "t");
  private readonly adapters: FxAdapter[] = [];

  public createAdapter(environment: NodeJS.ProcessEnv = {}, command: ProcessCommand | null = this.command,
    starter: IProcessStarter = new NodeProcessStarter(this.terminator), timings: ProviderTimings = this.timings,
    launchDirectory: string = this.directory.resolve("launch"), timer: ITimer = this.timer): FxAdapter {
    mkdirSync(this.home, { recursive: true });
    mkdirSync(this.directory.resolve("chat"), { recursive: true });
    const adapter = new FxAdapter(command, { ...this.environment, ...environment }, this.info,
      this.programs.wrap(starter), timings, timer, new SettledProcessTree(), undefined, null, undefined, launchDirectory);
    this.adapters.push(adapter);
    return adapter;
  }

  public request(prompt: string, mode: string | null = null, resume: string | null = null, attachments: readonly MessageAttachment[] = [],
    model: string | null = null, effort: string | null = null, speed: string | null = null, provider: Provider = this.provider): TurnRequest {
    return new TurnRequest(provider, this.directory.resolve("chat"), prompt, new RequestedSettings("fx", model, effort, speed, mode), resume, attachments);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.programs.stoppedAsync(CleanUp.stops(this.adapters.map(t => t.shutdown()))),
      () => this.programs.closedAsync(), () => this.directory[Symbol.dispose]());
  }
}
