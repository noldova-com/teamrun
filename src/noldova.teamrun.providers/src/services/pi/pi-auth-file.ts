/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type BigIntStats, constants, renameSync } from "node:fs";
import { access, chmod, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { Resources } from "../../resources.js";
import { InstallRename } from "../installs/install-rename.js";

export class PiAuthFile {
  public readonly path: string;
  private readonly folder: string;
  private readonly attempts: number;
  private readonly rename: InstallRename = new InstallRename(process.platform, renameSync);

  public constructor(folder: string, attempts: number = Resources.piAuthLockAttempts) {
    this.folder = folder;
    this.path = join(folder, Resources.piAuthFile);
    this.attempts = attempts;
  }

  public async readAsync(): Promise<Map<string, JsonValue>> {
    let text: string;
    try {
      text = await readFile(this.path, Resources.utf8Encoding);
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== Resources.missingFileCode)
        throw error;
      return new Map();
    }
    return text.length === 0 ? new Map() : new Map(Object.entries(JsonReader.parse(text).toJson()));
  }

  public async changeAsync(change: (entries: Map<string, JsonValue>) => boolean): Promise<void> {
    await mkdir(this.folder, { recursive: true, mode: Resources.ownerOnlyFolderMode });
    await writeFile(this.path, Resources.piEmptyAuth, { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode }).catch(() => undefined);
    const real = await realpath(this.path);
    const lock = `${real}${Resources.piAuthLockSuffix}`;
    await this.lockAsync(lock);
    try {
      await this.replaceAsync(real, change);
    }
    finally {
      await rm(lock, { recursive: true, force: true });
    }
  }

  private async replaceAsync(real: string, change: (entries: Map<string, JsonValue>) => boolean): Promise<void> {
    const beside = `${real}${Resources.piAuthNewSuffix}`;
    try {
      for (let attempt = 0; attempt < this.attempts; attempt++) {
        const before = await stat(real, { bigint: true });
        const entries = await this.readAsync();
        if (!change(entries))
          return;
        await access(real, constants.W_OK);
        await rm(beside, { force: true });
        await writeFile(beside, JSON.stringify(Object.fromEntries(entries), null, Resources.piAuthIndent),
          { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode, flush: true });
        await chmod(beside, Number(before.mode) & Resources.permissionBits);
        if (PiAuthFile.isSame(before, await stat(real, { bigint: true }))) {
          await this.rename.moveAsync(beside, real);
          return;
        }
      }
      throw new InvalidOperationException(Resources.formatPiAuthLocked(this.path));
    }
    finally {
      await rm(beside, { force: true });
    }
  }

  private static isSame(before: BigIntStats, now: BigIntStats): boolean {
    return before.ino === now.ino && before.size === now.size && before.mtimeNs === now.mtimeNs;
  }

  private async lockAsync(lock: string): Promise<void> {
    for (let attempt = 0; attempt < this.attempts; attempt++) {
      if (await mkdir(lock).then(() => true, () => false))
        return;
      if (await PiAuthFile.isStaleAsync(lock))
        await rm(lock, { recursive: true, force: true });
      else
        await delay(Resources.piAuthLockWait);
    }
    throw new InvalidOperationException(Resources.formatPiAuthLocked(this.path));
  }

  private static async isStaleAsync(lock: string): Promise<boolean> {
    const changed = await stat(lock).then(t => t.mtimeMs, () => Date.now());
    return Date.now() - changed > Resources.piAuthStaleTime;
  }
}
