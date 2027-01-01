/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type ILog, type ITimer, TurnRequest } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { RequestedSettings } from "@noldova/teamrun.protocol";
import { AcpAdapter, AppServerClientInfo, CommandRunner, GrokAdapter, type IAcpAgent, type IProcessStarter, type IProcessTree, NodeProcessStarter, PowershellSession, ProcessCommand, ProcessTerminator,
  ProcessTree, ProviderTimings, Resources } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { ElapsedDelayTimer } from "./elapsed-delay-timer.fixture.js";
import { ElapsedTurnsDelayTimer } from "./elapsed-turns-delay-timer.fixture.js";
import { HeldDelayTimer } from "./held-delay-timer.fixture.js";
import { ProgramRecorder } from "./program-recorder.fixture.js";
import { IsolatedPath } from "./isolated-path.fixture.js";
import { SettledProcessTree } from "./settled-process-tree.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

export class GrokTestHost implements AsyncDisposable {
  public readonly directory = new TemporaryDirectory();
  public readonly environment: NodeJS.ProcessEnv = { ...IsolatedPath.environment(this.directory.path), HOME: this.directory.resolve("person"),
    USERPROFILE: this.directory.resolve("person"), GROK_HOME: this.directory.resolve("person", ".grok"), GEMINI_HOME: this.directory.resolve("person", ".gemini") };
  public readonly command = new ProcessCommand(process.execPath, [fileURLToPath(new URL("./fake-acp-agent.fixture.js", import.meta.url))]);
  public readonly programs = new ProgramRecorder();
  public readonly terminator = new ProcessTerminator(process.platform);
  public readonly starter = new NodeProcessStarter(this.terminator);
  public readonly timings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 100, 100, 4000, 100, 1, 10);
  public readonly stayOpenTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 1, 1, 4000, 100, 1, 10);
  public readonly ignoredCancelTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 1, 100, 4000, 100, 1, 10);
  public readonly answeredCancelTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 60_000, 100, 5000, 100, 1, 10);
  public readonly closingTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 100, 10_000, 4000, 100, 1, 10);
  public readonly heldGraceTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 100, 40_000, 50_000, 4000, 100, 1, 10);
  public readonly hangingSignInTimings = new ProviderTimings(2000, 500, 10_000, 2000, 100, 100, 100, 4000, 100, 1, 10);
  public readonly stoppingTimings = new ProviderTimings(2000, 2000, 10_000, 2000, 10_000, 100, 100, 4000, 100, 1, 10);
  public readonly timer = new HeldDelayTimer(this.timings.killWait, this.timings.requestTimeout, this.timings.initializeTimeout);
  public readonly idleTimer: ManualTimer = new ManualTimer();
  public readonly elapsedIdleTimer: ElapsedDelayTimer = new ElapsedDelayTimer(this.timings.idleLimit);
  public readonly info = new AppServerClientInfo("teamrun-tests", "TeamRun tests", "test");
  public readonly tree: SettledProcessTree = new SettledProcessTree();
  private readonly adapters: AcpAdapter[] = [];

  public constructor() {
    mkdirSync(this.directory.resolve("person"));
  }

  public createAdapter(environment: NodeJS.ProcessEnv = this.environment, command: ProcessCommand | null = this.command, terminator: ProcessTerminator = this.terminator,
    timings: ProviderTimings = this.timings, starter: IProcessStarter = new NodeProcessStarter(terminator), processTree: IProcessTree = new SettledProcessTree(), timer: ITimer = this.timer,
    log: ILog | null = null, idleTimer: ITimer = this.elapsedIdleTimer, launchDirectory: string = this.directory.path): GrokAdapter {
    const adapter = new GrokAdapter(command, environment, this.directory.resolve("profile"), this.info, this.programs.wrap(starter), timings, timer, processTree, undefined, log, null,
      idleTimer, launchDirectory);
    this.adapters.push(adapter);
    return adapter;
  }

  public createAcpAdapter(agent: IAcpAgent, starter: IProcessStarter = this.starter, timings: ProviderTimings = this.timings, log: ILog | null = null,
    timer: ITimer = this.timer, idleTimer: ITimer = this.elapsedIdleTimer, processTree: IProcessTree = this.tree): AcpAdapter {
    const adapter = new AcpAdapter(agent, this.info, this.programs.wrap(starter), timings, timer, null, log, processTree, idleTimer);
    this.adapters.push(adapter);
    return adapter;
  }

  public createRealTreeAcpAdapter(agent: IAcpAgent): AcpAdapter {
    return this.createAcpAdapter(agent, this.starter, this.timings, null, this.timer, this.elapsedIdleTimer, this.realTree());
  }

  public realTree(starter: IProcessStarter = new NodeProcessStarter(this.terminator), timings: ProviderTimings = this.timings, timer: ITimer = this.timer): IProcessTree {
    return new ProcessTree(process.platform, new CommandRunner(this.programs.wrap(starter)), process.env, Resources.processListTimeout, timer, timings.stopGrace, undefined,
      PowershellSession.shared);
  }

  public holding(...waits: number[]): HeldDelayTimer {
    return new HeldDelayTimer(this.timings.requestTimeout, this.timings.initializeTimeout, ...waits);
  }

  public elapsing(wait: number): ElapsedTurnsDelayTimer {
    return new ElapsedTurnsDelayTimer(wait, [this.timings.requestTimeout, this.timings.initializeTimeout], 1, 2);
  }

  public request(prompt: string, resume: string | null = null, model: string | null = null, effort: string | null = null,
    freshPrompt: string | null = null, mode: string | null = null): TurnRequest {
    return new TurnRequest(null, this.directory.path, prompt, new RequestedSettings("grok", model, effort, null, mode), resume, [], null, freshPrompt);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.programs.stoppedAsync(CleanUp.stops(this.adapters.map(t => t.shutdown()))),
      () => this.programs.closedAsync(), () => this.directory[Symbol.dispose]());
  }
}
