/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type BigIntStats, constants, renameSync, statSync } from "node:fs";
import { access, chmod, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { Resources } from "../../resources.js";
import { InstallRename } from "../installs/install-rename.js";

export class PiAuthFile {
  public readonly path: string;
  private readonly folder: string;
  private readonly attempts: number;
  private readonly platform: string;
  private readonly rename: (from: string, to: string) => void;
  private readonly timer: ITimer;

  public constructor(folder: string, attempts: number = Resources.piAuthLockAttempts, platform: string = process.platform,
    rename: (from: string, to: string) => void = renameSync, timer: ITimer = new NodeTimer()) {
    this.folder = folder;
    this.path = join(folder, Resources.piAuthFile);
    this.attempts = attempts;
    this.platform = platform;
    this.rename = rename;
    this.timer = timer;
  }

  public async readAsync(): Promise<Map<string, JsonValue>> {
    return PiAuthFile.entriesOf(await this.textAsync());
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

  private async textAsync(): Promise<string> {
    try {
      return await readFile(this.path, Resources.utf8Encoding);
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== Resources.missingFileCode)
        throw error;
      return Resources.piEmptyAuth;
    }
  }

  private async lockedEntriesAsync(): Promise<Map<string, JsonValue>> {
    const text = await this.textAsync();
    if (text.length > 0)
      return PiAuthFile.entriesOf(text);
    await this.waitAsync(Resources.piAuthEmptyWait);
    const later = await this.textAsync();
    return later.length > 0 ? PiAuthFile.entriesOf(later) : new Map();
  }

  private async replaceAsync(real: string, change: (entries: Map<string, JsonValue>) => boolean): Promise<void> {
    const beside = `${real}${Resources.piAuthNewSuffix}`;
    try {
      for (let attempt = 0; attempt < this.attempts; attempt++) {
        const before = await stat(real, { bigint: true });
        const entries = await this.lockedEntriesAsync();
        if (!change(entries))
          return;
        await access(real, constants.W_OK);
        await rm(beside, { force: true });
        await writeFile(beside, JSON.stringify(Object.fromEntries(entries), null, Resources.piAuthIndent),
          { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode, flush: true });
        await chmod(beside, Number(before.mode) & Resources.permissionBits);
        if (await this.movesAsync(beside, real, before))
          return;
      }
      throw new InvalidOperationException(Resources.formatPiAuthLocked(this.path));
    }
    finally {
      await rm(beside, { force: true });
    }
  }

  private async movesAsync(beside: string, real: string, before: BigIntStats): Promise<boolean> {
    let isSame = false;
    await new InstallRename(this.platform, (from, to) => {
      isSame = PiAuthFile.isSame(before, statSync(to, { bigint: true }));
      if (isSame)
        this.rename(from, to);
    }, this.timer).moveAsync(beside, real);
    return isSame;
  }

  private async waitAsync(milliseconds: number): Promise<void> {
    await this.timer.delayAsync(milliseconds, new AbortController().signal);
  }

  private static entriesOf(text: string): Map<string, JsonValue> {
    return new Map(Object.entries(JsonReader.parse(text).toJson()));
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
        await this.waitAsync(Resources.piAuthLockWait);
    }
    throw new InvalidOperationException(Resources.formatPiAuthLocked(this.path));
  }

  private static async isStaleAsync(lock: string): Promise<boolean> {
    const changed = await stat(lock).then(t => t.mtimeMs, () => Date.now());
    return Date.now() - changed > Resources.piAuthStaleTime;
  }
}
