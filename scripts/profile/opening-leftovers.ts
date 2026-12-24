/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readdir, realpath } from "node:fs/promises";
import path from "node:path";

import type { RunningProcess } from "../processes/running-process.ts";
import { OpeningFolder } from "./opening-folder.ts";

export class OpeningLeftovers {
  private readonly root: string;
  private readonly readProcesses: () => readonly RunningProcess[];
  private readonly log: (text: string) => void;

  public constructor(root: string, readProcesses: () => readonly RunningProcess[], log: (text: string) => void) {
    this.root = root;
    this.readProcesses = readProcesses;
    this.log = log;
  }

  public async removeAsync(): Promise<void> {
    const root = await realpath(this.root);
    for (const entry of await readdir(root, { withFileTypes: true }))
      if (entry.isDirectory() && entry.name.startsWith(OpeningFolder.PREFIX))
        await this.removeEndedAsync(path.join(root, entry.name));
  }

  private async removeEndedAsync(folder: string): Promise<void> {
    try {
      if (!await OpeningFolder.isEndedRunAsync(folder))
        this.log(`left ${folder} alone: it isn't known to be an earlier run's`);
      else if (this.readProcesses().some(t => t.command.includes(path.basename(folder))))
        this.log(`left ${folder} alone: a program still uses it`);
      else {
        await OpeningFolder.deleteAsync(folder);
        this.log(`removed ${folder}, which a stopped run left`);
      }
    }
    catch (error) {
      this.log(`left ${folder} alone: ${String(error)}`);
    }
  }
}
