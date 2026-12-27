/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cpSync, lstatSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import "@noldova/context.core";

export class SavedWork {
  private static readonly PREFIX: string = "trs-";
  private readonly folder: string = mkdtempSync(path.join(tmpdir(), SavedWork.PREFIX));
  private work: string | null = null;

  public save(work: string): void {
    cpSync(work, this.folder, { recursive: true, filter: SavedWork.isKept });
    this.work = work;
  }

  public restore(): string {
    if (Object.isNull(this.work))
      throw new Error("No app's work folder was saved.");
    cpSync(this.folder, this.work, { recursive: true, errorOnExist: true, force: false });
    return this.work;
  }

  public remove(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }

  private static isKept(this: void, file: string): boolean {
    const entry = lstatSync(file);
    return entry.isFile() || entry.isDirectory();
  }
}
