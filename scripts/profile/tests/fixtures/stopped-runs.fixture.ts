/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";

import { RunningProcess } from "../../../processes/running-process.ts";
import { OpeningFolder } from "../../opening-folder.ts";
import { OpeningLeftovers } from "../../opening-leftovers.ts";
import { ProfileException } from "../../profile.exception.ts";

export class StoppedRuns {
  private static readonly RUN: string = fileURLToPath(new URL("opening-run.ts", import.meta.url));
  private static readonly LONG_OPTION: string = `--before=${"x".repeat(300)}`;
  private static readonly WAITS: string = "process.stdout.write('ready'); process.stdin.resume();";

  public readonly root: string = realpathSync.native(mkdtempSync(path.join(tmpdir(), "stopped-runs-")));
  public readonly log: string[] = [];
  private readonly children: ChildProcess[] = [];
  private readonly folders: Map<string, ChildProcess> = new Map();

  public static async endAsync(child: ChildProcess | undefined): Promise<void> {
    if (Object.isUndefined(child) || !Object.isNull(child.exitCode) || !Object.isNull(child.signalCode))
      return;
    const ended = once(child, "exit");
    child.kill("SIGKILL");
    await ended;
  }

  public createAsync(readProcesses: () => readonly RunningProcess[], endLimit: number = 0): Promise<OpeningFolder> {
    return OpeningFolder.createAsync(this.root, readProcesses, endLimit, t => this.log.push(t));
  }

  public async startAsync(): Promise<string> {
    const child = this.spawn([StoppedRuns.RUN, this.root]);
    const folder = (await StoppedRuns.readAsync(child)).trim();
    this.folders.set(folder, child);
    return folder;
  }

  public async killAsync(folder: string): Promise<void> {
    await StoppedRuns.endAsync(this.folders.get(folder));
  }

  public async startStoppedAsync(): Promise<string> {
    const folder = await this.startAsync();
    await this.killAsync(folder);
    return folder;
  }

  public async openWithAsync(folder: string): Promise<ChildProcess> {
    const child = this.spawn(["-e", StoppedRuns.WAITS, "--", StoppedRuns.LONG_OPTION, `--data-dir=${path.join(folder, "released")}`]);
    await StoppedRuns.readAsync(child);
    return child;
  }

  public listOpen(): readonly RunningProcess[] {
    return this.children.filter(t => Object.isNull(t.exitCode) && Object.isNull(t.signalCode))
      .map(t => new RunningProcess(Number(t.pid), t.spawnargs.join(" ")));
  }

  public async clearAsync(readProcesses: () => readonly RunningProcess[] = () => this.listOpen()): Promise<void> {
    await new OpeningLeftovers(this.root, readProcesses, t => this.log.push(t)).removeAsync();
  }

  public async releaseAsync(): Promise<void> {
    for (const child of this.children)
      await StoppedRuns.endAsync(child);
    rmSync(this.root, { recursive: true, force: true });
  }

  private spawn(commandArguments: readonly string[]): ChildProcess {
    const child = spawn(process.execPath, [...commandArguments], { stdio: ["pipe", "pipe", "inherit"] });
    this.children.push(child);
    return child;
  }

  private static async readAsync(child: ChildProcess): Promise<string> {
    const { stdout } = child;
    const text = Object.isNull(stdout) ? null : await Promise.race([
      once(stdout, "data").then(t => String(t[0])),
      once(child, "exit").then(() => null)
    ]);
    if (Object.isNull(text))
      throw new ProfileException("The program ended before it was ready.");
    return text;
  }
}
