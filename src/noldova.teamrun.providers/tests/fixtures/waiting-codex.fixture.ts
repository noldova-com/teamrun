/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { type TurnResult, WakeTurn } from "@noldova/teamrun.core";
import { DetailKind, type Provider } from "@noldova/teamrun.protocol";
import { type CodexAdapter, ProcessCommand, ProviderTimings, Resources } from "@noldova/teamrun.providers";

import { CleanUp } from "./clean-up.fixture.js";
import { CodexTestHost } from "./codex-test-host.fixture.js";
import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { ScriptedResponsesServer } from "./scripted-responses-server.fixture.js";
import { TestProgram } from "./test-program.fixture.js";
import { Wait } from "./wait.fixture.js";

export class WaitingCodex implements AsyncDisposable {
  public readonly listener: RecordingTurnListener = new RecordingTurnListener();
  public readonly follower: RecordingTurnListener = new RecordingTurnListener();
  public readonly woken: Promise<TurnResult>;
  public readonly host: CodexTestHost = new CodexTestHost();
  public readonly model: ScriptedResponsesServer;
  public readonly adapter: CodexAdapter;
  public firstAnswer: Promise<void> = Promise.resolve();
  private readonly isPolled: boolean;
  private readonly provider: Provider;

  private constructor(model: ScriptedResponsesServer, isPolled: boolean) {
    this.model = model;
    this.isPolled = isPolled;
    writeFileSync(this.host.directory.resolve("wait.cjs"), "const { existsSync, writeFileSync } = require('node:fs');\n"
      + "writeFileSync('pid', process.pid + '\\n');\n"
      + "const wait = setInterval(() => { if (existsSync('release')) { console.log('Command done'); clearInterval(wait); } }, 50);\n");
    model.answer = (_tools, conversation) => this.answerAsync(conversation);
    this.provider = this.host.createProvider().withServerAddress(model.address);
    this.adapter = this.host.createAdapter({ ...this.host.environment, PATH: process.env["PATH"] },
      new ProcessCommand(process.execPath, [createRequire(import.meta.url).resolve("@openai/codex/bin/codex.js"), "-c", "features.plugins=false"]),
      ProviderTimings.createDefault());
    this.listener.wakeTurn = new WakeTurn({});
    this.woken = this.listener.wakeTurn.follow(this.follower, new AbortController().signal);
  }

  public static async startAsync(isPolled: boolean): Promise<WaitingCodex> {
    return new WaitingCodex(await ScriptedResponsesServer.start(), isPolled);
  }

  public get conversations(): readonly string[] {
    return this.model.conversations;
  }

  public get isCommandRunning(): boolean {
    return this.commandIds.some(t => TestProgram.runs(t));
  }

  private get commandIds(): readonly number[] {
    return TestProgram.readIds(this.host.directory.resolve("pid"));
  }

  public run(signal: AbortSignal): Promise<TurnResult> {
    return this.adapter.runTurn(this.host.createRequest("Run it", this.provider, null, "fake-model", null, null, Resources.codexFullAccessMode), this.listener, signal);
  }

  public async untilWaitingAsync(running: Promise<TurnResult>): Promise<void> {
    await Wait.namedAsync("Codex did not wait for its command.", () => Wait.untilOrSettled(() => {
      if (this.listener.taskStarts.length > 0)
        this.host.idleTimer.advance(Resources.codexPollQuiet);
      return this.commandIds.length > 0 && this.listener.movables.length > (this.isPolled ? 1 : 0);
    }, running));
  }

  public endCommand(): void {
    writeFileSync(this.host.directory.resolve("release"), "");
  }

  public static textOf(listener: RecordingTurnListener): string {
    return listener.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join("|");
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await CleanUp.runAsync(() => this.endCommand(), () => this.host[Symbol.asyncDispose](), () => this.model[Symbol.asyncDispose]());
  }

  private async answerAsync(conversation: string): Promise<readonly Record<string, unknown>[]> {
    if (conversation.includes("Command done"))
      return [this.model.text("Read the result.")];
    if (conversation.includes("has moved to the background"))
      return [this.model.text("Went on.")];
    const session = /session ID (\d+)/.exec(conversation)?.[1];
    if (!Object.isUndefined(session) && this.isPolled)
      return [WaitingCodex.callOf("poll", "write_stdin", { session_id: Number(session), chars: "", yield_time_ms: 60_000 })];
    await this.firstAnswer;
    return [WaitingCodex.callOf("run", "exec_command", { cmd: "node wait.cjs", yield_time_ms: this.isPolled ? 250 : 30_000 })];
  }

  private static callOf(id: string, name: string, input: object): Record<string, unknown> {
    return { type: "function_call", id: `fc_${id}`, call_id: `call_${id}`, name, arguments: JSON.stringify(input), status: "completed" };
  }
}
