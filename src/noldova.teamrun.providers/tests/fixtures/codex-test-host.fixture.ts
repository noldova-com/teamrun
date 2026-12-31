/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { type ILog, type ITimer, TurnRequest, type TurnResult } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { AuthStatus, DetailKind, Provider, RequestedSettings } from "@noldova/teamrun.protocol";
import { AppServerClient, AppServerClientInfo, CodexAdapter, type CodexAppServerProgram, type ILeftGit, type IOrphanSweep, type IProcessStarter, NodeProcessStarter, ProcessCommand,
  ProcessTerminator, ProviderTimings } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { HeldDelayTimer } from "./held-delay-timer.fixture.js";
import { ProviderSandbox } from "./provider-sandbox.fixture.js";
import { ProgramRecorder } from "./program-recorder.fixture.js";
import { IsolatedPath } from "./isolated-path.fixture.js";
import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { StampedVersionReader } from "./stamped-version-reader.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { WatchingProcessStarter } from "./watching-process-starter.fixture.js";

export class CodexTestHost implements AsyncDisposable {
  public static readonly FAKE_SERVER_PATH: string = fileURLToPath(new URL("./fake-codex-app-server.fixture.js", import.meta.url));

  public readonly directory: TemporaryDirectory = new TemporaryDirectory();
  public readonly environment: NodeJS.ProcessEnv;
  public readonly command: ProcessCommand = new ProcessCommand(process.execPath, [CodexTestHost.FAKE_SERVER_PATH]);
  public readonly terminator: ProcessTerminator = new ProcessTerminator(process.platform);
  public readonly starter: IProcessStarter;
  public readonly timings: ProviderTimings = new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 500, 500, 200, 1, 20);
  public readonly stayOpenTimings: ProviderTimings = new ProviderTimings(5000, 5000, 5000, 5000, 1000, 300, 1, 500, 200, 1, 20);
  public readonly refusedInterruptTimings: ProviderTimings = new ProviderTimings(5000, 5000, 5000, 5000, 1000, 1, 500, 500, 200, 1, 20);
  public readonly clientInfo: AppServerClientInfo = new AppServerClientInfo("teamrun-tests", "TeamRun tests", "0.0.1");
  public readonly programs: ProgramRecorder = new ProgramRecorder();
  public readonly versionReader: StampedVersionReader;
  public readonly timer: HeldDelayTimer = new HeldDelayTimer(this.timings.requestTimeout);
  public readonly idleTimer: ManualTimer = new ManualTimer();
  private readonly adapters: CodexAdapter[] = [];
  private readonly clients: AppServerClient[] = [];
  private readonly sandbox: ProviderSandbox | null;

  public constructor(isolated: boolean = false) {
    this.sandbox = isolated ? new ProviderSandbox(this.directory) : null;
    this.environment = this.sandbox?.environment ?? IsolatedPath.environment(this.directory.path);
    this.starter = this.sandbox ?? new NodeProcessStarter(this.terminator);
    this.versionReader = new StampedVersionReader(new WatchingProcessStarter(() => undefined, this.starter));
  }

  public createAdapter(environment: NodeJS.ProcessEnv = this.environment, command: ProcessCommand | null = this.command,
    timings: ProviderTimings = this.timings, timer: ITimer = this.timer, log: ILog | null = null, platform?: string, sweep?: IOrphanSweep,
    serverProgram: CodexAppServerProgram | null = null, leftGit?: ILeftGit): CodexAdapter {
    return this.keepAdapter(new CodexAdapter(command, environment, this.clientInfo, this.programs.wrap(this.starter), timings, this.versionReader, timer,
      undefined, null, log, platform, sweep, this.idleTimer, serverProgram, null, leftGit));
  }

  public installCodex(versionFile: string, version: string): void {
    writeFileSync(versionFile, version);
    this.versionReader.stamp = version;
  }

  public createClient(environment: NodeJS.ProcessEnv = this.environment, command: ProcessCommand = this.command.withArguments("app-server"),
    timings: ProviderTimings = this.timings): AppServerClient {
    return this.keepClient(new AppServerClient(command, environment, this.clientInfo, this.programs.wrap(this.starter), timings, null, this.timer));
  }

  public keepAdapter(adapter: CodexAdapter): CodexAdapter {
    this.adapters.push(adapter);
    return adapter;
  }

  public keepClient(client: AppServerClient): AppServerClient {
    this.clients.push(client);
    return client;
  }

  public createProvider(id: string = "acc-1", directoryName: string = "profile"): Provider {
    return new Provider(id, "codex", "Work", this.directory.resolve(directoryName), AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
  }

  public createRequest(prompt: string, provider: Provider | null = null, resume: string | null = null, model: string | null = null, effort: string | null = null,
    speed: string | null = null, mode: string | null = null, contextWindow: number | null = null): TurnRequest {
    return new TurnRequest(provider, this.directory.path, prompt, new RequestedSettings("codex", model, effort, speed, mode, false, contextWindow), resume);
  }

  public async readTerminatesAsync(adapter: CodexAdapter, result: TurnResult): Promise<string> {
    const listener = new RecordingTurnListener();
    await adapter.runTurn(new TurnRequest(null, this.directory.path, "role-payload", new RequestedSettings("codex", null, null), result.nativeSessionId), listener,
      new AbortController().signal);
    return JSON.stringify(JSON.parse(String(listener.details.find(t => t.kind === DetailKind.Text)?.text)).terminates);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.programs.stoppedAsync(CleanUp.stops(this.adapters.map(t => t.shutdown()), this.clients.map(t => t.stop()))),
      () => this.programs.closedAsync(), () => this.sandbox?.[Symbol.dispose](), () => this.directory[Symbol.dispose]());
  }
}
