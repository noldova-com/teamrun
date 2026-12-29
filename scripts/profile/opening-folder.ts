/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { constants } from "node:fs";
import { cp, mkdtemp, readdir, realpath, rm } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";

import type { RunningProcess } from "../processes/running-process.ts";
import { ProfileException } from "./profile.exception.ts";

export class OpeningFolder {
  public static readonly PREFIX: string = "teamrun-opening-";
  public static readonly RECORD: string = "opening-run.sqlite";
  private static readonly HOLD: string = "PRAGMA locking_mode = EXCLUSIVE; CREATE TABLE openingRuns (folder TEXT NOT NULL)";
  private static readonly WRITE: string = "INSERT INTO openingRuns (folder) VALUES (?)";
  private static readonly READ: string = "SELECT folder FROM openingRuns";
  private static readonly POLL: number = 500;

  public readonly path: string;
  private readonly record: DatabaseSync;
  private readonly readProcesses: () => readonly RunningProcess[];
  private readonly endLimit: number;
  private readonly log: (text: string) => void;

  private constructor(folder: string, record: DatabaseSync, readProcesses: () => readonly RunningProcess[], endLimit: number, log: (text: string) => void) {
    this.path = folder;
    this.record = record;
    this.readProcesses = readProcesses;
    this.endLimit = endLimit;
    this.log = log;
  }

  public static async createAsync(root: string, readProcesses: () => readonly RunningProcess[], endLimit: number,
    log: (text: string) => void): Promise<OpeningFolder> {
    const folder = await realpath(await mkdtemp(path.join(root, OpeningFolder.PREFIX)));
    const record = new DatabaseSync(path.join(folder, OpeningFolder.RECORD));
    record.exec(OpeningFolder.HOLD);
    record.prepare(OpeningFolder.WRITE).run(folder);
    return new OpeningFolder(folder, record, readProcesses, endLimit, log);
  }

  public static async isEndedRunAsync(folder: string): Promise<boolean> {
    if (!(await readdir(folder, { withFileTypes: true })).some(t => t.isFile() && t.name === OpeningFolder.RECORD))
      return false;
    const record = new DatabaseSync(path.join(folder, OpeningFolder.RECORD), { readOnly: true });
    try {
      return record.prepare(OpeningFolder.READ).all().some(t => t["folder"] === folder);
    }
    finally {
      record.close();
    }
  }

  public static isUsed(folder: string, processes: readonly RunningProcess[]): boolean {
    return processes.some(t => t.command.includes(path.basename(folder)));
  }

  public static async deleteAsync(folder: string): Promise<void> {
    await OpeningFolder.emptyAsync(folder);
    await rm(folder, { recursive: true, force: true });
  }

  public async copyAsync(from: string, to: string): Promise<void> {
    const use = await this.findUseAsync();
    if (!Object.isNull(use))
      throw new ProfileException(`The data isn't copied, since it could still change: ${use}.`);
    await cp(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE });
  }

  public async removeAsync(): Promise<void> {
    const use = await this.findUseAsync();
    if (!Object.isNull(use)) {
      this.record.close();
      this.log(`left ${this.path} for the next run to remove: ${use}`);
      return;
    }
    await OpeningFolder.emptyAsync(this.path);
    this.record.close();
    await rm(this.path, { recursive: true, force: true });
  }

  private static async emptyAsync(folder: string): Promise<void> {
    for (const name of await readdir(folder))
      if (!name.startsWith(OpeningFolder.RECORD))
        await rm(path.join(folder, name), { recursive: true, force: true });
  }

  private async findUseAsync(): Promise<string | null> {
    const started = Date.now();
    try {
      while (OpeningFolder.isUsed(this.path, this.readProcesses())) {
        if (Date.now() - started >= this.endLimit)
          return "a program still uses it";
        await delay(OpeningFolder.POLL);
      }
      return null;
    }
    catch (error) {
      return `the running programs can't be listed (${String(error)})`;
    }
  }
}
