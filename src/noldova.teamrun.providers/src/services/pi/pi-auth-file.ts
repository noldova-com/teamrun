/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { Resources } from "../../resources.js";

export class PiAuthFile {
  public readonly path: string;
  private readonly folder: string;
  private readonly attempts: number;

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
    return new Map(Object.entries(JsonReader.parse(text).toJson()));
  }

  public async changeAsync(change: (entries: Map<string, JsonValue>) => boolean): Promise<void> {
    await mkdir(this.folder, { recursive: true, mode: Resources.ownerOnlyFolderMode });
    await writeFile(this.path, Resources.piEmptyAuth, { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode }).catch(() => undefined);
    const lock = `${await realpath(this.path)}${Resources.piAuthLockSuffix}`;
    await this.lockAsync(lock);
    try {
      const entries = await this.readAsync();
      if (change(entries))
        await writeFile(this.path, JSON.stringify(Object.fromEntries(entries), null, Resources.piAuthIndent), { mode: Resources.ownerOnlyFileMode });
    }
    finally {
      await rm(lock, { recursive: true, force: true });
    }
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
