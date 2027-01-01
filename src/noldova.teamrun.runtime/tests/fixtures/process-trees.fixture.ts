/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeSync } from "node:fs";

import "@noldova/context.core";
import type { OwnedProcess, ProcessRequest, ProcessSupervisor } from "@noldova/desktop.runtime";

import { StartedProgram } from "./started-program.fixture.js";

export class ProcessTrees {
  private static readonly PROCESSES: number = 3;
  private static readonly POLL_INTERVAL: number = 50;
  private static readonly STANDARD_ERROR: number = 2;
  private static readonly open: Set<() => string> = new Set();

  static {
    process.once("exit", code => {
      if (code !== 0)
        for (const describe of ProcessTrees.open)
          writeSync(ProcessTrees.STANDARD_ERROR, `A test still waited: ${describe()}\n`);
    });
  }

  private readonly supervisor: ProcessSupervisor;
  private readonly programs: StartedProgram[] = [];
  private refusal: string | null = null;

  public constructor(supervisor: ProcessSupervisor) {
    this.supervisor = supervisor;
  }

  public async startAsync(request: ProcessRequest): Promise<OwnedProcess> {
    try {
      const program = await this.supervisor.startAsync("teamrun", request);
      this.programs.push(new StartedProgram(program));
      this.refusal = null;
      return program;
    }
    catch (error) {
      this.refusal = `The program could not start: ${String(error)}`;
      throw error;
    }
  }

  public async startedAsync(file: string): Promise<number[]> {
    const program = this.programs.at(-1);
    const describe = (): string => `The process tree did not write ${file}. ${this.refusal ?? program?.state ?? "No program was started through the module."}`;
    let pids: number[] = [];
    await ProcessTrees.untilAsync(() => {
      pids = existsSync(file) ? readFileSync(file, "utf8").split(" ").map(Number).filter(t => t > 0) : [];
      if (pids.length < ProcessTrees.PROCESSES && (!Object.isNull(this.refusal) || program?.hasEnded === true))
        throw new Error(describe());
      return pids.length === ProcessTrees.PROCESSES;
    }, describe);
    return pids;
  }

  public static async endedAsync(pids: readonly number[]): Promise<number[]> {
    const survivors = (): number[] => pids.filter(t => ProcessTrees.isRunning(t));
    await ProcessTrees.untilAsync(() => survivors().length === 0, () => `The processes ${survivors().join(", ")} still ran.`);
    return survivors();
  }

  public static isRunning(pid: number): boolean {
    try {
      process.kill(pid, 0);
      return true;
    }
    catch (error) {
      return error instanceof Error && "code" in error && error.code === "EPERM";
    }
  }

  public static async untilAsync(condition: () => boolean | Promise<boolean>, describe: () => string): Promise<void> {
    ProcessTrees.open.add(describe);
    try {
      while (!await condition())
        await new Promise(resolve => setTimeout(resolve, ProcessTrees.POLL_INTERVAL));
    }
    finally {
      ProcessTrees.open.delete(describe);
    }
  }
}
