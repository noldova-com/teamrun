/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import "@noldova/context.core";
import { SharedMcpSelection, SharedMcpValues, TurnRequest, type TurnResult } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { AuthStatus, Provider, RequestedSettings, type SharedMcpServerDefinition } from "@noldova/teamrun.protocol";
import { AppServerClientInfo, type ILeftoverSweep, type IProcessTree, LocalAdapter } from "@noldova/teamrun.providers";

import type { ILocalChatServerAnswer } from "../interfaces/i-local-chat-server-answer.js";
import type { ISharedTurnOptions } from "../interfaces/i-shared-turn-options.js";
import { CleanUp } from "./clean-up.fixture.js";
import { LocalChatServer } from "./local-chat-server.fixture.js";
import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { ServerLives } from "./server-lives.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { TrackedProcessStarter } from "./tracked-process-starter.fixture.js";

export class SharedChat implements AsyncDisposable {
  public readonly server: LocalChatServer;
  public readonly lives: ServerLives;
  public readonly directory: TemporaryDirectory = new TemporaryDirectory();
  public readonly models: TemporaryDirectory = new TemporaryDirectory();
  public readonly listener: RecordingTurnListener = new RecordingTurnListener();
  public readonly timer: ManualTimer = new ManualTimer();
  public readonly adapter: LocalAdapter;
  public readonly starter: TrackedProcessStarter = new TrackedProcessStarter();
  private readonly records: TemporaryDirectory = new TemporaryDirectory();

  private constructor(server: LocalChatServer, lives: ServerLives, connectTimeout: number | undefined, commandTimeout: number | undefined = undefined,
    tree: (IProcessTree & ILeftoverSweep) | null = null, platform: string = process.platform) {
    this.server = server;
    this.lives = lives;
    lives.follow(this.record);
    this.adapter = new LocalAdapter({ ...process.env, NOLDOVA_MODELS_DIR: this.models.path, UNSHARED_PROBE: "kept back", SHARED_TEAM: "blue" }, this.starter,
      new AppServerClientInfo("teamrun", "TeamRun", "1.0.0"), platform, undefined, undefined, commandTimeout, connectTimeout, this.timer, undefined, tree);
  }

  public get record(): string {
    return this.records.resolve("starts.txt");
  }

  public static async startAsync(...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    return new SharedChat((await LocalChatServer.start()).answer(...answers), await ServerLives.startAsync(), undefined);
  }

  public static async startWithConnectLimitAsync(limit: number, ...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    return new SharedChat((await LocalChatServer.start()).answer(...answers), await ServerLives.startAsync(), limit);
  }

  public static async startWithCommandLimitAsync(limit: number, ...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    return new SharedChat((await LocalChatServer.start()).answer(...answers), await ServerLives.startAsync(), undefined, limit);
  }

  public static async startWithTreeAsync(tree: IProcessTree & ILeftoverSweep, ...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    return new SharedChat((await LocalChatServer.start()).answer(...answers), await ServerLives.startAsync(), undefined, undefined, tree);
  }

  public static async startOnAsync(platform: string, tree: IProcessTree & ILeftoverSweep, ...answers: readonly ILocalChatServerAnswer[]): Promise<SharedChat> {
    return new SharedChat((await LocalChatServer.start()).answer(...answers), await ServerLives.startAsync(), undefined, undefined, tree, platform);
  }

  public static call(name: string, input: Readonly<Record<string, unknown>> = {}): ILocalChatServerAnswer {
    return { calls: [{ name, arguments: input }] };
  }

  public runAsync(servers: readonly SharedMcpServerDefinition[], options: ISharedTurnOptions = {}): Promise<TurnResult> {
    const key = options.key ?? "saved-value";
    const planned = options.plannedServers ?? [];
    const values = new SharedMcpValues(new Map([...servers, ...planned].map(t => [t.name, new Map([["SHARED_KEY", options.keys?.[t.name] ?? key], ["SHARED_TOKEN", options.token ?? "saved-token"]])])));
    const provider = options.providerless === true ? null : new Provider("p1", "local", "Fake", this.models.path, AuthStatus.LoggedIn, null, null, null, null,
      "2026-12-20T00:00:00Z", true, false, null, null, this.server.address);
    const request = new TurnRequest(provider, this.directory.path, "Go.", new RequestedSettings("local", null, null, null,
      Object.isUndefined(options.mode) ? "ask" : options.mode, options.planFirst === true),
      options.resume ?? null, [], null, options.freshPrompt ?? null, {}, false, options.tools ?? null, servers, null, undefined, values, null, options.isolated === true, null, false, null, [], null,
      true, undefined, async () => {
        await options.onSelecting?.();
        return new SharedMcpSelection(planned, [], values);
      });
    return this.adapter.runTurn(request, options.listener ?? this.listener, options.signal ?? new AbortController().signal);
  }

  public toldAt(index: number): string {
    return String(this.server.messages(index).at(-1)?.["content"]);
  }

  public sessions(): string {
    const folder = join(this.models.path, "local-sessions");
    return readdirSync(folder).map(t => readFileSync(join(folder, t), "utf8")).join("\n");
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.starter.stoppedAsync(CleanUp.stops([this.adapter.shutdown()])), () => this.starter.closedAsync(),
      () => this.server[Symbol.asyncDispose](), () => this.lives[Symbol.asyncDispose](), () => this.records[Symbol.dispose](),
      () => this.directory[Symbol.dispose](), () => this.models[Symbol.dispose]());
  }
}
