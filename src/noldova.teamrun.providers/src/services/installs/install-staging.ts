/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

import { InstallFailedException } from "../../exceptions/install-failed.exception.js";
import { Resources } from "../../resources.js";
import { InstallRename } from "./install-rename.js";

export class InstallStaging {
  public static open(directory: string): string {
    InstallStaging.sweep(directory);
    return InstallStaging.create(directory);
  }

  public static sweep(directory: string): void {
    InstallStaging.remove(directory, () => true);
  }

  public static sweepKeeping(directory: string, kept: string): void {
    InstallStaging.remove(directory, t => !existsSync(join(directory, t, kept)));
  }

  public static tidy(directory: string): void {
    InstallStaging.sweep(directory);
  }

  public static create(directory: string): string {
    const staging = InstallStaging.pathIn(directory);
    mkdirSync(staging, { recursive: true });
    return staging;
  }

  public static writing<T>(reason: string, step: () => T): T {
    try {
      return step();
    }
    catch (error) {
      if (Resources.unwritableErrorCodes.includes(InstallRename.codeOf(error)))
        throw new InstallFailedException(reason, error);
      throw error;
    }
  }

  public static close(staging: string): void {
    try {
      rmSync(staging, { recursive: true, force: true, maxRetries: Resources.removeRetries });
    }
    catch {
      return;
    }
  }

  public static async discardAsync(directory: string, name: string, move: (from: string, to: string) => Promise<void>): Promise<void> {
    const discarded = InstallStaging.pathIn(directory);
    await move(join(directory, name), discarded);
    await rm(discarded, { recursive: true, force: true, maxRetries: Resources.removeRetries });
  }

  public static async sweepAsync(directory: string): Promise<void> {
    const names = await readdir(directory).catch((): string[] => []);
    await Promise.allSettled(names.filter(t => t.startsWith(Resources.stagingPrefix))
      .map(t => rm(join(directory, t), { recursive: true, force: true, maxRetries: Resources.removeRetries })));
  }

  private static pathIn(directory: string): string {
    return join(directory, `${Resources.stagingPrefix}${randomUUID()}`);
  }

  private static remove(directory: string, removes: (name: string) => boolean): void {
    let names: readonly string[];
    try {
      names = readdirSync(directory);
    }
    catch {
      return;
    }
    for (const name of names.filter(t => t.startsWith(Resources.stagingPrefix) && removes(t)))
      InstallStaging.close(join(directory, name));
  }
}
