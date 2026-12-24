/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";

import { ProcessException } from "../processes/process.exception.ts";
import type { ProcessResult } from "../processes/process-result.ts";
import type { ProcessRunner } from "../processes/process-runner.ts";
import { RuntimeCall } from "./runtime-call.ts";
import { UpdateCheckException } from "./update-check.exception.ts";

export class StartedApp {
  private static readonly RUN_AS_NODE: string = "ELECTRON_RUN_AS_NODE";
  private static readonly CALL_SCRIPT: string = path.join(import.meta.dirname, "runtime-call.ts");
  private static readonly START_LIMIT: number = 60_000;
  private static readonly CALL_LIMIT: number = 20_000;
  private static readonly QUIT_LIMIT: number = 30_000;
  private static readonly END_LIMIT: number = 10_000;
  private static readonly PAUSE: number = 500;

  private readonly runner: ProcessRunner;
  private readonly bundle: string;
  private readonly data: string;
  private readonly device: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly stop: AbortSignal;
  private readonly process: ChildProcess;
  private readonly ended: Promise<void>;
  private hasQuit: boolean = false;

  public constructor(runner: ProcessRunner, bundle: string, work: string, environment: NodeJS.ProcessEnv, stop: AbortSignal) {
    this.runner = runner;
    this.bundle = bundle;
    this.data = path.join(work, "data");
    this.device = path.join(work, "device");
    this.environment = { ...environment, [StartedApp.RUN_AS_NODE]: undefined };
    this.stop = stop;
    this.process = spawn(this.program, [`--data-dir=${this.data}`, `--device-dir=${this.device}`], { cwd: work, env: this.environment, stdio: "ignore" });
    this.ended = new Promise(resolve => {
      this.process.once("close", () => resolve());
      this.process.once("error", () => resolve());
    });
  }

  private get program(): string {
    return path.join(this.bundle, "Contents", "MacOS", "TeamRun");
  }

  private get mark(): string {
    return path.basename(path.dirname(this.data));
  }

  public async callAsync(calls: readonly JsonObject[]): Promise<void> {
    const until = Date.now() + StartedApp.START_LIMIT;
    let answer = await this.tryAsync(calls);
    while (answer !== RuntimeCall.ANSWER && Date.now() < until) {
      await delay(StartedApp.PAUSE, undefined, { signal: this.stop });
      answer = await this.tryAsync(calls);
    }
    if (answer !== RuntimeCall.ANSWER)
      throw new UpdateCheckException(`TeamRun didn't take the calls within ${StartedApp.START_LIMIT / 1000} seconds: ${answer}`);
  }

  public async quitAsync(): Promise<void> {
    const command = path.join(this.bundle, "Contents", "Resources", "bin", "teamrun");
    const result = await this.runner.captureAsync(command, ["quit", "--data-dir", this.data, "--device-dir", this.device], path.dirname(this.data), StartedApp.QUIT_LIMIT, this.environment);
    if (!result.isSuccessful)
      throw new UpdateCheckException(`TeamRun didn't quit: ${result.text}`);
    if (!await this.endsWithinAsync(StartedApp.QUIT_LIMIT))
      throw new UpdateCheckException(`TeamRun still ran ${StartedApp.QUIT_LIMIT / 1000} seconds after it was asked to quit.`);
    this.hasQuit = true;
  }

  public async endAsync(): Promise<void> {
    if (!this.hasQuit)
      await this.tryToQuitAsync();
    if (!await this.isGoneWithinAsync(StartedApp.END_LIMIT)) {
      await this.captureAsync("pkill", ["-KILL", "-f", this.mark]);
      if (!await this.isGoneWithinAsync(StartedApp.END_LIMIT))
        throw new UpdateCheckException(`A program of TeamRun in ${path.dirname(this.data)} still runs, though it was killed.`);
    }
    await this.ended;
  }

  private async tryToQuitAsync(): Promise<void> {
    try {
      await this.quitAsync();
    }
    catch (error) {
      if (!(error instanceof UpdateCheckException || error instanceof ProcessException))
        throw error;
    }
  }

  private async isGoneWithinAsync(limit: number): Promise<boolean> {
    const until = Date.now() + limit;
    while ((await this.captureAsync("pgrep", ["-f", this.mark])).isSuccessful) {
      if (Date.now() > until)
        return false;
      await delay(StartedApp.PAUSE);
    }
    return true;
  }

  private captureAsync(command: string, args: readonly string[]): Promise<ProcessResult> {
    return this.runner.captureAsync(command, args, path.dirname(this.data), StartedApp.END_LIMIT, this.environment);
  }

  private async endsWithinAsync(limit: number): Promise<boolean> {
    const stop = new AbortController();
    const isEnded = await Promise.race([this.ended.then(() => true), delay(limit, false, { signal: stop.signal }).catch(() => false)]);
    stop.abort();
    return isEnded;
  }

  private async tryAsync(calls: readonly JsonObject[]): Promise<string> {
    const packages = path.join(this.bundle, "Contents", "Resources", "app.asar", "node_modules");
    try {
      return (await this.runner.captureAsync(this.program, [StartedApp.CALL_SCRIPT, packages, this.data, JSON.stringify(calls)], path.dirname(this.data), StartedApp.CALL_LIMIT,
        { ...this.environment, [StartedApp.RUN_AS_NODE]: "1" })).text;
    }
    catch (error) {
      if (error instanceof ProcessException)
        return error.message;
      throw error;
    }
  }
}
