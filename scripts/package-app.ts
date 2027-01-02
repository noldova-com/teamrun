/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import type { Writable } from "node:stream";
import { setTimeout as delayAsync } from "node:timers/promises";

import "@noldova/context.core";

import { PackageException } from "./packages/package.exception.ts";
import { SpeechFiles } from "./packages/speech-files.ts";
import { ProcessRunner } from "./processes/process-runner.ts";
import { RunningProcess } from "./processes/running-process.ts";

export class PackageApp {
  private static readonly PACKAGE: string = "package";
  private static readonly SMOKE: string = "package-smoke";
  private static readonly BUILD_COMMAND: string = path.join("node_modules", "@noldova", "desktop.build", "services", "build-command-line.js");
  private static readonly OUTPUT: string = path.join("_build", "package", "out");
  private static readonly SPEECH_PROGRAM: string = "run-voice-engine.js";
  private static readonly PAUSE: number = 1_000;

  private readonly folder: string;
  private readonly runner: ProcessRunner;
  private readonly listProcesses: () => readonly RunningProcess[];
  private readonly output: Writable;

  public constructor(folder: string, runner: ProcessRunner, listProcesses: () => readonly RunningProcess[], output: Writable) {
    this.folder = folder;
    this.runner = runner;
    this.listProcesses = listProcesses;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    try {
      return args[0] === PackageApp.SMOKE ? await this.smokeAsync(args) : await this.packageAsync(args);
    }
    catch (error) {
      if (!(error instanceof PackageException))
        throw error;
      this.output.write(`${error.message}\n`);
      return 1;
    }
  }

  private async packageAsync(args: readonly string[]): Promise<number> {
    const exitCode = await this.buildAsync(args);
    if (exitCode === 0 && args[0] === PackageApp.PACKAGE)
      this.output.write(`The packaged app holds no speech library and no model among its ${await SpeechFiles.requireNonePackagedAsync(path.join(this.folder, PackageApp.OUTPUT))} files.\n`);
    return exitCode;
  }

  private async smokeAsync(args: readonly string[]): Promise<number> {
    const end = new AbortController();
    const watched = this.watchAsync(end.signal);
    try {
      const exitCode = await this.buildAsync(args);
      if (exitCode !== 0)
        return exitCode;
    }
    finally {
      end.abort();
      await watched;
    }
    const { looks, started } = await watched;
    if (started.length > 0)
      throw new PackageException(`Speech is switched off, but the speech process started while the packaged app was checked, as process ${started.join(", ")}.`);
    this.output.write(`No speech process started in ${looks} samples of the running processes while the packaged app was checked.\n`);
    return 0;
  }

  private async watchAsync(end: AbortSignal): Promise<{ readonly looks: number; readonly started: readonly number[] }> {
    const before = new Set(this.listSpeech());
    const started = new Set<number>();
    let looks = 1;
    do {
      await delayAsync(PackageApp.PAUSE, undefined, { signal: end }).catch(() => undefined);
      for (const id of this.listSpeech().filter(t => !before.has(t)))
        started.add(id);
      looks++;
    } while (!end.aborted);
    return { looks, started: [...started] };
  }

  private listSpeech(): readonly number[] {
    return this.listProcesses().filter(t => t.command.includes(PackageApp.SPEECH_PROGRAM)).map(t => t.id);
  }

  private async buildAsync(args: readonly string[]): Promise<number> {
    return await this.runner.runAsync(process.execPath, [path.join(this.folder, PackageApp.BUILD_COMMAND), ...args], this.folder) ?? 1;
  }
}

if (import.meta.main)
  process.exitCode = await new PackageApp(process.cwd(), new ProcessRunner(), () => RunningProcess.readAll(), process.stdout).runAsync(process.argv.slice(2));
