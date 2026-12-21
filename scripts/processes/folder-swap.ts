/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

import { FolderMover } from "./folder-mover.ts";
import { ProcessException } from "./process.exception.ts";

export class FolderSwap {
  public readonly next: string;
  private readonly folder: string;
  private readonly stage: string;
  private readonly held: string;
  private readonly mover: FolderMover;
  private keepsStage: boolean = false;

  public constructor(folder: string, stage: string, mover: FolderMover) {
    this.next = path.join(stage, "new");
    this.folder = folder;
    this.stage = stage;
    this.held = path.join(stage, "old");
    this.mover = mover;
  }

  public async claimAsync(): Promise<void> {
    await mkdir(path.dirname(this.stage), { recursive: true });
    try {
      await mkdir(this.stage);
    }
    catch (error) {
      if (!FolderSwap.isCode(error, "EEXIST"))
        throw error;
      throw new ProcessException(`${this.stage} is there, so another run is making ${this.folder}, or one was stopped midway. `
        + `If none is running, move ${this.held} back to ${this.folder} if that one is missing, and then delete ${this.stage}.`);
    }
  }

  public async swapAsync(): Promise<void> {
    await mkdir(path.dirname(this.folder), { recursive: true });
    const isHeld = await this.holdAsync();
    try {
      await this.mover.moveAsync(this.next, this.folder);
    }
    catch (error) {
      if (isHeld)
        await this.restoreAsync(error);
      throw error;
    }
  }

  public async releaseAsync(): Promise<void> {
    if (!this.keepsStage)
      await rm(this.stage, { recursive: true, force: true });
  }

  private async holdAsync(): Promise<boolean> {
    try {
      await this.mover.moveAsync(this.folder, this.held);
      return true;
    }
    catch (error) {
      if (FolderSwap.isCode(error, "ENOENT"))
        return false;
      throw error;
    }
  }

  private async restoreAsync(cause: unknown): Promise<void> {
    try {
      await this.mover.moveAsync(this.held, this.folder);
    }
    catch (error) {
      this.keepsStage = true;
      throw new ProcessException(`${this.folder} couldn't be replaced (${String(cause)}) or put back (${String(error)}). What it held is in ${this.held}.`);
    }
  }

  private static isCode(error: unknown, code: string): boolean {
    return error instanceof Error && "code" in error && error.code === code;
  }
}
